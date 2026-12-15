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
};

type PageMeta = { title: string; description: string; css: string[]; js: string[] };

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

function icon(name: string): string {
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
  let closing = "";
  page = page.replace(/<!--closing-->([\s\S]*?)<!--\/closing-->/, (_m, inner: string) => {
    closing = inner.trim();
    return "";
  });

  const title = esc(meta.title);
  const description = esc(meta.description);
  const tokens: Record<string, string> = {
    name,
    title,
    description,
    head: pageHead({ url: opts.url, noindex: opts.noindex, image: opts.image }, title, description, name === "home"),
    css: meta.css.map((c) => `<link rel="stylesheet" href="${versioned(`/v14/css/${c}.css`)}">`).join("\n"),
    js: meta.js.map((j) => `<script src="${versioned(`/v14/js/${j}.js`)}" defer></script>`).join("\n"),
    main: page.trim(),
    closing,
    year: String(new Date().getFullYear()),
  };
  // Two passes: the shell first (it holds {{main}} and {{closing}}), then the tokens inside the page itself.
  let html = fill(read("shell.html"), tokens);
  html = fill(html, tokens);
  const left = html.match(/\{\{[a-z0-9_./-]+\}\}/i);
  if (left) throw new Error(`v14: unfilled token ${left[0]} in page "${name}"`);
  return html;
}
