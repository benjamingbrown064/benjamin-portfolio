// Who is asking, for each portal request, and what to do when something fails. Errors are logged by kind and a short
// reference only: never a name, an address, message text or a token (the server log goes to Sentry).
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { portalEnabled } from "./config";
import { esc, notice, plainPage } from "./html";
import { json, page, redirect, sameSite } from "./http";
import { flushMail } from "./mail";
import { PortalError, as } from "./rest";
import { type Member, type Session, getSession, isSession, readCookies } from "./session";

export type ClientCtx = { member: Member; clientId: string; role: Member["role"]; company: string; status: string };
export type ClientState = { ok: true; ctx: ClientCtx } | { ok: false; state: "none" | "setup" | "closed" | "removed" };

const LIVE = ["active", "paused", "finished"];

/** The client this person is looking at: the one they chose (cookie), else their first live one. */
export function clientOf(s: Session, request: Request): ClientState {
  const live = s.me.members.filter((m) => LIVE.includes(m.status));
  if (!live.length) {
    if (s.me.members.some((m) => m.status === "setup")) return { ok: false, state: "setup" };
    if (s.me.members.some((m) => m.status === "closed")) return { ok: false, state: "closed" };
    return { ok: false, state: s.me.removed ? "removed" : "none" };
  }
  const chosen = readCookies(request)["bbp_c"];
  const m = live.find((x) => x.client_id === chosen) ?? live[0];
  return { ok: true, ctx: { member: m, clientId: m.client_id, role: m.role, company: m.client ?? "", status: m.status } };
}

export function ref(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

function logFail(where: string, e: unknown): string {
  const r = ref();
  const kind = e instanceof PortalError ? `${e.status} ${e.code}` : e instanceof Error ? e.name : "unknown";
  console.error(`portal: ${where} failed (${kind}) ref ${r}`);
  return r;
}

export function errorPage(r: string, status = 500): Response {
  return page(plainPage("Something went wrong", notice("Client area", "Something went wrong", [`It is not you. Try again in a minute. If it keeps happening, email ${esc("hello@benjaminbrown.co")} and quote ${esc(r)}.`], `<a class="bbtn pri" href="">Try again <span aria-hidden="true">→</span></a>`)), { status });
}

export function offPage(): Response {
  return page(plainPage("Client area", notice("Client area", "Not open yet", ["The client area is not open yet. If you are working with me, email hello@benjaminbrown.co."])), { status: 503 });
}

/** A page that needs someone signed in. Signed out: to the sign-in page, saying why, and back here afterwards. */
export async function withPage(request: Request, where: string, fn: (s: Session) => Promise<Response>): Promise<Response> {
  if (!portalEnabled()) return offPage();
  try {
    const s = await getSession(request);
    if (!isSession(s)) {
      const u = new URL(request.url);
      const next = encodeURIComponent(u.pathname + u.search);
      return redirect(`/login?next=${next}${s.expired ? "&out=1" : ""}`, s.cookies);
    }
    if (!s.me.staff) after(() => as(s.token).rpc("cp_touch", {}).catch(() => undefined));
    after(() => flushMail());
    const res = await fn(s);
    for (const c of s.cookies) res.headers.append("Set-Cookie", c);
    return res;
  } catch (e) {
    if (e instanceof PortalError && e.status === 401) return redirect("/login?out=1");
    if (e instanceof PortalError && e.status === 404) return page(plainPage("Not found", notice("Client area", "Not found", ["That page is not here, or you do not have access to it."], `<a class="bbtn pri" href="/client">Go to your client area <span aria-hidden="true">→</span></a>`)), { status: 404 });
    return errorPage(logFail(where, e));
  }
}

/** An API call that needs someone signed in. Every one is a write, checked for coming from this site. */
export async function withApi(request: Request, where: string, fn: (s: Session) => Promise<Response>, opts: { read?: boolean } = {}): Promise<Response> {
  if (!portalEnabled()) return json({ ok: false, error: "The client area is not open yet." }, 503);
  if (!opts.read && !sameSite(request)) return json({ ok: false, error: "Request not allowed." }, 403);
  try {
    const s = await getSession(request);
    if (!isSession(s)) return json({ ok: false, error: "signed_out", signedOut: true }, 401, s.cookies);
    after(() => flushMail());
    const res = await fn(s);
    for (const c of s.cookies) res.headers.append("Set-Cookie", c);
    return res;
  } catch (e) {
    if (e instanceof PortalError) {
      if (e.status === 401) return json({ ok: false, error: "signed_out", signedOut: true }, 401);
      if (e.status === 404) return json({ ok: false, error: "Not found." }, 404);
      if (e.status === 429) return json({ ok: false, error: "That is a lot in one go. Wait a little and try again." }, 429);
      if (e.status === 409) return json({ ok: false, error: e.code === "changed" ? "This changed in another window. Reload the page to see the latest." : "That is already there." }, 409);
      if (e.status === 400) return json({ ok: false, error: "Something in that is not right. Check it and try again." }, 400);
    }
    return json({ ok: false, error: `That did not work. Try again in a minute (ref ${logFail(where, e)}).` }, 500);
  }
}

export function apiFail(status: number, error: string): Response {
  return json({ ok: false, error }, status);
}
