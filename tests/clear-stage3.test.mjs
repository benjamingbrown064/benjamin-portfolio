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
    labels: ["The project · The model", "How it works · Three moments", "A day with WarrantyOS · One customer, one claim", "Product · Seven parts", "Under the hood · 7 parts · 4 integrations", "Brand · Four colours", "The method, applied · Ten areas", "Next case study", "The next step · Five minutes"],
    next: ["/work/taskbox", "Next case study · Taskbox", "Proof of work, from WhatsApp."],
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
    assert.equal(bn.includes('<a class="btn on-dark" href="#how"><span>See how it works</span>'), !!c.how, c.how ? "See how it works" : "no See how it works");
    const visit = bn.match(/<a class="btn sec on-dark" href="([^"]+)" target="_blank" rel="noopener"><span>Visit ([^<]+)<\/span><span class="arr" aria-hidden="true">↗<\/span><span class="sr"> \(opens in a new tab\)<\/span><\/a>/);
    assert.deepEqual(visit ? [visit[1], visit[2]] : null, c.visit, "the Visit button");
    const img = bn.match(/<img\b[^>]*>/)?.[0] ?? "";
    assert.match(img, /fetchpriority="high"/, "the banner picture loads first");
    // labels, in order
    const labels = [...html.matchAll(/<p class="eyb">([^<]+)<\/p>/g)].map((m) => m[1]);
    assert.deepEqual(labels, c.labels, "the red-dot labels");
    // the logo, the next case study, the closing
    if (c.logo) assert.ok(html.includes(`src="/v14/img/${c.logo}.webp"`), "the official colour logo");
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
  for (const p of ["/work", "/work/warrantyos"]) {
    const res = await fetch(BASE + p, { headers: { "x-vercel-ip-country": "GB" } });
    assert.match(res.headers.get("set-cookie") ?? "", /bb_cc=GB/, p);
  }
});
