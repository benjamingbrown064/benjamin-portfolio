// Reads and writes AS THE SIGNED-IN PERSON: their own access token plus the public anon key, so the database's row
// security applies to every request. Also the sign-in endpoints, which take only the anon key.
import { anonKey, supabaseUrl } from "./config";

export class PortalError extends Error {
  constructor(public status: number, public code: string) {
    super(`portal request failed (${status} ${code})`);
  }
}

/** Database errors become a few plain outcomes. "Not found" covers both "does not exist" and "not yours". */
function fail(status: number, body: string): PortalError {
  let code = "";
  try {
    code = (JSON.parse(body) as { code?: string }).code ?? "";
  } catch {
    /* not JSON */
  }
  if (status === 401 || code === "PGRST301" || code === "PGRST303") return new PortalError(401, "signed_out");
  if (code === "P0002" || status === 404) return new PortalError(404, "not_found");
  if (code === "P0001") return new PortalError(429, "too_many");
  if (code === "PT409") return new PortalError(409, "changed");
  if (code === "22023" || code === "23514" || code === "22P02" || code === "22007" || code === "22008") return new PortalError(400, "invalid");
  if (code === "23505") return new PortalError(409, "duplicate");
  if (code === "42501" || status === 403) return new PortalError(404, "not_found");
  return new PortalError(status >= 400 && status < 600 ? status : 500, "failed");
}

async function req(token: string, path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<unknown> {
  const headers: Record<string, string> = { apikey: anonKey(), Authorization: `Bearer ${token}` };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.prefer) headers.Prefer = init.prefer;
  const res = await fetch(supabaseUrl() + path, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  if (!res.ok) throw fail(res.status, text);
  return text ? JSON.parse(text) : null;
}

/** The database, as one person. `q` is a PostgREST query string; values in it must be passed through enc(). */
export function as(token: string) {
  return {
    rows: <T>(table: string, q: string) => req(token, `/rest/v1/${table}?${q}`) as Promise<T[]>,
    one: async <T>(table: string, q: string) => ((await req(token, `/rest/v1/${table}?${q}&limit=1`)) as T[])[0] ?? null,
    rpc: <T>(fn: string, args: Record<string, unknown>) => req(token, `/rest/v1/rpc/${fn}`, { method: "POST", body: args }) as Promise<T>,
    insert: <T>(table: string, row: Record<string, unknown>) => req(token, `/rest/v1/${table}`, { method: "POST", body: row, prefer: "return=representation" }) as Promise<T[]>,
    upsert: <T>(table: string, row: Record<string, unknown>) => req(token, `/rest/v1/${table}`, { method: "POST", body: row, prefer: "return=representation,resolution=merge-duplicates" }) as Promise<T[]>,
    update: <T>(table: string, filter: string, patch: Record<string, unknown>) => req(token, `/rest/v1/${table}?${filter}`, { method: "PATCH", body: patch, prefer: "return=representation" }) as Promise<T[]>,
    remove: <T>(table: string, filter: string) => req(token, `/rest/v1/${table}?${filter}`, { method: "DELETE", prefer: "return=representation" }) as Promise<T[]>,
  };
}
export type Db = ReturnType<typeof as>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isId(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}
/** A value for a PostgREST filter. IDs are checked by shape before they get here. */
export function enc(v: string): string {
  return encodeURIComponent(v);
}

/* ---------- sign-in endpoints (anon key only) ---------- */

export type AuthSession = { access_token: string; refresh_token: string; expires_at?: number; expires_in: number; user: { id: string; email?: string } };

async function auth(path: string, body: unknown, token?: string): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const res = await fetch(`${supabaseUrl()}/auth/v1${path}`, {
    method: "POST",
    headers: { apikey: anonKey(), Authorization: `Bearer ${token ?? anonKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const t = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = t ? JSON.parse(t) : {};
  } catch {
    /* not JSON */
  }
  return { ok: res.ok, status: res.status, json };
}

export async function verifyCode(email: string, code: string): Promise<AuthSession | null> {
  const r = await auth("/verify", { type: "email", email, token: code });
  return r.ok && typeof r.json.access_token === "string" ? (r.json as unknown as AuthSession) : null;
}

export async function refresh(refreshToken: string): Promise<AuthSession | null> {
  const r = await auth("/token?grant_type=refresh_token", { refresh_token: refreshToken });
  return r.ok && typeof r.json.access_token === "string" ? (r.json as unknown as AuthSession) : null;
}

/** scope "local" ends this sign-in; "global" ends every sign-in this person has. */
export async function signOut(token: string, scope: "local" | "global"): Promise<void> {
  await auth(`/logout?scope=${scope}`, {}, token).catch(() => undefined);
}

export type Factor = { id: string; friendly_name?: string; factor_type: string; status: "verified" | "unverified"; created_at: string };

export async function factors(token: string): Promise<Factor[]> {
  const res = await fetch(`${supabaseUrl()}/auth/v1/user`, { headers: { apikey: anonKey(), Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new PortalError(res.status === 401 || res.status === 403 ? 401 : 502, "user");
  const j = (await res.json()) as { factors?: Factor[] };
  return (j.factors ?? []).filter((f) => f.factor_type === "totp");
}

export async function enrolTotp(token: string, name: string): Promise<{ id: string; qr: string; secret: string } | null> {
  const r = await auth("/factors", { factor_type: "totp", friendly_name: name }, token);
  const totp = r.json.totp as { qr_code?: string; secret?: string } | undefined;
  return r.ok && totp?.secret ? { id: String(r.json.id), qr: totp.qr_code ?? "", secret: totp.secret } : null;
}

export async function unenrol(token: string, factorId: string): Promise<void> {
  await fetch(`${supabaseUrl()}/auth/v1/factors/${encodeURIComponent(factorId)}`, { method: "DELETE", headers: { apikey: anonKey(), Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => undefined);
}

/** Passes the second step: a fresh session at aal2, or null when the code is wrong. */
export async function verifyTotp(token: string, factorId: string, code: string): Promise<AuthSession | null> {
  const ch = await auth(`/factors/${encodeURIComponent(factorId)}/challenge`, {}, token);
  if (!ch.ok || typeof ch.json.id !== "string") return null;
  const v = await auth(`/factors/${encodeURIComponent(factorId)}/verify`, { challenge_id: ch.json.id, code }, token);
  return v.ok && typeof v.json.access_token === "string" ? (v.json as unknown as AuthSession) : null;
}
