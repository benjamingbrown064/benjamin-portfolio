// The clear version, Ben's version 2 of the design (29 Dec 2026). Run with `npm test` against a running copy of the
// site (BASE_URL, default http://localhost:3000). Read-only: nothing here sends a form or calls the assistant.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const get = async (path) => (await fetch(BASE + path)).text();
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

// The entries in journal.ts, newest first, with their category, issue, date and reading time.
function journal() {
  return read("src/lib/journal.ts").split(/\n {2}\{\n/).slice(1).map((e) => ({
    slug: /slug: "([^"]+)"/.exec(e)[1],
    title: /title: "([^"]+)"/.exec(e)[1],
    category: /category: "([^"]+)"/.exec(e)[1],
    issue: /\n {4}issue: "([^"]+)"/.exec(e)?.[1],
    minutes: /minutes: (\d+)/.exec(e)[1],
  }));
}

test("v2 home: the notes block is the three newest entries in journal.ts, as an accordion with one open", async () => {
  const home = await get("/");
  const block = home.match(/<section class="h-notes" id="notes"[\s\S]*?<\/section>/)?.[0] ?? "";
  const acc = block.match(/<div class="panels nacc" data-panels>[\s\S]*?<div class="nstrip"/)?.[0] ?? "";
  const panels = acc.split('<article class="wp').slice(1);
  const want = journal().slice(0, 3);
  assert.equal(panels.length, 3, "three panels");
  panels.forEach((p, i) => {
    const e = want[i], num = String(i + 1).padStart(2, "0");
    assert.equal(p.startsWith(" is-on"), i === 0, `${e.slug}: only the first is open`);
    assert.match(p, new RegExp(`<button type="button" class="wp-tab" aria-expanded="${i === 0}" aria-controls="np-${e.slug}">`), `${e.slug}: a button opens it`);
    assert.ok(p.includes(`<span class="wp-n" aria-hidden="true">${num}</span><span class="wp-name">${e.category}</span>`), `${e.slug}: the spine has its number and series`);
    assert.ok(p.includes(`<a class="wp-link nc-hl" href="/journal/${e.slug}">`), `${e.slug}: the open panel links to the note`);
    assert.ok(p.includes(`${e.category}${e.issue ? " · " + e.issue : ""}`), `${e.slug}: the tag`);
    assert.ok(p.includes(`${e.minutes} min read`), `${e.slug}: reading time`);
    assert.match(p, /<span class="nc-dt">[\s\S]*?\d{1,2} [A-Z][a-z]{2} 20\d\d<\/span>/, `${e.slug}: the date`);
    assert.equal((p.match(/<a /g) || []).length, 1, `${e.slug}: one link`);
  });
  assert.match(read("src/lib/v14-journal.ts"), /export function journalLatest\(n = 3\): string \{\n {2}const list = JOURNAL\.slice\(0, n\);/, "built from JOURNAL, so a new article appears by itself");
  assert.match(read("src/app/route.ts"), /content: journalLatest\(3\)/, "the home route passes the newest three");
  const js = await get("/v14/js/home.js");
  assert.ok(js.includes("$$('[data-panels]').forEach(function (box) {"), "home.js runs every set of panels (the work and the notes)");
});

test("v2 home: the sign-up is one slim strip under the notes, sent by journal.js with the live messages", async () => {
  const home = await get("/");
  const strip = home.match(/<div class="nstrip" id="subscribe">[\s\S]*?<\/form>\s*<\/div>/)?.[0] ?? "";
  assert.ok(strip.includes('<h3 id="sub-h">The Handover, in your inbox each week<span class="stop">.</span></h3>'), "heading");
  assert.ok(strip.includes("The AI news worth your time, in plain English, with one thing to do about each."), "line");
  assert.match(strip, /<form class="subf ns-f" data-sub novalidate/, "the live form hook");
  for (const w of ['data-busy="Sending…"', "Nearly there. Check your inbox for the link to confirm.", 'data-invalid="Please enter a valid email address."', 'data-default="That did not go through. Please try again, or email me instead."', "Hit reply any time. I read them. Unsubscribe in one click."]) assert.ok(strip.includes(w), w);
  assert.doesNotMatch(home, /class="jn-sub h-sub"/, "no separate sign-up section");
  assert.ok(home.includes("/v14/js/journal.js"), "journal.js is loaded on the home page");
});

test("v2 home: the team line and WarrantyOS figures are for the first 24 months", async () => {
  const home = await get("/");
  assert.ok(home.includes('<span class="gbp">£515,000</span><span class="usd">$680,000</span> of revenue for every person on the team, over the first 24 months.'));
  assert.doesNotMatch(home, /same 24 months|last 24 months/);
});
