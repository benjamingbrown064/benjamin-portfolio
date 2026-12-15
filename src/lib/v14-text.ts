// Plain pages in the v14 shell: privacy and terms (bodies in site/content/<name>.html), the short message pages
// (newsletter confirmed, unsubscribe) and the page-not-found page. All use site/v14/pages/text.html and text.css.
import { readFileSync } from "node:fs";
import path from "node:path";
import { esc } from "./site";
import { renderV14 } from "./v14";

function frame(o: { kicker: string; title: string; lede: string; actions?: string; body?: string }): string {
  return `<section class="tx pg" id="top"><div class="wrap"><div class="tx-in">
<span class="tx-k"><i class="sq"></i>${o.kicker}</span>
<h1 class="tx-h">${esc(o.title)}<span class="stop">.</span></h1>
<p class="lede">${esc(o.lede)}</p>${o.actions ? `\n<div class="tx-go">${o.actions}</div>` : ""}${o.body ? `\n<div class="tx-body">\n${o.body}\n</div>` : ""}
</div></div></section>`;
}

/** Privacy or terms: the text from site/content/<file>.html under a short header. */
export function renderV14Text(file: string, opts: { url: string; title: string; description: string; updated: string }): string {
  const body = readFileSync(path.join(process.cwd(), "site", "content", `${file}.html`), "utf8").trim();
  return renderV14("text", {
    url: opts.url,
    title: `${opts.title} · Benjamin Brown®`,
    description: opts.description,
    content: frame({ kicker: `Last updated ${esc(opts.updated)}`, title: opts.title, lede: opts.description, body }),
  });
}

/** A short message page (newsletter confirmed, unsubscribe). Not for search engines. `actions` is trusted markup (buttons, forms). */
export function renderV14Message(opts: { url: string; title: string; lede: string; actions?: string; kicker?: string }): string {
  return renderV14("text", {
    url: opts.url,
    title: `${opts.title} · Benjamin Brown®`,
    description: opts.lede,
    noindex: true,
    content: frame({ kicker: esc(opts.kicker ?? "Notes"), title: opts.title, lede: opts.lede, actions: opts.actions }),
  });
}

/** The page-not-found page (served with status 404 by src/app/[...missing]/route.ts). */
export function renderV14NotFound(): string {
  return renderV14("text", {
    url: "/404",
    title: "Page not found · Benjamin Brown®",
    description: "That page is not here.",
    noindex: true,
    content: frame({
      kicker: "404",
      title: "That page is not here",
      lede: "It may have moved when the site was rebuilt. The work, the method and the contact form are all one step away.",
      actions: `<a class="btn" href="/"><span>Home</span><span class="arr" aria-hidden="true">→</span></a><a class="btn sec" href="/work"><span>The work</span></a><a class="btn sec" href="/contact"><span>Get in touch</span></a>`,
    }),
  });
}
