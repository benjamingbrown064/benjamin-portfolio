// The v14 site (Ben's design export of 15 Dec 2026, rebuilt as plain server-rendered HTML and hand-written CSS).
// Each page is site/v14/pages/<name>.html: a first-line comment with its title, description and extra files, then the
// page's <main>, then optionally a <!--closing-->…<!--/closing--> block that opens the black closing panel. The shared
// shell (header, menu, footer, chat, booking) is site/v14/shell.html. See docs/v14.md before adding a page.
//
// Tokens a page or the shell can use, filled in here:
//   {{icon.NAME}}           an icon from site/v14/icons/NAME.svg, inline (sized by CSS: class "ic")
//   {{partial.NAME}}        site/v14/partials/NAME (.html or .svg), inline
//   {{price.KEY.gbp|usd}}   a price from site/facts.json
//   {{cur.KEY}}             both prices for KEY, as two spans; the visitor's currency shows (see v14/js/site.js)
//   {{facts.email}} {{facts.availability}} {{year}}
//   {{years}} {{years.word}} {{years.Word}}   years since Ben started building (2009): "17", "seventeen", "Seventeen"
//   {{v.PATH}}              a file in public/ with its fingerprint, e.g. {{v./v14/js/home.js}}
import { readFileSync } from "node:fs";
import path from "node:path";
import facts from "../../site/facts.json";
import { esc, pageHead, versioned } from "./site";

const DIR = path.join(process.cwd(), "site", "v14");

export type V14Options = {
  /** Path of the page on the site, used for the canonical address. */
  url: string;
  noindex?: boolean;
  image?: string;
  ogType?: string;
  /** Override the page file's title and description (pages built in code, such as journal entries). */
  title?: string;
  description?: string;
  /** Extra stylesheets and scripts by full address (e.g. an article's own files under /site/v13/). */
  css?: string[];
  js?: string[];
  /** Markup built in code, put in place of {{content}} in the page file after its tokens are filled (never filled itself). */
  content?: string;
  /** Extra markup at the end of <head> (e.g. structured data). */
  head?: string;
};

type PageMeta = { title: string; description: string; css: string[]; js: string[] };

// The clear version (Ben's export of 29 Dec 2026). Every page says look="clear" on its first line: its <body> gets the
// class "cv" (the new tokens, the narrower column, the new footer) and the shared clear.css and clear.js load before the
// page's own files. Since stage 4 (29 Dec) there is no other look: a page without it stops the build. See docs/v14.md,
// "The clear version".
const CLEAR_CSS = ["/v14/css/clear.css"];
const CLEAR_JS = ["/v14/js/clear.js"];
const CLEAR_HEAD = '<link rel="preload" href="/v14/fonts/Mansalva.woff2" as="font" type="font/woff2" crossorigin>';

const files = new Map<string, string>();
function read(rel: string): string {
  let s = files.get(rel);
  if (s === undefined) {
    s = readFileSync(path.join(DIR, rel), "utf8");
    // Cache only in production, so edits show at once while working locally.
    if (process.env.NODE_ENV === "production") files.set(rel, s);
  }
  return s;
}

export function icon(name: string): string {
  const svg = read(`icons/${name}.svg`);
  const d = [...svg.matchAll(/<path\b([^>]*?)\/?>/g)].map((m) => `<path${m[1].replace(/\s*\/$/, "")}/>`).join("");
  return `<svg class="ic ic-${name}" viewBox="0 0 240 240" fill="currentColor" fill-rule="evenodd" aria-hidden="true" focusable="false">${d}</svg>`;
}

function partial(name: string): string {
  for (const ext of [".html", ".svg"]) {
    try {
      return read(`partials/${name}${ext}`).trim();
    } catch {
      // try the next kind
    }
  }
  throw new Error(`v14: no partial "${name}"`);
}

function attrs(comment: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of comment.matchAll(/([a-z]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

/** The year Ben started building. Every "N years" on the site is worked out from it when the page is built. */
export const SINCE = 2009;
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** 0 to 99 as words, e.g. 17 → "seventeen", 21 → "twenty-one". */
export function numberWord(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
}
/** Whole years since SINCE (the count goes up on 1 January). */
export function yearsBuilding(now = new Date()): number {
  return now.getFullYear() - SINCE;
}

function fill(html: string, tokens: Record<string, string>): string {
  const prices = facts.prices as Record<string, { gbp: string; usd: string }>;
  return html.replace(/\{\{([a-z0-9_./-]+)\}\}/gi, (m, key: string) => {
    if (key in tokens) return tokens[key];
    const [kind, ...rest] = key.split(".");
    const arg = rest.join(".");
    if (kind === "icon") return icon(arg);
    if (kind === "partial") return partial(arg);
    if (kind === "v") return versioned(arg);
    if (kind === "price") {
      const [k, cur] = rest;
      const p = prices[k];
      if (p && (cur === "gbp" || cur === "usd")) return p[cur];
    }
    if (kind === "cur" && prices[arg]) return `<span class="gbp">${prices[arg].gbp}</span><span class="usd">${prices[arg].usd}</span>`;
    if (kind === "facts" && arg === "email") return facts.email;
    if (kind === "facts" && arg === "availability") return facts.availability;
    return m;
  });
}

/** Renders a v14 page in the shared shell. */
export function renderV14(name: string, opts: V14Options): string {
  let page = read(`pages/${name}.html`);
  const first = page.match(/^\s*<!--page\b([\s\S]*?)-->/);
  if (!first) throw new Error(`v14: page "${name}" has no <!--page …--> line`);
  page = page.slice(first[0].length);
  const a = attrs(first[1]);
  const meta: PageMeta = {
    title: a.title ?? facts.name,
    description: a.description ?? "",
    css: (a.css ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    js: (a.js ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  };
  if (a.look !== "clear") throw new Error(`v14: page "${name}" must say look="clear" on its first line (it says ${a.look === undefined ? "nothing" : `"${a.look}"`})`);
  let closing = "";
  page = page.replace(/<!--closing-->([\s\S]*?)<!--\/closing-->/, (_m, inner: string) => {
    closing = inner.trim();
    return "";
  });

  const title = esc(opts.title ?? meta.title);
  const description = esc(opts.description ?? meta.description);
  const years = yearsBuilding();
  const word = numberWord(years);
  const tokens: Record<string, string> = {
    name,
    // a page with no closing block ends in the slim footer (version 2's .close.slim)
    footer: closing ? "close" : "close slim",
    title,
    description,
    head: pageHead({ url: opts.url, noindex: opts.noindex, image: opts.image, ogType: opts.ogType }, title, description, name === "home") + (opts.head ?? ""),
    css: CLEAR_HEAD + "\n" + [...CLEAR_CSS, ...meta.css.map((c) => `/v14/css/${c}.css`), ...(opts.css ?? [])].map((c) => `<link rel="stylesheet" href="${versioned(c)}">`).join("\n"),
    js: [...CLEAR_JS, ...meta.js.map((j) => `/v14/js/${j}.js`), ...(opts.js ?? [])].map((j) => `<script src="${versioned(j)}" defer></script>`).join("\n"),
    look: " cv",
    main: page.trim(),
    closing,
    year: String(new Date().getFullYear()),
    years: String(years),
    "years.word": word,
    "years.Word": word[0].toUpperCase() + word.slice(1),
  };
  // Two passes: the shell first (it holds {{main}} and {{closing}}), then the tokens inside the page itself.
  let html = fill(read("shell.html"), tokens);
  html = fill(html, tokens);
  const hasSlot = html.includes("{{content}}");
  if (opts.content !== undefined && !hasSlot) throw new Error(`v14: page "${name}" has no {{content}} for its content`);
  const left = html.replace("{{content}}", "").match(/\{\{[a-z0-9_./-]+\}\}/i);
  if (left) throw new Error(`v14: unfilled token ${left[0]} in page "${name}"`);
  // Markup built in code goes in last, so nothing in it is read as a token.
  return hasSlot ? html.replace("{{content}}", () => opts.content ?? "") : html;
}
