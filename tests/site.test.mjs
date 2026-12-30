// Site checks, run with Node's own test runner (no extra packages): `npm test` against a running copy of the site.
//
//   BASE_URL      the site to test (default http://localhost:3000)
//   WRITE_TESTS=1 also send real form submissions. Only ever against a copy connected to the PREVIEW database
//                 (SUPABASE_URL must contain the preview project id below); the rows it creates are deleted at the end.
//                 Preview has no mail key, so nothing is emailed.
//   SITE_TEST_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   needed for WRITE_TESTS.
//
// Without WRITE_TESTS the checks only read pages and send submissions the site must refuse, so they are safe
// against the live site too.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const PREVIEW_DB = "mhncyhrwjbgxmsnkpqxf";
const WRITE = process.env.WRITE_TESTS === "1";
const RUN = Date.now().toString(36);
// Years since Ben started building (2009), as the pages spell it (src/lib/v14.ts numberWord), e.g. "Seventeen".
const YEAR_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty"];
const YN = new Date().getFullYear() - 2009;
const YW = YN < 20 ? YEAR_WORDS[YN] : TENS[Math.floor(YN / 10)] + (YN % 10 ? "-" + YEAR_WORDS[YN % 10] : "");
const YEARS = YW[0].toUpperCase() + YW.slice(1);
const EMAIL = `site-test+${RUN}@example.com`;
// A made-up address per run, so the per-hour limits never block a second run.
const IP = `203.0.113.${Math.floor(Math.random() * 250) + 1}`;

function post(path, body, headers = {}) {
  return fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://benjaminbrown.co", "x-forwarded-for": IP, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const testHeader = () => ({ "x-site-test": process.env.SITE_TEST_TOKEN ?? "" });

// ---------- Pages ----------

const PAGES = ["/", "/work", "/work/warrantyos", "/work/taskbox", "/work/govscape", "/work/wilbolaw", "/work/thundernote", "/work/ascra", "/work/ghost-mode", "/method", "/one-percent", "/about",
  "/founders", "/first-read",
  "/contact", "/journal", "/privacy", "/terms", "/login"];

for (const path of PAGES) {
  test(`page ${path} renders`, async () => {
    const res = await fetch(BASE + path);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<h1[\s>]/, "has a main heading");
    assert.doesNotMatch(html, /\{\{[a-z_.]+\}\}/, "no unfilled {{tokens}}");
    assert.doesNotMatch(html, />\s*(undefined|null|NaN)\s*</, "no undefined/null/NaN shown as text");
    assert.match(html, /<title>[^<]{5,}<\/title>/, "has a title");
  });
}

test("journal articles linked from /journal all render", async () => {
  const html = await (await fetch(BASE + "/journal")).text();
  const links = [...new Set([...html.matchAll(/href="(\/journal\/[a-z0-9-]+)"/g)].map((m) => m[1]))];
  assert.ok(links.length >= 2, "journal lists articles");
  for (const l of links) assert.equal((await fetch(BASE + l)).status, 200, l);
});

test("v14 home: every section's words are in the served HTML, with both currencies", async () => {
  const html = await (await fetch(BASE + "/")).text();
  for (const words of ["Make your team", "One percent at a time", "I make established businesses more profitable with AI.", "Measured<br>in money",
    "Built, shipped,", "Where is<br>it weak", "Three steps.<br>Then it's yours", "What is<br>1% worth", "Go on, slide it",
    "Start small. Go as far", "Notes from<br>the workshop", "Your team,<br>superhuman", "UK Studio"]) {
    assert.ok(html.includes(words), `home has "${words}"`);
  }
  assert.match(html, /<span class="gbp">£5,000<\/span><span class="usd">\$6,600<\/span>/, "discovery price in pounds and dollars");
  assert.match(html, /data-cur="usd"/, "dollars until the page says otherwise");
  assert.doesNotMatch(html, /react(-dom)?\.production/, "no React runtime on the page");
});

test("v14 home: a visitor's country is passed to the page in the bb_cc cookie", async () => {
  const res = await fetch(BASE + "/", { headers: { "x-vercel-ip-country": "GB" } });
  assert.match(res.headers.get("set-cookie") ?? "", /bb_cc=GB/);
  const again = await fetch(BASE + "/", { headers: { "x-vercel-ip-country": "GB", cookie: "bb_cc=GB" } });
  assert.equal(again.headers.get("set-cookie"), null, "set once, not on every visit");
});

test("unknown page is a 404, on the v14 design", async () => {
  const res = await fetch(BASE + "/no-such-page-" + RUN);
  assert.equal(res.status, 404);
  assert.match(await res.text(), /class="v14 page-text cv"/);
});

test("/discovery moved to /first-read for good", async () => {
  const res = await fetch(BASE + "/discovery", { redirect: "manual" });
  assert.equal(res.status, 308);
  assert.match(res.headers.get("location") ?? "", /\/first-read$/);
});

test("privacy, terms and the newsletter pages use the v14 shell", async () => {
  for (const p of ["/privacy", "/terms", "/subscribed", "/unsubscribed"]) {
    const html = await (await fetch(BASE + p)).text();
    assert.match(html, /<body class="v14 /, p);
  }
});

test("years building is worked out, not typed", async () => {
  const about = await (await fetch(BASE + "/about")).text();
  assert.ok(about.includes(`${YEARS} years`), `/about says ${YEARS} years`);
  assert.ok(about.includes(`<b>${YN}</b>`) || about.includes(`<b>${YN}<span`), `/about shows ${YN}`);
  const home = await (await fetch(BASE + "/")).text();
  assert.ok(home.includes(`<li><b>${YN}</b>years building</li>`), `the home page's record card shows ${YN} years building`);
});

test("case studies show their text before any script runs", async () => {
  for (const p of ["/work/warrantyos", "/work/taskbox", "/work/govscape", "/work/wilbolaw"]) {
    const html = await (await fetch(BASE + p)).text();
    // v14 pages are served as plain HTML; the earlier design marks its prerendered copy with data-prerendered.
    const main = html.match(/<main[^>]*(?:data-prerendered|id="main")[^>]*>([\s\S]*?)<\/main>/);
    assert.ok(main, `${p} has a prerendered main`);
    const words = main[1].replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
    assert.ok(words > 300, `${p} prerendered words: ${words}`);
    assert.doesNotMatch(html, /textContent=''/, `${p} does not blank the prerendered copy`);
  }
});

test("the Taskbox film is hosted with the site and is not fetched before the visitor plays it", async () => {
  const html = await (await fetch(BASE + "/work/taskbox")).text();
  const video = html.match(/<video[^>]*>[\s\S]*?<\/video>/)?.[0] ?? "";
  assert.match(video, /<video controls playsinline preload="none" poster="\/v14\/img\/case\/taskbox\/v14-1400\.webp"/, "controls, inline, nothing fetched early, a poster");
  assert.doesNotMatch(video, /autoplay/, "never plays by itself");
  assert.match(video, /<source src="\/v14\/media\/taskbox-teamwork-1080\.mp4" type="video\/mp4">/, "the film is on this site");
  assert.doesNotMatch(html, /taskbox-media\.vercel\.app/, "nothing is loaded from the film's old address");
  const film = await fetch(BASE + "/v14/media/taskbox-teamwork-1080.mp4", { method: "HEAD" });
  assert.equal(film.status, 200);
  assert.match(film.headers.get("content-type") ?? "", /^video\/mp4/);
});

// ---------- Forms: what the site must refuse ----------

const FORMS = ["/api/requests", "/api/bookings", "/api/discovery", "/api/subscribe"];

for (const path of FORMS) {
  test(`${path} refuses another site's origin`, async () => {
    const res = await post(path, { email: EMAIL }, { origin: "https://example.com" });
    assert.ok([403, 503].includes(res.status), `status ${res.status}`);
  });
  test(`${path} refuses a body that is not JSON`, async () => {
    const res = await post(path, "not json", testHeader());
    assert.ok([400, 403, 503].includes(res.status), `status ${res.status}`);
  });
}

test("subscribe refuses a bad email", async () => {
  const res = await post("/api/subscribe", { email: "not-an-email" }, testHeader());
  assert.ok([400, 403, 503].includes(res.status), `status ${res.status}`);
  if (res.status === 400) assert.match((await res.json()).error, /valid email/i);
});

test("requests refuses an unknown type and a missing name", async () => {
  let res = await post("/api/requests", { type: "nope", name: "A", email: EMAIL }, testHeader());
  if (res.status === 503 || res.status === 403) return; // not connected / bot check on: nothing more to test here
  assert.equal(res.status, 400);
  res = await post("/api/requests", { type: "project", email: EMAIL }, testHeader());
  assert.equal(res.status, 400);
});

test("requests refuses a file type that cannot be sent", async () => {
  const res = await post("/api/requests", { type: "files", name: "Test", email: EMAIL, fileList: [{ name: "x.exe", size: 10 }] }, testHeader());
  if (res.status === 503 || res.status === 403) return;
  assert.equal(res.status, 400);
});

test("bookings refuses a time that is not offered", async () => {
  const res = await post("/api/bookings", { email: EMAIL, date: "2020-01-01", time: "03:00", timeZone: "Europe/London" }, testHeader());
  if (res.status === 503 || res.status === 403) return;
  assert.ok([400, 409].includes(res.status), `status ${res.status}`);
});

test("availability answers for a weekday and never offers a weekend", async () => {
  const day = new Date(Date.now() + 40 * 86400_000);
  while (day.getUTCDay() !== 6) day.setUTCDate(day.getUTCDate() + 1); // a Saturday
  const sat = day.toISOString().slice(0, 10);
  const res = await fetch(`${BASE}/api/availability?date=${sat}&tz=Europe/London`);
  if (res.status === 503) return;
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).slots, []);
});

test("unsubscribe, confirm and calendar-connect links with a bad token do not crash", async () => {
  for (const p of ["/api/unsubscribe?t=bad", "/api/subscribe/confirm?t=bad", "/api/google/callback?state=1.bad&code=x"]) {
    const res = await fetch(BASE + p, { redirect: "manual" });
    assert.ok(res.status < 500, `${p} status ${res.status}`);
  }
});

// ---------- Forms: real submissions (preview database only) ----------

const made = []; // [table, filter] to delete afterwards

async function db(path, init = {}) {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`db ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

const writeOpts = { skip: !WRITE && "set WRITE_TESTS=1 (preview database only)" };

test("write tests only ever touch the preview database", writeOpts, () => {
  assert.ok((process.env.SUPABASE_URL || "").includes(PREVIEW_DB), "SUPABASE_URL is not the preview project");
  assert.ok((process.env.SITE_TEST_TOKEN || "").length >= 32, "SITE_TEST_TOKEN missing");
});

test("a project request is saved", writeOpts, async () => {
  const res = await post("/api/requests", { type: "project", name: "Site test", email: EMAIL, message: "Automated test " + RUN }, testHeader());
  assert.equal(res.status, 200, await res.clone().text());
  const j = await res.json();
  assert.equal(j.ok, true);
  made.push(["requests", `email=eq.${encodeURIComponent(EMAIL)}`]);
  const rows = await db(`requests?email=eq.${encodeURIComponent(EMAIL)}&select=type,name`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "project");
});

test("a discovery is saved", writeOpts, async () => {
  const res = await post("/api/discovery", { journey: "test", text: "Automated test " + RUN, contact: { name: "Site test", email: EMAIL } }, testHeader());
  assert.equal(res.status, 200, await res.clone().text());
  made.push(["discovery_submissions", `email=eq.${encodeURIComponent(EMAIL)}`]);
  assert.equal((await db(`discovery_submissions?email=eq.${encodeURIComponent(EMAIL)}&select=email`)).length, 1);
});

test("subscribing twice keeps one unconfirmed subscriber", writeOpts, async () => {
  for (let i = 0; i < 2; i++) assert.equal((await post("/api/subscribe", { email: EMAIL, source: "test" }, testHeader())).status, 200);
  made.push(["subscribers", `email=eq.${encodeURIComponent(EMAIL)}`]);
  const rows = await db(`subscribers?email=eq.${encodeURIComponent(EMAIL)}&select=status,confirm_token`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "unconfirmed");
  // The confirm link turns it into a subscriber; the unsubscribe link (sent in every issue) turns it off again.
  const c = await fetch(`${BASE}/api/subscribe/confirm?t=${rows[0].confirm_token}`, { redirect: "manual" });
  assert.ok(c.status < 400, `confirm status ${c.status}`);
  assert.equal((await db(`subscribers?email=eq.${encodeURIComponent(EMAIL)}&select=status`))[0].status, "confirmed");
});

test("a coffee slot can be booked once, not twice", writeOpts, async () => {
  // A weekday inside the booking window with a free time. This runs against the preview database only.
  let date, a;
  for (let d = 3; d < 30 && !(a && a.slots.length); d++) {
    date = new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
    a = await (await fetch(`${BASE}/api/availability?date=${date}&tz=Europe/London`)).json();
  }
  assert.ok(a.slots.length > 0, "a weekday has free times");
  const pick = a.slots[Math.floor(Math.random() * a.slots.length)];
  const booking = { email: EMAIL, name: "Site test", date, time: pick, timeZone: "Europe/London", format: "video" };
  const first = await post("/api/bookings", booking, testHeader());
  assert.equal(first.status, 200, await first.clone().text());
  made.push(["booking_requests", `email=eq.${encodeURIComponent(EMAIL)}`]);
  const second = await post("/api/bookings", booking, { ...testHeader(), "x-forwarded-for": IP.replace(/\d+$/, "254") });
  assert.equal(second.status, 409, "the same time cannot be booked twice");
});

after(async () => {
  if (!WRITE) return;
  for (const [table, filter] of made) await db(`${table}?${filter}`, { method: "DELETE" });
});

test("v14 stage 3: every article closes on the site's closing panel (version 2: the first read and a coffee), and Notes filters by tag (clear version, 29 Dec)", async () => {
  const html = await (await fetch(BASE + "/journal")).text();
  for (const tag of ["All", "Guides", "The Handover", "Notes"]) assert.match(html, new RegExp(`<button type="button" data-tag="[a-z-]+" aria-pressed="(true|false)">${tag} <span>\\d+</span></button>`), `filter ${tag}`);
  const links = [...new Set([...html.matchAll(/href="(\/journal\/[a-z0-9-]+)"/g)].map((m) => m[1]))];
  for (const l of links) {
    const a = await (await fetch(BASE + l)).text();
    assert.match(a, /<div class="cl" id="ask">[\s\S]*?href="\/first-read"[^>]*><span>Take the free first read<\/span>[\s\S]*?data-bb-book><span>Grab a coffee<\/span>/, l);
    assert.match(a, /<section class="sec pg jx-sub" id="subscribe"/, `${l}: the sign-up box before it`);
    assert.match(a, /<body class="v14 /, l);
  }
});

test("v14 stage 3: the forms' words are in the served HTML", async () => {
  const fr = await (await fetch(BASE + "/first-read")).text();
  for (const area of ["Business management and strategy", "Financial", "Operations", "Data", "Compliance", "Product development", "Marketing", "Sales", "Customer support", "Technical development"])
    assert.ok(fr.includes(area), `first read names ${area}`);
  const c = await (await fetch(BASE + "/contact")).text();
  assert.doesNotMatch(c, /BB-1206/, "no placeholder reference");
  assert.match(c, /<span class="gbp">£5,000<\/span><span class="usd">\$6,600<\/span>/, "discovery fee in both currencies");
});

test("v14 restored from the earlier site: home notes strip, sign-up and quotes; WarrantyOS ten questions", async () => {
  const home = await (await fetch(BASE + "/")).text();
  const j = await (await fetch(BASE + "/journal")).text();
  // the notes block is the newest three entries, in the same order as /journal lists them (v2: an accordion, one open)
  const newest = [...j.matchAll(/<li class="ent"[^>]*><a href="(\/journal\/[a-z0-9-]+)"/g)].slice(0, 3).map((m) => m[1]);
  const strip = home.match(/id="notes"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.deepEqual([...strip.matchAll(/<a class="wp-link nc-hl" href="(\/journal\/[a-z0-9-]+)"/g)].map((m) => m[1]), newest, "home shows the newest three notes");
  assert.ok(strip.includes('href="/journal"'), "Read all notes");
  assert.match(strip, /<div class="nstrip" id="subscribe">[\s\S]*?<form class="subf ns-f" data-sub novalidate/, "the Handover sign-up strip, in the same block");
  // WarrantyOS keeps its method section (Ben, 16 Dec), laid out since the clear version as the other case studies' one
  const wos = await (await fetch(BASE + "/work/warrantyos")).text();
  assert.ok(wos.includes("Ten questions. 28 answers"), "Ten questions. 28 answers.");
  assert.equal((wos.match(/<li class="ma[ "]/g) || []).length, 10, "ten areas");
  for (const fig of ['<span class="gbp">£1.74m</span>', "21k+", "162", "3.1k", "48h"]) assert.ok(wos.includes(`<p class="ma-r"><b>${fig}`), fig);
});


// ---------- v14 stage 4: the case studies on the shared layout ----------
// Since the clear version (29 Dec) each case study's labels, logo, Visit button, method areas, pictures and next case
// study are checked page by page in tests/clear-stage3.test.mjs.

const CASES = {
  "/work/taskbox": { next: "/work/govscape", logo: "logo-taskbox-on-dark", visit: "https://taskbox.io", answers: "Ten questions. 26 answers" },
  "/work/govscape": { next: "/work/wilbolaw", logo: "logo-govscape-on-dark", visit: "https://govscape.app", answers: "Ten questions. 30 answers" },
  "/work/wilbolaw": { next: "/work/thundernote", logo: "logo-wilbolaw-on-dark", visit: "https://wilbolaw.com", answers: "Ten questions. 28 answers" },
  "/work/thundernote": { next: "/work/ascra", logo: "logo-thundernote", visit: "https://thundernote.app", answers: "Ten questions. 21 answers" },
};

for (const [path, c] of Object.entries(CASES)) {
  test(`v14 stage 4: ${path} is in the v14 shell, with the ten areas of the method and its next case study`, async () => {
    const html = await (await fetch(BASE + path)).text();
    assert.match(html, /<body class="v14 /, "the v14 shell");
    assert.match(html, /<link rel="stylesheet" href="\/v14\/css\/case-study\.css\?v=[0-9a-f]+">/, "the shared case-study stylesheet");
    assert.doesNotMatch(html, /\/site\/(css|work|v11|v12|_ds)\//, "nothing from the earlier design");
    assert.ok(html.includes(c.answers), c.answers);
    assert.equal((html.match(/<li class="ma[ "]/g) || []).length, 10, "ten areas of the method");
    assert.equal((html.match(/<a class="nc(?: rise)?" href="([^"]+)"/) || [])[1], c.next, "next case study");
    assert.ok(html.includes(`/v14/img/${c.logo}.webp`), "the official colour logo");
    const visit = html.match(/<a class="btn sec on-dark" href="([^"]+)" target="_blank" rel="noopener">/);
    assert.equal(visit ? visit[1] : null, c.visit, "Visit button");
    for (const img of html.match(/<img\b[^>]*>/g) || []) assert.match(img, /\swidth="\d+" height="\d+"/, `width and height on ${img.slice(0, 80)}`);
    assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ""), /\u2014/, "no em dashes");
  });
}

test("v14 stage 4: WarrantyOS shows its official logo and leads to Taskbox", async () => {
  const html = await (await fetch(BASE + "/work/warrantyos")).text();
  assert.ok(html.includes('<img src="/v14/img/logo-warrantyos-on-dark.webp" width="407" height="60" alt="WarrantyOS"'), "the official colour logo");
  assert.equal((html.match(/<a class="nc(?: rise)?" href="([^"]+)"/) || [])[1], "/work/taskbox", "next case study");
});


// ---------- v14 stage 5: Thundernote, the two holding pages, the loop and the seven-card work page ----------

const LOOP = ["/work/warrantyos", "/work/taskbox", "/work/govscape", "/work/wilbolaw", "/work/thundernote", "/work/ascra", "/work/ghost-mode"];

test("v14 stage 5: Thundernote is built as designed (Early access, the areas still to add)", async () => {
  const html = await (await fetch(BASE + "/work/thundernote")).text();
  assert.ok(html.includes('<p class="bn-tags"><b>Early access</b>Notes · iPhone, iPad, Mac</p>'), "Early access in the banner");
  assert.equal((html.match(/<span>To add<\/span>/g) || []).length, 6, "six areas marked To add");
  assert.match(html, /<a class="btn sec on-dark" href="https:\/\/thundernote\.app" target="_blank" rel="noopener"><span>Visit Thundernote<\/span>.*?<span class="sr"> \(opens in a new tab\)<\/span><\/a>/, "Visit button");
  // the clear version's export has one banner picture for every screen; the upright phone banner (t29) went with it
  assert.doesNotMatch(html, /<source media=|thundernote\/t29-/, "no separate phone banner");
  const imgs = html.match(/<main[\s\S]*<\/main>/)[0].match(/<img\b[^>]*>/g);
  assert.equal(imgs.filter((i) => !/loading="lazy"/.test(i)).length, 1, "only the banner loads at once");
  for (const i of imgs) assert.match(i, / src="\/v14\/img\/[a-z0-9\/-]+\.webp"/, `a WebP picture: ${i.slice(0, 80)}`);
});

for (const [path, c] of Object.entries({
  "/work/ascra": { kick: '<p class="bn-tags"><b>Beta</b>Agentic · SaaS</p>', head: "In beta, with early teams", say: "Ascra is in beta with early teams. The full case study will follow.", label: "Where it is · Beta", next: "/work/ghost-mode" },
  "/work/ghost-mode": { kick: '<p class="bn-tags"><b>In build</b>Self-help · App</p>', head: "In build. Coming next", say: "Ghost Mode has not shipped yet. The full case study will follow when it does.", label: "Where it is · In build", next: "/work/warrantyos" },
})) {
  test(`v14 stage 5: ${path} is a holding page in the v14 shell with its status line`, async () => {
    const res = await fetch(BASE + path, { redirect: "manual" });
    assert.equal(res.status, 200, "served, not redirected to /work");
    const html = await res.text();
    assert.match(html, /<body class="v14 /, "the v14 shell");
    assert.match(html, /<link rel="stylesheet" href="\/v14\/css\/case-study\.css\?v=[0-9a-f]+">/, "the shared case-study stylesheet");
    assert.doesNotMatch(html, /\/site\/(css|work|v11|v12|_ds)\//, "nothing from the earlier design");
    for (const t of [c.kick, c.head, c.say, `<p class="eyb">${c.label}</p>`, '<p class="eyb">The next step · Five minutes</p>']) assert.ok(html.includes(t), t);
    assert.ok(html.includes('<a href="/work">All the work '), "All the work");
    assert.equal((html.match(/<a class="nc(?: rise)?" href="([^"]+)"/) || [])[1], c.next, "next case study");
    assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ""), /\u2014/, "no em dashes");
  });
}

test("v14 stage 5: the next-case loop goes round all seven pages with no dead link", async () => {
  let at = LOOP[0];
  const seen = [];
  for (let i = 0; i < LOOP.length; i++) {
    seen.push(at);
    const res = await fetch(BASE + at, { redirect: "manual" });
    assert.equal(res.status, 200, `${at} is served`);
    const html = await res.text();
    assert.match(html, /<body class="v14 /, `${at} is in the v14 shell`);
    const cards = [...html.matchAll(/<a class="nc(?: rise)?" href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(cards.length, 1, `${at} has one next-case card`);
    at = cards[0];
  }
  assert.deepEqual(seen, LOOP, "the order of the loop");
  assert.equal(at, LOOP[0], "Ghost Mode leads back to WarrantyOS");
});

test("v14 stage 5: every case study has a share picture of its own that exists", async () => {
  for (const p of LOOP) {
    const html = await (await fetch(BASE + p)).text();
    const og = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || "";
    assert.match(og, new RegExp(`/og/work-${p.slice(6)}-logo\\.jpg$`), `${p} share picture: ${og}`);
    const res = await fetch(BASE + new URL(og, BASE).pathname);
    assert.equal(res.status, 200, og);
    assert.equal(res.headers.get("content-type"), "image/jpeg", og);
  }
});

test("v14 stage 5: /work has seven cards in the design's order, each linking to a served page", async () => {
  const html = await (await fetch(BASE + "/work")).text();
  const cards = html.match(/<article class="wk[ "][\s\S]*?<\/article>/g) || [];
  assert.equal(cards.length, 7, "seven cards");
  const logos = ["warrantyos-on-dark", "taskbox-on-dark", "govscape-on-dark", "wilbolaw-on-dark", "thundernote", "ascra-on-dark", "ghostmode-on-dark"];
  for (const [i, card] of cards.entries()) {
    const n = String(i + 1).padStart(2, "0");
    assert.ok(card.includes(`<p class="eyb">${n} / 07 · `), `card ${n} is numbered out of 07, in a red-dot label`);
    const links = [...card.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(links, [LOOP[i], LOOP[i]], `card ${n}: the photograph and the link both go to ${LOOP[i]}`);
    assert.match(card, /<a class="pic" href="[^"]+" tabindex="-1" aria-hidden="true">/, `card ${n}: the photograph link is not a second stop for keyboards and screen readers`);
    assert.ok(card.includes(">Read the case study<"), `card ${n} says Read the case study`);
    assert.ok(card.includes(`src="/v14/img/logo-${logos[i]}.webp"`), `card ${n} shows the official colour logo`);
    assert.equal(/<img class="ui"/.test(card), i < 5, `card ${n} ${i < 5 ? "has" : "has no"} app screen`);
    const res = await fetch(BASE + LOOP[i], { redirect: "manual" });
    assert.equal(res.status, 200, `${LOOP[i]} is served`);
    assert.match(await res.text(), /<body class="v14 /, `${LOOP[i]} is in the v14 shell`);
  }
  assert.doesNotMatch(html, /\/ 06</, "nothing still numbered out of 06");
  for (const sheet of ["work.css", "work-cards.css"]) {
    const css = await (await fetch(BASE + "/v14/css/" + sheet)).text();
    assert.doesNotMatch(css, /invert\(/, `the colour logos are not inverted (${sheet})`);
  }
});

// ---------- 19 Dec: the home page's work section is the design's four panels (one open at a time) ----------

test("v14 home: the work section is the design's four panels, WarrantyOS open, each linking to its case study", async () => {
  const home = await (await fetch(BASE + "/")).text();
  const sec = home.match(/<section class="dark h-work" id="work">[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(sec.includes('<p class="eyb">The work · On my own money</p>') && sec.includes("Built, shipped,"), "the section has its red-dot label and heading");
  assert.ok(sec.includes('href="/work"') && sec.includes("All case studies"), "the section links to /work");
  assert.ok(sec.includes("data-panels"), "the panels box");
  const panels = sec.match(/<article class="wp[ "][\s\S]*?<\/article>/g) || [];
  assert.equal(panels.length, 4, "four panels");
  assert.ok(panels[0].startsWith('<article class="wp is-on"'), "WarrantyOS open first");
  assert.equal(panels.filter((p) => p.includes("is-on")).length, 1, "one panel open");
  assert.deepEqual(panels.map((p) => p.match(/href="(\/work\/[a-z-]+)"/)?.[1]), LOOP.slice(0, 4), "WarrantyOS, Taskbox, Govscape, WilboLaw");
  assert.ok(panels[0].includes("Eight people. 162 dealers."), "WarrantyOS headline as the clear version has it");
  assert.equal((sec.match(/class="wp-ui"/g) || []).length, 4, "each panel has its app screen");
  assert.doesNotMatch(home, /work-cards\.css/, "the card stylesheet is not loaded on the home page");
  for (const img of sec.match(/<img\b[^>]*>/g) || []) {
    assert.match(img, /\swidth="\d+" height="\d+"/, `width and height on ${img.slice(0, 80)}`);
    assert.match(img, /loading="lazy" decoding="async"/, `lazy: ${img.slice(0, 80)}`);
    assert.match(img, /src="[^"]+\.webp"/, `WebP: ${img.slice(0, 80)}`);
  }
  for (const src of new Set([...sec.matchAll(/(?:src|srcset)="([^"]+)"/g)].flatMap((m) => m[1].split(",").map((u) => u.trim().split(" ")[0])))) {
    assert.equal((await fetch(BASE + src, { method: "HEAD" })).status, 200, src);
  }
});

test("v14 stage 6: Govscape and WilboLaw have a Visit button that opens their site in a new tab", async () => {
  for (const [path, name, url] of [["/work/govscape", "Govscape", "https://govscape.app"], ["/work/wilbolaw", "WilboLaw", "https://wilbolaw.com"]]) {
    const html = await (await fetch(BASE + path)).text();
    const hero = html.match(/<section class="bn bn-in[\s\S]*?<\/section>/)?.[0] ?? "";
    assert.ok(hero.includes(`<a class="btn sec on-dark" href="${url}" target="_blank" rel="noopener"><span>Visit ${name}</span><span class="arr" aria-hidden="true">↗</span><span class="sr"> (opens in a new tab)</span></a>`), `${path} banner has Visit ${name}`);
  }
  const wos = await (await fetch(BASE + "/work/warrantyos")).text();
  assert.ok(wos.includes('<a class="btn sec on-dark" href="https://warrantyos.app" target="_blank" rel="noopener"><span>Visit WarrantyOS</span>'), "WarrantyOS keeps its Visit button");
});

test("v14 stage 5: /founders shows the six official colour logos, not inverted", async () => {
  const html = await (await fetch(BASE + "/founders")).text();
  const prods = html.match(/<ul class="fd-prods">[\s\S]*?<\/ul>/)?.[0] ?? "";
  const logos = [...prods.matchAll(/<li[^>]*>\s*<img src="\/v14\/img\/(logo-[a-z]+-on-dark)\.webp"/g)].map((m) => m[1]);
  assert.deepEqual(logos, ["warrantyos", "taskbox", "govscape", "wilbolaw", "ascra", "ghostmode"].map((n) => `logo-${n}-on-dark`));
  const css = await (await fetch(BASE + "/v14/css/founders.css")).text();
  assert.doesNotMatch(css, /invert\(/, "no invert filter");
});

test("v14 stage 5: the menu and the bar mark The work on every case study", async () => {
  const menu = await (await fetch(BASE + "/v14/js/menu.js")).text();
  assert.ok(menu.includes("page.indexOf(p.href + '/') === 0"), "the menu marks a page's parent");
  const site = await (await fetch(BASE + "/v14/js/site.js")).text();
  assert.ok(site.includes("here.indexOf(p + '/') === 0"), "the bar marks a page's parent");
  const html = await (await fetch(BASE + "/work/thundernote")).text();
  assert.match(html, /<nav class="bar-links" aria-label="Main">[\s\S]*?<a href="\/work"/, "the bar links to /work");
});

test("v14 stage 5: the sitemap lists the three new pages", async () => {
  const xml = await (await fetch(BASE + "/sitemap.xml")).text();
  for (const p of ["/work/thundernote", "/work/ascra", "/work/ghost-mode"]) assert.ok(xml.includes(`${p}</loc>`), p);
});

// ---------- v14 stage 7: Ben's answers of 18 December ----------

test("v14 stage 7 (v2, 29 Dec): the home page's operators are James Briers (with his photo) and Nick Wentworth-Stanley; John Graeme stays on the 38% card", async () => {
  const home = await (await fetch(BASE + "/")).text();
  const voices = home.match(/<div class="vo" id="testimonials">[\s\S]*?<\/figure>\s*<figure[\s\S]*?<\/figure>/)?.[0] ?? "";
  const [james, nick] = voices.split(/<figure class="vo-q ink rise">/);
  assert.ok(james.includes('<figure class="vo-q rise">') && james.includes("It has transformed the way we work.") && james.includes("<b>James Briers</b><span>MD, Intelligent DS</span>"), "the large grey card is James Briers");
  assert.ok(nick && nick.includes("“I can fully recommend Ben as reliable, reasonable and imaginative.”") && nick.includes('<span class="ini" aria-hidden="true">NW</span>') && nick.includes("<b>Nick Wentworth-Stanley DL</b><span>Partner, Hambro Perks</span>"), "the black card is Nick, with his initials");
  const about = await (await fetch(BASE + "/about")).text();
  assert.ok(about.includes("I can fully recommend Ben as reliable, reasonable and imaginative."), "Nick's words are the same as on /about");
  const redline = home.match(/<p class="eyb">A client · Redline Specialist Cars<\/p>[\s\S]*?<\/article>/)?.[0] ?? "";
  assert.ok(redline.includes("38%+") && redline.includes("John Graeme"), "the Redline card keeps its figure and who said it");
  assert.doesNotMatch(home, /Ben has worked with us for over eight years/, "John's quote is no longer on the home page");
  for (const path of ["/about", "/work"]) assert.ok((await (await fetch(BASE + path)).text()).includes("Ben has worked with us for over eight years"), `${path} keeps John's quote`);
  for (const path of ["/", "/about", "/work"]) {
    const html = await (await fetch(BASE + path)).text();
    assert.ok(html.includes('src="/v14/img/james-120.webp"') && html.includes('alt="James Briers"'), `${path}: James's photo`);
    assert.doesNotMatch(html, />JB</, `${path}: no JB initials`);
  }
  for (const w of [120, 240]) assert.equal((await fetch(`${BASE}/v14/img/james-${w}.webp`, { method: "HEAD" })).status, 200);
});

test("v14 stage 7: WarrantyOS figures say they are for the first 24 months; the claim adds up", async () => {
  // Ben, 29 Dec: the figures are for WarrantyOS's first 24 months (he reversed "last 24 months")
  const wos = await (await fetch(BASE + "/work/warrantyos")).text();
  for (const s of ["Claims handled, first 24 months", "Revenue, first 24 months", "Gross profit, first 24 months", "every person on the team, over the first 24 months"]) assert.ok(wos.includes(s), s);
  assert.equal((wos.match(/first 24 months/g) || []).length, 6, "six places on the page give the period");
  assert.doesNotMatch(wos, /last 24 months/, "never the last 24 months");
  assert.ok(!wos.includes("excess taken off"), "no excess line in the claim");
  assert.ok(wos.includes("reduced by £170"), "labour reduced by £170");
  const estimate = 1240, cut = Number(wos.match(/reduced by £(\d+)/)[1]), approve = Number(wos.match(/Approve £([\d,]+)/)[1].replace(",", ""));
  assert.equal(estimate - cut, approve, "estimate less the labour cut is the approved sum");
  // the home page is checked by "v14 clear version: the home page's WarrantyOS figures are for the first 24 months"
  for (const path of ["/work", "/founders", "/work/ghost-mode"]) {
    // pages in the clear version show the figure in both currencies: read it as a pounds visitor sees it
    const html = (await (await fetch(BASE + path)).text()).replace(/<span class="usd">[^<]*<\/span>/g, "").replace(/<span class="gbp">([^<]*)<\/span>/g, "$1");
    assert.ok(!/£4\.12m revenue\. /.test(html), `${path}: £4.12m has its period`);
    assert.ok(html.includes("£4.12m revenue in 24 months"), `${path}: £4.12m in 24 months`);
  }
});

test("v14 stage 7: /method shows no prices, /about says millions", async () => {
  const method = await (await fetch(BASE + "/method")).text();
  // "What it costs" was removed in the clear version (Ben, 29 Dec); the only money left is the 1% example
  assert.doesNotMatch(method, /What it costs|m-cost|Fixed fee/, "no What it costs block");
  const main = method.match(/<main id="main">[\s\S]*?<\/main>/)?.[0] ?? "";
  const money = [...main.matchAll(/[£$][\d,]+/g)].map((m) => m[0]);
  assert.deepEqual(money, ["£8,000", "$10,000", "£12,000", "$15,000"], "no prices: only the 1% example, in both currencies");
  const about = await (await fetch(BASE + "/about")).text();
  assert.ok(about.includes("ones turning over millions.") && !/billions/.test(about));
});

test("v14 stage 7: The Handover No. 4 shows the OpenAI picture with its credit", async () => {
  const html = await (await fetch(BASE + "/journal/the-handover-4")).text();
  assert.match(html, /<img src="\/media\/journal\/the-handover-4\/dots-openai\.jpg"[^>]*>\s*<figcaption>Image: OpenAI<\/figcaption>/);
  assert.equal((await fetch(BASE + "/media/journal/the-handover-4/dots-openai.jpg", { method: "HEAD" })).status, 200);
});

test("requests refuses a budget that is not one of the page's bands", async () => {
  const res = await post("/api/requests", { type: "discovery", name: "Test", email: EMAIL, budget: "a million", currency: "GBP" }, testHeader());
  if (res.status === 503 || res.status === 403) return;
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /budget options/);
});

test("a discovery request keeps its budget", writeOpts, async () => {
  const mail = `site-test+disc-${RUN}@example.com`;
  const res = await post("/api/requests", { type: "discovery", typeLabel: "Discovery", name: "Site test", email: mail, brief: "Automated test " + RUN, budget: "£8k to £20k", currency: "GBP" }, testHeader());
  assert.equal(res.status, 200, await res.clone().text());
  made.push(["requests", `email=eq.${encodeURIComponent(mail)}`]);
  const rows = await db(`requests?email=eq.${encodeURIComponent(mail)}&select=type,data`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "discovery");
  assert.equal(rows[0].data.budget, "£8k to £20k");
  assert.equal(rows[0].data.currency, "GBP");
});

// ---------- the clear version (Ben's export of 29 Dec 2026), stage 1: the shared shell and the home page ----------

test("v14 clear version: the home page opts in to the new look, and since stage 4 so does every other page", async () => {
  const home = await (await fetch(BASE + "/")).text();
  assert.match(home, /<body class="v14 page-home cv">/, "the home page has the cv class");
  assert.match(home, /<link rel="stylesheet" href="\/v14\/css\/clear\.css\?v=[^"]+">/, "clear.css");
  assert.match(home, /<script src="\/v14\/js\/clear\.js\?v=[^"]+" defer><\/script>/, "clear.js");
  assert.match(home, /<link rel="preload" href="\/v14\/fonts\/Mansalva\.woff2" as="font" type="font\/woff2" crossorigin>/, "the pen font is preloaded");
  assert.doesNotMatch(home, /fonts\.(googleapis|gstatic)\.com/, "no outside font requests");
  for (const f of ["/v14/fonts/Mansalva.woff2", "/v14/fonts/Mansalva-LICENSE.txt", "/v14/brand/stamp-handed-over.svg"]) {
    assert.equal((await fetch(BASE + f, { method: "HEAD" })).status, 200, f);
  }
  const lic = await (await fetch(BASE + "/v14/fonts/Mansalva-LICENSE.txt")).text();
  assert.ok(lic.includes("SIL Open Font License, Version 1.1") && lic.includes("Mansalva Project Authors"), "the licence names the font and the OFL");
  const css = await (await fetch(BASE + "/v14/css/clear.css")).text();
  assert.ok(css.includes("font-family:'Mansalva'") && css.includes("url('/v14/fonts/Mansalva.woff2')"), "Mansalva is self-hosted");
  // since stage 4 (29 Dec) every page is in the clear version, Notes and the plain pages included
  // /login left the v14 shell on 30 Dec: it is the client portal's sign-in, with its own strict page (tests/portal)
  for (const path of ["/journal", "/journal/the-handover-4", "/privacy"]) {
    const html = await (await fetch(BASE + path)).text();
    assert.match(html, /<body class="[^"]*\bcv\b/, `${path} is in the clear version`);
    assert.match(html, /<link rel="stylesheet" href="\/v14\/css\/clear\.css\?v=/, `${path} loads clear.css`);
  }
});

test("v14 clear version: the home banner (photograph, headline with its red stop, pen note, rule, line, figure, button)", async () => {
  const home = await (await fetch(BASE + "/")).text();
  const bn = home.match(/<section class="bn" id="top"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(bn, "the banner");
  assert.match(bn, /<h1 class="bn-h" aria-label="Make your team superhuman"><span class="bn-t1">Make your team<\/span> <span class="bn-big"><span>Super<\/span><span>human<i class="bn-stop" aria-hidden="true"><\/i><\/span><\/span><\/h1>/, "the two-line headline with its red stop");
  assert.match(bn, /<p class="bn-note pen write">One percent at a time<svg class="mark bn-au"/, "the pen note, with its drawn arrow");
  assert.match(bn, /<svg class="mark bn-ad" viewBox="0 0 44 44" aria-hidden="true">(<path pathLength="1" d="[^"]+"\/>){3}<\/svg>/, "the desktop arrow, three strokes");
  assert.ok(bn.includes('<p class="bn-say">I make established businesses more profitable with AI.</p>'), "the lead sentence");
  assert.ok(bn.includes('<b><span class="gbp">£4.12m</span><span class="usd">$5.44m</span></b><span>revenue in its first 24 months.<br>A team of eight. My own business.</span>'), "the figure, in both currencies");
  assert.ok(bn.includes('<a class="btn on-dark" href="/first-read"><span>Take the free first read</span>'), "the button");
  const img = bn.match(/<img\b[^>]*>/)?.[0] ?? "";
  assert.match(img, /src="\/v14\/img\/ben-chair-1600\.webp"/, "the chair photograph");
  assert.match(img, /width="2048" height="1152"/, "with its size");
  assert.match(img, /fetchpriority="high"/, "loaded first");
  for (const w of [800, 1200, 1600, 2048]) assert.equal((await fetch(`${BASE}/v14/img/ben-chair-${w}.webp`, { method: "HEAD" })).status, 200, `ben-chair-${w}`);
  // the opening hides nothing under reduced motion, and a timer shows the banner even if clear.js never runs
  assert.match(bn, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\)return;s\.classList\.add\('pre'\);setTimeout\(function\(\)\{s\.classList\.remove\('pre'\)/, "the opening is skipped under reduced motion and has a fallback");
  const css = await (await fetch(BASE + "/v14/css/clear.css")).text();
  const reduce = css.slice(css.lastIndexOf("@media (prefers-reduced-motion:reduce)"));
  for (const rule of [".js .rise{opacity:1", ".js .mark path{stroke-dashoffset:0", ".js .pen.write{clip-path:none", ".bn.pre .bn-big{background-size:100% 100%}"]) assert.ok(reduce.includes(rule), `reduced motion shows: ${rule}`);
});

test("v14 clear version: the home page's sections, in the design's order, with red-dot labels and no numbered ones", async () => {
  const home = await (await fetch(BASE + "/")).text();
  const ids = ["top", "proof", "testimonials", "work", "weak", "how", "worth", "pricing", "notes", "subscribe", "ask"];
  const at = ids.map((id) => home.indexOf(`id="${id}"`));
  at.forEach((i, k) => assert.ok(i > 0, `#${ids[k]} is on the page`));
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in the order " + ids.join(", "));
  const main = home.match(/<main id="main">[\s\S]*?<\/main>/)?.[0] ?? "";
  assert.doesNotMatch(main, /<b(?: class="sig")?>\d\d<\/b> \//, "no numbered labels in the page");
  assert.doesNotMatch(home, /class="cut /, "no slanted section edges");
  assert.doesNotMatch(home, /stamp-built|stamp-shipped|word-no-red/, "the earlier stamps are gone");
  for (const gone of ["The same team.", "Your data stays yours", "What I build", "in week one <br", "I'm Ben.", "partial.device", "bbd-", "device.js", "scenes.js", "scorecard.js"]) {
    assert.ok(!home.includes(gone), `the earlier "${gone}" is gone`);
  }
  for (const f of ["/v14/js/device.js", "/v14/js/scenes.js", "/v14/brand/stamp-built-cloud.svg"]) assert.equal((await fetch(BASE + f, { method: "HEAD" })).status, 404, `${f} removed`);
  assert.ok(home.includes('<p class="eyb">My own business · WarrantyOS</p>') && home.includes('<p class="eyb">The next step · Five minutes</p>'), "red-dot labels");
  // the closing panel: pen note, headline, two buttons (the coffee one opens the booking window), then the footer
  const close = home.match(/<footer class="close" id="close">[\s\S]*?<\/footer>/)?.[0] ?? "";
  assert.ok(close.includes('<p class="pen write rise">One percent at a time<svg class="mark"'), "the closing pen note");
  assert.ok(close.includes('<button type="button" class="btn sec on-dark" data-bb-book><span>Grab a coffee</span>'), "Grab a coffee opens the booking window");
  for (const w of ["Local time", "UK Studio", "US Studio", "Privacy", 'class="foot-word"']) assert.ok(close.includes(w), w);
});

test("v14 clear version: the scorecard, ten areas, one card open (customer support) and every card in the HTML", async () => {
  const home = await (await fetch(BASE + "/")).text();
  const sc = home.match(/<div class="sc2" data-sc2>[\s\S]*?<div class="scfoot/)?.[0] ?? "";
  const rows = sc.match(/<button class="row[^"]*" type="button" id="sc-row-\d\d"[^>]*>/g) || [];
  assert.equal(rows.length, 10, "ten areas");
  assert.equal(rows.filter((r) => r.includes('aria-expanded="true"')).length, 1, "one open");
  assert.ok(rows[8].includes('id="sc-row-09"') && rows[8].includes(" on"), "customer support open first");
  const dets = sc.match(/<div class="det" id="sc-det-\d\d" role="region" aria-labelledby="sc-row-\d\d"( hidden)?>/g) || [];
  assert.equal(dets.length, 10, "a card for every area");
  assert.equal(dets.filter((d) => !d.includes(" hidden")).length, 1, "one card shown");
  assert.ok(sc.includes('<p class="pen write startnote" aria-hidden="true">Start here</p>'), "Start here");
  for (const w of ["What does the business know, and can it be trusted?", "Clean it, join it up and put it in one business brain that AI can read.", "+9 more"]) assert.ok(sc.includes(w), w);
});

test("v14 clear version: the home page's WarrantyOS figures are for the first 24 months", async () => {
  const home = await (await fetch(BASE + "/")).text();
  for (const s of ["revenue in its first 24 months.", "Gross profit in the first 24 months.", "of revenue for every person on the team, over the first 24 months."]) assert.ok(home.includes(s), s);
  assert.doesNotMatch(home, /last 24 months/, "never the last 24 months");
});

test("v14 clear version: every money figure on the home page is there in pounds and dollars, with a £/$ switch", async () => {
  const home = await (await fetch(BASE + "/")).text();
  for (const [gbp, usd] of [["£4.12m", "$5.44m"], ["£1.74m", "$2.30m"], ["£515,000", "$680,000"], ["£182M", "$240M"], ["£3m", "$4M"], ["£5,000", "$6,600"], ["£18,000", "$23,800"], ["£9,500", "$12,500"]]) {
    assert.ok(home.includes(`<span class="gbp">${gbp}</span><span class="usd">${usd}</span>`), `${gbp} / ${usd}`);
  }
  assert.ok(home.includes('<p class="fxn usd">Earned in pounds. Shown here in dollars at $1.32 to £1.</p>'), "the rate is stated in dollars");
  const switches = home.match(/<div class="seg" role="group" aria-label="Currency"><button type="button" data-cur-set="gbp" aria-pressed="false">£ GBP<\/button><button type="button" data-cur-set="usd" aria-pressed="true">\$ USD<\/button><\/div>/g) || [];
  assert.equal(switches.length, 2, "a switch on the calculator and one on the prices");
  const worth = home.match(/<section class="h-worth" id="worth">[\s\S]*?<\/section>/)?.[0] ?? "";
  for (const id of ["w-revv", "w-add", "w-val"]) assert.match(worth, new RegExp(`id="${id}"[^>]*><i class="gbp">£</i><i class="usd">\\$</i><span>`), `${id} carries both signs`);
  assert.ok(worth.includes('<input type="range" id="w-rev" min="1" max="100" step="1" value="10">') && worth.includes('<input type="range" id="w-mar" min="2" max="30" step="1" value="10">'), "two sliders");
  assert.ok(worth.includes("Value is worked out at five times yearly profit."), "a fixed five times multiple");
  const js = await (await fetch(BASE + "/v14/js/home.js")).text();
  assert.ok(js.includes("document.addEventListener('bb:cur', sum)"), "the calculator follows the switch");
});

test("every form the bot check guards is on the browser's bot check list", () => {
  // A guarded route missing from the list refuses real visitors too: the browser never proves they are a person.
  const list = readFileSync("scripts/vendor/botid-entry.js", "utf8");
  const built = readFileSync("public/site/v13/vendor/botid.js", "utf8");
  const routes = readdirSync("src/app/api", { recursive: true }).filter((f) => f.endsWith("route.ts"));
  const guarded = routes.filter((f) => /bot: true|await isBot\(/.test(readFileSync(`src/app/api/${f}`, "utf8")));
  assert.ok(guarded.length >= 8, `found ${guarded.length} guarded routes`);
  for (const f of guarded) {
    const path = `"/api/${f.replace(/\/route\.ts$/, "")}"`;
    assert.ok(list.includes(path), `${path} is in scripts/vendor/botid-entry.js`);
    assert.ok(built.includes(path), `${path} is in the built botid.js`);
  }
});
