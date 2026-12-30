// Click-through of the client area and studio in Chrome and Safari's engine (WebKit), desktop (1280) and phone (390),
// light and dark, with screenshots to look at. TEST project only, against a local copy of the site started with
// PORTAL_MAIL_CAPTURE (codes are read from the captured mail; nothing is sent). Not part of `npm test`.
// Run: PLAYWRIGHT=<folder with node_modules/playwright> BASE=http://localhost:3100 SHOTS=<folder> node tests/portal/ui.mjs
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const { PORTAL_URL: U, PORTAL_SERVICE: SVC, PORTAL_MAIL_CAPTURE: MAIL, PLAYWRIGHT, SHOTS = "/tmp/portal-shots" } = process.env;
const BASE = (process.env.BASE ?? "http://localhost:3100").replace(/\/$/, "");
if (!U?.includes("mhncyhrwjbgxmsnkpqxf")) throw new Error("test project only");
if (!MAIL || !PLAYWRIGHT) throw new Error("PORTAL_MAIL_CAPTURE and PLAYWRIGHT must be set");
const { chromium, webkit } = createRequire(path.join(PLAYWRIGHT, "node_modules/"))("playwright");
mkdirSync(SHOTS, { recursive: true });
const run = randomBytes(3).toString("hex"), T0 = Date.now(), ORIGIN = new URL(BASE).origin;
const email = (k) => `portal-ui-${run}-${k.toLowerCase()}@example.com`;
const log = [];
const note = (s) => { log.push(s); console.log(s); };

/* ---------- the same plumbing as tests/portal/http.mjs ---------- */
const svc = async (p, { method = "GET", body } = {}) => { const r = await fetch(U + p, { method, headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json", Prefer: "return=representation" }, body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; };
const jars = {};
const jar = (k) => (jars[k] ??= { cookies: new Map(), ip: `10.77.${Object.keys(jars).length}.${Math.floor(Math.random() * 250)}` });
const ch = (k) => [...jar(k).cookies].map(([n, v]) => `${n}=${v}`).join("; ");
const keep = (k, res) => { for (const c of res.headers.getSetCookie?.() ?? []) { const [nv] = c.split(";"); const i = nv.indexOf("="); const n = nv.slice(0, i), v = nv.slice(i + 1); if (/Max-Age=0/i.test(c) || !v) jar(k).cookies.delete(n); else jar(k).cookies.set(n, v); } };
async function get(k, p) { const r = await fetch(BASE + p, { redirect: "manual", headers: { cookie: ch(k), "x-forwarded-for": jar(k).ip } }); keep(k, r); return { s: r.status, loc: r.headers.get("location"), text: await r.text() }; }
async function api(k, a, body) { const r = await fetch(`${BASE}/api/portal/${a}`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", origin: ORIGIN, cookie: ch(k), "x-forwarded-for": jar(k).ip }, body: JSON.stringify(body ?? {}) }); keep(k, r); let j = {}; try { j = await r.json(); } catch {} return { s: r.status, j }; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mails = (to, since) => readdirSync(MAIL).filter((f) => f.endsWith(".json") && Number(f.split("-")[0]) >= since).sort().map((f) => JSON.parse(readFileSync(path.join(MAIL, f), "utf8"))).filter((m) => m.to === to);
async function codeFor(to, since) { for (let i = 0; i < 60; i++) { const c = mails(to, since).filter((m) => m.code).pop(); if (c) return c.code; await sleep(150); } throw new Error("no code"); }
function totp(secret) { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of secret.replace(/=+$/, "")) bits += A.indexOf(c).toString(2).padStart(5, "0"); const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", key).update(n).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0"); }
async function signIn(k) { const since = Date.now(); assert.equal((await api(k, "login/send", { email: email(k) })).s, 200); const v = await api(k, "login/verify", { email: email(k), code: await codeFor(email(k), since), keep: true }); assert.equal(v.s, 200, JSON.stringify(v.j)); return v.j.next; }
async function twoStep(k) { const secrets = {}; for (let i = 0; i < 3; i++) { const p = await get(k, "/login/two-step?next=/studio"); if (p.s === 303) return; const f = p.text.match(/data-factor="([^"]+)"/)[1]; secrets[f] ??= p.text.match(/<code class="key">([A-Z2-7]+)<\/code>/)?.[1]; const r = await api(k, "login/two-step", { factor: f, code: totp(secrets[f]), next: "/studio" }); assert.equal(r.s, 200, JSON.stringify(r.j)); if (r.j.next === "/studio") return; } }
async function upload(k, client, name, bytes, thread) { const s = await api(k, "file/start", { client, name, size: bytes.length, thread }); assert.equal(s.s, 200, JSON.stringify(s.j)); assert.equal((await fetch(s.j.url, { method: "PUT", headers: { "Content-Type": s.j.mime }, body: bytes })).status, 200); assert.equal((await api(k, "file/finish", { id: s.j.id })).s, 200); return s.j.id; }
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

/* ---------- a believable client, made through the studio ---------- */
const C = {};
async function fixture() {
  const u = await svc("/auth/v1/admin/users", { method: "POST", body: { email: email("ben"), email_confirm: true } }); assert.equal(u.s, 200);
  await svc("/rest/v1/cp_staff", { method: "POST", body: { user_id: u.j.id, name: "Ben" } });
  await signIn("ben"); await twoStep("ben");
  for (const [x, company, contact] of [["a", "Harbour & Finch", "Sam Patel"], ["b", "Lumen Works", "Alex Moore"]]) {
    const n = await api("ben", "client/new", { company: `${company}`, contact, email: email(`${x}Owner`), area: 9 }); assert.equal(n.s, 200, JSON.stringify(n.j));
    C[x] = { id: n.j.id }; await api("ben", "client/status", { client: C[x].id, status: "active" });
    const pg = await get("ben", `/studio/c/${C[x].id}`); C[x].project = pg.text.match(/data-project="([^"]+)"/)[1];
    await api("ben", "people/send", { member: pg.text.match(/data-invite="([^"]+)"/)[1] });
    if (x === "b") continue;
    for (const [k, nm, role] of [["aMember", "Jo Reed", "member"], ["aFinance", "Priya Shah", "finance"], ["clickchrome", "Chris Lane", "member"], ["clickwebkit", "Wren Hale", "member"]]) await api("ben", "people/invite", { client: C.a.id, name: nm, email: email(k), role });
    const seen = pg.text.match(/data-seen="([^"]*)"/)[1];
    const d = await api("ben", "draft/save", { project: C.a.project, seen, data: {
      project: { title: "Customer support", step: 2, focus: "09 · Customer support" },
      update: { done: "The support assistant is built and answering test questions correctly. It now uses the new returns policy.", next: "Your team tries it for a week from 5 January. It goes live on 12 January.", risk: "The 12 January date needs your yes by the 6th.", video_url: "" },
      milestones: [[1, "First read taken", "2026-11-03", "done"], [1, "Scorecard agreed", "2026-11-10", "done"], [1, "Discovery appraisal delivered", "2026-11-21", "done"], [2, "Support process mapped and written down", "2026-12-05", "done"], [2, "Support assistant built", "2026-12-19", "done"], [2, "Live with your team", "2027-01-12", "now"], [2, "Live reporting", "2027-01-26", "next"], [3, "Team training", "2027-02-02", "next"], [3, "Operating playbook", "2027-02-09", "next"], [3, "Handover", "2027-02-16", "next"]].map(([step, title, due, status]) => ({ step, title, due, status })),
      scores: [[6, 8], [5, 8], [4, 7], [3, 7], [6, 8], [6, 8], [7, 8], [8, 9], [4, 8], [5, 8]].map(([today, target], i) => ({ area: i + 1, today, target })),
    } }); assert.equal(d.s, 200, JSON.stringify(d.j));
    await api("ben", "need/add", { client: C.a.id, project: C.a.project, what: "Confirm the go-live date of 12 January", due: "2027-01-06" });
    await api("ben", "need/add", { client: C.a.id, project: C.a.project, what: "Send the names of the four people joining the training", due: "2027-01-08" });
    await upload("ben", C.a.id, "Scorecard, December.pdf", PDF);
    assert.equal((await api("ben", "publish", { project: C.a.project, seen: d.j.seen })).s, 200);
  }
  for (const k of ["aOwner", "aMember", "aFinance", "bOwner"]) await signIn(k);
  await upload("aOwner", C.a.id, "Support tickets, last 12 months.csv", Buffer.from("date,ticket\n2026-12-01,1\n"));
  const t = await api("aOwner", "thread/start", { client: C.a.id, topic: "project", subject: "The assistant is quoting the old returns window", body: "The assistant told two customers they have 14 days to return an order. It has been 30 days since November." });
  C.a.thread = t.j.id;
  await api("ben", "thread/reply", { thread: t.j.id, body: "Found it. It was reading the old policy page. It now reads the new one, and it flags any policy page that has not been checked in 90 days. Have a look and tell me if it reads right." });
  const b = await api("aFinance", "thread/start", { client: C.a.id, topic: "billing", subject: "Which address goes on the January invoice?", body: "Please use our Leeds office from January." });
  C.a.billing = b.j.id;
  await api("ben", "thread/start", { client: C.a.id, topic: "project", subject: "Training dates", body: "Here are three dates that work for the training. Pick the one that suits your team." });
  // a second sign-in for Ben that stops before the second step (for the two-step page)
  const since = Date.now(); await api("benOne", "login/send", { email: email("ben") }); await api("benOne", "login/verify", { email: email("ben"), code: await codeFor(email("ben"), since) });
}
async function teardown() {
  for (const x of Object.values(C)) { const f = await svc(`/rest/v1/cp_files?select=path&client_id=eq.${x.id}`); if (Array.isArray(f.j) && f.j.length) await svc("/storage/v1/object/client-files", { method: "DELETE", body: { prefixes: f.j.map((r) => r.path) } }); await svc(`/rest/v1/cp_clients?id=eq.${x.id}`, { method: "DELETE" }); }
  for (const k of ["ben", "aOwner", "aMember", "aFinance", "bOwner", "clickchrome", "clickwebkit"]) { const id = (await svc("/rest/v1/rpc/cp_user_by_email", { method: "POST", body: { p_email: email(k) } })).j; if (id) await svc(`/auth/v1/admin/users/${id}`, { method: "DELETE" }); }
  await svc(`/rest/v1/cp_login_tries?at=gte.${encodeURIComponent(new Date(T0).toISOString())}`, { method: "DELETE" });
}

/* ---------- browsers ---------- */
async function context(browser, k, vp, theme) {
  // each browser gets its own connection address, so the per-connection sign-in limit is not shared across runs
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: vp.width < 500 ? 2 : 1, colorScheme: theme, extraHTTPHeaders: { "x-forwarded-for": `10.88.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });
  await ctx.addInitScript((t) => { try { localStorage.setItem("bb:theme", t); localStorage.setItem("bb:cur", "gbp"); } catch (e) {} }, theme);
  if (k) await ctx.addCookies([...jar(k).cookies].map(([name, value]) => ({ name, value, url: BASE, httpOnly: true, secure: name.startsWith("__Host-"), sameSite: "Lax" })));
  return ctx;
}
const PAGES = () => [
  ["login", null, "/login"], ["client", "aOwner", "/client"], ["progress", "aOwner", "/client/progress"], ["files", "aOwner", "/client/files"],
  ["messages", "aOwner", `/client/messages?t=${C.a.thread}`], ["new-message", "aMember", "/client/messages?new=1"], ["account", "aOwner", "/client/account"],
  ["finance", "aFinance", "/client"], ["empty", "bOwner", "/client"], ["two-step", "benOne", "/login/two-step"], ["studio", "ben", "/studio"],
  ["studio-update", "ben", `/studio/c/${C.a.id}#update`], ["studio-project", "ben", `/studio/c/${C.a.id}#project`], ["studio-messages", "ben", `/studio/c/${C.a.id}?t=${C.a.thread}#messages`],
  ["studio-people", "ben", `/studio/c/${C.a.id}#people`], ["studio-files", "ben", `/studio/c/${C.a.id}#files`], ["studio-new", "ben", "/studio/new"], ["see-as-owner", "ben", `/studio/c/${C.a.id}/as/owner`],
];

async function shots(engine, name, browser) {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) for (const theme of ["light", "dark"]) {
    for (const [label, who, p] of PAGES()) {
      const ctx = await context(browser, who, vp, theme), page = await ctx.newPage(), errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));
      const res = await page.goto(BASE + p, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      const file = path.join(SHOTS, `${name}-${vp.width}-${theme}-${label}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const url = new URL(page.url());
      if (who && url.pathname === "/login") errors.push(`signed out: ${p}`);
      if (errors.length) note(`! ${name} ${vp.width} ${theme} ${label}: ${errors.join(" | ").slice(0, 300)}`);
      assert.ok(res.status() < 500, `${label}: ${res.status()}`);
      await ctx.close();
    }
    note(`shots ${name} ${vp.width} ${theme}: done`);
  }
}

async function clicks(engine, name, browser) {
  // sign in through the page itself, the way a client does
  const vp = { width: 1280, height: 900 };
  let ctx = await context(browser, null, vp, "light"), page = await ctx.newPage();
  await page.goto(BASE + "/login");
  const who = `click${engine}`;
  await page.fill("#lm", email(who)); const since = Date.now(); await page.click("#mail-form [type=submit]");
  await page.waitForSelector("#v-code:not([hidden])"); await page.screenshot({ path: path.join(SHOTS, `${name}-click-code.png`) });
  await page.fill("#lc", "000000"); await page.click("#code-form [type=submit]"); await page.waitForSelector("#code-x:not([hidden])");
  note(`${name}: wrong code says «${await page.textContent("#code-x")}»`);
  await page.fill("#lc", await codeFor(email(who), since)); await page.click("#code-form [type=submit]");
  await page.waitForURL(/\/client$/); note(`${name}: signed in through the page`);
  // tick something off
  await page.click("[data-need]"); await page.waitForSelector("#ctoast:not([hidden])"); note(`${name}: ticked off, toast «${await page.textContent("#ctoast")}»`);
  // the steps and the scorecard open
  await page.goto(BASE + "/client/progress"); await page.click("#step-1"); assert.equal(await page.getAttribute("#step-1", "aria-expanded"), "true");
  await page.click("#sc-09"); assert.equal(await page.isVisible("#scd-09"), true); note(`${name}: progress opens`);
  // send a file from the files page
  await page.goto(BASE + "/client/files"); await page.setInputFiles("#f-in", { name: `Brand guidelines ${engine}.pdf`, mimeType: "application/pdf", buffer: PDF });
  await page.waitForSelector(`text=Brand guidelines ${engine}.pdf`, { timeout: 15000 }); note(`${name}: file sent and listed`);
  // a new message with an attachment
  await page.goto(BASE + "/client/messages?new=1"); await page.fill("#nq-s", `Question from ${engine}`); await page.fill("#nq-d", "Can we move the training to the afternoon?");
  await page.setInputFiles("#nq-f", { name: "rota.csv", mimeType: "text/csv", buffer: Buffer.from("day,who\nMon,Jo\n") });
  await page.click("#new [type=submit]"); await page.waitForURL(/[?&]t=/); await page.waitForSelector("text=rota.csv"); note(`${name}: message with attachment sent`);
  // typed text survives the sign-in running out
  const words = `Kept across sign-in ${engine} ${run}`;
  await page.fill("form.reply textarea", words); await ctx.clearCookies(); await page.click("form.reply [type=submit]");
  await page.waitForURL(/\/login\?out=1/, { timeout: 10000 }); await page.screenshot({ path: path.join(SHOTS, `${name}-click-signed-out.png`) });
  await page.fill("#lm", email(who)); const s2 = Date.now(); await page.click("#mail-form [type=submit]"); await page.waitForSelector("#v-code:not([hidden])");
  await page.fill("#lc", await codeFor(email(who), s2)); await page.click("#code-form [type=submit]"); await page.waitForURL(/\/client\/messages/);
  assert.equal(await page.inputValue("form.reply textarea"), words, "the typed text came back"); note(`${name}: typed text kept after signing in again`);
  await page.click("form.reply [type=submit]"); await page.waitForSelector(`text=${words}`); note(`${name}: and it sent`);
  // sign out
  await page.click(".acct >> visible=true"); await page.click("#acctpop [data-signout]"); await page.waitForURL(/\/login/); note(`${name}: signed out`);
  await ctx.close();
  // the studio: edit the update, publish, see it as the client
  ctx = await context(browser, "ben", vp, "light"); page = await ctx.newPage();
  await page.goto(`${BASE}/studio/c/${C.a.id}#update`); const text = `Published from ${engine} ${run}.`;
  await page.fill("#u-done", text); assert.equal(await page.textContent("#p-done"), text, "the preview follows the typing");
  await page.waitForSelector("#pub:not([hidden])"); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(SHOTS, `${name}-click-studio-draft.png`), fullPage: false });
  const client = await context(browser, "aOwner", vp, "light"), cp = await client.newPage(); await cp.goto(BASE + "/client");
  assert.ok(!(await cp.content()).includes(text), "not shown before publishing");
  await page.click("#pub-go"); await page.waitForSelector("#ctoast:not([hidden])"); await page.waitForTimeout(1500);
  await cp.reload(); assert.ok((await cp.content()).includes(text), "shown after publishing"); note(`${name}: draft hidden, then published in one step`);
  await page.click('[data-pane="messages"]'); await page.click(".tk >> nth=0"); await page.waitForSelector("form.reply textarea");
  await page.fill("form.reply textarea", `Reply from the studio in ${engine}`); await page.click("form.reply [type=submit]"); await page.waitForSelector(`text=Reply from the studio in ${engine}`); note(`${name}: studio reply sent`);
  await client.close(); await ctx.close();
}

// ONLY=fixture leaves a fixture in place (its cookies in SHOTS/fixture.json, private to this user) for inspection;
// ONLY=teardown removes it again.
if (process.env.ONLY === "fixture") {
  await fixture();
  writeFileSync(path.join(SHOTS, "fixture.json"), JSON.stringify({ run, C, jars: Object.fromEntries(Object.entries(jars).map(([k, v]) => [k, [...v.cookies]])) }), { mode: 0o600 });
  console.log("fixture kept"); process.exit(0);
}
if (process.env.ONLY === "teardown") {
  const f = JSON.parse(readFileSync(path.join(SHOTS, "fixture.json"), "utf8"));
  Object.assign(C, f.C); await teardownRun(f.run); writeFileSync(path.join(SHOTS, "fixture.json"), "{}"); console.log("fixture removed"); process.exit(0);
}
async function teardownRun(r) {
  for (const x of Object.values(C)) { const f = await svc(`/rest/v1/cp_files?select=path&client_id=eq.${x.id}`); if (Array.isArray(f.j) && f.j.length) await svc("/storage/v1/object/client-files", { method: "DELETE", body: { prefixes: f.j.map((x2) => x2.path) } }); await svc(`/rest/v1/cp_clients?id=eq.${x.id}`, { method: "DELETE" }); }
  for (const k of ["ben", "aOwner", "aMember", "aFinance", "bOwner", "clickchrome", "clickwebkit"]) { const id = (await svc("/rest/v1/rpc/cp_user_by_email", { method: "POST", body: { p_email: `portal-ui-${r}-${k.toLowerCase()}@example.com` } })).j; if (id) await svc(`/auth/v1/admin/users/${id}`, { method: "DELETE" }); }
  await svc("/rest/v1/cp_login_tries?id=gt.0", { method: "DELETE" });
}

const results = {};
try {
  await fixture(); note(`fixture ready (${run})`);
  for (const [engine, launch] of [["chrome", () => chromium.launch({ channel: "chrome" })], ["webkit", () => webkit.launch()]]) {
    const browser = await launch();
    try { await clicks(engine, engine, browser); results[engine] = "clicks ok"; } catch (e) { results[engine] = `clicks FAILED: ${e.message}`; note(`${engine} clicks failed: ${e.stack}`); }
    try { await shots(engine, engine, browser); results[engine] += ", shots ok"; } catch (e) { results[engine] += `, shots FAILED: ${e.message}`; note(`${engine} shots failed: ${e.stack}`); }
    await browser.close();
  }
} finally {
  await teardown();
  writeFileSync(path.join(SHOTS, "log.txt"), log.join("\n") + "\n" + JSON.stringify(results, null, 1));
  console.log(JSON.stringify(results));
}
