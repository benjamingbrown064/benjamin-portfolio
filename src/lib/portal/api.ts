// Every action in the client area and studio. Each write: same-site check (./context withApi), the signed-in person's
// own token for the database, so the database decides. The service key is only reached through ./service, for the
// few things listed there, and only after a read or write as the person has said yes.
import { after } from "next/server";
import { isBot } from "../bot";
import { LIMITS, portalEnabled } from "./config";
import { apiFail, clientOf, withApi } from "./context";
import { contentMatches, typeOf, virusScan } from "./files";
import { EMAIL_RE, evenOut, hashOf, ipOf, json, readBody, sameSite, text } from "./http";
import { codeMail, inviteMail, sendMail } from "./mail";
import { type Allowed, audit, createCode, ensureUser, fileChecked, loginAllowed, loginTry, readUploaded, removeUserIfUnneeded, signUpload } from "./service";
import { PortalError, as, enc, factors, isId, signOut, unenrol, verifyCode, verifyTotp } from "./rest";
import { type Session, clearCookies, getSession, isSession, renewSession, startSession } from "./session";
import type { DraftData } from "./studio-view";

const ok = (data: Record<string, unknown> = {}, cookies: string[] = []) => json({ ok: true, ...data }, 200, cookies);
const allowed = (row: { id: string; path: string; client_id: string; name?: string }): Allowed => ({ ...row, __checked: true }) as Allowed;
const safeNext = (v: unknown, fallback: string) => (typeof v === "string" && /^\/(client|studio)(\/[\w\-/]*)?(\?[\w=&\-]*)?$/.test(v) ? v : fallback);

/* ---------- signing in ---------- */

async function sendCode(request: Request): Promise<Response> {
  const start = Date.now();
  if (!portalEnabled()) return apiFail(503, "The client area is not open yet.");
  if (!sameSite(request)) return apiFail(403, "Request not allowed.");
  const b = await readBody(request, 2_000);
  const email = text(b?.email, 200)?.toLowerCase() ?? "";
  if (!EMAIL_RE.test(email)) return apiFail(400, "Enter the email address you use with the studio.");
  if (process.env.PORTAL_BOT_CHECK === "1" && (await isBot(request))) return apiFail(403, "That could not be sent from this browser. Please email instead.");
  const r = await loginTry(hashOf("email", email), hashOf("ip", ipOf(request)), "send");
  if (r !== "ok") {
    await evenOut(start, 900);
    return apiFail(429, "That is a lot of codes. Wait an hour and try again, or email hello@benjaminbrown.co.");
  }
  // The same reply, after about the same time, whether or not the address has access. The email itself goes after
  // the reply, so its timing cannot tell either.
  if (await loginAllowed(email)) {
    const code = await createCode(email);
    after(() => sendMail(email, codeMail(code)));
  }
  await evenOut(start, 900);
  return ok();
}

async function checkCode(request: Request): Promise<Response> {
  const start = Date.now();
  if (!portalEnabled()) return apiFail(503, "The client area is not open yet.");
  if (!sameSite(request)) return apiFail(403, "Request not allowed.");
  const b = await readBody(request, 2_000);
  const email = text(b?.email, 200)?.toLowerCase() ?? "";
  const code = typeof b?.code === "string" ? b.code.trim() : "";
  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) return apiFail(400, "Enter all six digits.");
  const eh = hashOf("email", email), ih = hashOf("ip", ipOf(request));
  const r = await loginTry(eh, ih, "verify");
  const wrong = async (msg: string) => { await evenOut(start, 700); return apiFail(400, msg); };
  if (r === "limit") return wrong("Too many tries from here. Wait an hour, or email hello@benjaminbrown.co.");
  if (r === "expired") return wrong("That code has run out or been used. Ask for a new one.");
  if (r === "locked") return wrong("Too many wrong tries. Ask for a new code.");
  const s = await verifyCode(email, code);
  if (!s) return wrong("That code is not right. Check it and try again.");
  await loginTry(eh, ih, "used");
  const me = await as(s.access_token).rpc<{ staff_user: boolean }>("cp_me", {});
  const staff = Boolean(me?.staff_user);
  after(() => audit("sign_in", s.user.id, null, null).catch(() => undefined));
  return ok({ next: staff ? `/login/two-step?next=${encodeURIComponent(safeNext(b?.next, "/studio"))}` : safeNext(b?.next, "/client") }, startSession(s, staff, b?.keep === true));
}

async function secondStep(request: Request): Promise<Response> {
  return withApi(request, "mfa", async (s) => {
    const b = await readBody(request, 2_000);
    const factor = typeof b?.factor === "string" ? b.factor : "", code = typeof b?.code === "string" ? b.code.trim() : "";
    if (!s.me.staff_user || !isId(factor)) return apiFail(404, "Not found.");
    if (!/^\d{6}$/.test(code)) return apiFail(400, "Enter all six digits.");
    const n = await verifyTotp(s.token, factor, code);
    if (!n) return apiFail(400, "That code is not right. Codes change every 30 seconds: try the one showing now.");
    after(() => audit("second_step", s.me.user_id, null, null).catch(() => undefined));
    const fs = (await factors(n.access_token)).filter((f) => f.status === "verified");
    return ok({ next: fs.length < 2 ? "/login/two-step" : safeNext(b?.next, "/studio") }, renewSession(n, s.meta));
  });
}

async function logout(request: Request): Promise<Response> {
  if (!sameSite(request)) return apiFail(403, "Request not allowed.");
  const b = await readBody(request, 1_000);
  const s = await getSession(request);
  if (isSession(s)) {
    const everywhere = b?.everywhere === true;
    await signOut(s.token, everywhere ? "global" : "local");
    after(() => audit(everywhere ? "sign_out_everywhere" : "sign_out", s.me.user_id, null, null).catch(() => undefined));
  }
  return ok({ next: "/login" }, clearCookies());
}

/* ---------- messages, needs, files (clients and Ben) ---------- */

function need<T>(v: T | null | undefined | false): T {
  if (!v) throw new PortalError(400, "invalid");
  return v;
}

const clientActions: Record<string, (s: Session, b: Record<string, unknown>, r: Request) => Promise<Response>> = {
  "thread/start": async (s, b) => {
    const client = need(isId(b.client) && b.client), topic = need(b.topic === "project" || b.topic === "billing" ? b.topic : null);
    const subject = need(text(b.subject, LIMITS.subjectChars)), body = need(text(b.body, LIMITS.messageChars));
    const db = as(s.token);
    const id = await db.rpc<string>("cp_start_thread", { p_client: client, p_topic: topic, p_subject: subject, p_body: body });
    await db.rpc("cp_mark_read", { p_thread: id });
    return ok({ id });
  },
  "thread/reply": async (s, b) => {
    const thread = need(isId(b.thread) && b.thread), body = need(text(b.body, LIMITS.messageChars));
    const db = as(s.token);
    await db.rpc("cp_reply", { p_thread: thread, p_body: body });
    await db.rpc("cp_mark_read", { p_thread: thread });
    return ok();
  },
  "thread/close": async (s, b) => { await as(s.token).rpc("cp_close_thread", { p_thread: need(isId(b.thread) && b.thread) }); return ok(); },
  "thread/reopen": async (s, b) => { await as(s.token).rpc("cp_reopen_thread", { p_thread: need(isId(b.thread) && b.thread) }); return ok(); },
  "thread/read": async (s, b) => { await as(s.token).rpc("cp_mark_read", { p_thread: need(isId(b.thread) && b.thread) }); return ok(); },
  "need/done": async (s, b) => { await as(s.token).rpc("cp_need_done", { p_need: need(isId(b.need) && b.need) }); return ok(); },
  "client/select": async (s, b, r) => {
    const c = clientOf(s, r), id = need(isId(b.client) && b.client);
    if (!c.ok || !s.me.members.some((m) => m.client_id === id && ["active", "paused", "finished"].includes(m.status))) return apiFail(404, "Not found.");
    return ok({}, [`bbp_c=${id}; Path=/; HttpOnly; SameSite=Lax${process.env.PORTAL_LOCAL_HTTP === "1" && !process.env.VERCEL ? "" : "; Secure"}; Max-Age=31536000`]);
  },
  "file/start": async (s, b) => {
    const client = need(isId(b.client) && b.client), thread = b.thread == null || b.thread === "" ? null : need(isId(b.thread) && b.thread);
    const name = need(text(b.name, 200)), bytes = Number(b.size);
    const t = typeOf(name);
    if (!t) return apiFail(400, "That kind of file cannot be sent here. Share a link to it in a message instead.");
    if (!Number.isInteger(bytes) || bytes < 1 || bytes > LIMITS.fileBytes) return apiFail(400, "That file is over 50 MB. Share a link to it in a message instead.");
    const row = await as(s.token).rpc<{ id: string; path: string }>("cp_file_start", { p_client: client, p_thread: thread, p_name: name, p_mime: t.mime, p_size: bytes });
    const url = await signUpload(allowed({ ...row, client_id: client }));
    return ok({ id: row.id, url, mime: t.mime });
  },
  "file/finish": async (s, b) => {
    const id = need(isId(b.id) && b.id);
    const row = await as(s.token).rpc<{ id: string; client_id: string; path: string; mime: string; size_bytes: number; name: string } | null>("cp_file_mine", { p_id: id });
    if (!row) return apiFail(404, "Not found.");
    const f = allowed(row);
    const got = await readUploaded(f);
    const good = Boolean(got && got.size === Number(row.size_bytes) && got.size <= LIMITS.fileBytes && typeOf(row.name)?.mime === row.mime && contentMatches(row.mime, got.head, got.tail));
    // The virus scan is a separate step that is not connected yet (./files). It does not hold a file back today.
    await virusScan(row.path);
    await fileChecked(f, good);
    return good ? ok({ state: "ready" }) : apiFail(400, "That file did not match its type, so it was not kept. Check it opens on your computer, or send a link instead.");
  },
};

/* ---------- the studio (the database refuses all of these unless the caller is staff, past the second step) ---------- */

const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const int = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };

function cleanDraft(d: unknown): DraftData {
  const o = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
  const out: DraftData = {};
  const p = o.project as Record<string, unknown> | undefined;
  if (p) out.project = { title: text(p.title, 160) ?? "", step: int(p.step, 1, 3) ?? 1, focus: text(p.focus, 160) ?? "" };
  const u = o.update as Record<string, unknown> | undefined;
  if (u) {
    const video = text(u.video_url, 500) ?? "";
    if (video && !/^https:\/\/[^\s"<>]+$/.test(video)) throw new PortalError(400, "invalid");
    out.update = { done: text(u.done, 4000) ?? "", next: text(u.next, 4000) ?? "", risk: text(u.risk, 4000) ?? "", video_url: video };
  }
  if (Array.isArray(o.milestones)) out.milestones = o.milestones.slice(0, 60).map((m: Record<string, unknown>) => ({ step: int(m?.step, 1, 3) ?? 1, title: text(m?.title, 200) ?? "", due: day(m?.due), status: ["done", "now", "next"].includes(String(m?.status)) ? String(m.status) : "next", moved_reason: text(m?.moved_reason, 500) })).filter((m) => m.title);
  if (Array.isArray(o.scores)) out.scores = o.scores.slice(0, 10).map((x: Record<string, unknown>) => ({ area: int(x?.area, 1, 10) ?? 0, today: int(x?.today, 0, 10) ?? 0, target: int(x?.target, 0, 10) ?? 0 })).filter((x) => x.area);
  return out;
}

async function liveClient(s: Session, client: string): Promise<boolean> {
  const c = await as(s.token).one<{ status: string }>("cp_clients", `select=status&id=eq.${enc(client)}`);
  if (!c) throw new PortalError(404, "not_found");
  return ["active", "paused", "finished"].includes(c.status);
}

async function invite(s: Session, member: { id: string; email: string; client_id: string }): Promise<void> {
  const db = as(s.token);
  // Ben's own token has just read or written this member row; only then is a sign-in made for it.
  const user = await ensureUser(member.email);
  const done = await db.update("cp_members", `id=eq.${enc(member.id)}&removed_at=is.null`, { user_id: user });
  if (!done.length) throw new PortalError(404, "not_found");
  await sendMail(member.email, inviteMail());
  after(() => audit("invite", s.me.user_id, member.client_id, member.id).catch(() => undefined));
}

const studioActions: Record<string, (s: Session, b: Record<string, unknown>) => Promise<Response>> = {
  "draft/save": async (s, b) => {
    const project = need(isId(b.project) && b.project), data = cleanDraft(b.data), seen = typeof b.seen === "string" && b.seen ? b.seen : null;
    const db = as(s.token), now = new Date().toISOString();
    const rows = seen
      ? await db.update<{ updated_at: string }>("cp_drafts", `project_id=eq.${enc(project)}&updated_at=eq.${enc(seen)}`, { data, updated_at: now })
      : await db.insert<{ updated_at: string }>("cp_drafts", { project_id: project, data, updated_at: now });
    if (!rows.length) throw new PortalError(409, "changed");
    return ok({ seen: rows[0].updated_at });
  },
  publish: async (s, b) => {
    const project = need(isId(b.project) && b.project), seen = typeof b.seen === "string" && b.seen ? b.seen : null;
    const r = await as(s.token).rpc<Record<string, number>>("cp_publish", { p_project: project, p_seen: seen });
    return ok({ result: r });
  },
  "need/add": async (s, b) => {
    const client = need(isId(b.client) && b.client), project = need(isId(b.project) && b.project), what = need(text(b.what, 300));
    await as(s.token).insert("cp_needs", { client_id: client, project_id: project, what, due: day(b.due) });
    return ok();
  },
  "need/remove": async (s, b) => {
    const rows = await as(s.token).remove("cp_needs", `id=eq.${enc(need(isId(b.need) && b.need))}&done_at=is.null`);
    return rows.length ? ok() : apiFail(404, "Not found.");
  },
  "client/new": async (s, b) => {
    const company = need(text(b.company, 120)), contact = need(text(b.contact, 80)), email = need(text(b.email, 200)?.toLowerCase());
    if (!EMAIL_RE.test(email)) return apiFail(400, "That email address does not look right.");
    const id = await as(s.token).rpc<string>("cp_new_client", { p_name: company, p_contact: contact, p_email: email, p_area: need(int(b.area, 1, 10)) });
    return ok({ id });
  },
  "client/status": async (s, b) => {
    const status = need(["setup", "active", "paused", "finished", "closed"].includes(String(b.status)) && String(b.status));
    const rows = await as(s.token).update("cp_clients", `id=eq.${enc(need(isId(b.client) && b.client))}`, { status });
    return rows.length ? ok() : apiFail(404, "Not found.");
  },
  "notes/save": async (s, b) => {
    const client = need(isId(b.client) && b.client), body = typeof b.body === "string" ? b.body.slice(0, 20000) : "";
    await as(s.token).upsert("cp_private_notes", { client_id: client, body, updated_at: new Date().toISOString() });
    return ok();
  },
  "people/invite": async (s, b) => {
    const client = need(isId(b.client) && b.client), name = need(text(b.name, 80)), email = need(text(b.email, 200)?.toLowerCase());
    const role = need(["owner", "member", "finance"].includes(String(b.role)) && String(b.role));
    if (!EMAIL_RE.test(email)) return apiFail(400, "That email address does not look right.");
    const live = await liveClient(s, client);
    const [m] = await as(s.token).insert<{ id: string; email: string; client_id: string }>("cp_members", { client_id: client, name, email, role });
    if (live) await invite(s, m);
    return ok({ invited: live });
  },
  "people/send": async (s, b) => {
    const m = await as(s.token).one<{ id: string; email: string; client_id: string; user_id: string | null }>("cp_members", `select=id,email,client_id,user_id&id=eq.${enc(need(isId(b.member) && b.member))}&removed_at=is.null`);
    if (!m) return apiFail(404, "Not found.");
    if (!(await liveClient(s, m.client_id))) return apiFail(400, "Set the client to Live first.");
    await invite(s, m);
    return ok();
  },
  "people/role": async (s, b) => {
    const role = need(["owner", "member", "finance"].includes(String(b.role)) && String(b.role));
    const rows = await as(s.token).update("cp_members", `id=eq.${enc(need(isId(b.member) && b.member))}&removed_at=is.null`, { role });
    return rows.length ? ok() : apiFail(404, "Not found.");
  },
  "people/remove": async (s, b) => {
    const rows = await as(s.token).update<{ id: string; user_id: string | null; client_id: string }>("cp_members", `id=eq.${enc(need(isId(b.member) && b.member))}&removed_at=is.null`, { removed_at: new Date().toISOString() });
    if (!rows.length) return apiFail(404, "Not found.");
    // Access went the moment the row changed (the database looks it up on every request). If they have no other
    // access at all, their sign-in goes too, which ends every session they have.
    if (rows[0].user_id) await removeUserIfUnneeded(rows[0].user_id);
    after(() => audit("remove", s.me.user_id, rows[0].client_id, rows[0].id).catch(() => undefined));
    return ok();
  },
  "factor/remove": async (s, b) => {
    const id = need(isId(b.factor) && b.factor);
    const fs = (await factors(s.token)).filter((f) => f.status === "verified");
    if (fs.length <= 2 || !fs.some((f) => f.id === id)) return apiFail(400, "Keep at least two authenticators. Add the new one first.");
    await unenrol(s.token, id);
    return ok();
  },
};

/** POST /api/portal/<action> */
export async function handle(request: Request, action: string): Promise<Response> {
  if (action === "login/send") return sendCode(request);
  if (action === "login/verify") return checkCode(request);
  if (action === "login/two-step") return secondStep(request);
  if (action === "logout") return logout(request);
  const c = Object.hasOwn(clientActions, action) ? clientActions[action] : undefined, st = Object.hasOwn(studioActions, action) ? studioActions[action] : undefined;
  if (!c && !st) return apiFail(404, "Not found.");
  return withApi(request, action, async (s) => {
    if (st && !s.me.staff) return apiFail(404, "Not found.");
    const b = await readBody(request);
    if (!b) return apiFail(400, "Invalid request.");
    return st ? st(s, b) : c!(s, b, request);
  });
}


