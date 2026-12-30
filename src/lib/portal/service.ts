// THE ONLY PORTAL FILE THAT USES THE ALL-POWERFUL SERVER KEY (docs/client-portal.md, "Security").
// Everything else in the portal reads and writes as the signed-in person (./rest.ts), so the database's row security
// decides what they can see. This file does only what a signed-in person cannot do for themselves:
//   sign-in codes and the limits on them, creating and removing people's sign-ins, the file check and one-minute file
//   links (only after a read as the signed-in person has said yes), the record of downloads and sign-ins, and taking
//   the emails that are due. tests/portal/service-boundary.test.mjs fails if any other portal file uses the key or the
//   site's general database helpers, or if this file exports anything not on its list.
import { supabaseUrl } from "./config";

const BUCKET = "client-files";

function key(): string {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k) throw new ServiceError(503, "not configured");
  return k;
}

export class ServiceError extends Error {
  constructor(public status: number, public code: string) {
    super(`portal service request failed (${status})`);
  }
}

async function call(path: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
  const k = key();
  const headers: Record<string, string> = { apikey: k, Authorization: `Bearer ${k}`, ...(init.headers as Record<string, string>) };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(supabaseUrl() + path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  return res;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await call(`/rest/v1/rpc/${fn}`, { method: "POST", json: args });
  if (!res.ok) throw new ServiceError(res.status, fn);
  const t = await res.text();
  return (t ? JSON.parse(t) : null) as T;
}

/* ---------- signing in ---------- */

/** True for live staff, or a live member of a client that is not in setup or closed. */
export async function loginAllowed(email: string): Promise<boolean> {
  return (await rpc<boolean>("cp_login_allowed", { p_email: email })) === true;
}

/** The race-safe limits on codes and tries (0018, cp_login_try). Hashes only: no address is stored. */
export async function loginTry(emailHash: string, ipHash: string, kind: "send" | "verify" | "used"): Promise<"ok" | "limit" | "expired" | "locked"> {
  return rpc("cp_login_try", { p_email_hash: emailHash, p_ip_hash: ipHash, p_kind: kind });
}

/** A fresh six-digit code for an address that has access. Supabase keeps only its hash and lets it work once, for
 *  10 minutes (the test project's auth settings); a new code replaces the last. */
export async function createCode(email: string): Promise<string> {
  const res = await call("/auth/v1/admin/generate_link", { method: "POST", json: { type: "magiclink", email } });
  if (!res.ok) throw new ServiceError(res.status, "generate_link");
  const j = (await res.json()) as { properties?: { email_otp?: string }; email_otp?: string };
  const code = j.properties?.email_otp ?? j.email_otp ?? "";
  if (!/^\d{6}$/.test(code)) throw new ServiceError(502, "code shape");
  return code;
}

/* ---------- people ---------- */

/** The sign-in for an address, made if there is none. Called only after Ben's own token has added the member row. */
export async function ensureUser(email: string): Promise<string> {
  const found = await rpc<string | null>("cp_user_by_email", { p_email: email });
  if (found) return found;
  const res = await call("/auth/v1/admin/users", { method: "POST", json: { email, email_confirm: true } });
  if (res.ok) return ((await res.json()) as { id: string }).id;
  // two invitations at once: the other one made it
  const again = await rpc<string | null>("cp_user_by_email", { p_email: email });
  if (again) return again;
  throw new ServiceError(res.status, "create user");
}

/** After Ben removes someone: if they have no other access, their sign-in goes too, which signs them out everywhere
 *  at once. Staff are never removed here. */
export async function removeUserIfUnneeded(userId: string): Promise<boolean> {
  if (await rpc<boolean>("cp_user_needed", { p_user: userId })) return false;
  const res = await call(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new ServiceError(res.status, "delete user");
  return true;
}

/* ---------- files ---------- */

/** A row the signed-in person's own token has just read or created. Only these can be turned into a link. */
export type Allowed = { readonly id: string; readonly path: string; readonly client_id: string; readonly name?: string; readonly __checked: true };

/** A one-time address the browser sends the file to, straight into private storage. */
export async function signUpload(f: Allowed): Promise<string> {
  const res = await call(`/storage/v1/object/upload/sign/${BUCKET}/${f.path}`, { method: "POST", json: {} });
  if (!res.ok) throw new ServiceError(res.status, "sign upload");
  const j = (await res.json()) as { url: string };
  return `${supabaseUrl()}/storage/v1${j.url}`;
}

/** What arrived: its real size, and the first and last 64 KB to check its contents against its type. */
export async function readUploaded(f: Allowed): Promise<{ size: number; head: Uint8Array; tail: Uint8Array } | null> {
  const part = async (range: string) => {
    const res = await call(`/storage/v1/object/${BUCKET}/${f.path}`, { headers: { Range: range } });
    if (res.status === 400 || res.status === 404) return null;
    if (!res.ok) throw new ServiceError(res.status, "read upload");
    const total = Number((res.headers.get("content-range") ?? "").split("/")[1] ?? res.headers.get("content-length") ?? 0);
    return { total, bytes: new Uint8Array(await res.arrayBuffer()) };
  };
  const head = await part("bytes=0-65535");
  if (!head) return null;
  const size = head.total || head.bytes.length;
  const tail = size > 65536 ? (await part(`bytes=${Math.max(0, size - 65536)}-${size - 1}`))?.bytes ?? new Uint8Array() : head.bytes;
  return { size, head: head.bytes, tail };
}

export async function fileChecked(f: Allowed, ok: boolean): Promise<void> {
  await rpc("cp_file_checked", { p_id: f.id, p_ok: ok });
  if (!ok) await call(`/storage/v1/object/${BUCKET}`, { method: "DELETE", json: { prefixes: [f.path] } }).catch(() => undefined);
}

/** A link that works for one minute and always downloads (never opens as a page). */
export async function signDownload(f: Allowed & { name: string }): Promise<string> {
  const res = await call(`/storage/v1/object/sign/${BUCKET}/${f.path}`, { method: "POST", json: { expiresIn: 60 } });
  if (!res.ok) throw new ServiceError(res.status, "sign download");
  const j = (await res.json()) as { signedURL?: string; signedUrl?: string };
  const u = new URL(`${supabaseUrl()}/storage/v1${j.signedURL ?? j.signedUrl}`);
  u.searchParams.set("download", f.name);
  return u.toString();
}

/* ---------- the record ---------- */

/** Downloads and sign-ins are written to the record that cannot be changed. IDs only, never names or text. */
export async function audit(action: "download" | "sign_in" | "sign_out" | "sign_out_everywhere" | "second_step" | "invite" | "remove", actor: string | null, clientId: string | null, itemId: string | null): Promise<void> {
  const res = await call("/rest/v1/cp_audit", { method: "POST", json: { actor, client_id: clientId, action, item: action === "download" ? "cp_files" : "auth", item_id: itemId }, headers: { Prefer: "return=minimal" } });
  if (!res.ok) throw new ServiceError(res.status, "audit");
}

/* ---------- emails ---------- */

export type DueMail = { id: number; kind: "message" | "file" | "done" | "update" | "need"; client_id: string | null; email: string; staff: boolean };

/** Sign-in tries older than two days and sent-email rows older than 30 go. Client data is never touched here. */
export async function tidy(): Promise<Record<string, number>> {
  return rpc("cp_cleanup", {});
}

/** The emails that are due, each handed out once. */
export async function takeDueMail(): Promise<DueMail[]> {
  return (await rpc<DueMail[]>("cp_mail_take", {})) ?? [];
}
