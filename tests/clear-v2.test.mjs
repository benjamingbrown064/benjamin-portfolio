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

test("v2 short pages: privacy, terms, the 404 and the newsletter messages have the short banner, the legal column and the slim footer", async () => {
  for (const p of ["/privacy", "/terms"]) {
    const html = await get(p);
    assert.match(html, /<section class="bn bn-in bn-tx" id="top"/, `${p}: the short banner`);
    assert.match(html, /<div class="tx-body">/, `${p}: the legal column`);
    assert.match(html, /<footer class="close slim" id="close">/, `${p}: the slim footer`);
  }
  for (const [p, lines] of [["/no-such-page", ["That page", "is not here"]], ["/subscribed", ["You are", "subscribed"]], ["/unsubscribed", ["You are", "unsubscribed"]]]) {
    const res = await fetch(BASE + p);
    const html = await res.text();
    assert.match(html, /<section class="bn bn-in bn-tx bn-msg" id="top" style="--k:([\d.]+);--km:\1"/, `${p}: the message banner, the same lines on every screen`);
    assert.ok(html.includes(`<span class="bn-big">${lines.map((l, i) => `<span class="ln"><span>${l}${i === lines.length - 1 ? '<i class="bn-stop" aria-hidden="true"></i>' : ""}</span></span>`).join("")}</span>`), `${p}: ${lines.join(" / ")}`);
    assert.match(html, /<footer class="close slim" id="close">/, `${p}: the slim footer`);
  }
  for (const p of ["/", "/journal", "/work"]) assert.match(await get(p), /<footer class="close" id="close">/, `${p}: the full closing panel`);
  const css = await get("/v14/css/text.css");
  assert.match(css, /\.bn-tx\{--cap:clamp\(72px,10\.4vw,144px\)\}/, "the headline held to v2's size");
  assert.match(css, /\.cv \.tx-body h2\{[^}]*font-size:clamp\(22px,2vw,26px\)/, "legal headings at v2's size");
  assert.match(css, /\.tx-body li::before\{[^}]*background:var\(--bb-signal\)/, "red squares as bullets");
  // the legal wording is the live text, never v2's sample
  for (const p of ["/privacy", "/terms"]) assert.doesNotMatch(await get(p), /Sample (heading|paragraph|point|text)|sample text/i, `${p}: no sample text`);
});

test("v2 states.html: every message state it draws is on the site with that wording", async () => {
  const pages = { "/": [], "/one-percent": [], "/first-read": [], "/contact": [], "/login": [], "/journal": [] };
  for (const p of Object.keys(pages)) pages[p] = (await get(p)).replace(/&#39;|&rsquo;/g, "'");
  const js = { site: await get("/v14/js/site.js"), contact: await get("/v14/js/contact.js") };
  const want = [
    ["/", ["Hit reply any time. I read them. Unsubscribe in one click.", "Sending…", "Nearly there. Check your inbox for the link to confirm.", "Please enter a valid email address.", "That did not go through. Please try again, or email me instead."]],
    ["/one-percent", ["Sending.", "Sent. Check your inbox.", "That email address does not look right."]],
    ["/first-read", ["Sending.", "Sent. Check your inbox.", "That email address does not look right.", "Not answered", "Areas you skipped show as not answered. They are left out of the read, not counted as open.", "Listening. Press to stop"]],
    ["/contact", ["A name, please, so I know who I'm replying to.", "That email doesn't look right. Check it and try again.", "That's the five. Email anything else after I reply.", "One file is over 25 MB. Share a link to it in your message instead.", "One file is not a type that can be sent here. Share a link to it in your message instead.", "That didn't send.", "Your answers are still here. Or email me at", "It's with me", "A reply within one working day, from a person. A copy of the reference is on its way to your inbox."]],
    ["/login", ["Enter the email address you use with the studio.", "Enter your password.", "Check your inbox", "It’s on its way to your inbox. It works once, for the next 15 minutes. Nothing there? Check your spam folder.", "Welcome back", "Taking you to your client area."]],
    ["/journal", ["Nothing filed under that yet."]],
  ];
  for (const [p, words] of want) for (const w of words) assert.ok(pages[p].includes(w) || pages[p].includes(w.replace(/'/g, "’")) || js.contact.includes(w), `${p}: «${w}»`);
  for (const w of ["OK to use analytics cookies? They show which pages are useful. Nothing is used for advertising.", "No thanks", "Accept", "Privacy"]) assert.ok(js.site.includes(w), `cookie notice: «${w}»`);
  assert.equal((await fetch(BASE + "/states")).status, 404, "the states sheet is not published");
});

test("v2 cookie notice: the small box, with the live consent, storage key and analytics logic unchanged", async () => {
  const js = await get("/v14/js/site.js");
  assert.ok(js.includes("var KEY = 'bb:consent'"), "the answer is still kept under bb:consent");
  assert.ok(js.includes("window.gtag('consent', 'update', { analytics_storage: v === 'granted' ? 'granted' : 'denied' })"), "consent is updated as before");
  assert.ok(js.includes("if (!get(KEY) && typeof window.gtag === 'function' && /(^|\\.)benjaminbrown\\.co$/.test(location.hostname)) setTimeout(show, 1200);"), "asked only of a visitor who has not answered, only on the live site");
  assert.ok(js.includes("bar.querySelector('.yes').addEventListener('click', function () { set('granted'); });") && js.includes("bar.querySelector('.no').addEventListener('click', function () { set('denied'); });"), "Accept grants, No thanks denies");
  assert.ok(js.includes("OK to use analytics cookies? They show which pages are useful. Nothing is used for advertising. <a href=\"/privacy\">Privacy</a>"), "the wording");
  assert.ok(js.includes("var MAIN = 'main .btn:not(.sec), main .sub-btn';") && js.includes("function place()"), "on a phone it lifts clear of the page's main button");
  const home = await get("/");
  assert.ok(home.includes('try{c=localStorage.getItem("bb:consent")}catch(e){}gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:c==="granted"?"granted":"denied"})'), "the page head still starts from the stored answer, denied by default");
  const css = await get("/v14/css/base.css");
  assert.match(css, /\.ck-bar\{position:fixed;left:24px;bottom:24px;z-index:58;width:min\(348px,calc\(100vw - 48px\)\)/, "348px, bottom left");
  assert.match(css, /\.ck-bar \.ck-b\{display:flex;gap:8px;margin-top:14px\}/, "buttons side by side");
  assert.match(css, /@media \(max-width:600px\)\{\n {2}\.ck-bar\{left:12px;bottom:12px;width:calc\(100vw - 24px - 52px - 16px\)/, "on a phone, beside the Harvey button");
});

test("v2 shell: the bar centred, the contact button lit, the tablet bar, outline hover, footer brand link, scroll offset, arrows on every button", async () => {
  const css = await get("/v14/css/base.css");
  assert.match(css, /scroll-padding-top:96px/, "scroll offset");
  assert.match(css, /\.bar-home\{position:relative;left:-10px;width:auto;transform:none;justify-self:center;padding:0 22px\}/, "the wordmark centred on the bar");
  assert.match(css, /\n\.bar-go\{background:#F5F5F7;color:#1D1D1F\}/, "the contact button is lit at every width");
  assert.match(css, /@media \(min-width:821px\) and \(max-width:1099px\)\{\n {2}\.bar\{left:24px;right:24px;display:grid/, "the tablet bar");
  assert.match(css, /\.btn\.sec:hover\{background:var\(--ink\);color:var\(--pg\)/, "outline button hover on light");
  assert.match(css, /\.btn\.sec\.on-dark:hover\{background:rgba\(255,255,255,\.12\);color:#F5F5F7/, "outline button hover on black: a faint wash, light words");
  assert.match(css, /\.foot-lock:focus-visible\{outline:2px solid var\(--bb-signal\)/, "the footer brand link shows its focus");
  for (const p of ["/no-such-page", "/subscribed", "/unsubscribed"]) {
    const html = await get(p);
    for (const m of html.matchAll(/<(a|button) class="btn[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)) assert.ok(m[2].includes('<span class="arr" aria-hidden="true">'), `${p}: «${m[2].replace(/<[^>]+>/g, "")}» has its arrow`);
  }
});

test("v2 method: the scorecard detail in v2's layout, with the real What it means wording for all ten areas", async () => {
  const html = await get("/method");
  const dets = [...html.matchAll(/<div class="det" id="sd-(\d\d)"( hidden)?><div class="det-in"><div class="det-top"><p class="eyb">\1 · [^<]+<\/p><p class="det-gp">Gap to close: \d points?<\/p><\/div><p class="det-why( behind)?">[^<]+<\/p><dl class="det-two"><div><dt>What it means<\/dt><dd>([^<]+)<\/dd><\/div><div><dt>First move<\/dt><dd>[^<]+<\/dd><\/div><\/dl><div class="det-nav">([\s\S]*?)<\/div><\/div><\/div>/g)];
  assert.equal(dets.length, 10, "ten details");
  for (const d of dets) assert.ok(d[4].length > 20 && !/Wording to come|gapmark/.test(d[4]), `${d[1]}: real wording`);
  assert.equal(dets.filter((d) => !d[2]).map((d) => d[1]).join(), "09", "Customer support open first");
  assert.ok(dets[0][5].includes('data-step="-1" disabled>') && dets[9][5].includes('data-step="1" disabled>'), "Previous disabled on the first, Next on the last");
  assert.equal(dets.filter((d) => d[3]).length, (html.match(/<button type="button" aria-label="[^"]*, behind" class="r behind"/g) || []).length, "the why line is red for the rows behind pace");
  assert.doesNotMatch(html, /Wording to come/);
});

test("v2 titles: the home page's browser and share titles follow the new headline (Ben approved)", async () => {
  const home = await get("/");
  const T = "Benjamin Brown® · Make your team superhuman with AI";
  const D = "I make established businesses more profitable with AI. I find what 1% is worth in every area, build it into the work and hand it over to your team. For businesses turning over £3m or more.";
  assert.ok(home.includes(`<title>${T}</title>`), "browser title");
  assert.ok(home.includes(`<meta name="description" content="${D}">`), "description");
  for (const m of ["og:title", "twitter:title"]) assert.ok(home.includes(`content="${T}"`) && new RegExp(`<meta (property|name)="${m}" content="${T}">`).test(home), m);
  for (const m of ["og:description", "twitter:description"]) assert.match(home, new RegExp(`<meta (property|name)="${m}" content="${D.replace(/[.£]/g, (c) => "\\" + c)}">`), m);
  const ld = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld["@graph"].find((x) => x["@type"] === "Person").description, D, "structured data");
  assert.match(home, /<meta property="og:image" content="https:\/\/benjaminbrown\.co\/og\/site-make-your-team-superhuman\.jpg">/, "the new share picture");
  assert.match(home, /<meta property="og:image:alt" content="Benjamin Brown\. Make your team superhuman\.">/, "its description");
  assert.equal((await fetch(BASE + "/og/site-make-your-team-superhuman.jpg", { method: "HEAD" })).status, 200);
  assert.equal((await fetch(BASE + "/og/site.jpg", { method: "HEAD" })).status, 404, "the earlier picture, lettered with the earlier headline, is gone");
  for (const p of ["/", "/work", "/method", "/about", "/journal", "/contact"]) assert.doesNotMatch(await get(p), /1% better, in every area of your business|Agents that make teams superhuman/, `${p}: no earlier headline in its head`);
  const md = read("site/assistant.md");
  assert.doesNotMatch(md, /tap the microphone|start a voice call/, "Harvey's notes do not describe a voice call the window does not have");
});
