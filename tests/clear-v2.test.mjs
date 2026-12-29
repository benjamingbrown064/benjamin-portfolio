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

test("v2 chat: version 2's window, still connected: no preview note, no logo tile, lists escaped, every live part kept", async () => {
  const js = await get("/v14/js/chat.js");
  assert.doesNotMatch(js, /Preview|isn.t connected|preview/, "no preview note: the live window is connected");
  assert.doesNotMatch(js, /bbh-mark|BMARK/, "no logo tile in the bar");
  assert.match(js, /var CHAT = window\.BB_CHAT \|\| \{ endpoint: '\/api\/chat' \};/, "posts to the site's assistant");
  for (const live of ["/api/visitor/code", "/api/visitor", "go_to", "book_coffee", "open_request", "report", "toto:sid", "bb-harvey-1", "showGate", "BBTrack('toto_message')", "trap(e)", "resume"]) assert.ok(js.includes(live), `keeps ${live}`);
  assert.ok(js.includes("<div class=\"bbh-box\">") && js.includes('class="bbh-pen"') && js.includes("Or start with one of these"), "one box with the send button inside; the pen note over the starters");
  assert.doesNotMatch(js, /<b>0' \+ \(i \+ 1\)/, "starters are plain rows, not numbered");
  // the list rendering escapes every line before it is used
  const rich = js.match(/function rich\(t\) \{[\s\S]*?\n {2}\}/)?.[0] ?? "";
  assert.ok(rich, "a list renderer");
  assert.doesNotMatch(rich.replace(/esc\(ln(?:\.replace\(BULLET, ''\))?\)/g, ""), /\+ ln\b|ln \+/, "no unescaped line is added to the markup");
  assert.match(js, /bbh-say">' \+ rich\(m\.text\)/, "Harvey's words go through it");
  assert.match(js, /bbh-you"><span class="bbh-sr">You: <\/span><p>' \+ esc\(m\.text\)/, "the visitor's words are escaped");
  const css = await get("/v14/css/chat.css");
  assert.match(css, /\.bbh\{[^}]*border-radius:18px/, "18px corners");
  assert.match(css, /\.bbh-head\{[^}]*height:56px/, "the slim bar");
  assert.match(css, /\.bbh-hello \.bbh-say\{font-size:21px/, "the first line set larger");
  assert.match(css, /\.bbh-say li::before\{[^}]*background:var\(--bb-signal\)/, "lists with red squares");
  for (const live of [".bbh-gate{", ".bbh-gate input{", ".bbh-gate-err{", ".bbh-report{", ".bbh-nav{"]) assert.ok(css.includes(live), `the live part ${live} is styled`);
  assert.match(css, /@media \(max-width:820px\)\{\n {2}\.bbh\{left:0;right:0;top:0;bottom:auto;width:100%/, "full screen on phones");
});

test("v2 chat: Mansalva (the pen note) is available on every page that opens the chat", async () => {
  const clear = await get("/v14/css/clear.css");
  assert.match(clear, /@font-face\{font-family:'Mansalva'[^}]*url\('\/v14\/fonts\/Mansalva\.woff2'\)/, "clear.css declares it");
  assert.equal((await fetch(BASE + "/v14/fonts/Mansalva.woff2", { method: "HEAD" })).status, 200);
  for (const p of ["/", "/work", "/method", "/journal", "/journal/the-handover-4", "/privacy", "/login", "/work/taskbox", "/no-such-page"]) {
    const html = await get(p);
    assert.ok(/\/v14\/js\/chat\.js/.test(html), `${p} opens the chat`);
    assert.ok(/\/v14\/css\/clear\.css/.test(html) && html.includes('href="/v14/fonts/Mansalva.woff2"'), `${p} loads clear.css and preloads Mansalva`);
  }
});

test("v2 articles: the parts come in version 2's order, for every entry", async () => {
  for (const { slug } of journal()) {
    const html = await get(`/journal/${slug}`);
    const at = (s) => html.indexOf(s);
    const order = [
      ['<section class="bn bn-in ax-bn"', "the banner"],
      ['<nav class="ax-toc"', "the side list"],
      ['<div class="ax-col">', "the reading column"],
      ['<figure class="ax-cover', "the cover, inside the column"],
      ['<div class="ax-body">', "the body"],
      ['<section class="sec sec2 ax-more"', "keep reading"],
      ['<section class="sec pg jx-sub" id="subscribe"', "the sign-up box"],
      ['<div class="cl" id="ask">', "the closing panel"],
    ];
    let last = -1;
    for (const [mark, name] of order) {
      const i = at(mark);
      assert.ok(i > last, `${slug}: ${name} comes next`);
      last = i;
    }
    assert.match(html, /<div class="wrap"><div class="mailrow">/, `${slug}: the sign-up in its grey box`);
    assert.doesNotMatch(html, /Gap · |gapmark|gapbox|class="ax-tz"/, `${slug}: no gap markers, no earlier teasers`);
  }
});

test("v2 Notes page: the series cards, the empty-filter box and the sign-up box", async () => {
  const html = await get("/journal");
  assert.ok(html.includes('<span class="jx-ser-h">The Handover<span class="stop">.</span></span>') && html.includes('<span class="jx-ser-h">The 1<span class="stop">%</span></span>'), "the two series cards");
  assert.ok(html.includes('<p class="jx-empty" id="jn-empty" hidden>Nothing filed under that yet.</p>'), "the empty-filter message, in the page");
  assert.match(html, /<section class="sec pg jx-sub" id="subscribe"[^>]*>\s*<div class="wrap"><div class="mailrow">/, "the sign-up in its box");
  const css = await get("/v14/css/journal.css");
  assert.match(css, /\.jx-empty\{[^}]*border:1\.5px dashed/, "the empty-filter box is dashed");
  assert.match(css, /\.mailrow\{[^}]*border-radius:32px;background:var\(--sec2\)/, "the sign-up box is grey and rounded");
});

test("v2 login: two equal cards, the form with the label Email, the studio photograph, its four views and messages", async () => {
  const html = await get("/login");
  assert.equal((html.match(/<div class="lg-c lg-[lr]">/g) || []).length, 2, "two cards");
  assert.equal((html.match(/<label class="lg-lb" for="lg-em2?">Email<\/label>/g) || []).length, 2, "the label is Email");
  for (const [v, h] of [["signin", "Sign in"], ["reset", "Reset your password"], ["sent", "Check your inbox"], ["in", "Welcome back"]]) assert.match(html, new RegExp(`data-v="${v}"[^>]*>\\s*<p class="eyb">Client area</p>\\s*<h1 class="lg-h" tabindex="-1">${h}<span class="stop">\\.</span></h1>`), `${v}: ${h}`);
  for (const w of ["Enter the email address you use with the studio.", "Enter your password.", "It’s on its way to your inbox. It works once, for the next 15 minutes. Nothing there? Check your spam folder.", "Taking you to your client area.", "Keep me signed in", "Email me a sign-in link", "Send reset link", "← Back to sign in"]) assert.ok(html.includes(w), w);
  assert.match(html, /<img src="\/v14\/img\/ben-studio-wide-1400\.webp"[^>]*alt="Ben in the studio at night"/, "the photograph of Ben in the dark studio");
  assert.ok(html.includes('<div class="lg-r-tx"><p class="eyb">Clients only</p><h2 class="lg-r-h">Everything for your project, in one place<span class="stop">.</span></h2><ul class="lg-chips"><li>Progress</li><li>Files</li><li>Invoices</li><li>Support</li></ul></div>'), "label, headline and tags at the bottom");
  assert.doesNotMatch(html, /ben-study-laptop/, "the earlier photograph is gone");
});
