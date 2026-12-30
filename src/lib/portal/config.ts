// The client area and studio (docs/client-portal.md). Settings shared by the portal's server code.
// Nothing here holds a secret: the anon key is public by design (row security decides what it can see).

export const TEST_REF = "mhncyhrwjbgxmsnkpqxf";

export function supabaseUrl(): string {
  return (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
}

export function anonKey(): string {
  return process.env.SUPABASE_ANON_KEY ?? "";
}

export function portalConfigured(): boolean {
  return Boolean(supabaseUrl() && anonKey() && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SITE_HASH_SALT);
}

/** The portal is switched on per environment. Stage 1 runs on the TEST project only: anywhere else it stays off until
 *  Ben's release (PORTAL_ENABLED=1 there, with the live project's settings). */
export function portalEnabled(): boolean {
  if (!portalConfigured()) return false;
  if (onTestProject()) return true;
  return process.env.PORTAL_ENABLED === "1";
}

export function onTestProject(): boolean {
  return supabaseUrl().includes(TEST_REF);
}

/** Local runs only: outgoing portal mail is written to this folder instead of being sent. It cannot be on where the
 *  site is hosted (Vercel sets VERCEL) or against any project but the test one. */
export function mailCaptureDir(): string | null {
  const dir = process.env.PORTAL_MAIL_CAPTURE;
  if (!dir || process.env.VERCEL || !onTestProject()) return null;
  return dir;
}

export const SITE_ORIGIN = "https://benjaminbrown.co";

/** Session lengths (docs/client-portal.md, "Signing in"). Seconds. */
export const SESSION = {
  staff: 12 * 3600,
  keep: 30 * 86400,
  // "Until the browser closes": a session cookie. A browser that restores its tabs keeps those, so the server also
  // stops them after a day.
  browser: 86400,
};

export const LIMITS = {
  messageChars: 8000,
  subjectChars: 160,
  fileBytes: 52428800,
  filesAtOnce: 5,
  bodyBytes: 64_000,
};
