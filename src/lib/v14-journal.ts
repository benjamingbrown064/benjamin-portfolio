// Notes in the clear version (Ben's export of 29 Dec 2026, notes.html and the-handover.html): the index (/journal) and
// every article (/journal/<slug>), built from JOURNAL in ./journal. The page files hold the static frame and copy
// (site/v14/pages/journal.html and journal-article.html, both look="clear"); this file builds the parts that come from
// the entries. Styles: public/v14/css/journal.css (the index, the sign-up row) and article.css (the article: cover, side
// list, body). Scripts: public/v14/js/journal.js (filters, sign-up) and article.js (side list, copy buttons).
//
// Adding an article: an entry at the top of JOURNAL (with its tag), its body in site/content/journal/<slug>.html, its
// pictures in public/media/journal/<slug>/. The filters on /journal are the tags (JOURNAL_TAGS), counted from the entries.
// The article's banner headline is fitted by src/lib/v14-fit.ts, its pen note is PEN for its category (or the entry's
// own `pen`), and its side list is built from the body's <h2>s. Article bodies are never changed on disk: everything
// added around their text here is marked data-ax-add (left out when the text is compared with an earlier build).
import { readFileSync } from "node:fs";
import path from "node:path";
import facts from "../../site/facts.json";
import { JOURNAL, JOURNAL_TAGS, journalDay, type JournalEntry } from "./journal";
import { esc } from "./site";
import { icon, renderV14 } from "./v14";
import { innerBanner } from "./v14-fit";

const SITE_URL = facts.siteUrl;

/** The pen note in an article's banner, by category, unless the entry has its own `pen`. Every category must have one. */
export const PEN: Record<JournalEntry["category"], string> = {
  "The Handover": "Weekly AI roundup", // the export's
  "The 1%": "Weekly guide",
  Journal: "In plain English",
  Notes: "From the workshop",
  Essay: "From the workshop",
  "Field notes": "From the workshop",
  "Build log": "From the workshop",
};
export function penNote(e: JournalEntry): string {
  return e.pen ?? PEN[e.category];
}

/** The side list's title: "In this issue" for a numbered roundup (the export's), "In this article" for anything else. */
export function sideTitle(e: JournalEntry): string {
  return e.category === "The Handover" ? "In this issue" : "In this article";
}

/* ---------- pictures: width and height read from the file, so every <img> has both ---------- */

const sizes = new Map<string, { w: number; h: number } | null>();
/** Pixel size of a JPEG, PNG or WebP under public/ (null when unknown). */
export function imageSize(src: string): { w: number; h: number } | null {
  const key = src.split("?")[0];
  if (sizes.has(key)) return sizes.get(key) ?? null;
  let out: { w: number; h: number } | null = null;
  try {
    if (!key.startsWith("/")) throw new Error("not local");
    const b = readFileSync(path.join(process.cwd(), "public", key));
    if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") out = { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    else if (b[0] === 0xff && b[1] === 0xd8) {
      let o = 2;
      while (o < b.length - 9) {
        if (b[o] !== 0xff) { o++; continue; }
        const m = b[o + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { out = { w: b.readUInt16BE(o + 7), h: b.readUInt16BE(o + 5) }; break; }
        o += 2 + b.readUInt16BE(o + 2);
      }
    } else if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
      const kind = b.toString("ascii", 12, 16);
      if (kind === "VP8X") out = { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      else if (kind === "VP8 ") out = { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      else if (kind === "VP8L") { const v = b.readUInt32LE(21); out = { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    }
  } catch {
    out = null;
  }
  sizes.set(key, out);
  return out;
}

function wh(src: string): string {
  const s = imageSize(src);
  return s ? ` width="${s.w}" height="${s.h}"` : "";
}

/* ---------- shared bits ---------- */

/** "The Handover · No. 4", or just the category. */
export function kind(e: JournalEntry): string {
  return e.issue ? `${e.category} · ${e.issue}` : e.category;
}

/** Filter key for a tag or category, e.g. "The Handover" → "the-handover", "The 1%" → "the-1". */
export function catKey(category: string): string {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The entry the index features: the newest one not marked noFeature. */
export function featured(): JournalEntry {
  return JOURNAL.find((e) => !e.noFeature) ?? JOURNAL[0];
}

/** How many entries each filter shows, worked out from the entries: All first, then the tags in their order. */
export function tagCounts(): { key: string; label: string; n: number }[] {
  return [
    { key: "all", label: "All", n: JOURNAL.length },
    ...JOURNAL_TAGS.map((t) => ({ key: catKey(t), label: t, n: JOURNAL.filter((e) => e.tag === t).length })),
  ];
}

/* ---------- the home page's notes block: the newest entries as an accordion (home.css .nacc, home.js part 1) ---------- */

/** One panel of the home page's notes accordion, in the work panels' form: a button opens it (the spine, with its
 *  number and series name over a dim grey cover), and the open panel's words are one real link to the note. */
function notePanel(e: JournalEntry, i: number, n: number): string {
  const id = `np-${e.slug}`, num = String(i + 1).padStart(2, "0"), on = i === 0;
  return `<article class="wp${on ? " is-on" : ""}" data-i="${i}">
<img class="wp-img" src="${e.thumb}" alt=""${wh(e.thumb)} loading="lazy" decoding="async">
<div class="wp-shade" aria-hidden="true"></div>
<button type="button" class="wp-tab" aria-expanded="${on}" aria-controls="${id}"><span class="wp-n" aria-hidden="true">${num}</span><span class="wp-name">${esc(e.category)}</span><span class="sr">${e.issue ? `, ${esc(e.issue)}` : ""}: ${esc(e.title)}</span><span class="wp-plus" aria-hidden="true">${icon("plus")}</span></button>
<div class="wp-story" id="${id}">
<img class="nc-cv" src="${e.thumb}" alt=""${wh(e.thumb)} loading="lazy" decoding="async">
<div class="nc-tx">
<div class="wp-top"><span class="tag glass"><i class="sq"></i>${esc(kind(e))}</span><span class="wp-of">${num} / ${String(n).padStart(2, "0")}</span></div>
<div class="nc-bot"><span class="nc-dt"><span class="nc-k">${esc(kind(e))} · </span>${journalDay(e.date)}</span><a class="wp-link nc-hl" href="/journal/${e.slug}">${esc(e.title)}</a><span class="nc-go">${e.minutes} min read <span aria-hidden="true">→</span></span></div>
</div>
</div>
</article>`;
}

/** The newest entries for the home page's notes block, built from JOURNAL, so a new article shows there as soon as
 *  it is added. The first is open. */
export function journalLatest(n = 3): string {
  const list = JOURNAL.slice(0, n);
  return `<div class="panels nacc" data-panels>${list.map((e, i) => notePanel(e, i, list.length)).join("\n")}</div>`;
}

/* ---------- the index (/journal) ---------- */

/** The featured entry, beside the two series cards. */
export function journalFeature(): string {
  const f = featured();
  const label = f === JOURNAL[0] ? "Latest" : "Featured";
  return `<a class="jx-feat rise" href="/journal/${f.slug}">
<span class="jx-feat-img"><img src="${f.cover}" alt="${esc(f.coverAlt)}"${wh(f.cover)} decoding="async"></span>
<span class="jx-feat-tx">
<span class="jx-feat-a"><span class="jx-feat-k"><span class="sig">${label}</span> · ${esc(kind(f))} · ${journalDay(f.date)}</span><span class="jx-feat-t">${esc(f.title)}</span></span>
<span class="jx-feat-b"><span class="jx-feat-d">${esc(f.excerpt)}</span><span class="jx-feat-go">Read the entry · ${f.minutes} min <span aria-hidden="true">→</span></span></span>
</span></a>`;
}

function entCard(e: JournalEntry, i: number): string {
  return `<li class="ent" data-tag="${catKey(e.tag)}"><a href="/journal/${e.slug}">
<span class="im"><img src="${e.thumb}" alt=""${wh(e.thumb)} loading="${i < 3 ? "eager" : "lazy"}" decoding="async"></span>
<span class="m"><b>${esc(kind(e))}</b><span>${journalDay(e.date)}</span></span>
<h3>${esc(e.title)}</h3>
<p>${esc(e.excerpt)}</p>
<span class="rd">${e.minutes} min read <span aria-hidden="true">→</span></span>
</a></li>`;
}

/** "All entries": the head with the tag filters (counts from the entries), the count line, then every entry. */
export function journalEntries(): string {
  const filters = tagCounts()
    .map((c) => `<button type="button" data-tag="${c.key}" aria-pressed="${c.key === "all"}">${esc(c.label)} <span>${c.n}</span></button>`)
    .join("");
  const n = JOURNAL.length;
  // The count line: every wording is in the page, the script only picks one and fills in the number.
  return `<div class="sh jx-sh"><h2 class="rise" id="entries-h">All entries<span class="stop">.</span></h2><div class="jx-filt" role="group" aria-label="Filter entries">${filters}</div></div>
<p class="eyb jx-count" id="jn-count" aria-live="polite" data-one="1 entry" data-many="{n} entries">${n} ${n === 1 ? "entry" : "entries"}</p>
<ul class="ents" id="jn-grid">${JOURNAL.map((e, i) => entCard(e, i)).join("")}</ul>
<p class="jx-empty" id="jn-empty" hidden>Nothing filed under that yet.</p>`;
}

export function renderJournalIndex(): string {
  const html = renderV14("journal", { url: "/journal", content: journalFeature() });
  if (!html.includes("<!--journal:entries-->")) throw new Error("v14: journal.html has no <!--journal:entries--> slot");
  return html.replace("<!--journal:entries-->", () => journalEntries());
}

/* ---------- an article ---------- */

function readBody(slug: string): string {
  return readFileSync(path.join(process.cwd(), "site", "content", "journal", `${slug}.html`), "utf8");
}

function plain(html: string): string {
  return html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function slugify(s: string): string {
  return plain(s).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section";
}

/** A section for the side list: its id, its words, and its own number when the article numbers it ("1. …"). */
type Head = { id: string; text: string; n?: string };

/** "30 Nov–1 Dec" → "30 Nov to 1 Dec" (Ben's version 2: a date range reads with "to", never a dash). */
export function dateRange(d: string): string {
  return d.replace(/\s*[–—-]\s*/g, " to ");
}

/** Prepare a body from site/content/journal (the file is never changed; this only adds around its text):
 *  - ids on the h2s, for the side list;
 *  - a numbered h2 ("1. It starts when the work arrives") gets version 2's label above it ("01 / 05" on the left, in red,
 *    and on the right the date the article's own list gives that section, "30 Nov to 1 Dec"), and its "1. " is kept for
 *    screen readers but not shown (the label carries the number);
 *  - every h2 that does not already end in punctuation gets the red full stop (marked data-ax-add, as the label is);
 *  - date ranges in the article's own list of sections read "30 Nov to 1 Dec" (the only change to the words: the
 *    stage 4 text comparison allows it and nothing else);
 *  - a short first paragraph is marked as the standfirst (the export's display line);
 *  - width/height and lazy loading on every local picture, the Copied word on copy buttons, and the earlier design's
 *    contact links pointed at /contact. */
function prepareBody(body: string): { body: string; heads: Head[] } {
  const heads: Head[] = [];
  const used = new Set<string>([...body.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  // dates from the article's own list of sections (.dg-toc: <a href="#n1">…<span class="d">30 Nov–1 Dec</span>)
  const dates = new Map<string, string>();
  for (const m of body.matchAll(/<a href="#([^"]+)">(?:(?!<\/a>)[\s\S])*?<span class="d">([^<]+)<\/span>/g)) dates.set(m[1], dateRange(m[2].trim()));
  body = body.replace(/(<span class="d">)([^<]+)(<\/span>)/g, (_m, a: string, d: string, b: string) => a + dateRange(d) + b);
  const numbered = [...body.matchAll(/<h2\b[^>]*>\s*\d+\.\s/g)].length;
  body = body.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g, (_m, attrs: string, inner: string) => {
    let id = /\bid="([^"]+)"/.exec(attrs)?.[1];
    if (!id) {
      const base = slugify(inner);
      id = base;
      for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
      used.add(id);
      attrs = `${attrs} id="${id}"`;
    }
    const num = /^(\s*)(\d+)\.\s+/.exec(inner);
    const n = num ? String(+num[2]).padStart(2, "0") : undefined;
    heads.push({ id, text: plain(inner).replace(/^\d+\.\s+/, ""), n });
    // the red full stop, unless the heading already ends in punctuation of its own
    const stop = /[.?!:;…”’)]$/.test(plain(inner)) ? "" : '<span class="stop" data-ax-add aria-hidden="true">.</span>';
    if (!num) return `<h2${attrs}>${inner}${stop}</h2>`;
    const date = dates.get(id);
    const label = `<p class="ax-sk" data-ax-add aria-hidden="true"><span>${n} / ${String(numbered).padStart(2, "0")}</span>${date ? `<span>${esc(date)}</span>` : ""}</p>`;
    return `${label}<h2${attrs}><span class="ax-num">${num[0].trim()} </span>${inner.slice(num[0].length)}${stop}</h2>`;
  });
  // the standfirst: a first paragraph of up to 140 characters
  body = body.replace(/^(\s*)<p>([\s\S]*?)<\/p>/, (m, sp: string, inner: string) => (plain(inner).length <= 140 ? `${sp}<p class="ax-first">${inner}</p>` : m));
  body = body.replace(/<img\b([^>]*?)\s*\/?>/g, (m, attrs: string) => {
    const src = /\bsrc="([^"]+)"/.exec(attrs)?.[1] ?? "";
    let a = attrs;
    if (!/\bwidth=/.test(a) && src.startsWith("/")) a += wh(src);
    if (!/\bloading=/.test(a)) a += ` loading="lazy"`;
    if (!/\bdecoding=/.test(a)) a += ` decoding="async"`;
    return `<img${a}>`;
  });
  // Copy buttons on prompt blocks: the word they show once copied (public/v14/js/article.js).
  body = body.replace(/<button class="ax-copy"(?![^>]*data-done)/g, '<button class="ax-copy" data-done="Copied"');
  // The earlier design opened a contact window from these links; on v14 they go to the contact page.
  body = body.replace(/href="#contact"(\s+data-contact-open)?/g, 'href="/contact"');
  return { body, heads };
}

/** A lead block with its own list of sections (The 1% No. 2's section bar: <nav aria-label="Sections"> with
 *  <a href="#problem"><i>01</i>The problem</a>): those sections, for the side list. */
function leadSections(lead: string): Head[] {
  const nav = /<nav aria-label="Sections">([\s\S]*?)<\/nav>/.exec(lead)?.[1];
  if (!nav) return [];
  return [...nav.matchAll(/<a href="#([^"]+)">(?:<i>([^<]*)<\/i>)?([\s\S]*?)<\/a>/g)].map((m) => ({ id: m[1], text: plain(m[3]), n: m[2] ? plain(m[2]) : undefined }));
}

/** The side list ("In this issue" / "In this article"): every section, its number when the article numbers it and a
 *  small square when it does not; the one being read is marked by article.js. */
export function sideList(e: JournalEntry, heads: Head[]): string {
  const t = sideTitle(e);
  return `<nav class="ax-toc" aria-label="${t}"><span class="ax-toc-h">${t}</span>${heads.map((h) => `<a href="#${h.id}">${h.n ? `<b>${esc(h.n)}</b>` : '<i aria-hidden="true"></i>'}<span>${esc(h.text)}</span></a>`).join("")}</nav>`;
}

/** Everything an article page shows that is built from its entry and body (exported for the tests). */
export function articleParts(slug: string) {
  const i = JOURNAL.findIndex((e) => e.slug === slug);
  if (i < 0) return null;
  const e = JOURNAL[i];
  let raw = readBody(e.slug);
  let lead = "";
  raw = raw.replace(/<!--lead-->([\s\S]*?)<!--\/lead-->/, (_m, inner: string) => { lead = inner.trim(); return ""; }).trim();
  const { body, heads } = prepareBody(raw);
  const fromLead = leadSections(lead);
  return { i, e, lead, body, heads: fromLead.length ? fromLead : heads, leadNav: fromLead.length > 0 };
}

/** A journal entry in the clear version. Returns null for an unknown slug. */
export function renderJournalArticle(slug: string): string | null {
  const parts = articleParts(slug);
  if (!parts) return null;
  const { i, e, lead, body, heads, leadNav } = parts;
  // Keep reading, two entry cards: in a numbered series the previous issue of that series, otherwise the entry before
  // this one in time; then the newest other entry.
  const prevInSeries = e.issue ? JOURNAL.slice(i + 1).find((x) => x.category === e.category) : undefined;
  const next = prevInSeries ?? JOURNAL[i + 1];
  const other = JOURNAL.find((x) => x !== e && x !== next);
  // two cards always: the oldest entry has nothing before it, so the next newest other entry takes that place
  const keep = [next, other].filter((x): x is JournalEntry => !!x);
  for (const x of JOURNAL) if (keep.length < 2 && x !== e && !keep.includes(x)) keep.push(x);

  const hero = e.hero ?? e.cover;
  const heroAlt = e.hero ? e.heroAlt ?? e.coverAlt : e.coverAlt;
  const ld = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: e.title,
    description: e.excerpt,
    datePublished: e.date,
    image: SITE_URL + (e.og ?? e.cover),
    author: { "@type": "Person", name: facts.name, url: SITE_URL },
    mainEntityOfPage: `${SITE_URL}/journal/${e.slug}`,
  };

  const banner = innerBanner({
    small: kind(e),
    title: e.title,
    pen: penNote(e),
    extra: "ax-bn",
    say: `<p class="bn-say">${esc(e.excerpt)}</p>`,
    side: `<p class="bn-tags"><b>${esc(facts.name)}</b>${journalDay(e.date)} · ${e.minutes} min read${e.level ? `<span class="ax-lv">${esc(e.level)}</span>` : ""}</p><a class="btn sec on-dark" href="/journal"><span>All notes</span><span class="arr" aria-hidden="true">←</span></a>`,
  });

  const content = `${banner}
<article class="ax${e.articleClass ? ` ${e.articleClass}` : ""}${leadNav ? " ax-leadnav" : ""}" id="article" aria-label="${esc(e.title)}">
<div class="wrap ax-main">
${sideList(e, heads)}
<div class="ax-col">
<figure class="ax-cover${e.grey ? " grey" : ""}">${e.heroSmall ? `<picture><source media="(max-width:699px)" srcset="${e.heroSmall}"${wh(e.heroSmall)}>` : ""}<img src="${hero}" alt="${esc(heroAlt)}"${wh(hero)} decoding="async" fetchpriority="high">${e.heroSmall ? "</picture>" : ""}${e.credit ? `<figcaption>${esc(e.credit)}</figcaption>` : ""}</figure>${lead ? `\n<div class="ax-lead">\n${lead}\n</div>` : ""}
<div class="ax-body">
${body}
</div>
</div>
</div>
</article>
<section class="sec sec2 ax-more" aria-labelledby="more-h"><div class="wrap">
<p class="eyb" id="more-h">Keep reading</p>
<ul class="ents two">${keep.map((x) => entCard(x, 9)).join("")}</ul>
</div></section>`;

  return renderV14("journal-article", {
    url: `/journal/${e.slug}`,
    title: `${e.title} · Benjamin Brown®`,
    description: e.excerpt,
    image: e.og ?? e.cover,
    ogType: "article",
    css: e.css,
    js: e.js,
    head: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`,
    content,
  });
}
