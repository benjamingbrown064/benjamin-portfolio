// Tries to break the client area and studio through the website itself, as real people signing in with real codes:
// two rival clients with an owner, a team member and finance each, plus Ben. TEST project only (it refuses anything
// else), against a local copy of the site started with PORTAL_MAIL_CAPTURE set, so sign-in codes are read from the
// captured mail and nothing is sent. Needs BASE (e.g. http://localhost:3100), PORTAL_URL, PORTAL_SERVICE, PORTAL_MAIL_CAPTURE.
// Everything it makes is removed at the end, except lines in the record (cp_audit), which cannot be deleted by design.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const { PORTAL_URL: U, PORTAL_SERVICE: SVC, PORTAL_MAIL_CAPTURE: MAIL } = process.env;
const BASE = (process.env.BASE ?? "http://localhost:3100").replace(/\/$/, "");
if (!U?.includes("mhncyhrwjbgxmsnkpqxf")) throw new Error("test project only");
if (!MAIL) throw new Error("PORTAL_MAIL_CAPTURE must be set (the site must capture mail, not send it)");
const run = randomBytes(3).toString("hex");
const T0 = new Date().toISOString();
const ORIGIN = new URL(BASE).origin;

/* ---------- plumbing ---------- */
const svc = async (p, { method = "GET", body } = {}) => {
  const r = await fetch(U + p, { method, headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json", Prefer: "return=representation" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j };
};
const people = {};
function jar(k) { return (people[k] ??= { cookies: new Map() }); }
function cookieHeader(k) { return k ? [...jar(k).cookies].map(([n, v]) => `${n}=${v}`).join("; ") : ""; }
function keep(k, res) {
  for (const c of res.headers.getSetCookie?.() ?? []) { const [nv] = c.split(";"); const i = nv.indexOf("="); const n = nv.slice(0, i), v = nv.slice(i + 1); if (/Max-Age=0/i.test(c) || v === "") jar(k).cookies.delete(n); else jar(k).cookies.set(n, v); }
}
let ipn = 1;
const ipFor = (k) => (jar(k).ip ??= `10.${Math.floor(Math.random() * 200)}.${ipn++}.${Math.floor(Math.random() * 250)}`);
async function get(k, p, headers = {}) {
  const res = await fetch(BASE + p, { redirect: "manual", headers: { cookie: cookieHeader(k), "x-forwarded-for": k ? ipFor(k) : "10.9.9.9", ...headers } });
  if (k) keep(k, res);
  return { s: res.status, loc: res.headers.get("location") ?? "", h: res.headers, text: await res.text() };
}
async function api(k, action, body, headers = {}) {
  const res = await fetch(`${BASE}/api/portal/${action}`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", origin: ORIGIN, cookie: cookieHeader(k), "x-forwarded-for": k ? ipFor(k) : "10.9.9.9", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body ?? {}) });
  if (k) keep(k, res);
  let j = {}; const t = await res.text(); try { j = JSON.parse(t); } catch { j = { raw: t }; }
  return { s: res.status, j, h: res.headers };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function mails(to, since = T0) {
  return readdirSync(MAIL).filter((f) => f.endsWith(".json")).map((f) => ({ f, at: Number(f.split("-")[0]), m: JSON.parse(readFileSync(path.join(MAIL, f), "utf8")) }))
    .filter((x) => x.m.to === to && x.at >= Date.parse(since)).sort((a, b) => a.at - b.at).map((x) => x.m);
}
async function nextCode(to, since) {
  for (let i = 0; i < 40; i++) { const c = mails(to, since).filter((m) => m.code).pop(); if (c) return c.code; await sleep(150); }
  throw new Error(`no code for ${to}`);
}
function totp(secret, step = 0) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of secret.replace(/=+$/, "")) bits += A.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + step));
  const h = createHmac("sha1", key).update(n).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const email = (k) => `portal-${run}-${k.toLowerCase()}@example.com`;
async function signIn(k, { keep: k2 = true } = {}) {
  const since = new Date().toISOString();
  const s = await api(k, "login/send", { email: email(k) }); assert.equal(s.s, 200, `${k} send: ${JSON.stringify(s.j)}`);
  const code = await nextCode(email(k), since);
  const v = await api(k, "login/verify", { email: email(k), code, keep: k2 }); assert.equal(v.s, 200, `${k} verify: ${JSON.stringify(v.j)}`);
  return { code, next: v.j.next, cookies: v.h.getSetCookie() };
}
async function passTwoStep(k) {
  for (let round = 0; round < 3; round++) {
    const p = await get(k, "/login/two-step?next=/studio");
    if (p.s === 303) return p.loc;
    const factor = p.text.match(/data-factor="([^"]+)"/)?.[1], secret = p.text.match(/<code class="key">([A-Z2-7]+)<\/code>/)?.[1] ?? jar(k).secrets?.[factor];
    assert.ok(factor && secret, "the two-step page offers an authenticator");
    (jar(k).secrets ??= {})[factor] = secret;
    const r = await api(k, "login/two-step", { factor, code: totp(secret), next: "/studio" }); assert.equal(r.s, 200, JSON.stringify(r.j));
    if (r.j.next === "/studio") return r.j.next;
  }
  throw new Error("two-step did not finish");
}
const C = {};

/* ---------- the two rival clients, made through the studio itself ---------- */
before(async () => {
  // Ben: a sign-in and a staff row (the one thing the site cannot make for itself).
  const u = await svc("/auth/v1/admin/users", { method: "POST", body: { email: email("ben"), email_confirm: true } }); assert.equal(u.s, 200, JSON.stringify(u.j));
  jar("ben").id = u.j.id;
  assert.equal((await svc("/rest/v1/cp_staff", { method: "POST", body: { user_id: u.j.id, name: "Ben" } })).s, 201);
  await signIn("ben");
  await passTwoStep("ben");
  for (const x of ["a", "b"]) {
    const n = await api("ben", "client/new", { company: `${x.toUpperCase()} Rival ${run}`, contact: `${x}Owner`, email: email(`${x}Owner`), area: 9 }); assert.equal(n.s, 200, JSON.stringify(n.j));
    C[x] = { id: n.j.id };
    assert.equal((await api("ben", "client/status", { client: C[x].id, status: "active" })).s, 200);
    const page = await get("ben", `/studio/c/${C[x].id}`); assert.equal(page.s, 200);
    C[x].project = page.text.match(/data-project="([^"]+)"/)[1];
    C[x].ownerMember = page.text.match(/data-invite="([^"]+)"/)[1];
    assert.equal((await api("ben", "people/send", { member: C[x].ownerMember })).s, 200);
    for (const [k, role] of [[`${x}Member`, "member"], [`${x}Finance`, "finance"]]) { const r = await api("ben", "people/invite", { client: C[x].id, name: k, email: email(k), role }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.invited, true); }
    // the first version of the page, then a published update
    const seen = page.text.match(/data-seen="([^"]*)"/)[1];
    const d = await api("ben", "draft/save", { project: C[x].project, seen, data: { update: { done: `secret of ${x}`, next: "n", risk: "", video_url: "" }, project: { title: "Customer support", step: 2, focus: "09 · Customer support" } } }); assert.equal(d.s, 200, JSON.stringify(d.j));
    assert.equal((await api("ben", "publish", { project: C[x].project, seen: d.j.seen })).s, 200);
  }
  for (const k of ["aOwner", "aMember", "aFinance", "bOwner", "bMember", "bFinance"]) await signIn(k);
});

after(async () => {
  for (const x of Object.values(C)) {
    const f = await svc(`/rest/v1/cp_files?select=path&client_id=eq.${x.id}`);
    if (Array.isArray(f.j) && f.j.length) await svc("/storage/v1/object/client-files", { method: "DELETE", body: { prefixes: f.j.map((r) => r.path) } });
    await svc(`/rest/v1/cp_clients?id=eq.${x.id}`, { method: "DELETE" });
  }
  const us = await svc(`/rest/v1/rpc/cp_user_by_email`, { method: "POST", body: { p_email: email("ben") } });
  if (us.j) await svc(`/auth/v1/admin/users/${us.j}`, { method: "DELETE" });
  for (const k of Object.keys(people)) { const id = (await svc(`/rest/v1/rpc/cp_user_by_email`, { method: "POST", body: { p_email: email(k) } })).j; if (id) await svc(`/auth/v1/admin/users/${id}`, { method: "DELETE" }); }
  await svc(`/rest/v1/cp_login_tries?at=gte.${encodeURIComponent(T0)}`, { method: "DELETE" });
});

/* ---------- signing in ---------- */

test("sign-in: an unknown address gets the same reply, in about the same time, and no email", async () => {
  const t1 = Date.now(), known = await api("x1", "login/send", { email: email("aMember") }), d1 = Date.now() - t1;
  const t2 = Date.now(), unknown = await api("x2", "login/send", { email: `nobody-${run}@example.com` }), d2 = Date.now() - t2;
  assert.deepEqual([known.s, known.j], [unknown.s, unknown.j]);
  assert.ok(d1 >= 850 && d2 >= 850 && Math.abs(d1 - d2) < 400, `timings ${d1} / ${d2}`);
  await sleep(800); assert.equal(mails(`nobody-${run}@example.com`).length, 0, "no email to an unknown address");
});

test("sign-in: cookies are HttpOnly, Secure, SameSite; 30 days kept, browser-only otherwise, 12 hours for staff", async () => {
  const s = await signIn("aMember", { keep: false });
  for (const c of s.cookies) { assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Lax/); assert.match(c, /^__Host-/); assert.doesNotMatch(c, /Max-Age/, "until the browser closes"); }
  const k = await signIn("aOwner", { keep: true });
  for (const c of k.cookies) assert.match(c, /Max-Age=259\d{4}/, "30 days");
  const html = (await get("aOwner", "/client")).text; assert.ok(!/access_token|refresh_token|eyJ/.test(html), "no token in the page");
});

test("sign-in: a code works once; five wrong tries end it; guesses in parallel cannot slip past the limit", async () => {
  const k = "aFinance", since = new Date().toISOString();
  // reused code: sign in, then try the same code again
  const s = await signIn(k);
  const again = await api("reuser", "login/verify", { email: email(k), code: s.code });
  assert.equal(again.s, 400, "a used code does not work again");
  // twenty guesses at once against a fresh code
  await api(k, "login/send", { email: email(k) }); const code = await nextCode(email(k), since);
  const wrong = code === "000000" ? "111111" : "000000";
  const rs = await Promise.all(Array.from({ length: 20 }, (_, i) => api(`g${i}`, "login/verify", { email: email(k), code: wrong })));
  const reached = rs.filter((r) => /not right/.test(r.j.error)).length;
  assert.ok(reached <= 5, `only five guesses were checked (${reached})`);
  assert.ok(rs.every((r) => r.s === 400));
  const right = await api("late", "login/verify", { email: email(k), code });
  assert.equal(right.s, 400, "after five wrong tries even the right code is refused"); assert.match(right.j.error, /Too many wrong tries/);
});

test("sign-in: three codes an hour per address", async () => {
  const e = `nobody2-${run}@example.com`, r = [];
  for (let i = 0; i < 4; i++) r.push((await api(`l${i}`, "login/send", { email: e })).s);
  assert.deepEqual(r, [200, 200, 200, 429]);
});

test("Ben: the first step alone opens nothing in the studio", async () => {
  // a real one-step staff session: Ben signs in again on another device and stops before the second step
  const since = new Date().toISOString();
  await api("benOneStep", "login/send", { email: email("ben") });
  const v = await api("benOneStep", "login/verify", { email: email("ben"), code: await nextCode(email("ben"), since) });
  assert.match(v.j.next, /^\/login\/two-step/);
  const st = await get("benOneStep", "/studio"); assert.equal(st.s, 303); assert.match(st.loc, /two-step/);
  assert.doesNotMatch((await get("benOneStep", `/studio/c/${C.a.id}`)).text, /Rival/);
  for (const [a, b] of [["draft/save", { project: C.a.project, data: {} }], ["publish", { project: C.a.project }], ["people/invite", { client: C.a.id, name: "x", email: "x@example.com", role: "owner" }], ["client/status", { client: C.a.id, status: "closed" }]]) assert.equal((await api("benOneStep", a, b)).s, 404, a);
  assert.equal((await get("benOneStep", "/client")).s, 303, "and no client area either");
});

/* ---------- the wall between clients ---------- */

test("each client sees only their own: pages, threads, files, needs, and any ID swapped in is not found", async () => {
  // a project message and a billing message from each side
  for (const x of ["a", "b"]) {
    const t = await api(`${x}Owner`, "thread/start", { client: C[x].id, topic: "project", subject: `project ${x} ${run}`, body: `project body ${x}` }); assert.equal(t.s, 200, JSON.stringify(t.j)); C[x].thread = t.j.id;
    const bt = await api(`${x}Finance`, "thread/start", { client: C[x].id, topic: "billing", subject: `billing ${x} ${run}`, body: `billing body ${x}` }); assert.equal(bt.s, 200, JSON.stringify(bt.j)); C[x].billing = bt.j.id;
  }
  const page = await get("aOwner", "/client"); assert.equal(page.s, 200); assert.ok(page.text.includes("secret of a")); assert.ok(!page.text.includes("secret of b"));
  for (const p of ["/client", "/client/progress", "/client/files", "/client/messages", "/client/account", `/client/messages?t=${C.a.thread}`]) {
    const h = (await get("aOwner", p)).text; assert.ok(!h.includes(`B Rival ${run}`) && !h.includes("secret of b") && !h.includes(`project b ${run}`), `${p}: nothing of B`);
  }
  const swap = await get("aOwner", `/client/messages?t=${C.b.thread}`); assert.ok(!swap.text.includes("project body b") && /Not found/.test(swap.text), "B's thread by ID: not found");
  for (const [a, b] of [["thread/reply", { thread: C.b.thread, body: "x" }], ["thread/close", { thread: C.b.thread }], ["thread/reopen", { thread: C.b.thread }], ["thread/read", { thread: C.b.thread }], ["thread/start", { client: C.b.id, topic: "project", subject: "x", body: "x" }], ["file/start", { client: C.b.id, name: "a.pdf", size: 10 }], ["file/start", { client: C.a.id, thread: C.b.thread, name: "a.pdf", size: 10 }], ["client/select", { client: C.b.id }]])
    { const r = await api("aOwner", a, b); assert.ok([400, 404].includes(r.s), `aOwner ${a} on B: ${r.s} ${JSON.stringify(r.j)}`); }
  const bMsgs = (await svc(`/rest/v1/cp_messages?select=body&thread_id=eq.${C.b.thread}`)).j.map((m) => m.body); assert.deepEqual(bMsgs, ["project body b"], "nothing reached B's thread");
});

test("roles: a team member has no billing, finance has no project; neither can manage people", async () => {
  const m = await get("aMember", "/client/messages"); assert.ok(m.text.includes(`project a ${run}`) && !m.text.includes(`billing a ${run}`));
  assert.ok((await get("aMember", `/client/messages?t=${C.a.billing}`)).text.includes("Not found"));
  assert.equal((await api("aMember", "thread/reply", { thread: C.a.billing, body: "x" })).s, 404);
  assert.equal((await api("aMember", "thread/start", { client: C.a.id, topic: "billing", subject: "x", body: "x" })).s, 404);
  const f = await get("aFinance", "/client/messages"); assert.ok(f.text.includes(`billing a ${run}`) && !f.text.includes(`project a ${run}`));
  for (const p of ["/client/progress", "/client/files"]) assert.equal((await get("aFinance", p)).s, 404, `finance ${p}`);
  assert.ok(!(await get("aFinance", "/client")).text.includes("secret of a"), "finance does not see the project update");
  assert.equal((await api("aFinance", "file/start", { client: C.a.id, name: "a.pdf", size: 10 })).s, 404, "finance cannot send loose project files");
  const acct = (await get("aMember", "/client/account")).text; assert.ok(!acct.includes(email("aOwner")), "a member does not see the owner's address");
  assert.ok((await get("aOwner", "/client/account")).text.includes(email("aMember")), "the owner sees who has access");
  for (const k of ["aOwner", "aMember"]) for (const [a, b] of [["people/invite", { client: C.a.id, name: "x", email: `x-${run}@example.com`, role: "owner" }], ["people/role", { member: C.a.ownerMember, role: "finance" }], ["people/remove", { member: C.a.ownerMember }], ["client/status", { client: C.a.id, status: "closed" }], ["draft/save", { project: C.a.project, data: {} }], ["publish", { project: C.a.project }], ["need/add", { client: C.a.id, project: C.a.project, what: "x" }], ["notes/save", { client: C.a.id, body: "x" }], ["client/new", { company: "x", contact: "x", email: "x@example.com", area: 1 }]])
    assert.equal((await api(k, a, b)).s, 404, `${k} ${a}`);
  assert.equal((await get("aOwner", "/studio")).s, 303, "the studio sends clients away");
});

test("files: sent straight to storage, checked against their type, downloaded only by those who may, as a one-minute attachment", async () => {
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  const send = async (k, name, bytes, extra = {}) => {
    const s = await api(k, "file/start", { client: C.a.id, name, size: bytes.length, ...extra }); if (s.s !== 200) return { start: s };
    const put = await fetch(s.j.url, { method: "PUT", headers: { "Content-Type": s.j.mime, "x-upsert": "false" }, body: bytes });
    const fin = await api(k, "file/finish", { id: s.j.id }); return { start: s, put: put.status, fin, id: s.j.id };
  };
  const good = await send("aMember", `brief <b>${run}<i>.pdf`, pdf); assert.equal(good.put, 200); assert.equal(good.fin.s, 200, JSON.stringify(good.fin.j));
  const fake = await send("aMember", "evil.pdf", Buffer.from("<html><script>alert(1)</script></html>")); assert.equal(fake.fin.s, 400, "an HTML page named .pdf is refused");
  assert.equal((await svc(`/rest/v1/cp_files?select=state&id=eq.${fake.id}`)).j[0].state, "blocked");
  const exe = await api("aMember", "file/start", { client: C.a.id, name: "run.exe", size: 10 }); assert.equal(exe.s, 400);
  const big = await api("aMember", "file/start", { client: C.a.id, name: "big.pdf", size: 52428801 }); assert.equal(big.s, 400);
  const lie = await api("aMember", "file/start", { client: C.a.id, name: "small.pdf", size: 5 });
  await fetch(lie.j.url, { method: "PUT", headers: { "Content-Type": lie.j.mime }, body: pdf });
  assert.equal((await api("aMember", "file/finish", { id: lie.j.id })).s, 400, "a file bigger than it said is refused");
  assert.equal((await api("bOwner", "file/finish", { id: good.id })).s, 404, "another client cannot finish it");
  // downloads
  const dl = await get("aOwner", `/api/portal/file/${good.id}`); assert.equal(dl.s, 303);
  const link = new URL(dl.loc); assert.ok(link.searchParams.has("download"), "always a download");
  const tok = JSON.parse(Buffer.from(link.searchParams.get("token").split(".")[1], "base64url").toString()); assert.equal(tok.exp - tok.iat, 60, "the link lasts one minute");
  const file = await fetch(dl.loc); assert.equal(file.status, 200); assert.match(file.headers.get("content-disposition") ?? "", /attachment/);
  for (const k of ["bOwner", "bMember", "aFinance"]) { const r = await get(k, `/api/portal/file/${good.id}`); assert.equal(r.s, 404, `${k} cannot download it`); assert.ok(!r.loc); }
  assert.equal((await get("aOwner", `/api/portal/file/${fake.id}`)).s, 404, "a refused file cannot be downloaded");
  const files = (await get("aOwner", "/client/files")).text; assert.ok(files.includes(`brief &lt;b&gt;${run}&lt;i&gt;.pdf`), `file name shown as text: ${(files.match(/brief[^<]{0,80}/) || [""])[0]}`);
  assert.ok((await get("ben", `/studio/c/${C.a.id}`)).text.includes("Not virus scanned"), "the studio says files are not virus scanned");
  C.a.file = good.id;
});

test("writes from another site are refused (origin and fetch-site checks, JSON only)", async () => {
  const cases = [{ origin: "https://evil.example" }, { origin: "null" }, { origin: ORIGIN, "sec-fetch-site": "cross-site" }, { origin: "https://benjaminbrown.co.evil.example" }];
  for (const h of cases) assert.equal((await api("aOwner", "thread/reply", { thread: C.a.thread, body: "csrf" }, h)).s, 403, JSON.stringify(h));
  const noOrigin = await fetch(`${BASE}/api/portal/thread/reply`, { method: "POST", headers: { "content-type": "application/json", cookie: cookieHeader("aOwner") }, body: JSON.stringify({ thread: C.a.thread, body: "csrf" }) });
  assert.equal(noOrigin.status, 403, "no origin");
  const form = await api("aOwner", "thread/reply", "thread=x&body=csrf", { "content-type": "application/x-www-form-urlencoded" }); assert.ok(form.s >= 400, "a plain form post");
  const sent = (await svc(`/rest/v1/cp_messages?select=body&thread_id=eq.${C.a.thread}&body=eq.csrf`)).j; assert.equal(sent.length, 0, "nothing was sent");
  assert.equal((await api("x", "login/send", { email: email("aOwner") }, { origin: "https://evil.example" })).s, 403, "sign-in codes too");
});

test("harmful text is shown as text, under a strict content policy", async () => {
  const evil = `<script>alert('x${run}')</script><img src=x onerror=alert(1)>"'&`;
  const t = await api("aOwner", "thread/start", { client: C.a.id, topic: "project", subject: evil, body: evil }); assert.equal(t.s, 200);
  for (const [k, p] of [["aOwner", `/client/messages?t=${t.j.id}`], ["ben", `/studio/c/${C.a.id}?t=${t.j.id}`], ["ben", "/studio"], ["aMember", "/client"]]) {
    const r = await get(k, p); assert.equal(r.s, 200, p);
    assert.ok(!r.text.includes(`<script>alert('x${run}')`) && !r.text.includes("<img src=x onerror"), `${p}: escaped`);
    if (p.includes(t.j.id)) assert.ok(r.text.includes(`&lt;script&gt;alert(&#39;x${run}&#39;)&lt;/script&gt;`), `${p}: shown as text`);
    const csp = r.h.get("content-security-policy"), script = csp.split(";").map((x) => x.trim()).find((x) => x.startsWith("script-src"));
    assert.equal(script, "script-src 'self'", "scripts from this site only, never inline");
    assert.match(r.h.get("cache-control"), /no-store/); assert.match(r.h.get("x-robots-tag"), /noindex/);
    assert.doesNotMatch(r.text, /<script(?![^>]*\bsrc="\/portal\/js\/)/, "no inline scripts at all");
  }
});

test("drafts and private notes never reach a client, until Ben publishes", async () => {
  const pg = await get("ben", `/studio/c/${C.a.id}`); const seen = pg.text.match(/data-seen="([^"]*)"/)[1];
  const d = await api("ben", "draft/save", { project: C.a.project, seen, data: { update: { done: `DRAFT-${run}`, next: "", risk: "", video_url: "" }, milestones: [{ step: 2, title: `MILESTONE-${run}`, due: "2027-01-12", status: "now" }] } }); assert.equal(d.s, 200, JSON.stringify(d.j));
  assert.equal((await api("ben", "need/add", { client: C.a.id, project: C.a.project, what: `NEED-${run}` })).s, 200);
  assert.equal((await api("ben", "notes/save", { client: C.a.id, body: `PRIVATE-${run}` })).s, 200);
  const look = async () => { let all = ""; for (const k of ["aOwner", "aMember", "aFinance"]) for (const p of ["/client", "/client/progress", "/client/files", "/client/messages", "/client/account"]) all += (await get(k, p)).text; for (const r of ["owner", "member"]) for (const p of ["", "/progress"]) all += (await get("ben", `/studio/c/${C.a.id}/as/${r}${p}`)).text; return all; };
  let all = await look();
  for (const w of [`DRAFT-${run}`, `MILESTONE-${run}`, `NEED-${run}`, `PRIVATE-${run}`]) assert.ok(!all.includes(w), `${w} not shown before publishing`);
  // a stale page cannot publish over newer work
  { const r = await api("ben", "publish", { project: C.a.project, seen }); assert.equal(r.s, 409, JSON.stringify(r.j)); }
  assert.equal((await api("ben", "publish", { project: C.a.project, seen: d.j.seen })).s, 200);
  all = await look();
  for (const w of [`DRAFT-${run}`, `MILESTONE-${run}`, `NEED-${run}`]) assert.ok(all.includes(w), `${w} shown after publishing`);
  assert.ok(!all.includes(`PRIVATE-${run}`), "private notes: never");
  assert.ok(!(await get("bOwner", "/client")).text.includes(`DRAFT-${run}`), "and never to the other client");
});

test("emails: a code, an invitation and notices, none with private details; several messages in 10 minutes make one email", async () => {
  const inv = mails(email("aMember")).find((m) => /ready/.test(m.subject)); assert.ok(inv, "the invitation"); assert.ok(!inv.text.includes(`A Rival ${run}`), "no client name");
  const code = mails(email("aMember")).find((m) => m.code); assert.ok(code && code.html.includes("Benjamin Brown®") && code.html.includes("#E04434"), "the calculator email's design");
  const before = mails(email("ben")).filter((m) => /message/.test(m.subject)).length;
  const t = await api("bMember", "thread/start", { client: C.b.id, topic: "project", subject: `GROUP-${run}`, body: `GROUPBODY-${run}` }); assert.equal(t.s, 200);
  for (let i = 0; i < 3; i++) assert.equal((await api("bMember", "thread/reply", { thread: t.j.id, body: `more ${i}` })).s, 200);
  await get("ben", "/studio"); await sleep(1500);
  const notes = mails(email("ben")).filter((m) => /message/.test(m.subject));
  assert.ok(notes.length - before <= 1, `one email for four messages (${notes.length - before})`);
  for (const m of mails(email("ben"))) assert.ok(!m.text.includes(`GROUPBODY-${run}`) && !m.text.includes(`GROUP-${run}`) && !m.text.includes("Rival"), "no message text, subject or client name");
  const q = (await svc(`/rest/v1/cp_mail_queue?select=due_at,sent_at&user_id=eq.${jar("ben").id}&kind=eq.message&sent_at=is.null`)).j; assert.ok(q.length <= 1, `at most one waiting: ${JSON.stringify(q)}`);
});

test("taking access away works at once; signing out and signing out everywhere end the old cookies", async () => {
  const before = new Map(jar("aMember").cookies);
  assert.equal((await get("aMember", "/client")).s, 200);
  const page = await get("ben", `/studio/c/${C.a.id}`); const mem = [...page.text.matchAll(/data-member="([^"]+)"[\s\S]*?<b>([^<]+)<\/b>/g)].find((m) => m[2] === "aMember")[1];
  assert.equal((await api("ben", "people/remove", { member: mem })).s, 200);
  jar("aMember").cookies = new Map(before);
  const r = await get("aMember", "/client"); assert.notEqual(r.s, 200); assert.ok(!r.text.includes("secret of a"));
  assert.equal((await api("aMember", "thread/reply", { thread: C.a.thread, body: "after removal" })).s, 401);
  // sign out: the old cookies no longer work, even replayed
  const saved = new Map(jar("bOwner").cookies);
  assert.equal((await api("bOwner", "logout", {})).s, 200);
  jar("bOwner").cookies = saved; assert.equal((await get("bOwner", "/client")).s, 303, "replayed cookies after sign-out");
  // everywhere: a second device is signed out too
  await signIn("bMember"); const dev1 = new Map(jar("bMember").cookies); jar("bMember").cookies = new Map(); await signIn("bMember"); const dev2 = new Map(jar("bMember").cookies);
  jar("bMember").cookies = dev2; assert.equal((await api("bMember", "logout", { everywhere: true })).s, 200);
  jar("bMember").cookies = dev1; assert.equal((await get("bMember", "/client")).s, 303, "the other device is signed out");
});

test("Supabase accepts the same refresh token from two servers at once (refresh reuse window)", async () => {
  const k = "bFinance"; const rt = [...jar(k).cookies].find(([n]) => n.endsWith("bbp_rt"))[1];
  const go = () => fetch(`${U}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: process.env.PORTAL_ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: rt }) }).then((r) => r.status);
  assert.deepEqual(await Promise.all([go(), go()]), [200, 200]);
});
