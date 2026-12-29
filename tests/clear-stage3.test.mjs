// The clear version (Ben's export of 29 Dec 2026), stage 3: the seven case studies. Run with `npm test` against a running
// copy of the site (BASE_URL, default http://localhost:3000). Read-only: nothing here sends a form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const get = async (path) => (await fetch(BASE + path)).text();
const inPounds = (html) => html.replace(/<span class="usd">[^<]*<\/span>/g, "").replace(/<span class="gbp">([^<]*)<\/span>/g, "$1");
const text = (html) => html.replace(/<br>/g, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const ARROW = '<svg class="mark bn-ad" viewBox="0 0 44 44" aria-hidden="true"><path pathLength="1" d="M42 6 C 26 6, 12 14, 7 38"/><path pathLength="1" d="M7 40 L1 29"/><path pathLength="1" d="M7 40 L15 30"/></svg>';

// Each case study as the export has it: the banner's small line, headline and pen note, the lead, the status, the Visit
// button Ben kept (or none), the red-dot labels in order, the logo and the next case study.
const CASES = {
  "/work/warrantyos": {
    t1: "WarrantyOS", h1: "WarrantyOS Eight people. 162 dealers", note: "My own business", tags: "<b>Live</b>Automotive · SaaS",
    say: "WarrantyOS lets a dealership run its own warranty programme in one app, and keep the margin an administrator would have taken. A team of eight now looks after 21,000 customers across 162 dealers.",
    visit: ["https://warrantyos.app", "WarrantyOS"], logo: "logo-warrantyos-on-dark", how: true,
    answers: "Ten questions. 28 answers",
    labels: ["The project · The model", "How it works · Three moments", "A day with WarrantyOS · One customer, one claim", "Product · Seven parts", "Under the hood · 7 parts · 4 integrations", "Brand · Four colours", "The method, applied · Ten areas", "Next case study", "The next step · Five minutes"],
    next: ["/work/taskbox", "Next case study · Taskbox", "Proof of work, from WhatsApp."],
  },
  "/work/taskbox": {
    t1: "Taskbox", h1: "Taskbox One person. 26 deliverables", note: "One person and a team of agents", tags: "<b>Beta</b>Productivity · AI",
    say: "Crews answer on WhatsApp, a link or a simple app. Every job becomes a record nobody can edit.",
    visit: ["https://taskbox.io", "Taskbox"], logo: "logo-taskbox-on-dark", how: true, answers: "Ten questions. 26 answers",
    labels: ["The project", "How it works · Three moments", "A day with Taskbox · 5 steps", "The office · Web · iOS · Android", "Under the hood · 4 parts", "Brand", "Launch", "The method, applied · Ten areas", "Next case study", "The next step · Five minutes"],
    next: ["/work/govscape", "Next case study · Govscape", "Forty spreadsheets, one baseline."],
  },
  "/work/govscape": {
    t1: "Govscape", h1: "Govscape 437,000 items. 113 decisions. Three minutes", note: "Live with a paying customer", tags: "<b>Live</b>GRC · SaaS",
    say: "Govscape gives a consultancy one workspace for every client it advises. It scores each client across four areas, puts an annual cost on every weakness and maps the evidence to eight standards, clause by clause.",
    visit: ["https://govscape.app", "Govscape"], logo: "logo-govscape-on-dark", how: true, answers: "Ten questions. 30 answers",
    labels: ["The project", "How it works · Three moments", "Live customer validation · 5 steps", "The portal · The portal", "Under the hood · 7 parts", "Brand", "Strategy", "The method, applied · Ten areas", "Next case study", "The next step · Five minutes"],
    next: ["/work/wilbolaw", "Next case study · WilboLaw", "What took a call takes a form."],
  },
  "/work/wilbolaw": {
    t1: "WilboLaw", h1: "WilboLaw Every claim has a page", note: "A lawyer approves everything", tags: "<b>Live</b>LegalTech · SaaS",
    say: "WilboLaw reads a California workers’ comp file the way a careful defense attorney would. It finds what’s wrong with the medical-legal report, shows the page it’s on and drafts the letter that fixes it. A lawyer approves everything.",
    visit: ["https://wilbolaw.com", "WilboLaw"], logo: "logo-wilbolaw-on-dark", how: true, answers: "Ten questions. 28 answers",
    labels: ["The project", "How it works · Three moments", "A day with WilboLaw · 6 steps", "The caseload · Seven jobs", "Under the hood · 8 parts", "Brand", "Launch", "The method, applied · Ten areas", "Next case study", "The next step · Five minutes"],
    next: ["/work/thundernote", "Next case study · Thundernote", "Catch the lightning. Bring the thunder."],
  },
  "/work/thundernote": {
    t1: "Thundernote", h1: "Thundernote Catch the lightning. Bring the thunder", note: "A personal project", tags: "<b>Early access</b>Notes · iPhone, iPad, Mac",
    say: "Thundernote is the simple notes app that does the heavy lifting. Get an idea down the second it strikes, shape it until it’s right, and find it wherever you work.",
    visit: ["https://thundernote.app", "Thundernote"], logo: "logo-thundernote", how: true, answers: "Ten questions. 21 answers",
    labels: ["The project", "How it works · Three moments", "What’s inside · 6 steps", "The details · iPhone · iPad · Mac", "Export · 6 parts", "Brand", "Website", "The method, applied · Ten areas", "Next case study", "The next step · Five minutes"],
    next: ["/work/ascra", "Next case study · Ascra", "Set the goal. Bring your own agents."],
  },
  "/work/ascra": {
    t1: "Ascra", h1: "Ascra Set the goal. Bring your own agents", note: "In beta with early teams", tags: "<b>Beta</b>Agentic · SaaS",
    say: "Agentic work management: set the financial goal, break out the work it takes, and run it with your own agents.",
    visit: null, logo: null, how: false, hold: ["In beta, with early teams.", "Ascra is in beta with early teams. The full case study will follow.", "Ascra"],
    labels: ["Where it is · Beta", "Next case study", "The next step · Five minutes"],
    next: ["/work/ghost-mode", "Next case study · Ghost Mode", "Goal tracking without the audience."],
  },
  "/work/ghost-mode": {
    t1: "Ghost Mode", h1: "Ghost Mode Goal tracking without the audience", note: "Coming next", tags: "<b>In build</b>Self-help · App",
    say: "Daily commitments, quiet progress, no audience. For people who would rather not broadcast it.",
    visit: null, logo: null, how: false, hold: ["In build. Coming next.", "Ghost Mode has not shipped yet. The full case study will follow when it does.", "Ghost Mode"],
    labels: ["Where it is · In build", "Next case study", "The next step · Five minutes"],
    next: ["/work/warrantyos", "Next case study · WarrantyOS", "£4.12m revenue in 24 months. Eight people."],
  },
};
const LOOP = ["/work/warrantyos", "/work/taskbox", "/work/govscape", "/work/wilbolaw", "/work/thundernote", "/work/ascra", "/work/ghost-mode"];

for (const [path, c] of Object.entries(CASES)) {
  test(`clear stage 3: ${path} is in the clear version, banner to closing`, async () => {
    const html = await get(path);
    assert.match(html, /<body class="v14 [^"]*\bcv\b/, "the clear version");
    assert.match(html, /<link rel="stylesheet" href="\/v14\/css\/case-study\.css\?v=[0-9a-f]+">/, "the case-study stylesheet");
    assert.doesNotMatch(html, /case-study-earlier\.css|motion\.css/, "none of the earlier look's stylesheets");
    const main = html.match(/<main id="main">[\s\S]*?<\/main>/)?.[0] ?? "";
    assert.doesNotMatch(main, /<b(?: class="sig")?>\d\d<\/b> \//, "no numbered labels");
    assert.doesNotMatch(html, /class="cut /, "no slanted section edges");
    assert.doesNotMatch(html, /\bbbm-[a-z]+/, "none of the earlier motion classes");
    // the banner
    const bn = html.match(/<section class="bn bn-in has-photo cs-bn" id="top"[\s\S]*?<\/section>/)?.[0] ?? "";
    assert.ok(bn, "the inner banner with its photograph");
    assert.match(bn, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\)return;s\.classList\.add\('pre'\)/, "the opening is skipped under reduced motion");
    assert.ok(bn.includes(`<h1 class="bn-h" aria-label="${c.h1}"><span class="bn-t1">${c.t1}</span> <span class="bn-big">`), "the small line and the headline");
    assert.match(bn, /<i class="bn-stop" aria-hidden="true"><\/i><\/span><\/span><\/span><\/h1>/, "the red stop");
    assert.ok(bn.includes(ARROW) && bn.includes(`<p class="bn-note pen write">${c.note}<svg class="mark bn-au"`), `the pen note "${c.note}" and its arrows`);
    assert.ok(bn.includes(`<p class="bn-say">${c.say}</p>`), "the lead");
    assert.ok(bn.includes(`<p class="bn-tags">${c.tags}</p>`), "the status");
    assert.equal(bn.includes('<a class="btn sec on-dark" href="#how"><span>See how it works</span>'), !!c.how, c.how ? "See how it works" : "no See how it works");
    const visit = bn.match(/<a class="btn sec on-dark" href="([^"]+)" target="_blank" rel="noopener"><span>Visit ([^<]+)<\/span><span class="arr" aria-hidden="true">↗<\/span><span class="sr"> \(opens in a new tab\)<\/span><\/a>/);
    assert.deepEqual(visit ? [visit[1], visit[2]] : null, c.visit, "the Visit button");
    const img = bn.match(/<img\b[^>]*>/)?.[0] ?? "";
    assert.match(img, /fetchpriority="high"/, "the banner picture loads first");
    // labels, in order
    const labels = [...html.matchAll(/<p class="eyb">([^<]+)<\/p>/g)].map((m) => m[1]);
    assert.deepEqual(labels, c.labels, "the red-dot labels");
    // the logo, the next case study, the closing
    if (c.logo) assert.ok(html.includes(`src="/v14/img/${c.logo}.webp"`), "the official colour logo");
    if (c.answers) {
      assert.ok(html.includes(c.answers), c.answers);
      assert.equal((html.match(/<li class="ma[ "]/g) || []).length, 10, "ten areas of the method");
      assert.equal((html.match(/<p class="ma-st"><span>Stage \d<\/span>/g) || []).length, 4, "in four stages");
    }
    if (c.hold) {
      const hold = html.match(/<section class="sec pg cs-b"[\s\S]*?<\/section>/)?.[0] ?? "";
      assert.ok(hold.includes(`<h2 class="cs-h hold rise">${c.hold[0].slice(0, -1)}<span class="stop">.</span></h2>`), "the holding headline");
      assert.ok(hold.includes(`<p class="cs-lede">${c.hold[1]}</p>`), "what is happening");
      assert.ok(hold.includes(`<div class="cs-hold"><b>${c.hold[2]}</b><a href="/work">All the work <span aria-hidden="true">→</span></a></div>`), "the name and All the work");
    }
    const nc = html.match(/<a class="nc rise" href="([^"]+)">[\s\S]*?<\/a>/);
    assert.equal(nc?.[1], c.next[0], "the next case study");
    assert.ok(nc[0].includes(`<span class="nc-k">${c.next[1]}</span>`), c.next[1]);
    assert.equal(text(inPounds(nc[0].match(/<span class="nc-h">([\s\S]*?)<\/span><\/span>/)?.[1] ?? "")), c.next[2], c.next[2]);
    assert.ok(html.includes('<div class="cs-back"><p class="eyb">Next case study</p><a class="link" href="/work">All the work '), "All the work");
    const close = html.match(/<div class="cl" id="ask">[\s\S]*?<\/footer>/)?.[0] ?? "";
    assert.equal(text(close.match(/<h2 class="cl-h rise">([\s\S]*?)<\/h2>/)?.[1] ?? ""), "What would 1% be worth to yours?", "the closing headline");
    assert.ok(close.includes('<p class="pen write rise">One percent at a time<svg class="mark"'), "the closing pen note");
    assert.ok(close.includes('<a class="btn on-dark" href="/one-percent"><span>See what 1% is worth</span>'), "to the calculator");
    assert.ok(close.includes('<button type="button" class="btn sec on-dark" data-bb-book><span>Grab a coffee</span>'), "Grab a coffee opens the booking window");
    // pictures: sized, WebP, lazy below the banner; no dashes in the copy
    const imgs = main.match(/<img\b[^>]*>/g) || [];
    for (const i of imgs) {
      assert.match(i, /\swidth="\d+" height="\d+"/, `width and height on ${i.slice(0, 80)}`);
      assert.match(i, / src="\/v14\/img\/[a-z0-9\/-]+\.webp"/, `a WebP picture: ${i.slice(0, 80)}`);
    }
    assert.equal(imgs.filter((i) => !/loading="lazy"/.test(i)).length, 1, "only the banner picture loads at once");
    for (const src of new Set([...main.matchAll(/(?:src|srcset|poster)="([^"]+)"/g)].flatMap((m) => m[1].split(",").map((u) => u.trim().split(" ")[0])).filter((u) => u.startsWith("/")))) {
      assert.equal((await fetch(BASE + src, { method: "HEAD" })).status, 200, src);
    }
    assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ""), /[\u2014\u2013]/, "no em or en dashes");
  });
}

test("clear stage 3: WarrantyOS keeps its method section, its figures for the first 24 months, the claim that adds up", async () => {
  const html = await get("/work/warrantyos");
  const m = html.match(/<section class="sec dark cs-b" id="method">[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(m.includes('<p class="eyb">The method, applied · Ten areas</p>') && m.includes("Ten questions. 28 answers"), "the method section, labelled as on the other case studies");
  assert.equal((m.match(/<li class="ma[ "]/g) || []).length, 10, "ten areas");
  const delivered = [...m.matchAll(/<span>(\d+) delivered<\/span>/g)].reduce((n, x) => n + Number(x[1]), 0);
  assert.equal(delivered, 28, "28 answers across the ten areas");
  assert.equal((m.match(/<ul class="ma-c">/g) || []).length, 10, "every area lists what it delivered");
  assert.ok(html.indexOf('id="brand"') < html.indexOf('id="method"') && html.indexOf('id="method"') < html.indexOf('class="sec sec2 cs-next"'), "after Brand, before the next case study, as on the others");
  for (const s of ["Claims handled, first 24 months", "Revenue, first 24 months", "Gross profit, first 24 months", "of revenue for every person on the team, over the first 24 months."]) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /last 24 months/, "never the last 24 months");
  for (const [g, u] of [["£4.12m", "$5.44m"], ["£1.74m", "$2.30m"], ["£515,000", "$680,000"]]) assert.ok(html.includes(`<span class="gbp">${g}</span><span class="usd">${u}</span>`), `${g} / ${u}`);
  assert.ok(html.includes('<p class="fxn usd">Earned in pounds. Shown here in dollars at $1.32 to £1.</p>'), "the dollar note");
  assert.ok(html.includes("Labour capped at £75/h, reduced by £170") && html.includes("Approve £1,070"), "£1,240 less £170 is £1,070");
  assert.doesNotMatch(html, /reduced by £120/, "not the export's £120");
  const claim = html.match(/<div class="ui" data-fab-clear role="img" aria-label="WarrantyOS claim screen[\s\S]*?<div class="ui-acts">/)?.[0] ?? "";
  assert.doesNotMatch(claim, /excess/i, "no excess line in the claim");
  assert.ok(claim.includes("CL-0142 · Received 14 Oct 2026 · 14:20"), "the claim arrives at 14:20, when Sarah calls in the day's timeline");
  assert.ok(html.includes("£2,000 limit · £50 excess"), "the plan line keeps its excess");
});

test("clear stage 3: the Taskbox film is hosted with the site and fetched only when the visitor plays it", async () => {
  const html = await get("/work/taskbox");
  const fig = html.match(/<figure class="cs-shot"><video[\s\S]*?<\/figure>/)?.[0] ?? "";
  assert.match(fig, /<video controls playsinline preload="none" poster="\/v14\/img\/case\/taskbox\/v14-1400\.webp" width="1920" height="1080" aria-label="Video advert\. The launch film\.">/, "controls, no preloading, a poster");
  assert.ok(fig.includes('<source src="/v14/media/taskbox-teamwork-1080.mp4" type="video/mp4">'), "the film is the site's own copy");
  assert.doesNotMatch(html, /autoplay|taskbox-media\.vercel\.app/, "never plays by itself, nothing from the export's address");
  assert.ok(fig.includes("<figcaption><b>Video advert.</b> The launch film.</figcaption>"), "the caption");
  const head = await fetch(BASE + "/v14/media/taskbox-teamwork-1080.mp4", { method: "HEAD" });
  assert.equal(head.status, 200);
});

test("clear stage 3: Govscape counts its functions but does not list them", async () => {
  const html = await get("/work/govscape");
  assert.ok(html.includes("58 functions sit inside the online portal, with 6 more in the Office 365 integration."), "the count");
  assert.equal((html.match(/<ol class="tiles">[\s\S]*?<\/ol>/)?.[0].match(/<li>/g) || []).length, 11, "eleven numbered groups, as the export");
  assert.doesNotMatch(html, /class="fn-list|data-functions/, "no named list of the 58 functions");
});

test("clear stage 3: Ghost Mode's next card is WarrantyOS with its period, in both currencies", async () => {
  const html = await get("/work/ghost-mode");
  assert.ok(html.includes('<span class="nc-h"><span class="gbp">£4.12m</span><span class="usd">$5.44m</span> revenue in 24 months. Eight people.</span>'), "£4.12m revenue in 24 months");
  assert.ok(html.includes('<p class="fxn usd">WarrantyOS\'s revenue was earned in pounds. Shown here in dollars at $1.32 to £1.</p>'), "the dollar note");
});

test("clear stage 3: the next-case loop goes WarrantyOS, Taskbox, Govscape, WilboLaw, Thundernote, Ascra, Ghost Mode and back", async () => {
  for (const [i, p] of LOOP.entries()) {
    const html = await get(p);
    const cards = [...html.matchAll(/<a class="nc rise" href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(cards, [LOOP[(i + 1) % LOOP.length]], `${p} leads to ${LOOP[(i + 1) % LOOP.length]}`);
  }
});

test("clear stage 3: the earlier case-study look is gone", async () => {
  for (const f of ["/v14/css/case-study-earlier.css"]) assert.equal((await fetch(BASE + f, { method: "HEAD" })).status, 404, `${f} removed`);
  for (const p of LOOP) assert.doesNotMatch(await get(p), /motion\.css|cs-hero|class="lbl/, `${p}: nothing from the earlier look`);
});

test("clear stage 3: no page, and no file in the site, says WarrantyOS's figures are for the last 24 months", async () => {
  const pages = ["/", "/work", ...LOOP, "/method", "/one-percent", "/first-read", "/about", "/founders", "/contact", "/journal", "/privacy", "/terms"];
  for (const p of pages) assert.doesNotMatch(await get(p), /last 24 months/i, p);
  const seen = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      if (["node_modules", ".next", ".git", ".openclaw", "tests", ".vercel"].includes(f)) continue;
      const full = join(dir, f);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (/\.(html|md|ts|tsx|js|mjs|json|css|py|txt)$/.test(f) && st.size < 2e6 && /last 24 months/i.test(readFileSync(full, "utf8"))) seen.push(full.slice(ROOT.length + 1));
    }
  };
  walk(ROOT);
  assert.deepEqual(seen, [], "files that still say last 24 months");
});

test("clear stage 3: the case studies tell a visitor's country to the page, so pounds show first in the UK", async () => {
  for (const p of ["/work", ...LOOP]) {
    const res = await fetch(BASE + p, { headers: { "x-vercel-ip-country": "GB" } });
    assert.match(res.headers.get("set-cookie") ?? "", /bb_cc=GB/, p);
  }
});
