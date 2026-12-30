// Sessions for the client area and studio. The sign-in tokens live in HttpOnly, Secure, SameSite=Lax cookies that page
// scripts cannot read. A third cookie, signed by the server, holds when the session must end (12 hours for staff,
// 30 days for a client who chose "Keep me signed in", otherwise when the browser closes and at most a day).
// Who someone is and what they may see is asked of the database on every request (cp_me), never taken from a cookie.
import { createHmac, timingSafeEqual } from "node:crypto";
import { SESSION, onTestProject } from "./config";
import { type AuthSession, PortalError, as, refresh } from "./rest";

export type Member = { member_id: string; client_id: string; client: string | null; status: string; role: "owner" | "member" | "finance"; name: string; email: string };
export type Me = { live: boolean; user_id: string; aal: string; staff_user: boolean; staff: boolean; staff_name: string | null; removed: boolean; members: Member[] };
export type Session = { token: string; me: Me; meta: Meta; cookies: string[] };
type Meta = { u: string; exp: number; keep: boolean; staff: boolean };

/** Local runs over plain http only (Safari's engine will not keep a Secure cookie on http://localhost). Cannot be on
 *  where the site is hosted, or against any database but the test one. */
function insecureLocal(): boolean {
  return process.env.PORTAL_LOCAL_HTTP === "1" && !process.env.VERCEL && onTestProject();
}
const P = () => (insecureLocal() ? "bbp_" : "__Host-bbp_");
export const COOKIE = { get at() { return P() + "at"; }, get rt() { return P() + "rt"; }, get meta() { return P() + "m"; } };

function secret(): Buffer {
  const salt = process.env.SITE_HASH_SALT ?? "";
  if (salt.length < 16) throw new PortalError(503, "not_configured");
  return createHmac("sha256", salt).update("portal-session-cookie-v1").digest();
}
function sign(m: Meta): string {
  const body = Buffer.from(JSON.stringify(m)).toString("base64url");
  return `${body}.${createHmac("sha256", secret()).update(body).digest("base64url")}`;
}
function unsign(v: string | undefined): Meta | null {
  if (!v) return null;
  const [body, mac] = v.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", secret()).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const m = JSON.parse(Buffer.from(body, "base64url").toString()) as Meta;
    return typeof m.u === "string" && typeof m.exp === "number" ? m : null;
  } catch {
    return null;
  }
}

function cookie(name: string, value: string, maxAge: number | null): string {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (!insecureLocal()) parts.push("Secure");
  if (maxAge !== null) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  return parts.join("; ");
}
export function clearCookies(): string[] {
  return [COOKIE.at, COOKIE.rt, COOKIE.meta].map((n) => cookie(n, "", 0));
}

function sessionCookies(s: AuthSession, meta: Meta): string[] {
  const left = meta.exp - Math.floor(Date.now() / 1000);
  // A browser-length session has no Max-Age, so the browser drops it on closing.
  const age = meta.keep || meta.staff ? left : null;
  return [cookie(COOKIE.at, s.access_token, age), cookie(COOKIE.rt, s.refresh_token, age), cookie(COOKIE.meta, sign(meta), age)];
}

/** Cookies for a new sign-in. Staff always get 12 hours, whatever they chose. */
export function startSession(s: AuthSession, staff: boolean, keep: boolean): string[] {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + (staff ? SESSION.staff : keep ? SESSION.keep : SESSION.browser);
  return sessionCookies(s, { u: s.user.id, exp, keep: keep && !staff, staff });
}

/** After the second step: same end time, new tokens. */
export function renewSession(s: AuthSession, meta: Meta): string[] {
  return sessionCookies(s, meta);
}

export function readCookies(request: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function claims(token: string): { sub?: string; exp?: number } {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
  } catch {
    return {};
  }
}

// Supabase hands out a new refresh token each time and retires the old one. When a page sends several requests at once
// they all carry the same old token: the first one refreshes, the others wait for it and share the result. (Across
// servers, Supabase itself accepts the old token for 10 seconds.)
const inflight = new Map<string, Promise<AuthSession | null>>();
function refreshOnce(rt: string): Promise<AuthSession | null> {
  let p = inflight.get(rt);
  if (!p) {
    p = refresh(rt);
    inflight.set(rt, p);
    setTimeout(() => inflight.delete(rt), 20_000).unref?.();
  }
  return p;
}

/** The signed-in person, or null (with cookies that clear a dead session). */
export async function getSession(request: Request): Promise<Session | { signedOut: true; cookies: string[]; expired: boolean }> {
  const c = readCookies(request);
  const meta = unsign(c[COOKIE.meta]);
  let at = c[COOKIE.at], rt = c[COOKIE.rt];
  const had = Boolean(at || rt || c[COOKIE.meta]);
  const out = (expired: boolean) => ({ signedOut: true as const, cookies: had ? clearCookies() : [], expired });
  const now = Math.floor(Date.now() / 1000);
  if (!meta || !at || !rt || meta.exp <= now) return out(had);
  if (claims(at).sub !== meta.u) return out(true);
  const cookies: string[] = [];
  if ((claims(at).exp ?? 0) - now < 60) {
    const s = await refreshOnce(rt);
    if (!s || s.user?.id !== meta.u) return out(true);
    at = s.access_token;
    rt = s.refresh_token;
    cookies.push(...sessionCookies(s, meta));
  }
  let me: Me;
  try {
    me = await as(at).rpc<Me>("cp_me", {});
  } catch (e) {
    if (e instanceof PortalError && e.status === 401) return out(true);
    throw e;
  }
  if (!me?.live || me.user_id !== meta.u) return out(true);
  return { token: at, me, meta, cookies };
}

export function isSession(s: Awaited<ReturnType<typeof getSession>>): s is Session {
  return !("signedOut" in s);
}
