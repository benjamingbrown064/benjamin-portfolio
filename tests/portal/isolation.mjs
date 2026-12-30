// Tries to break the wall between clients, as real signed-in people, straight against the database's own address.
// TEST project only: it refuses to run anywhere else. Needs PORTAL_URL, PORTAL_ANON, PORTAL_SERVICE.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
const { PORTAL_URL: U, PORTAL_ANON: ANON, PORTAL_SERVICE: SVC } = process.env;
if (!U?.includes("mhncyhrwjbgxmsnkpqxf")) throw new Error("test project only");
const run = randomBytes(4).toString("hex");
async function call(path, { token = ANON, key = ANON, method = "GET", body, headers = {} } = {}) {
  const r = await fetch(U + path, { method, headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j };
}
const svc = (p, o = {}) => call(p, { token: SVC, key: SVC, ...o });
const ins = async (t, row) => { const r = await svc(`/rest/v1/${t}`, { method: "POST", body: row }); assert.equal(r.s, 201, `${t}: ${JSON.stringify(r.j)}`); return r.j[0]; };
const users = {}, C = {};
async function user(k) {
  const email = `portal-${run}-${k}@example.com`.toLowerCase(), password = randomBytes(18).toString("base64url");
  const u = await svc("/auth/v1/admin/users", { method: "POST", body: { email, password, email_confirm: true } }); assert.equal(u.s, 200, JSON.stringify(u.j));
  const t = await call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } }); assert.equal(t.s, 200, JSON.stringify(t.j));
  users[k] = { id: u.j.id, email, token: t.j.access_token };
}
function totp(secret) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of secret.replace(/=+$/, "")) bits += A.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(n).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const as = (k, p, o = {}) => call(p, { token: users[k].token, ...o });
const rows = async (k, t, q = "") => { const r = await as(k, `/rest/v1/${t}?select=*${q}`); return Array.isArray(r.j) ? r.j : []; };
const fn = (k, f, body) => as(k, `/rest/v1/rpc/${f}`, { method: "POST", body });
const CLIENT_TABLES = ["cp_projects", "cp_milestones", "cp_scores", "cp_updates", "cp_needs", "cp_threads", "cp_messages", "cp_files"];

before(async () => {
  for (const k of ["ben", "aOwner", "aMember", "aFinance", "bOwner", "stranger"]) await user(k);
  await ins("cp_staff", { user_id: users.ben.id, name: "Ben" });
  for (const x of ["a", "b"]) {
    const c = await ins("cp_clients", { name: `${x} ${run}`, status: "active" }), client_id = c.id;
    const p = await ins("cp_projects", { client_id, title: "P", published_at: new Date().toISOString() }), project_id = p.id, now = new Date().toISOString();
    C[x] = { id: client_id, project: project_id };
    await ins("cp_milestones", { client_id, project_id, step: 1, title: "M" });
    await ins("cp_scores", { client_id, project_id, area: 1, today: 4, target: 8 });
    await ins("cp_updates", { client_id, project_id, done: `secret of ${x}` });
    C[x].need = (await ins("cp_needs", { client_id, project_id, what: "N", published_at: now })).id;
    C[x].draftNeed = (await ins("cp_needs", { client_id, project_id, what: "unpublished" })).id;
    for (const topic of ["project", "billing"]) { const t = await ins("cp_threads", { client_id, topic, subject: topic }); C[x][topic] = t.id; await ins("cp_messages", { client_id, thread_id: t.id, author_name: "Ben", from_staff: true, body: `${topic} of ${x}` }); }
    const file = (o) => ins("cp_files", { client_id, name: "f.pdf", mime: "application/pdf", size_bytes: 9, path: `${client_id}/${randomUUID()}`, from_staff: true, state: "ready", published_at: now, ...o });
    C[x].file = (await file({})).id; C[x].draftFile = (await file({ published_at: null })).id; C[x].unchecked = (await file({ state: "checking" })).id; C[x].billFile = (await file({ thread_id: C[x].billing })).id;
    await ins("cp_drafts", { project_id, data: { private: true } }); await ins("cp_private_notes", { client_id, body: "private" });
  }
  for (const [k, x, role] of [["aOwner", "a", "owner"], ["aMember", "a", "member"], ["aFinance", "a", "finance"], ["bOwner", "b", "owner"]]) users[k].member = (await ins("cp_members", { client_id: C[x].id, user_id: users[k].id, email: users[k].email, name: k, role })).id;
});
after(async () => { for (const x of Object.values(C)) await svc(`/rest/v1/cp_clients?id=eq.${x.id}`, { method: "DELETE" }); for (const u of Object.values(users)) await svc(`/auth/v1/admin/users/${u.id}`, { method: "DELETE" }); });

test("nobody signed in, and a signed-in stranger, see nothing at all", async () => {
  for (const t of ["cp_clients", "cp_members", ...CLIENT_TABLES, "cp_drafts", "cp_private_notes", "cp_audit", "cp_staff", "cp_login_tries", "requests", "subscribers", "site_secrets", "chat_messages"]) {
    const r = await call(`/rest/v1/${t}?select=*`); assert.ok(r.s === 401 || r.s === 403, `${t} without signing in: ${r.s}`);
    assert.equal((await rows("stranger", t)).length, 0, `stranger: ${t}`);
  }
});
test("each client sees their own things and none of the other's", async () => {
  for (const [k, x, y] of [["aOwner", "a", "b"], ["bOwner", "b", "a"]]) for (const t of CLIENT_TABLES) {
    const all = await rows(k, t); assert.ok(all.length > 0, `${k} sees own ${t}`); assert.ok(all.every((r) => r.client_id === C[x].id), `${k}: only own ${t}`);
    assert.equal((await rows(k, t, `&client_id=eq.${C[y].id}`)).length, 0, `${k} asks for the other's ${t}`);
  }
  assert.deepEqual((await rows("aOwner", "cp_clients")).map((r) => r.id), [C.a.id]);
});
test("a client can never see drafts, private notes, unchecked files, the record or who the staff are", async () => {
  for (const t of ["cp_drafts", "cp_private_notes", "cp_audit", "cp_staff", "cp_login_tries", "requests", "subscribers", "site_secrets"]) assert.equal((await rows("aOwner", t)).length, 0, t);
  assert.deepEqual((await rows("aOwner", "cp_needs")).map((r) => r.id), [C.a.need]);
  assert.deepEqual((await rows("aOwner", "cp_files")).map((r) => r.id).sort(), [C.a.file, C.a.billFile].sort());
});
test("roles: a team member has no billing, finance has nothing but billing", async () => {
  assert.deepEqual((await rows("aMember", "cp_threads")).map((r) => r.topic), ["project"]); assert.deepEqual((await rows("aMember", "cp_messages")).map((r) => r.body), ["project of a"]);
  assert.deepEqual((await rows("aMember", "cp_files")).map((r) => r.id), [C.a.file]);
  assert.deepEqual((await rows("aFinance", "cp_threads")).map((r) => r.topic), ["billing"]); assert.deepEqual((await rows("aFinance", "cp_files")).map((r) => r.id), [C.a.billFile]);
  for (const t of ["cp_projects", "cp_milestones", "cp_scores", "cp_updates", "cp_needs"]) assert.equal((await rows("aFinance", t)).length, 0, t);
  assert.equal((await rows("aOwner", "cp_members")).length, 3); assert.equal((await rows("aMember", "cp_members")).length, 1);
});
test("clients cannot write to any table, promote themselves or join another client", async () => {
  const own = { client_id: C.a.id, project_id: C.a.project };
  for (const [t, row] of [["cp_members", { client_id: C.b.id, user_id: users.aOwner.id, email: users.aOwner.email, name: "x", role: "owner" }], ["cp_staff", { user_id: users.aOwner.id, name: "x" }], ["cp_messages", { client_id: C.a.id, thread_id: C.a.project, author_name: "Ben", from_staff: true, body: "fake" }], ["cp_updates", { ...own, done: "x" }], ["cp_needs", { ...own, what: "x" }], ["cp_files", { client_id: C.a.id, name: "x", mime: "x", size_bytes: 1, path: `${C.a.id}/x`, from_staff: true }], ["cp_audit", { action: "x" }]]) {
    const r = await as("aOwner", `/rest/v1/${t}`, { method: "POST", body: row }); assert.ok(r.s >= 400, `${t}: ${r.s}`); }
  for (const [t, id, body] of [["cp_members", users.aMember.member, { role: "owner" }], ["cp_clients", C.a.id, { status: "closed" }], ["cp_projects", C.a.project, { title: "x" }], ["cp_files", C.a.draftFile, { published_at: new Date().toISOString() }]]) {
    const r = await as("aMember", `/rest/v1/${t}?id=eq.${id}`, { method: "PATCH", body }); assert.ok(r.s >= 400 || r.j.length === 0, `${t} changed`);
    const d = await as("aMember", `/rest/v1/${t}?id=eq.${id}`, { method: "DELETE" }); assert.ok(d.s >= 400 || d.j.length === 0, `${t} deleted`); }
  assert.equal((await rows("aMember", "cp_members"))[0].role, "member");
});
test("messages: both sides can talk, only in the threads they may see, and names cannot be faked", async () => {
  const t = await fn("aMember", "cp_start_thread", { p_client: C.a.id, p_topic: "project", p_subject: "Hello", p_body: "<b>Hi</b>" }); assert.equal(t.s, 200, JSON.stringify(t.j));
  assert.equal((await fn("aOwner", "cp_reply", { p_thread: t.j, p_body: "Me too" })).s, 200);
  const m = await rows("aOwner", "cp_messages", `&thread_id=eq.${t.j}&order=created_at`); assert.deepEqual(m.map((x) => [x.author_name, x.from_staff]), [["aMember", false], ["aOwner", false]]);
  for (const [k, f, b] of [["bOwner", "cp_reply", { p_thread: t.j, p_body: "x" }], ["bOwner", "cp_close_thread", { p_thread: t.j }], ["bOwner", "cp_mark_read", { p_thread: t.j }], ["bOwner", "cp_need_done", { p_need: C.a.need }], ["aMember", "cp_reply", { p_thread: C.a.billing, p_body: "x" }], ["aFinance", "cp_reply", { p_thread: t.j, p_body: "x" }], ["aFinance", "cp_need_done", { p_need: C.a.need }], ["aOwner", "cp_need_done", { p_need: C.a.draftNeed }], ["aMember", "cp_start_thread", { p_client: C.a.id, p_topic: "billing", p_subject: "x", p_body: "x" }], ["bOwner", "cp_start_thread", { p_client: C.a.id, p_topic: "project", p_subject: "x", p_body: "x" }], ["stranger", "cp_reply", { p_thread: t.j, p_body: "x" }], ["aOwner", "cp_sender", { p_client: C.a.id, p_topic: "project" }]]) assert.ok((await fn(k, f, b)).s >= 400, `${k} ${f}`);
  assert.ok((await call("/rest/v1/rpc/cp_reply", { method: "POST", body: { p_thread: t.j, p_body: "x" } })).s >= 400, "not signed in");
  assert.equal((await fn("aOwner", "cp_need_done", { p_need: C.a.need })).s, 204); C.thread = t.j;
});
test("Ben gets nothing with the first sign-in step alone, and everything after the second", async () => {
  assert.equal((await rows("ben", "cp_clients")).length, 0, "one step: nothing"); assert.ok((await fn("ben", "cp_reply", { p_thread: C.thread, p_body: "x" })).s >= 400);
  const e = await as("ben", "/auth/v1/factors", { method: "POST", body: { factor_type: "totp", friendly_name: "t" } }); assert.equal(e.s, 200, JSON.stringify(e.j));
  const ch = await as("ben", `/auth/v1/factors/${e.j.id}/challenge`, { method: "POST", body: {} }), v = await as("ben", `/auth/v1/factors/${e.j.id}/verify`, { method: "POST", body: { challenge_id: ch.j.id, code: totp(e.j.totp.secret) } }); assert.equal(v.s, 200, JSON.stringify(v.j)); users.ben.token = v.j.access_token;
  const ids = (await rows("ben", "cp_clients")).map((r) => r.id); assert.ok(ids.includes(C.a.id) && ids.includes(C.b.id));
  assert.equal((await fn("ben", "cp_reply", { p_thread: C.thread, p_body: "From Ben" })).s, 200);
  const last = (await rows("aMember", "cp_messages", `&thread_id=eq.${C.thread}&order=created_at.desc&limit=1`))[0]; assert.deepEqual([last.author_name, last.from_staff, last.body], ["Ben", true, "From Ben"]);
  assert.equal((await rows("aOwner", "cp_threads", `&id=eq.${C.thread}`))[0].status, "waiting_client");
  const bad = await as("ben", "/rest/v1/cp_needs", { method: "POST", body: { client_id: C.a.id, project_id: C.b.project, what: "crossed" } }); assert.ok(bad.s >= 400, "a row cannot point at two clients");
});
test("stored files cannot be reached around the server", async () => {
  const p = `${C.a.id}/${randomUUID()}`; const up = await fetch(`${U}/storage/v1/object/client-files/${p}`, { method: "POST", headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/pdf" }, body: "%PDF-1.4" }); assert.equal(up.status, 200, await up.text());
  for (const k of ["aOwner", "bOwner", "stranger"]) { for (const q of [`object/client-files/${p}`, `object/authenticated/client-files/${p}`, `object/public/client-files/${p}`]) assert.ok((await as(k, `/storage/v1/${q}`)).s >= 400, `${k} ${q}`);
    assert.ok((await as(k, `/storage/v1/object/sign/client-files/${p}`, { method: "POST", body: { expiresIn: 60 } })).s >= 400, `${k} signs`); const l = await as(k, "/storage/v1/object/list/client-files", { method: "POST", body: { prefix: C.a.id } }); assert.ok(l.s >= 400 || l.j.length === 0, `${k} lists`);
    assert.ok((await as(k, `/storage/v1/object/client-files/${C.a.id}/evil`, { method: "POST", body: {} })).s >= 400, `${k} uploads`); }
  await svc("/storage/v1/object/client-files", { method: "DELETE", body: { prefixes: [p] } });
});
test("taking access away works at once, while they are still signed in; the record cannot be changed", async () => {
  assert.ok((await rows("aMember", "cp_threads")).length > 0); const r = await as("ben", `/rest/v1/cp_members?id=eq.${users.aMember.member}`, { method: "PATCH", body: { removed_at: new Date().toISOString() } }); assert.equal(r.s, 200, JSON.stringify(r.j));
  for (const t of ["cp_clients", "cp_members", ...CLIENT_TABLES]) assert.equal((await rows("aMember", t)).length, 0, t); assert.ok((await fn("aMember", "cp_reply", { p_thread: C.thread, p_body: "x" })).s >= 400);
  const a = await svc(`/rest/v1/cp_audit?client_id=eq.${C.a.id}&item=eq.cp_members&action=eq.update`); assert.equal(a.j.at(-1).actor, users.ben.id, "who did it"); assert.ok((await svc(`/rest/v1/cp_audit?id=eq.${a.j[0].id}`, { method: "DELETE" })).s >= 400); assert.ok((await svc(`/rest/v1/cp_audit?id=eq.${a.j[0].id}`, { method: "PATCH", body: { action: "x" } })).s >= 400);
  assert.ok(!JSON.stringify((await svc(`/rest/v1/cp_audit?client_id=eq.${C.a.id}`)).j).includes("From Ben"), "no message text in the record");
});
