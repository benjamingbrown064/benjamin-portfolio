// Serves the designed pages. The design is plain HTML, CSS and JS; scripts/import-design.py turns the
// design export into site/pages/*.html with {{tokens}} and <!--block:name--> markers, and this module
// fills them in from site/facts.json and the journal.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import facts from "../../site/facts.json";
import { JOURNAL, journalDate, type JournalEntry } from "./journal";

const SITE_URL = facts.siteUrl;
// The picture shown when a page is shared (public/og/site-make-your-team-superhuman.jpg, made by
// `python3 scripts/v14-og-cards.py --site`). Rename the file when it changes: apps that show
// link previews keep the old picture for as long as the address stays the same.
const SHARE_IMAGE = "/og/site-make-your-team-superhuman.jpg";

export type PageOptions = {
  /** Path of the page on the site, used for the canonical address. */
  url: string;
  title?: string;
  description?: string;
  /** Replace <main>…</main> with this markup (used by the plain text pages). */
  main?: string;
  noindex?: boolean;
  /** Picture for link previews; the site-wide one is used when this is left out. */
  image?: string;
  /** "article" for journal entries. */
  ogType?: string;
};

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** A short fingerprint of a script in public/, added to its address so a changed script is fetched at once
 *  and is not held back by the browser's copy of the old one. */
const versions = new Map<string, string>();
export function versioned(src: string): string {
  let v = versions.get(src);
  if (v === undefined) {
    try {
      v = createHash("md5").update(readFileSync(path.join(process.cwd(), "public", src))).digest("hex").slice(0, 10);
    } catch {
      v = "";
    }
    versions.set(src, v);
  }
  return v ? `${src}?v=${v}` : src;
}

function readPage(name: string): string {
  return readFileSync(path.join(process.cwd(), "site", "pages", `${name}.html`), "utf8");
}

function readContent(name: string): string {
  return readFileSync(path.join(process.cwd(), "site", "content", `${name}.html`), "utf8");
}

/** Keep, drop or replace a <!--block:name-->…<!--/block:name--> region. */
function block(html: string, name: string, replacement: string | null | undefined): string {
  const re = new RegExp(`<!--block:${name}-->([\\s\\S]*?)<!--/block:${name}-->`, "g");
  return html.replace(re, (_m, inner: string) => (replacement === undefined ? inner : (replacement ?? "")));
}

/* Social links: small icons on the footer's brand row, right-aligned (links in site/facts.json). */
const SOCIAL_ICONS: Record<string, string> = {
  X: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.9L18.9 2Zm-1.1 18.2h1.7L8.3 3.7H6.5l11.3 16.5Z"/></svg>`,
  LinkedIn: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002zM7 8.48H3V21h4V8.48zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68z"/></svg>`,
};
const SOCIAL_CSS = `<style>.foot>.w{position:relative}.foot{padding-bottom:104px}.foot-brand{font-size:40px}.foot-soc{position:absolute;right:var(--gut,20px);top:0;height:40px;display:flex;align-items:center;gap:10px}.foot-soc a{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--bone,#fff);color:var(--ink,#1d1d1f);box-shadow:inset 0 0 0 1px var(--line,rgba(0,0,0,.14));transition:background .2s,color .2s}.foot-soc a:hover{background:var(--ink,#1d1d1f);color:var(--bone,#fff)}.foot-soc svg{width:17px;height:17px}.foot-grid{margin-top:52px;padding-top:36px}.foot-grid h4{display:flex;align-items:center;gap:8px;margin-bottom:16px}.foot-grid h4::before{content:'';width:5px;height:5px;border-radius:50%;background:#f5391b;flex:none}.foot-grid .t{font-size:clamp(40px,4.4vw,60px);font-weight:700;letter-spacing:-.05em;line-height:1}.foot-grid a{padding:2px 0}.foot-grid .fs-n{display:block;color:var(--ink,#1d1d1f);font-weight:500;margin-bottom:4px}.foot-grid .fs-a{display:block;color:var(--mute,#6e6e73)}.foot-bot{justify-content:flex-start;margin-top:72px}.foot-bot nav{margin-left:auto}@media(max-width:600px){.foot-bot>span{flex-basis:100%}.foot-bot nav{margin-left:0}.foot-bot .top{margin-left:auto}}@media(max-width:800px){.foot-brand{font-size:26px}.foot-soc{height:26px;gap:8px}.foot-soc a{width:36px;height:36px}.foot-soc svg{width:15px;height:15px}}</style>`;
function footerSocial(): string {
  return ""; // shown as icons on the brand row instead (see socialIcons)
}
function socialIcons(): string {
  const links = facts.social as { label: string; url: string }[];
  if (!links.length) return "";
  return `<span class="foot-soc">${links
    .map((l) => `<a href="${esc(l.url)}" rel="me noopener" target="_blank" aria-label="${esc(l.label)}">${SOCIAL_ICONS[l.label] ?? esc(l.label)}</a>`)
    .join("")}</span>`;
}

/* ---------- journal ---------- */
const ARROW = `<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>`;

function kind(e: JournalEntry): string {
  return e.issue ? `${e.category} · ${e.issue}` : e.category;
}

function meta(e: JournalEntry, withTime: boolean): string {
  return `<span class="jx-meta"><span>${esc(kind(e))}</span><span>${journalDate(e.date)}</span>${withTime ? `<span>${e.minutes} min read</span>` : ""}</span>`;
}

/** Notes page filter for an entry (Ben's Journal Index design, 25 Nov 2026). Must be one of the keys in
 * public/site/v13/journal-index.js CATS. How-to series (The 1%) and plain "Journal" how-tos are Guides. */
function indexCat(e: JournalEntry): string {
  switch (e.category) {
    case "The 1%":
    case "Journal":
      return "guide";
    case "The Handover":
      return "handover";
    case "Essay":
      return "essay";
    case "Field notes":
      return "field";
    case "Build log":
      return "build";
    default:
      return "notes";
  }
}

const INDEX_CATS: [string, string][] = [["all", "All"], ["guide", "Guides"], ["handover", "The Handover"], ["essay", "Essays"], ["notes", "Notes"], ["field", "Field notes"], ["build", "Build logs"]];
const INDEX_PER = 20;

/** One card in the Notes grid. Same markup as card() in journal-index.js, which re-renders the grid in the browser. */
function indexCard(e: JournalEntry, i: number): string {
  const label = kind(e);
  return `<li style="--i:${Math.min(i, 10)}"><a class="jg-card" href="/journal/${e.slug}"><div class="jg-cover${e.grey ? "" : " c"}"><picture><source media="(max-width:760px)" srcset="${e.thumb}"><img src="${e.cover}" alt="" loading="${i < 4 ? "eager" : "lazy"}" decoding="async"></picture></div><span class="jx-meta"><span>${esc(label)}</span><span>${journalDate(e.date)}</span><span>${e.minutes} min read</span></span><h3>${esc(e.title)}</h3><p>${esc(e.excerpt)}</p></a></li>`;
}

/** The journal index (Ben's Journal Index design, 25 Nov 2026): the newest entry large, then every other entry as
 * a two-up card grid with category filters and counts, 20 per page. The first page is rendered here so the page
 * reads without JavaScript; v13/journal-index.js takes over for filtering and paging, fed by the #jg-data list. */
function journalIndex(): string {
  const [first, ...rest] = JOURNAL;
  const counts = new Map<string, number>();
  for (const e of JOURNAL) counts.set(indexCat(e), (counts.get(indexCat(e)) ?? 0) + 1);
  const filters = INDEX_CATS.filter(([k]) => k === "all" || counts.get(k))
    .map(([k, l]) => `<button type="button" data-cat="${k}" aria-pressed="${k === "all"}">${esc(l)} <i>${k === "all" ? JOURNAL.length : counts.get(k)}</i></button>`)
    .join("");
  const data = JOURNAL.map((e, i) => ({
    title: e.title,
    href: `/journal/${e.slug}`,
    cat: indexCat(e),
    series: kind(e),
    date: journalDate(e.date),
    read: `${e.minutes} min read`,
    dek: e.excerpt,
    img: e.cover,
    thumb: e.thumb,
    colour: !e.grey,
    ...(i === 0 ? { featured: true } : {}),
  }));
  const page = rest.slice(0, INDEX_PER);
  return `<section class="jx-sec" data-screen-label="02 Latest entry"><div class="w">
<a class="jx-feat rv" id="jg-feat" href="/journal/${first.slug}"><div class="jx-cover art${first.grey ? " grey" : ""}"><img src="${first.cover}" alt="${esc(first.coverAlt)}" decoding="async"></div>
<div class="jx-ft">${meta(first, true)}<h2 class="h-m">${esc(first.title)}</h2><p>${esc(first.excerpt)}</p><span class="lnk">Read the entry</span></div></a>
</div></section>${rest.length ? `
<section class="jg-sec" id="entries" data-screen-label="03 All entries"><div class="w">
<div class="jg-bar"><h2 class="h-s">All entries</h2><div class="jg-filters" id="jg-filters" role="group" aria-label="Filter entries by category">${filters}</div></div>
<p class="jg-count" id="jg-count" aria-live="polite">${JOURNAL.length} entries</p>
<ul class="jg-grid" id="jg-grid" data-per="${INDEX_PER}">${page.map(indexCard).join("")}</ul>
<p class="jg-empty" id="jg-empty" hidden>Nothing filed under that yet.</p>
<nav class="jg-pages" id="jg-pages" aria-label="Pages" hidden></nav>
</div></section>
<script type="application/json" id="jg-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script src="${versioned("/site/v13/journal-index.js")}" defer></script>` : ""}`;
}

/** Home page: the "Latest journal entry" panel (Ben's Latest panels design, Benjamin (30).zip, 26 Nov 2026): the newest
 *  entry, full-bleed image, date and reading time, title and excerpt. */
function homeLatestJournal(): string {
  const e = JOURNAL.find((x) => !x.noFeature) ?? JOURNAL[0];
  const img = e.panel ?? e.cover;
  return `<a class="lx" href="/journal/${e.slug}"><span class="lx-m"><img src="${img}" alt="${esc(e.panel ? e.panelAlt ?? e.coverAlt : e.coverAlt)}" loading="lazy" decoding="async" style="object-position:${e.panelPos ?? "50% 40%"}"></span><span class="lx-tag"><i></i>Latest journal entry</span><span class="lx-b"><span class="lx-x"><span class="lx-k">${journalDate(e.date)} · ${e.minutes} min read</span><span class="lx-t">${esc(e.title)}</span><span class="lx-s">${esc(e.excerpt)}</span></span><span class="lx-go" aria-hidden="true">${ARROW}</span></span></a>`;
}

/** Home page: the three-card journal section. Shown once there are three entries to fill it. */
function homeJournal(html: string): string {
  if (JOURNAL.length < 3) return block(html, "home_journal", null);
  const posts = JOURNAL.slice(0, 3)
    .map((e) => `<a class="post" href="/journal/${e.slug}"><div class="media img art${e.grey ? " grey" : ""}${e.category === "The Handover" || e.category === "The 1%" ? " lettered" : ""}"><img src="${e.thumb}" alt="" loading="lazy" decoding="async"><span class="tag"><span class="sq"></span>${esc(e.category)}</span></div><h3>${esc(e.title)}</h3><div class="ps"><span class="small">${journalDate(e.date)}</span><span class="small">${e.minutes} min read</span></div></a>`)
    .join("");
  return block(html, "home_journal", undefined).replace(/<div class="posts rv-g">[\s\S]*?<\/div>\s*<\/div>\s*<\/section>/, () => `<div class="posts rv-g">${posts}</div></div></section>`);
}

const JOURNAL_EMPTY = `<section class="jx-sec" data-screen-label="02 Entries"><div class="w"><p class="lede rv">The first entries are being written. Subscribe below and the first one comes to you.</p></div></section>`;

export function renderPage(name: string, opts: PageOptions): string {
  let html = readPage(name);

  if (opts.main !== undefined) {
    html = html.replace(/<main>[\s\S]*<\/main>/, () => `<main>${opts.main}</main>`);
  }
  if (opts.title) {
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(opts.title!)}</title>`);
  }
  if (opts.description) {
    html = html.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${esc(opts.description!)}">`);
  }

  // Journal: nothing invented. Until real entries exist the home page drops its journal blocks and
  // the journal page shows an empty state.
  const hasJournal = JOURNAL.length > 0;
  if (html.includes("<!--block:home_journal-->")) html = hasJournal ? homeJournal(html) : block(html, "home_journal", null);
  html = block(html, "home_latest_journal", hasJournal ? homeLatestJournal() : null);
  html = block(html, "journal_entries", hasJournal ? journalIndex() : JOURNAL_EMPTY);

  const title = (html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? facts.name).trim();
  const description = html.match(/<meta name="description" content="([^"]*)">/)?.[1] ?? "";
  const head = pageHead(opts, title, description, name === "home");
  // The assistant is on every page except the discovery questionnaire, which is a focused full-screen flow.
  // BotID tags the requests that send a form, start a call or send an email code. The assistant is on every page except
  // the discovery questionnaire, which is a focused full-screen flow; the call library itself loads only when a call starts.
  const bodyEnd =
    `<script src="${versioned("/site/v13/site.js")}" defer></script>\n<script src="${versioned("/site/v13/vendor/botid.js")}" defer></script>` +
    (name === "discovery" ? "" : `\n<script src="${versioned("/site/v13/toto.js")}" data-call="${versioned("/site/v13/vendor/call.mjs")}" defer></script>`);

  const tokens: Record<string, string> = {
    head,
    body_end: bodyEnd,
    footer_social: footerSocial(),
    availability: facts.availability,
  };
  for (const [k, v] of Object.entries(facts.prices)) {
    tokens[`price.${k}.gbp`] = v.gbp;
    tokens[`price.${k}.usd`] = v.usd;
  }
  // Social icons on the footer's brand row.
  html = html.replace("Benjamin Brown<sup>®</sup></a>\n<div class=\"foot-grid\">", () => `Benjamin Brown<sup>®</sup></a>${socialIcons()}${SOCIAL_CSS}\n<div class="foot-grid">`);
  html = html.replace(/\{\{([a-z_.]+)\}\}/g, (m, key: string) => (key in tokens ? tokens[key] : m));
  // Hand-written scripts already in the page (for example the "What changes" dialog) get the same fingerprint.
  html = html.replace(/(<script src=")(\/site\/v1[0-9]\/[a-z0-9-]+\.js)(")/g, (_m, pre: string, src: string, post: string) => pre + versioned(src) + post);
  // The home method device's renders and script are replaced in place under the same names when Ben sends a new
  // version, so they are fingerprinted too; otherwise returning visitors keep the old ones for up to a day.
  html = html.replace(/(src=")(\/site\/v13\/method\/[A-Za-z0-9-]+\.(?:js|webp))(")/g, (_m, pre: string, src: string, post: string) => pre + versioned(src) + post);

  // Skip link: the first thing a keyboard reaches, hidden until focused (v13/site.css).
  const mainTag = html.match(/<main\b([^>]*)>/);
  if (mainTag) {
    const id = /\bid="([^"]+)"/.exec(mainTag[1])?.[1];
    if (!id) html = html.replace(mainTag[0], () => `<main id="main"${mainTag[1]}>`);
    html = html.replace(/<body([^>]*)>/, (_m, attrs: string) => `<body${attrs}>\n<a class="skip-link" href="#${id ?? "main"}">Skip to content</a>`);
  }

  const left = html.match(/\{\{[a-z_.]+\}\}/);
  if (left) throw new Error(`Unfilled token ${left[0]} in page "${name}"`);
  return html;
}

/** The <head> tags every page shares: canonical address, link previews, structured data (home only), analytics and
 *  browser error reporting. `title` and `description` are already HTML-escaped. Used by the v14 pages too (src/lib/v14.ts). */
export function pageHead(opts: Pick<PageOptions, "url" | "noindex" | "image" | "ogType">, title: string, description: string, home: boolean): string {
  const canonical = SITE_URL + (opts.url === "/" ? "" : opts.url);
  // Google Tag Manager, on the live domain only so test and preview visits are not counted. Analytics cookies
  // stay off (Consent Mode "denied") until the visitor accepts in the banner (v13/site.js keeps the choice).
  const gtm = (facts as { gtm?: string }).gtm;
  const analytics = gtm
    ? `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}(function(){var c=null;try{c=localStorage.getItem("bb:consent")}catch(e){}gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:c==="granted"?"granted":"denied"});if(!/(^|\\.)benjaminbrown\\.co$/.test(location.hostname))return;dataLayer.push({"gtm.start":new Date().getTime(),event:"gtm.js"});var j=document.createElement("script");j.async=true;j.src="https://www.googletagmanager.com/gtm.js?id=${gtm}";document.head.appendChild(j)})();</script>`
    : "";
  // Browser error reporting: Sentry's loader is tiny and fetches the full reporter only when an error happens.
  const sentryKey = /^https:\/\/([0-9a-f]{32})@/.exec(process.env.SENTRY_DSN ?? "")?.[1];
  const errors = sentryKey
    ? `<script>if(/(^|\\.)benjaminbrown\\.co$/.test(location.hostname)){window.sentryOnLoad=function(){Sentry.init({tracesSampleRate:0,dataCollection:{userInfo:false,cookies:false,httpHeaders:false,httpBodies:[],urlQueryParams:false}})};var s=document.createElement("script");s.src="https://js.sentry-cdn.com/${sentryKey}.min.js";s.crossOrigin="anonymous";document.head.appendChild(s)}</script>`
    : "";
  const person = home
    ? `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebSite", "@id": `${SITE_URL}/#site`, url: SITE_URL, name: facts.name, publisher: { "@id": `${SITE_URL}/#ben` } },
          { "@type": "Person", "@id": `${SITE_URL}/#ben`, name: facts.name, alternateName: "Ben Brown", url: SITE_URL, email: facts.email, image: `${SITE_URL}/site/assets/ben-portrait.jpg`, jobTitle: "Founder and product builder", description, sameAs: (facts.social as { url: string }[]).map((l) => l.url) },
        ],
      }).replace(/</g, "\\u003c")}</script>`
    : "";
  return [
    `<link rel="canonical" href="${canonical}">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    opts.noindex ? `<meta name="robots" content="noindex">` : "",
    `<meta property="og:type" content="${opts.ogType ?? "website"}">`,
    `<meta property="og:site_name" content="${esc(facts.name)}">`,
    `<meta property="og:title" content="${title}">`,
    description ? `<meta property="og:description" content="${description}">` : "",
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${SITE_URL}${opts.image ?? SHARE_IMAGE}">`,
    opts.image ? "" : `<meta property="og:image:width" content="2400">\n<meta property="og:image:height" content="1260">\n<meta property="og:image:alt" content="Benjamin Brown. Make your team superhuman.">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${title}">`,
    description ? `<meta name="twitter:description" content="${description}">` : "",
    `<meta name="twitter:image" content="${SITE_URL}${opts.image ?? SHARE_IMAGE}">`,
    person,
    analytics,
    errors,
  ]
    .filter(Boolean)
    .join("\n");
}

export function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/** A plain text page (privacy, terms) in the article layout. */
export function renderTextPage(file: string, opts: { url: string; title: string; description: string; updated: string }): string {
  const body = readContent(file);
  const main = `
<article class="ax" data-screen-label="01 ${esc(opts.title)}">
<header class="ax-head"><div class="w ax-w">
<span class="jx-meta rv"><span>Last updated ${esc(opts.updated)}</span></span>
<h1 class="ax-t rv">${esc(opts.title)}</h1>
<p class="lede rv">${esc(opts.description)}</p>
</div></header>
<div class="w ax-w ax-body">
${body}
</div>
</article>
`;
  return renderPage("journal-article", {
    url: opts.url,
    title: `${opts.title} · Benjamin Brown®`,
    description: opts.description,
    main,
  });
}

/** A short message page (newsletter confirmed, unsubscribe) in the article layout. Not for search engines. */
export function renderMessagePage(opts: { url: string; title: string; lede: string; body?: string }): string {
  const main = `
<article class="ax" data-screen-label="01 ${esc(opts.title)}">
<header class="ax-head"><div class="w ax-w">
<h1 class="ax-t rv">${esc(opts.title)}</h1>
<p class="lede rv">${esc(opts.lede)}</p>
</div></header>
<div class="w ax-w ax-body">
${opts.body ?? ""}
</div>
</article>
`;
  return renderPage("journal-article", { url: opts.url, title: `${opts.title} · Benjamin Brown®`, description: opts.lede, main, noindex: true });
}

/** A journal entry: its body comes from site/content/journal/<slug>.html. Returns null for an unknown slug.
 *  The body has no "rv" reveal: it needs 5% of the element on screen, which a long article never reaches on a desktop screen. */
export function renderJournalEntry(slug: string): string | null {
  const i = JOURNAL.findIndex((e) => e.slug === slug);
  if (i < 0) return null;
  const e = JOURNAL[i];
  // In a numbered series the link goes to the previous issue of that series; otherwise to the entry before this one in time.
  const prevInSeries = e.issue ? JOURNAL.slice(i + 1).find((x) => x.category === e.category) : undefined;
  const next = prevInSeries ?? JOURNAL[i + 1];
  const nextLabel = prevInSeries ? `Previous in ${e.category}` : "Next entry";
  // An article may carry a lead block (between the cover and the body), marked <!--lead-->…<!--/lead--> in its file.
  let body = readContent(`journal/${e.slug}`);
  let lead = "";
  body = body.replace(/<!--lead-->([\s\S]*?)<!--\/lead-->/, (_m, inner: string) => { lead = inner.trim(); return ""; }).trim();
  const css = (e.css ?? []).map((h) => `<link rel="stylesheet" href="${versioned(h)}">`).join("");
  const js = (e.js ?? []).map((h) => `<script src="${versioned(h)}" defer></script>`).join("");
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
  const main = `
${css}<article class="ax${e.articleClass ? ` ${e.articleClass}` : ""}" data-screen-label="01 Article">
<header class="ax-head"><div class="w ax-w">
<a class="ax-back rv" href="/journal"><span aria-hidden="true">←</span> Notes</a>
<span class="jx-meta rv"><span>${esc(kind(e))}</span><span>${journalDate(e.date)}</span><span>${e.minutes} min read</span></span>${e.level ? `\n<span class="tag line rv" title="Difficulty"><span class="sq"></span>${esc(e.level)}</span>` : ""}
<h1 class="ax-t rv">${esc(e.title)}</h1>
<p class="lede rv">${esc(e.excerpt)}</p>
</div></header>
<div class="w"><figure class="ax-cover art${e.grey ? " grey" : ""} rv">${e.heroSmall ? `<picture><source media="(max-width:700px)" srcset="${e.heroSmall}">` : ""}<img src="${e.hero ?? e.cover}" alt="${esc(e.hero ? e.heroAlt ?? e.coverAlt : e.coverAlt)}" decoding="async" fetchpriority="high">${e.heroSmall ? "</picture>" : ""}</figure>${e.credit ? `<p class="ax-credit">${esc(e.credit)}</p>` : ""}</div>${lead ? `\n${lead}` : ""}
<div class="w ax-w ax-body">
${body}
</div>
<div class="w ax-w"><div class="ax-by rv"><img src="/site/v13/ben-byline.jpg" alt="" width="48" height="48" loading="lazy" decoding="async"><div><b>Ben</b></div></div></div>
</article>
<section class="jx-sub grey" id="subscribe" data-screen-label="02 Subscribe"><div class="w rv">
<span class="eyebrow">Subscribe</span>
<h2 class="h-m">The Handover, in your inbox each week.</h2>
<p class="lede">The AI news worth your time, in plain English, with one thing to do about each. Unsubscribe in one click.</p>
<form class="jx-form" data-sub><input type="email" placeholder="you@company.com" aria-label="Email address" required><button class="btn" type="submit">Subscribe</button></form>
</div></section>
<section class="ax-next" data-screen-label="03 ${next ? "Next entry" : "Notes"}"><div class="w ax-w rv">
${next ? `<span class="eyebrow">${nextLabel}</span><a class="ax-nx" href="/journal/${next.slug}"><span>${esc(next.title)}</span><span class="ar" aria-hidden="true">→</span></a>` : `<span class="eyebrow">Notes</span><a class="ax-nx" href="/journal"><span>All entries</span><span class="ar" aria-hidden="true">→</span></a>`}
${next ? `<a class="lnk" href="/journal">All entries</a>` : ""}
</div></section>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>${js}
`;
  return renderPage("journal-article", {
    url: `/journal/${e.slug}`,
    title: `${e.title} · Benjamin Brown®`,
    description: e.excerpt,
    main,
    image: e.og ?? e.cover,
    ogType: "article",
  });
}
