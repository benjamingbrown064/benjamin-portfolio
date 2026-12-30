// Responses for the client area, studio, sign-in and the portal API: never cached, never indexed, a strict content
// policy (no inline scripts at all), and every write checked for coming from this site.
import { createHmac } from "node:crypto";
import { LIMITS, supabaseUrl } from "./config";

export function csp(): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    // Inline style attributes carry a few figures (a score's bar length). No inline or outside scripts can run.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self' blob:",
    `connect-src 'self' ${supabaseUrl() || ""}`.trim(),
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "manifest-src 'self'",
  ].join("; ");
}

export function privateHeaders(extra: Record<string, string> = {}): Headers {
  const h = new Headers({
    "Cache-Control": "no-store, private, max-age=0",
    Pragma: "no-cache",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Content-Security-Policy": csp(),
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
  return h;
}

function withCookies(h: Headers, cookies: string[] = []): Headers {
  for (const c of cookies) h.append("Set-Cookie", c);
  return h;
}

export function page(html: string, opts: { status?: number; cookies?: string[] } = {}): Response {
  return new Response(html, { status: opts.status ?? 200, headers: withCookies(privateHeaders({ "Content-Type": "text/html; charset=utf-8" }), opts.cookies) });
}

export function json(data: unknown, status = 200, cookies: string[] = []): Response {
  return new Response(JSON.stringify(data), { status, headers: withCookies(privateHeaders({ "Content-Type": "application/json; charset=utf-8" }), cookies) });
}

export function redirect(to: string, cookies: string[] = [], status = 303): Response {
  // Only ever to an address on this site.
  const safe = to.startsWith("/") && !to.startsWith("//") && !to.startsWith("/\\") ? to : "/login";
  return new Response(null, { status, headers: withCookies(privateHeaders({ Location: safe }), cookies) });
}

const ALLOWED_HOSTS = /^(?:(?:www\.)?benjaminbrown\.co|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?|benjamin-portfolio-[a-z0-9-]+\.vercel\.app)$/;

/** A write must come from a page on this site: the Origin header names this site, and when the browser says where the
 *  request came from (Sec-Fetch-Site) it must be this same site. JSON only, which a form on another site cannot send. */
export function sameSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  let host = "";
  try {
    host = origin ? new URL(origin).host : "";
  } catch {
    return false;
  }
  if (!host || !ALLOWED_HOSTS.test(host)) return false;
  const own = request.headers.get("host");
  if (own && own !== host) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  return true;
}

export async function readBody(request: Request, max = LIMITS.bodyBytes): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return null;
  const text = await request.text();
  if (text.length > max) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Connections and addresses are only ever kept as salted hashes. */
export function hashOf(kind: "ip" | "email", value: string): string {
  return createHmac("sha256", process.env.SITE_HASH_SALT ?? "").update(`portal:${kind}:${value}`).digest("hex").slice(0, 40);
}
export function ipOf(request: Request): string {
  return (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

export function text(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return t ? t.slice(0, max) : null;
}

export const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

/** Waits until at least `ms` have passed since `start`, so a reply takes about as long whatever happened. */
export async function evenOut(start: number, ms: number): Promise<void> {
  const left = ms + Math.random() * 150 - (Date.now() - start);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
}
