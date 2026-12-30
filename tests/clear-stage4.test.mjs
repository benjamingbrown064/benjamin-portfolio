// The clear version (Ben's export of 29 Dec 2026), stage 4: Notes (/journal), the eleven articles, the plain pages, the
// 404 and /login. Run with `npm test` against a running copy of the site (BASE_URL, default http://localhost:3000).
// Read-only: nothing here sends a form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const get = async (path) => (await fetch(BASE + path)).text();
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
const text = (html) => decode(html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

// Ben's decision (29 Dec): the filters are by tag, not by category.
const TAGS = {
  "the-handover-4": "the-handover", "the-handover-3": "the-handover", "the-handover-2": "the-handover", "the-handover-1": "the-handover",
  "the-1-percent-voice-first": "guides", "the-1-percent-training-videos": "guides", "the-1-percent-email": "guides",
  "meta-muse-uk": "guides", "enterprise-agent-small-company": "guides",
  "ai-who-works-for-whom": "notes", "ai-answers-my-website": "notes",
};
const SLUGS = Object.keys(TAGS);
// newest first, as JOURNAL lists them
const ORDER = ["the-handover-4", "the-1-percent-voice-first", "ai-who-works-for-whom", "the-handover-3", "the-1-percent-training-videos", "meta-muse-uk", "the-handover-2", "the-1-percent-email", "ai-answers-my-website", "enterprise-agent-small-company", "the-handover-1"];
// The banner's small line and pen note for each article (the series' own, or the category's).
const PENS = { "The Handover": "Weekly AI roundup", "The 1%": "Weekly guide", Journal: "In plain English", Notes: "From the workshop" };

test("clear stage 4: every entry in journal.ts has a tag, and the tag is required", () => {
  const src = read("src/lib/journal.ts");
  assert.match(src, /\n {2}tag: JournalTag;\n/, "tag is a required field");
  assert.match(src, /export const JOURNAL_TAGS = \["Guides", "The Handover", "Notes"\] as const;/, "the three tags, in order");
  const entries = src.split(/\n {2}\{\n/).slice(1);
  assert.equal(entries.length, SLUGS.length, "eleven entries");
  for (const e of entries) {
    const slug = /slug: "([^"]+)"/.exec(e)?.[1];
    const tag = /\n {4}tag: "([^"]+)",/.exec(e)?.[1];
    assert.ok(tag, `${slug} has a tag`);
    assert.equal(tag.toLowerCase().replace(/[^a-z0-9]+/g, "-"), TAGS[slug], `${slug} is filed under ${TAGS[slug]}`);
  }
});

test("clear stage 4: /journal filters by tag, with counts worked out from the entries (All 11, Guides 5, The Handover 4, Notes 2)", async () => {
  const html = await get("/journal");
  const cards = [...html.matchAll(/<li class="ent" data-tag="([a-z-]+)"><a href="\/journal\/([a-z0-9-]+)">/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(cards.map((c) => c[0]), ORDER, "every entry, newest first");
  for (const [slug, tag] of cards) assert.equal(tag, TAGS[slug], `${slug} card carries its tag`);
  const count = (t) => (t === "all" ? cards.length : cards.filter((c) => c[1] === t).length);
  const buttons = [...html.matchAll(/<button type="button" data-tag="([a-z-]+)" aria-pressed="(true|false)">([^<]+) <span>(\d+)<\/span><\/button>/g)].map((m) => [m[1], m[3], +m[4], m[2]]);
  assert.deepEqual(buttons.map((b) => b[1]), ["All", "Guides", "The Handover", "Notes"], "the four filters, in order");
  for (const [key, , n] of buttons) assert.equal(n, count(key), `${key} shows ${count(key)}`);
  assert.deepEqual(buttons.map((b) => b[2]), [11, 5, 4, 2], "today's counts");
  assert.equal(buttons.filter((b) => b[3] === "true").map((b) => b[0]).join(), "all", "All is pressed at first");
  assert.match(html, /<p class="eyb jx-count" id="jn-count" aria-live="polite" data-one="1 entry" data-many="\{n\} entries">11 entries<\/p>/, "the count line");
  // the cards keep their category and issue, and each links to its own article
  assert.ok(html.includes('<span class="m"><b>The Handover · No. 4</b><span>4 Dec 2026</span></span>'), "card label and date");
  assert.ok(html.includes('<span class="m"><b>Journal</b><span>30 Nov 2026</span></span>'), "the maths article keeps its category and live date");
  assert.ok(html.includes('<span class="m"><b>The 1% · No. 3</b><span>2 Dec 2026</span></span>'), "The 1% No. 3 keeps its live date");
  // the script filters on the tags and keeps the earlier filter addresses working
  const js = await get("/v14/js/journal.js");
  assert.ok(js.includes("querySelectorAll('button[data-tag]')") && js.includes("c.getAttribute('data-tag') === tag"), "journal.js filters by data-tag");
  assert.ok(js.includes("var OLD = { 'the-1': 'guides', journal: 'all' };"), "?c=the-1 and ?c=journal still open");
});

test("clear stage 4: /journal is the export's page (banner, latest entry and the two series, entries, sign-up, closing)", async () => {
  const html = await get("/journal");
  assert.match(html, /<body class="v14 page-journal cv">/, "clear version");
  assert.doesNotMatch(html, /motion\.css|notes\.css|class="lbl|class="cut /, "nothing from the earlier look");
  const bn = html.match(/<section class="bn bn-in" id="top"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(bn.includes('<h1 class="bn-h" aria-label="Notes from the workshop"><span class="bn-t1">Notes from</span>'), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">In plain English<svg class="mark bn-au"'), "the pen note");
  assert.ok(bn.includes('<a class="btn on-dark" href="#subscribe"><span>Subscribe</span>'), "Subscribe goes to the sign-up");
  assert.match(html, /<a class="jx-feat rise" href="\/journal\/the-handover-4">[\s\S]*?<span class="sig">Latest<\/span> · The Handover · No\. 4 · 4 Dec 2026/, "the latest entry");
  assert.ok(html.includes('<span class="jx-ser-h">The Handover<span class="stop">.</span></span>') && html.includes('<a class="jx-ser" href="/one-percent">'), "the two series");
  assert.ok(html.includes('<h2 class="rise" id="entries-h">All entries<span class="stop">.</span></h2>'), "All entries.");
  const sub = html.match(/<section class="sec pg jx-sub" id="subscribe"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(sub, /<form class="subf" data-sub novalidate>[\s\S]*<input id="sub-mail" type="email" name="email"/, "the sign-up form");
  assert.ok(sub.includes("data-sub-ok hidden>Nearly there. Check your inbox for the link to confirm.</p>"), "its live messages");
  const cl = html.match(/<div class="cl" id="ask">[\s\S]*?<!--|<div class="cl" id="ask">[\s\S]*?<\/footer>/)?.[0] ?? html;
  assert.ok(html.includes('<h2 class="cl-h rise">What is 1% worth<br>to your business<span class="stop">?</span></h2>'), "the closing headline");
  assert.ok(cl.includes('<button type="button" class="btn sec on-dark" data-bb-book><span>Grab a coffee</span>'), "Grab a coffee opens the booking window");
  assert.ok(html.includes("fetch('/api/subscribe'") || (await get("/v14/js/journal.js")).includes("fetch('/api/subscribe'"), "the form still posts to /api/subscribe");
});

test("clear stage 4: each article has the export's banner, cover, side list, sign-up and closing", async () => {
  const src = read("src/lib/journal.ts");
  for (const slug of SLUGS) {
    const e = src.slice(src.indexOf(`slug: "${slug}"`));
    const title = /title: "([^"]+)"/.exec(e)[1];
    const category = /category: "([^"]+)"/.exec(e)[1];
    const issue = /\n {4}issue: "([^"]+)"/.exec(e.slice(0, e.indexOf("\n  },")))?.[1];
    const small = issue ? `${category} · ${issue}` : category;
    const html = await get(`/journal/${slug}`);
    assert.match(html, /<body class="v14 page-journal-article cv">/, `${slug}: clear version`);
    const bn = html.match(/<section class="bn bn-in ax-bn" id="top" style="--k:[\d.]+;--km:[\d.]+"[\s\S]*?<\/section>/)?.[0] ?? "";
    assert.ok(bn, `${slug}: the banner, with its fitted sizes`);
    assert.ok(bn.includes(`<span class="bn-t1">${small.replace(/&/g, "&amp;")}</span>`), `${slug}: ${small}`);
    assert.ok(text(bn.match(/<span class="bn-big">[\s\S]*?<\/h1>/)[0]).replace(/\s+/g, " ") === title.replace(/[.?]$/, "") + (title.endsWith("?") ? "?" : ""), `${slug}: the headline is the title`);
    assert.ok(bn.includes(`<p class="bn-note pen write">${PENS[category]}<svg`), `${slug}: pen note ${PENS[category]}`);
    assert.match(bn, /<p class="bn-tags"><b>Benjamin Brown<\/b>\d{1,2} [A-Z][a-z]{2} 2026 · \d+ min read/, `${slug}: author, date and reading time`);
    assert.ok(bn.includes('<a class="btn sec on-dark" href="/journal"><span>All notes</span>'), `${slug}: All notes`);
    assert.match(html, /<figure class="ax-cover[^"]*">(<picture>)?(<source [^>]*>)?<img src="\/media\/journal\//, `${slug}: the cover`);
    // the cover sits in the reading column beside the side list (version 2)
    assert.match(html, /<div class="wrap ax-main">\n<nav class="ax-toc"[\s\S]*?<\/nav>\n<div class="ax-col">\n<figure class="ax-cover/, `${slug}: the cover in the reading column`);
    // the side list: built from the article's own sections, each pointing at an id on the page; the article's own
    // number for a numbered section, a small square for the others (version 2)
    const toc = html.match(/<nav class="ax-toc" aria-label="(In this issue|In this article)"><span class="ax-toc-h">\1<\/span>([\s\S]*?)<\/nav>/);
    assert.ok(toc, `${slug}: the side list`);
    assert.equal(toc[1], category === "The Handover" ? "In this issue" : "In this article", `${slug}: its title`);
    const items = [...toc[2].matchAll(/<a href="#([^"]+)">(?:<b>(\d\d)<\/b>|<i aria-hidden="true"><\/i>)<span>([^<]+)<\/span><\/a>/g)];
    assert.ok(items.length >= 5, `${slug}: ${items.length} sections`);
    assert.equal(items.length, (toc[2].match(/<a /g) || []).length, `${slug}: every entry has a number or a square`);
    for (const m of items) assert.match(html, new RegExp(`id="${m[1]}"`), `${slug}: #${m[1]} is on the page`);
    if (slug !== "the-1-percent-training-videos") {
      const h2s = [...html.match(/<div class="ax-body">[\s\S]*<\/article>/)[0].matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1].replace(/<span class="stop" data-ax-add aria-hidden="true">\.<\/span>/, ""));
      assert.deepEqual(items.map((m) => decode(m[3])), h2s.map((h) => text(h).replace(/^\d+\.\s+/, "")), `${slug}: one entry per heading`);
      assert.deepEqual(items.map((m) => m[2] ?? null), h2s.map((h) => { const n = /^\s*<span class="ax-num">(\d+)\. <\/span>/.exec(h); return n ? n[1].padStart(2, "0") : null; }), `${slug}: numbers for numbered sections, squares for the rest`);
    } else assert.deepEqual(items.map((m) => m[2]), ["01", "02", "03", "04", "05", "06", "07"], "The 1% No. 2: its own numbered sections");
    // section headings end with the red full stop, added in the markup, unless they already end in punctuation
    for (const m of html.match(/<div class="ax-body">[\s\S]*<\/article>/)[0].matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)) {
      const own = text(m[1].replace(/<span class="stop" data-ax-add aria-hidden="true">\.<\/span>/, ""));
      assert.equal(m[1].includes('<span class="stop" data-ax-add aria-hidden="true">.</span>'), !/[.?!:;…”’)]$/.test(own), `${slug}: «${own}» ${/[.?!:;…”’)]$/.test(own) ? "keeps its own punctuation" : "gets the red stop"}`);
    }
    const more = html.match(/<section class="sec sec2 ax-more" aria-labelledby="more-h"><div class="wrap">\n<p class="eyb" id="more-h">Keep reading<\/p>\n<ul class="ents two">([\s\S]*?)<\/ul>/);
    assert.ok(more, `${slug}: keep reading`);
    assert.equal((more[1].match(/<li class="ent"/g) || []).length, 2, `${slug}: two entry cards`);
    assert.doesNotMatch(more[1], new RegExp(`href="/journal/${slug}"`), `${slug}: not itself`);
    assert.match(html, /<section class="sec pg jx-sub" id="subscribe"[\s\S]*?<form class="subf" data-sub novalidate>/, `${slug}: the sign-up`);
    // version 2: the site's usual closing panel (the sign-up box sits just above it)
    assert.ok(html.includes('<h2 class="cl-h rise">Your team,<br>superhuman<span class="stop">.</span></h2>') && html.includes('<a class="btn on-dark" href="/first-read"><span>Take the free first read</span>') && html.includes('<button type="button" class="btn sec on-dark" data-bb-book><span>Grab a coffee</span>'), `${slug}: the closing`);
    assert.doesNotMatch(html, /In your inbox<br>each week/, `${slug}: no second sign-up call in the closing`);
  }
});

test("clear stage 4: The Handover's numbered sections carry the export's label (number, count, date) and keep their own words", async () => {
  const html = await get("/journal/the-handover-4");
  // version 2: "01 / 05" on the left, the date on the right, a range read with "to"; the headline ends in the red stop
  assert.ok(html.includes('<p class="ax-sk" data-ax-add aria-hidden="true"><span>01 / 05</span><span>30 Nov to 1 Dec</span></p><h2 id="n1"><span class="ax-num">1. </span>It starts when the work arrives<span class="stop" data-ax-add aria-hidden="true">.</span></h2>'), "section 1");
  assert.ok(html.includes('<p class="ax-sk" data-ax-add aria-hidden="true"><span>05 / 05</span><span>2 Dec</span></p><h2 id="n5">'), "section 5");
  assert.ok(html.includes('<span class="d">30 Nov to 1 Dec</span>') && html.includes('<span class="d">2 to 3 Dec</span>') && html.includes('<span class="d">1 to 3 Dec</span>'), "the list of five reads with to");
  assert.doesNotMatch(html.match(/<div class="ax-body">[\s\S]*<\/article>/)[0], /<span class="d">[^<]*–/, "no dash in a date range");
  assert.ok(html.includes('<p class="ax-first">Last week AI had its first review. <mark class="hl">This week it stopped waiting for a prompt.</mark></p>'), "the standfirst");
  assert.match(html, /<div class="ax-code"><pre><code>Update my routines\.[\s\S]*?<\/code><\/pre><button class="ax-copy" data-done="Copied" type="button">Copy<\/button><\/div>/, "the prompt and its Copy button");
});

test("clear stage 4: every article's text, links and pictures are its file's, unchanged", async () => {
  for (const slug of SLUGS) {
    let file = read(`site/content/journal/${slug}.html`);
    let lead = "";
    file = file.replace(/<!--lead-->([\s\S]*?)<!--\/lead-->/, (_m, inner) => { lead = inner; return ""; });
    const html = await get(`/journal/${slug}`);
    const body = html.match(/<div class="ax-body">\n([\s\S]*)\n<\/div>\n<\/div>\n<\/div>\n<\/article>/)?.[1];
    assert.ok(body, `${slug}: the body`);
    const served = body.replace(/<p class="ax-sk" data-ax-add aria-hidden="true">(?:<span>[^<]*<\/span>)+<\/p>/g, "").replace(/<span class="stop" data-ax-add aria-hidden="true">\.<\/span>/g, "");
    // the one allowed change to the words (Ben, version 2): a date range in the article's own list reads with "to"
    const dated = file.replace(/(<span class="d">)([^<]+)(<\/span>)/g, (_m, a, d, b) => a + d.replace(/\s*–\s*/g, " to ") + b);
    assert.equal(text(served), text(dated), `${slug}: the same words`);
    const links = (s) => [...s.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]).map((h) => (h === "#contact" ? "/contact" : h));
    assert.deepEqual(links(served), links(file), `${slug}: the same links`);
    const pics = (s) => [...s.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*\balt="([^"]*)"/g)].map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual(pics(served), pics(file), `${slug}: the same pictures and descriptions`);
    const codes = (s) => [...s.matchAll(/<code>([\s\S]*?)<\/code>/g)].map((m) => m[1]);
    assert.deepEqual(codes(served), codes(file), `${slug}: the same prompts`);
    if (lead.trim()) assert.ok(html.includes(lead.trim()), `${slug}: the lead block as written`);
  }
});

test("clear stage 4: articles keep their share pictures, structured data, canonical address, own files and the sitemap", async () => {
  const sitemap = await get("/sitemap.xml");
  for (const slug of SLUGS) {
    const html = await get(`/journal/${slug}`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://benjaminbrown\\.co/journal/${slug}">`), `${slug}: canonical`);
    assert.match(html, /<meta property="og:type" content="article">/, `${slug}: og:type`);
    assert.match(html, /<meta property="og:image" content="https:\/\/benjaminbrown\.co\/media\/journal\//, `${slug}: og:image`);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(ld["@type"], "BlogPosting", `${slug}: structured data`);
    assert.equal(ld.mainEntityOfPage, `https://benjaminbrown.co/journal/${slug}`);
    assert.ok(sitemap.includes(`<loc>https://benjaminbrown.co/journal/${slug}</loc>`), `${slug} in the sitemap`);
  }
  const voice = await get("/journal/the-1-percent-voice-first");
  assert.match(voice, /<link rel="stylesheet" href="\/site\/v13\/the-1-percent-voice-first\.css\?v=/, "an article's own stylesheet still loads");
  const sc = await get("/journal/the-1-percent-training-videos");
  assert.match(sc, /<article class="ax sc ax-leadnav" id="article"/, "The 1% No. 2 keeps its showcase class");
  for (const f of ["showcase.css", "gallery.js", "showcase.js"]) assert.ok(sc.includes(`/site/v13/${f}?v=`), `${f} still loads`);
  const gone = await fetch(BASE + "/journal/no-such-entry", { redirect: "manual" });
  assert.equal(gone.status, 307, "an unknown entry (the old site's) goes to the index, as before");
  assert.match(gone.headers.get("location") ?? "", /\/journal$/);
});

test("clear stage 4: the plain pages are in the clear version, with a compact banner and their wording unchanged", async () => {
  for (const [p, file, title] of [["/privacy", "privacy", "Privacy"], ["/terms", "terms", "Terms"]]) {
    const html = await get(p);
    assert.match(html, /<body class="v14 page-text cv">/, `${p}: clear version`);
    assert.match(html, new RegExp(`<section class="bn bn-in bn-tx" id="top" style="--k:[\\d.]+;--km:[\\d.]+" aria-label="Introduction">`), `${p}: compact banner`);
    assert.match(html, /<span class="bn-t1">Last updated \d{1,2} [A-Z][a-z]+ 2026<\/span>/, `${p}: when it was updated`);
    assert.ok(html.includes(`<span class="bn-big"><span class="ln"><span>${title}<i class="bn-stop"`), `${p}: its headline`);
    assert.ok(html.includes(`<div class="tx-body">\n${read(`site/content/${file}.html`).trim()}\n</div>`), `${p}: the wording, as written`);
    assert.doesNotMatch(html, /<meta name="robots" content="noindex/, `${p} is indexed`);
  }
  for (const p of ["/subscribed", "/subscribed?x=1", "/unsubscribed", "/unsubscribe"]) {
    const html = await get(p);
    assert.match(html, /<body class="v14 page-text cv">/, `${p}: clear version`);
    assert.match(html, /<section class="bn bn-in bn-tx bn-msg"/, `${p}: compact banner (version 2: the taller message banner)`);
    assert.match(html, /<meta name="robots" content="noindex/, `${p} is noindex`);
  }
  assert.match(await get("/subscribed"), /<form method="get" action="\/journal"><button class="btn on-dark" type="submit"><span>Read Notes<\/span><span class="arr" aria-hidden="true">→<\/span><\/button><\/form>/, "the button is set for the black banner");
});

test("clear stage 4: an unknown address is still a 404, noindex, in the clear version", async () => {
  const res = await fetch(BASE + "/no-such-page-stage4");
  assert.equal(res.status, 404);
  const html = await res.text();
  assert.match(html, /<body class="v14 page-text cv">/);
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.ok(html.includes('<span class="bn-t1">404</span>') && html.includes("That page is not here"), "its words");
  for (const h of ["/", "/work", "/contact"]) assert.ok(html.includes(`href="${h}"`), `a way to ${h}`);
});

test("clear stage 4: /login is in the clear version, still noindex, still front end only, and not in the sitemap", async () => {
  const res = await fetch(BASE + "/login");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<body class="v14 page-login cv">/, "clear version");
  assert.match(html, /<meta name="robots" content="noindex/, "noindex");
  assert.match(html, /<title>Client area · Sign in · Benjamin Brown®<\/title>/, "its title");
  for (const v of ["signin", "reset", "sent", "in"]) assert.ok(html.includes(`data-v="${v}"`), `the ${v} view`);
  assert.match(html, /<script src="\/v14\/js\/login\.js\?v=[^"]+" defer><\/script>/, "its script");
  const js = await get("/v14/js/login.js");
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/, "nothing is sent anywhere");
  assert.ok(!(await get("/sitemap.xml")).includes("/login"), "not in the sitemap");
  assert.doesNotMatch(await get("/"), /href="\/login"/, "not linked from the home page");
});

test("clear stage 4: figures on cards are capped by their card's width, so they stay inside its padding", async () => {
  const cs = await get("/v14/css/case-study.css");
  assert.ok(cs.includes(".cv .cs-stats li{padding:24px;") && /\.cv \.cs-stats li\{[^}]*container-type:inline-size/.test(cs), "the case-study figure cards are size containers");
  assert.ok(cs.includes("min(clamp(32px,3.61vw,52px),calc(100cqi / 3.05))"), "figures capped at the card's width over 3.05em");
  assert.ok(cs.includes("min(clamp(24px,2.08vw,30px),calc(100cqi / 5.9))"), "figures in words capped too");
  const ab = await get("/v14/css/about.css");
  assert.ok(ab.includes("min(clamp(32px,3.61vw,52px),calc(100cqi / 2.1))"), "/about's figures too");
});

test("clear stage 4: the earlier look is gone (motion.css, the wedge, the look switch's other branch)", async () => {
  assert.equal((await fetch(BASE + "/v14/css/motion.css", { method: "HEAD" })).status, 404, "motion.css removed");
  const base = await get("/v14/css/base.css");
  for (const gone of [".cut{", ".cut-up", ".split{", ".next+.foot"]) assert.ok(!base.includes(gone), `base.css: ${gone} removed`);
  assert.equal((await fetch(BASE + "/v14/css/notes.css", { method: "HEAD" })).status, 404, "notes.css removed (v2: the home page's notes block is in home.css)");
  assert.match(read("src/lib/v14.ts"), /if \(a\.look !== "clear"\) throw new Error/, "a page without look=\"clear\" stops the build");
  for (const p of ["/", "/journal", "/journal/the-handover-4", "/privacy", "/login", "/about"]) assert.doesNotMatch(await get(p), /\bbbm-[a-z]+/, `${p}: no earlier motion classes`);
});
