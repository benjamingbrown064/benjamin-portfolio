// Notes on the v14 design: the index (/journal) and every article (/journal/<slug>), built from JOURNAL in ./journal.
// The page files hold the static frame and copy (site/v14/pages/journal.html and journal-article.html); this file
// builds the parts that come from the entries. Styles: public/v14/css/journal.css and article.css (the article body
// styles, ported from the earlier design so every body in site/content/journal/ reads as before). Scripts:
// public/v14/js/journal.js (filters, subscribe) and article.js (contents, copy buttons, subscribe).
//
// Adding an article stays: an entry at the top of JOURNAL, its body in site/content/journal/<slug>.html, its pictures
// in public/media/journal/<slug>/. Categories, filters and counts come from the entries, so a new category shows up
// as a new filter by itself.
import { readFileSync } from "node:fs";
import path from "node:path";
import facts from "../../site/facts.json";
import { JOURNAL, journalDate, type JournalEntry } from "./journal";
import { esc } from "./site";
import { renderV14 } from "./v14";

const SITE_URL = facts.siteUrl;

/** One line under a series name, shown on the article (e.g. "The Handover · No. 4 · Weekly AI roundup"). */
const SERIES_NOTE: Record<string, string> = { "The Handover": "Weekly AI roundup", "The 1%": "Weekly guide" };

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

/** Filter key for a category, e.g. "The 1%" → "the-1". */
export function catKey(category: string): string {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The entry the index features: the newest one not marked noFeature. */
export function featured(): JournalEntry {
  return JOURNAL.find((e) => !e.noFeature) ?? JOURNAL[0];
}

/** Title with the signal-red full stop the design ends headlines with ("…asked." with a red dot). */
function titleStop(t: string): string {
  const s = esc(t);
  if (/[.]$/.test(s)) return `${s.slice(0, -1)}<span class="stop">.</span>`;
  if (/[?!]$/.test(s)) return `${s.slice(0, -1)}<span class="stop">${s.slice(-1)}</span>`;
  return `${s}<span class="stop">.</span>`;
}

const MARK = `<svg viewBox="48 48 304 304" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M324.8 53.0 L323.2 50.9 L321.2 49.3 L318.7 48.3 L316.2 48.0 L58.0 48.0 L55.4 48.3 L53.0 49.3 L50.9 50.9 L49.3 53.0 L48.3 55.4 L48.0 58.0 L48.0 193.4 L48.3 195.4 L48.0 197.4 L48.0 342.0 L48.3 344.6 L49.3 347.0 L50.9 349.1 L53.0 350.7 L55.4 351.7 L58.0 352.0 L342.0 352.0 L344.6 351.7 L347.0 350.7 L349.1 349.1 L350.7 347.0 L351.7 344.6 L352.0 342.0 L352.0 212.1 L264.6 195.4 L326.2 183.7 L326.2 58.0 L325.8 55.4ZM250.2 112.7 L250.2 130.7 L148.3 130.7 L148.3 112.7ZM148.3 264.7 L276.0 264.7 L276.0 282.7 L148.3 282.7Z"/></svg>`;

/* ---------- the index ---------- */

function card(e: JournalEntry, i: number, eager = 3): string {
  return `<li class="jn-card" data-cat="${catKey(e.category)}"><a href="/journal/${e.slug}">
<span class="jn-img"><img src="${e.thumb}" alt=""${wh(e.thumb)} loading="${i < eager ? "eager" : "lazy"}" decoding="async"></span>
<span class="jn-meta"><span>${esc(kind(e))}</span><span>${journalDate(e.date)}</span></span>
<span class="jn-t">${esc(e.title)}</span>
<span class="jn-d">${esc(e.excerpt)}</span>
<span class="jn-r">${e.minutes} min read <span aria-hidden="true">→</span></span>
</a></li>`;
}

/** The featured entry (inside the page's top grid, next to the two series cards). */
export function journalFeature(): string {
  const f = featured();
  const label = f === JOURNAL[0] ? "Latest" : "Featured";
  return `<a class="jn-feat bbm-in" href="/journal/${f.slug}">
<span class="jn-feat-img"><img src="${f.cover}" alt="${esc(f.coverAlt)}"${wh(f.cover)} fetchpriority="high" decoding="async"></span>
<span class="jn-feat-tx">
<span class="jn-feat-a"><span class="jn-feat-k"><span class="sig">${label}</span> · ${esc(kind(f))}<span class="jn-feat-dt"> · ${journalDate(f.date)}</span></span><span class="jn-feat-rt">${f.minutes} min read</span>
<span class="jn-feat-t">${esc(f.title)}</span></span>
<span class="jn-feat-b"><span class="jn-feat-d">${esc(f.excerpt)}</span><span class="jn-feat-go">Read the entry<span class="jn-feat-min"> · ${f.minutes} min</span> <span aria-hidden="true">→</span></span></span>
</span></a>`;
}

/** "All entries": filters built from the entries' own categories (with counts), then every entry as a card. */
export function journalEntries(): string {
  const cats: { key: string; label: string; n: number }[] = [];
  for (const e of JOURNAL) {
    const k = catKey(e.category);
    const c = cats.find((x) => x.key === k);
    if (c) c.n++;
    else cats.push({ key: k, label: e.category, n: 1 });
  }
  const n = JOURNAL.length;
  const filters = [{ key: "all", label: "All", n }, ...cats]
    .map((c) => `<button type="button" data-cat="${c.key}" aria-pressed="${c.key === "all"}">${esc(c.label)}<span class="jn-n">${c.n}</span></button>`)
    .join("");
  // The count line: every wording is in the page, the script only picks one and fills in the number.
  return `<div class="jn-bar">
<div class="jn-bar-a"><h2 class="jn-h" id="entries-h">All entries<span class="stop">.</span></h2><span class="jn-count" id="jn-count" aria-live="polite" data-one="1 entry" data-many="{n} entries">${n} ${n === 1 ? "entry" : "entries"}</span></div>
<div class="jn-filters" role="group" aria-label="Filter entries">${filters}</div>
</div>
<ul class="jn-grid" id="jn-grid">${JOURNAL.map((e, i) => card(e, i)).join("")}</ul>
<p class="jn-empty" id="jn-empty" hidden>Nothing filed under that yet.</p>`;
}

/** The newest entries as Notes cards, for the home page's notes strip (pictures load lazily: it sits low on the page).
 *  Built from JOURNAL, so a new article shows here as soon as it is added. */
export function journalLatest(n = 3): string {
  return `<ul class="jn-grid">${JOURNAL.slice(0, n).map((e, i) => card(e, i, 0)).join("")}</ul>`;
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

/** Prepare a body from site/content/journal: ids on the h2s (for the contents list), width/height and lazy loading on
 *  every local picture, and the earlier design's contact links pointed at /contact. Returns the body and its h2s. */
function prepareBody(body: string): { body: string; heads: { id: string; text: string }[] } {
  const heads: { id: string; text: string }[] = [];
  const used = new Set<string>([...body.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  body = body.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g, (m, attrs: string, inner: string) => {
    let id = /\bid="([^"]+)"/.exec(attrs)?.[1];
    if (!id) {
      const base = slugify(inner);
      id = base;
      for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
      used.add(id);
      attrs = `${attrs} id="${id}"`;
    }
    heads.push({ id, text: plain(inner) });
    return `<h2${attrs}>${inner}</h2>`;
  });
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

function teaser(x: JournalEntry, label: string): string {
  return `<a class="ax-tz" href="/journal/${x.slug}"><img src="${x.thumb}" alt=""${wh(x.thumb)} loading="lazy" decoding="async"><span><span class="ax-tz-k">${label}</span><span class="ax-tz-t">${esc(x.title)}</span></span></a>`;
}

/** A journal entry on the v14 design. Returns null for an unknown slug. */
export function renderJournalArticle(slug: string): string | null {
  const i = JOURNAL.findIndex((e) => e.slug === slug);
  if (i < 0) return null;
  const e = JOURNAL[i];
  // In a numbered series the first link goes to the previous issue of that series; otherwise to the entry before this one in time.
  const prevInSeries = e.issue ? JOURNAL.slice(i + 1).find((x) => x.category === e.category) : undefined;
  const next = prevInSeries ?? JOURNAL[i + 1];
  const nextLabel = prevInSeries ? `<span aria-hidden="true">←</span> Previous · ${esc(prevInSeries.issue ?? prevInSeries.category)}` : "Next entry";
  // The second link: the newest other entry ("Also this week" when it came out within a week of this one).
  const other = JOURNAL.find((x) => x !== e && x !== next);
  const days = other ? Math.abs(Date.parse(other.date) - Date.parse(e.date)) / 864e5 : 99;
  const otherLabel = other ? `${days <= 6 ? "Also this week" : JOURNAL[0] === other ? "Latest" : "Also in Notes"} · ${esc(other.category)}` : "";

  // An article may carry a lead block (between the picture and the body), marked <!--lead-->…<!--/lead--> in its file.
  // It goes straight into the article, unwrapped, so a sticky bar in it (The 1% No. 2) sticks for the whole article.
  let raw = readBody(e.slug);
  let lead = "";
  raw = raw.replace(/<!--lead-->([\s\S]*?)<!--\/lead-->/, (_m, inner: string) => { lead = inner.trim(); return ""; }).trim();
  const { body, heads } = prepareBody(raw);
  const toc = !e.articleClass && heads.length >= 3;
  const tocLabel = e.category === "The Handover" ? "In this issue" : "In this piece";

  const hero = e.hero ?? e.cover;
  const heroAlt = e.hero ? e.heroAlt ?? e.coverAlt : e.coverAlt;
  const note = SERIES_NOTE[e.category];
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

  const content = `<article class="ax pg${e.articleClass ? ` ${e.articleClass}` : ""}${toc ? " ax-has-toc" : ""}" id="top">
<header class="wrap ax-head">
<a class="ax-back" href="/journal"><span aria-hidden="true">←</span> Notes</a>
<div class="ax-hd">
<p class="ax-k"><span class="sig">${esc(e.category)}</span>${e.issue ? ` · ${esc(e.issue)}` : ""}${note ? ` · ${esc(note)}` : ""}</p>
<h1 class="ax-t">${titleStop(e.title)}</h1>
<p class="ax-lede">${esc(e.excerpt)}</p>
<div class="ax-by"><span class="ax-mk">${MARK}</span><span class="ax-by-tx"><b>${esc(facts.name)}</b><span>${journalDate(e.date)} · ${e.minutes} min read</span></span>${e.level ? `<span class="ax-lv" title="Difficulty"><i class="sq"></i>${esc(e.level)}</span>` : ""}</div>
</div>
</header>
<figure class="ax-hero${e.grey ? " grey" : ""}">${e.heroSmall ? `<picture><source media="(max-width:699px)" srcset="${e.heroSmall}"${wh(e.heroSmall)}>` : ""}<img src="${hero}" alt="${esc(heroAlt)}"${wh(hero)} decoding="async" fetchpriority="high">${e.heroSmall ? "</picture>" : ""}${e.credit ? `<figcaption>${esc(e.credit)}</figcaption>` : ""}</figure>${lead ? `\n${lead}` : ""}
<div class="ax-main">
${toc ? `<nav class="ax-toc" aria-label="${tocLabel}"><span class="ax-toc-h">${tocLabel}</span>${heads.map((h, n) => `<a href="#${h.id}"><span>${String(n + 1).padStart(2, "0")}</span>${esc(h.text.replace(/^\d+\.\s+/, ""))}</a>`).join("")}</nav>\n` : ""}<div class="ax-body">
${body}
</div>
</div>
</article>
<div class="cut cut-up to-sec2" aria-hidden="true"></div>
<section class="sec2 ax-more" aria-label="Keep reading"><div class="wrap">
<span class="ax-more-k">Keep reading</span>
<div class="ax-more-g">
${next ? teaser(next, nextLabel) : ""}${other ? teaser(other, otherLabel) : ""}
</div>
<a class="ax-all" href="/journal">All entries <span aria-hidden="true">→</span></a>
</div></section>
<div class="cut cut-down to-black" aria-hidden="true"></div>`;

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
