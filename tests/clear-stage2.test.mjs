// The clear version (Ben's export of 29 Dec 2026), stage 2: the seven inner pages. Run with `npm test` against a running
// copy of the site (BASE_URL, default http://localhost:3000). Read-only: nothing here sends a form.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const get = async (path) => (await fetch(BASE + path)).text();
// The page as a pounds visitor reads it: the dollar copies dropped, the pound ones unwrapped.
const inPounds = (html) => html.replace(/<span class="usd">[^<]*<\/span>/g, "").replace(/<i class="usd">\$<\/i>/g, "").replace(/<span class="gbp">([^<]*)<\/span>/g, "$1").replace(/<i class="gbp">£<\/i>/g, "£");
// Words as read: tags out, a line break is a space.
const text = (html) => html.replace(/<br>/g, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const banner = (html) => html.match(/<section class="bn bn-in[^"]*"[\s\S]*?<\/section>/)?.[0] ?? "";
// Shared by every inner page: opted in, the inner banner with its hundred squares (one red), no numbered labels, no slants.
function innerPage(html, path) {
  assert.match(html, /<body class="v14 [^"]*\bcv\b/, `${path} is in the clear version`);
  assert.match(html, /<link rel="stylesheet" href="\/v14\/css\/clear\.css\?v=[^"]+">/, `${path} loads clear.css`);
  const bn = banner(html);
  assert.ok(bn, `${path} has the inner banner`);
  assert.match(bn, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\)return;s\.classList\.add\('pre'\)/, `${path}: the opening is skipped under reduced motion`);
  const main = html.match(/<main id="main">[\s\S]*?<\/main>/)?.[0] ?? "";
  assert.doesNotMatch(main, /<b(?: class="sig")?>\d\d<\/b> \//, `${path}: no numbered labels`);
  assert.doesNotMatch(html, /class="cut /, `${path}: no slanted section edges`);
  assert.doesNotMatch(html, /\bbbm-[a-z]+/, `${path}: none of the earlier motion classes`);
  return bn;
}
function squares(bn, path) {
  const sq = bn.match(/<div class="bn-sq" aria-hidden="true">([\s\S]*?)<\/div>/)?.[1] ?? "";
  assert.equal((sq.match(/<i[ >]/g) || []).length, 100, `${path}: a hundred squares`);
  assert.equal((sq.match(/<i class="one">/g) || []).length, 1, `${path}: one of them red`);
}
function closing(html, path, headline) {
  const close = html.match(/<div class="cl" id="ask">[\s\S]*?<\/footer>/)?.[0] ?? "";
  assert.ok(close, `${path}: the closing block`);
  const h = close.match(/<h2 class="cl-h[^"]*">([\s\S]*?)<\/h2>/)?.[1] ?? "";
  assert.equal(text(inPounds(h)), headline, `${path}: the closing headline "${headline}"`);
  assert.match(close, /<p class="pen write rise">[^<]+<svg class="mark"/, `${path}: the closing pen note`);
  return close;
}

test("clear stage 2: /work banner, seven cards, client quotes with James's photo, closing", async () => {
  const html = await get("/work");
  const bn = innerPage(html, "/work");
  squares(bn, "/work");
  assert.ok(bn.includes('<h1 class="bn-h" aria-label="Designed, built and run. The work"><span class="bn-t1">Designed, built and run</span> <span class="bn-big"><span class="ln"><span>The work<i class="bn-stop" aria-hidden="true"></i></span></span></span></h1>'), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">My own money first<svg class="mark bn-au"'), "the pen note");
  assert.ok(bn.includes(`<b data-count><span class="gbp">£182M</span><span class="usd">$240M</span></b><span>Combined revenue of the<br>businesses I've built for.</span>`), "£182M, in both currencies");
  const cards = html.match(/<article class="wk[ "][\s\S]*?<\/article>/g) || [];
  assert.equal(cards.length, 7, "seven cards");
  const wos = inPounds(cards[0]);
  assert.ok(wos.includes("<h2>£4.12m revenue in 24 months. Eight people.</h2>"), "the WarrantyOS heading keeps its period");
  assert.ok(wos.includes("Revenue per person,<br>first 24 months"), "its figure is for the first 24 months");
  assert.doesNotMatch(html, /last 24 months/, "never the last 24 months");
  assert.ok(cards[0].includes('<span class="gbp">£4.12m</span><span class="usd">$5.44m</span>') && cards[0].includes('<span class="gbp">£515k</span><span class="usd">$680k</span>'), "WarrantyOS figures in both currencies");
  assert.ok(html.includes('<p class="fxn usd">Earned in pounds. Shown here in dollars at $1.32 to £1.</p>'), "the rate is stated in dollars");
  const clients = html.match(/<section class="w-clients" id="clients">[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(clients.includes('<p class="eyb">Client work · Operators I build for</p>'), "red-dot label");
  assert.ok(clients.includes('src="/v14/img/james-120.webp"') && !/>JB</.test(clients), "James Briers with his photo");
  const close = closing(html, "/work", "What is 1% worth to your business?");
  assert.ok(close.includes('<a class="btn on-dark" href="/one-percent"><span>See what 1% is worth</span>'), "to the calculator");
  assert.ok(close.includes('<button type="button" class="btn sec on-dark" data-bb-book><span>Grab a coffee</span>'), "Grab a coffee opens the booking window");
  const css = await get("/v14/css/work-cards.css");
  assert.doesNotMatch(css, /invert\(/, "the colour logos are not inverted");
});

test("clear stage 2: /method banner, the route, ten areas, the scorecard (one open, no sort), £/$ example, no What it costs", async () => {
  const html = await get("/method");
  const bn = innerPage(html, "/method");
  squares(bn, "/method");
  assert.ok(bn.includes('<span class="bn-t1">Ten questions.</span> <span class="bn-big"><span class="ln"><span>Asked in order<i class="bn-stop"'), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">One area at a time<svg'), "the pen note");
  assert.match(bn, /<a class="btn on-dark" href="\/first-read"><span>Take the first read<\/span>/, "the banner's button");
  assert.doesNotMatch(html, /What it costs|m-cost/, "What it costs is removed");
  assert.ok(html.includes('<p class="eyb">The route · Four stages, seventy-two skills</p>'), "the route's label");
  const cards = html.match(/<article class="m-card rise"[\s\S]*?<\/article>/g) || [];
  assert.equal(cards.length, 10, "ten areas");
  let skills = 0;
  for (const [i, c] of cards.entries()) {
    const chips = (c.match(/<li>/g) || []).length;
    const n = Number(c.match(/<p class="m-card-big">(\d+)<span> skills<\/span>/)?.[1]);
    assert.equal(n, chips, `area ${i + 1}: the skill count is its chips`);
    assert.ok(c.includes("<span>Number tracked</span>"), `area ${i + 1}: number tracked`);
    skills += n;
  }
  assert.equal(skills, 72, "seventy-two skills");
  const box = html.match(/<div class="scd rise" data-scd>[\s\S]*?\n {4}<\/div>\n/)?.[0] ?? "";
  const rows = box.match(/<button type="button" aria-label="[^"]+" class="r[ "][^>]*>/g) || [];
  assert.equal(rows.length, 10, "ten scorecard rows, each a button");
  assert.equal(rows.filter((r) => r.includes('aria-expanded="true"')).length, 1, "one open at first");
  assert.ok(rows[8].includes('aria-expanded="true"') && rows[8].includes("Customer support"), "Customer support is the open one");
  assert.equal((box.match(/<div class="det" id="sd-\d\d"/g) || []).length, 10, "every area's detail is in the HTML");
  assert.equal((box.match(/<div class="det" id="sd-\d\d" hidden>/g) || []).length, 9, "nine hidden");
  assert.ok(box.includes('<p class="here pen write" aria-hidden="true">The work starts here'), "the pen note on the row the work starts at");
  assert.doesNotMatch(html, /data-sort|Sort by/, "no sort control, as the export");
  assert.ok(html.includes('If a 1% lift is worth <span class="sig"><span class="gbp">£8,000</span><span class="usd">$10,000</span></span> to you and the work costs <span class="sig"><span class="gbp">£12,000</span><span class="usd">$15,000</span></span>'), "the example in pounds and dollars");
  assert.match(html, /<script src="\/v14\/js\/method\.js\?v=[^"]+"/, "the page's script");
  assert.doesNotMatch(html, /scorecard\.(css|js)|device\.css/, "the earlier scorecard and device files are gone");
  const close = closing(html, "/method", "Ten areas. A few minutes.");
  assert.ok(close.includes('href="/first-read"><span>Take the first read</span>') && close.includes('href="/one-percent"><span>See what 1% is worth</span>'), "the closing buttons");
});

test("clear stage 2: /one-percent banner, three sliders, the £/$ and mode switches, the live email form, closing", async () => {
  const html = await get("/one-percent");
  const bn = innerPage(html, "/one-percent");
  squares(bn, "/one-percent");
  assert.ok(bn.includes('<span class="bn-t1">What is</span> <span class="bn-big"><span class="ln"><span>1% worth<i class="bn-q" aria-hidden="true">?</i>'), "the headline, ending in a red question mark");
  assert.ok(bn.includes('<p class="bn-note pen write">Your own numbers<svg'), "the pen note");
  const sum = html.match(/<section class="sec sec2 op-sum" id="sum" data-mode="one">[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(sum, "the calculator section, starting on one 1%");
  for (const [id, min, max, step, value] of [["one-t", 1, 100, 1, 10], ["one-m", 2, 30, 1, 10], ["one-x", 2, 15, 0.5, 5]])
    assert.ok(sum.includes(`<input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}">`), `slider ${id}`);
  assert.match(sum, /<div class="seg" role="group" aria-label="Currency"><button type="button" data-cur-set="gbp"[^>]*>£ GBP<\/button><button type="button" data-cur-set="usd"[^>]*>\$ USD<\/button><\/div>/, "the £/$ switch");
  assert.match(sum, /<button type="button" data-mode-set="one" aria-pressed="true">One 1%<\/button><button type="button" data-mode-set="year" aria-pressed="false">1% a month, for a year<\/button>/, "the one 1% / a year switch");
  // every figure is in the page, in both currencies, at the starting values
  assert.ok(sum.includes('<p class="add" data-o="added"><i class="gbp">£</i><i class="usd">$</i><span>100,000</span></p>'), "the result, both signs");
  for (const k of ["ebitda", "valuation", "value", "newValue", "costAdd", "costValue", "priceAdd", "priceValue"])
    assert.match(sum, new RegExp(`data-o="${k}"><i class="gbp">£</i><i class="usd">\\$</i><span>`), `${k} carries both signs`);
  assert.ok(sum.includes("Few businesses manage twelve in a row. This is the ceiling, not the plan."), "the ceiling note for a year");
  assert.ok(sum.includes("Costs are only <b data-o=\"costShare\"><span>90%</span></b> of revenue"), "the live note on why costs add less");
  const form = html.match(/<form class="op-mail" id="op-mail"[\s\S]*?<\/form>/)?.[0] ?? "";
  assert.ok(form && !/action=|mailto:[^"]*\?subject/.test(form.split("st-err")[0]), "the email form sends with the page's script, not a mail app");
  assert.match(form, /<input id="one-mail" name="email" type="email"[^>]*required>/, "the email field");
  for (const s of ["st-bad", "st-busy", "st-ok", "st-err"]) assert.ok(form.includes(`class="${s}"`), `the ${s} line`);
  const js = await get("/v14/js/one-percent.js");
  assert.ok(js.includes("fetch('/api/calc-email'") && js.includes("revenue: v.t * 1e6, margin: v.m, multiple: v.x"), "posts the sum to /api/calc-email");
  assert.match(html, /<button type="button" class="op-harvey" data-bb-chat>Harvey<\/button>/, "Harvey opens from the email section");
  const close = closing(html, "/one-percent", "That's the size of it. Now find where it is.");
  assert.ok(close.includes('href="/contact?route=discovery"><span>Book discovery</span>'), "Book discovery opens the contact form on Discovery");
});

test("clear stage 2: /first-read banner, the card, both live question sets, Not answered, talk, the read and its email", async () => {
  const html = await get("/first-read");
  const bn = innerPage(html, "/first-read");
  squares(bn, "/first-read");
  assert.ok(bn.includes('<span class="bn-t1">Ten areas. A few minutes.</span> <span class="bn-big"><span class="ln"><span>The first read<i class="bn-stop"'), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">No wrong answers<svg'), "the pen note");
  assert.match(bn, /<a class="btn on-dark" href="#read"><span>Start<\/span>/, "Start goes to the card");
  assert.doesNotMatch(html, /About three minutes/, "the export's time: about five minutes");
  assert.ok(html.includes("Eleven steps. About five minutes. No wrong answers."), "about five minutes on the fork");
  assert.match(html, /<meta name="description" content="[^"]*About five minutes/, "and in the description");
  assert.doesNotMatch(html, /class="bar fr-bar"|data-fr-exit|fr-intro/, "no full-screen bar or intro screen any more: the shell's bar and the banner");
  const card = html.match(/<div class="fr rise" data-screen="fork">[\s\S]*?<\/section>\n {4}<\/div>/)?.[0] ?? "";
  assert.ok(card, "the card");
  assert.deepEqual([...card.matchAll(/<div class="fr-route" aria-hidden="true">([\s\S]*?)<\/div>/g)].map((m) => m[1].replace(/<\/?span>/g, "|").replace(/\|+/g, "|")), ["|Direction|Foundations|Customer|Build|Where to start|"], "the progress groups");
  assert.equal((card.match(/<div class="fr-bars"[^>]*>((<i><\/i>){10})<\/div>/) || []).length > 0, true, "ten bars");
  for (const j of ["A", "B"]) {
    const qs = card.match(new RegExp(`<section class="fr-scr fr-q scr" data-s="q" data-j="${j}" data-i="\\d"[\\s\\S]*?</section>`, "g")) || [];
    assert.equal(qs.length, 10, `track ${j}: ten questions`);
    for (const q of qs) {
      assert.match(q, /<button type="button" class="tbtn" data-fr-back>← Back<\/button>/, `${j}: Back on every question`);
      assert.match(q, /<button type="button" class="tbtn" data-fr-skip>Not sure, skip →<\/button>/, `${j}: skip on every question`);
      assert.ok((q.match(/data-g="[spo]"/g) || []).length >= 3, `${j}: graded answers`);
    }
  }
  assert.ok(card.includes("What does success look like in twelve months?") && card.includes("Where do you want the business to be in twelve months?"), "the new-product and running-business questions");
  assert.match(card, /<button type="button" class="btn sec fr-talk" aria-pressed="false" hidden>/, "the mic, shown where the browser can dictate");
  assert.equal((card.match(/<span class="g-n">Not answered<\/span>/g) || []).length, 10, "every area can be Not answered");
  assert.equal((card.match(/<div class="r" role="listitem" data-a="\d" data-g="o"/g) || []).length, 10, "the read as ten scorecard rows");
  assert.ok(card.includes('href="/contact?route=discovery"><span>Book discovery</span>'), "Book discovery opens Discovery");
  assert.match(card, /<form class="fr-mail" id="fr-mail" data-state="idle" hidden novalidate>/, "the email form");
  const js = await get("/v14/js/first-read.js");
  assert.ok(js.includes("var KEY = 'bb:first-read'") && js.includes("sessionStorage.setItem(KEY"), "progress kept in sessionStorage");
  assert.ok(js.includes("fetch('/api/discovery'") && js.includes("form: 'first-read', email: email, journey: S.j, picks: S.picks"), "the read is sent only by email, to /api/discovery");
  closing(html, "/first-read", "Your team, superhuman.");
});

test("clear stage 2: /about photo banner, millions, beliefs, three quotes with James's photo, the move with its clocks, closing", async () => {
  const html = await get("/about");
  const bn = innerPage(html, "/about");
  assert.match(bn, /^<section class="bn bn-in has-photo"/, "the banner with a photograph");
  assert.match(bn, /<picture class="bn-photo"><img src="\/v14\/img\/ben-studio-wide-1400\.webp"[^>]*fetchpriority="high"/, "Ben in the studio, loaded first");
  assert.doesNotMatch(bn, /bn-sq/, "no squares on the photo banner");
  assert.ok(bn.includes(`<span class="bn-t1">Built in York. Now in Orange County.</span> <span class="bn-big"><span class="ln"><span>I'm Ben<i class="bn-stop"`), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">Since 2009<svg'), "the pen note");
  assert.match(bn, /<button type="button" class="btn on-dark" data-bb-book><span>Grab a coffee<\/span>/, "Grab a coffee opens the booking window");
  assert.ok(html.includes("for companies from ten people to ones turning over millions.") && !/billions/.test(html), "turning over millions");
  for (const b of ["The people who ship make the best decisions.", "Your team is the asset. AI takes the grunt work.", "If the numbers don't work, I'll say so in week one."]) assert.ok(html.includes(b), `belief: ${b}`);
  const tm = html.match(/<section class="sec sec2 ab-tm" id="testimonials"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.equal((tm.match(/<figure class="ab-q[ab]/g) || []).length, 3, "three quote cards");
  assert.ok(tm.includes('src="/v14/img/john-120.webp"') && tm.includes('src="/v14/img/james-120.webp"') && !/>JB</.test(tm), "John and James with their photos");
  assert.ok(tm.includes("Nick Wentworth-Stanley DL") && tm.includes('<span class="ab-av" aria-hidden="true">NW</span>'), "Nick with his initials");
  const mv = html.match(/<section class="sec dark ab-mv" id="move"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.equal((mv.match(/data-tz="Europe\/London"/g) || []).length, 1, "the departed clock (York)");
  assert.equal((mv.match(/data-tz="America\/Los_Angeles"/g) || []).length, 1, "the arrived clock (Orange County)");
  assert.ok(mv.includes('<img class="fl-map" src="/v14/img/map-desktop.svg"') && mv.includes('<img class="fl-map" src="/v14/img/map-mobile.svg"'), "the two maps");
  assert.equal((mv.match(/<div class="bbf-plane"/g) || []).length, 2, "the plane on both");
  assert.ok(mv.includes("data-tzd") && mv.includes("most of the year"), "the time difference, worked out by the page");
  assert.deepEqual([...mv.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1]), ["Departure", "In the air", "Arrival"], "three steps");
  assert.match(html, /<link rel="stylesheet" href="\/v14\/css\/flight\.css\?v=/, "the flight's motion");
  assert.doesNotMatch(html, /quotes\.css|motion\.css/, "the earlier quote and motion files are not loaded");
  const close = closing(html, "/about", "Let's grab a coffee.");
  assert.ok(close.includes('data-bb-book><span>Grab a coffee</span>') && close.includes('href="/first-read"><span>Take the first read</span>'), "the closing buttons");
});

test("clear stage 2: /founders photo banner, two ways with prices in both currencies and the £/$ switch, six products, closing", async () => {
  const html = await get("/founders");
  const bn = innerPage(html, "/founders");
  assert.match(bn, /^<section class="bn bn-in has-photo"/, "the banner with a photograph");
  assert.ok(bn.includes('<span class="bn-t1">Building a product</span> <span class="bn-big"><span class="ln"><span>from scratch<i class="bn-q" aria-hidden="true">?</i>'), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">Twenty-six shipped<svg'), "the pen note");
  const ways = html.match(/<section class="sec sec2 fd-ways" id="pricing"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(ways, /data-cur-set="gbp"[^>]*>£ GBP<\/button><button type="button" data-cur-set="usd"[^>]*>\$ USD/, "the £/$ switch");
  assert.ok(ways.includes('<b><span class="gbp">£18,000</span><span class="usd">$23,800</span></b>'), "Project from £18,000 / $23,800");
  assert.ok(ways.includes('<b><span class="gbp">£9,500</span><span class="usd">$12,500</span></b>'), "Subscription from £9,500 / $12,500 a month");
  assert.deepEqual([...ways.matchAll(/<h3 id="[^"]+">([^<]+)<\/h3>/g)].map((m) => m[1]), ["Project", "Subscription"], "the two plans");
  assert.equal((ways.match(/data-bb-book><span>Grab a coffee<\/span>/g) || []).length, 2, "each plan's Grab a coffee opens the booking window");
  const proof = html.match(/<section class="sec dark fd-proof" id="proof"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.equal((proof.match(/<li class="rise"><img src="\/v14\/img\/logo-/g) || []).length, 6, "six products with their logos");
  assert.ok(inPounds(proof).includes("<p>£4.12m revenue in 24 months. Eight people.</p>"), "WarrantyOS keeps its period");
  assert.ok(proof.includes('<span class="gbp">£4.12m</span><span class="usd">$5.44m</span>') && proof.includes('<p class="fxn usd">'), "and shows dollars to dollar visitors, with the rate");
  const close = closing(html, "/founders", "Tell me what you're building.");
  assert.ok(close.includes('href="/work"><span>See the work</span>'), "See the work");
});

test("clear stage 2: /contact banner, the side column, the live form (six types, budget, files, review, real reference), closing", async () => {
  const html = await get("/contact");
  const bn = innerPage(html, "/contact");
  squares(bn, "/contact");
  assert.ok(bn.includes(`<span class="bn-t1">Let's talk</span> <span class="bn-big"><span class="ln"><span>Start here<i class="bn-stop"`), "the headline");
  assert.ok(bn.includes('<p class="bn-note pen write">A reply within one working day<svg'), "the pen note");
  const side = html.match(/<aside class="c-side rise"[\s\S]*?<\/aside>/)?.[0] ?? "";
  for (const [dt, dd] of [["Reply", "Within one working day"], ["Hours", "Mon to Fri, UK and Pacific time"], ["Phone", "+1 (949) 867-0232"]]) assert.ok(side.includes(`<dt>${dt}</dt>`) && side.includes(dd), `side: ${dt}`);
  assert.match(side, /<button type="button" class="link" data-bb-book>Grab a coffee/, "Rather talk it through? opens the booking window");
  const form = html.match(/<form class="cpanel"[\s\S]*?<\/form>/)?.[0] ?? "";
  assert.match(form, /action="\/api\/requests" method="post"/, "the form sends to /api/requests");
  assert.deepEqual([...form.matchAll(/data-route-pick="([a-z]+)"/g)].map((m) => m[1]), ["project", "discovery", "files", "bug", "support", "assets"], "six request types, Discovery second");
  assert.equal((form.match(/<kbd class="ctile-n" aria-hidden="true">[1-6]<\/kbd>/g) || []).length, 6, "keys 1 to 6");
  const budget = form.slice(form.indexOf('data-q="budget"'), form.indexOf('data-q="when"'));
  assert.equal((budget.match(/class="crow" data-opt-gbp=/g) || []).length, 5, "the budget question, five bands");
  assert.ok(budget.includes('<span class="only-disc">For the work the discovery leads to'), "asked on Discovery too");
  assert.match(form, /<input class="sr" type="file" id="c-files" multiple accept="[^"]+">/, "file upload");
  assert.ok(form.includes("Up to 5 files, 25 MB each") && form.includes('data-file-err="max"') && form.includes('data-file-err="size"') && form.includes('data-file-err="type"'), "the file limits and their messages");
  assert.ok(form.includes('<div class="cq" data-q="review" hidden>') && (form.match(/class="cedit"/g) || []).length >= 9, "review with an edit on every answer");
  assert.ok(form.includes('<span class="cdone-ref" data-ref-line hidden>Reference <b data-ref></b></span>') && !/BB-1206/.test(html), "the reference the server returns, not a fixed one");
  assert.match(form, /<span class="ctop-n" data-steps hidden>/, "the step count (not data-count, which clear.js counts up)");
  const js = await get("/v14/js/contact.js");
  assert.ok(js.includes("count = $('[data-steps]', panel)") && js.includes("window.fetch('/api/requests'"), "the script finds the count and sends");
  const close = closing(html, "/contact", "Or grab a coffee.");
  assert.ok(close.includes('data-bb-book><span>Grab a coffee</span>'), "Grab a coffee opens the booking window");
});
