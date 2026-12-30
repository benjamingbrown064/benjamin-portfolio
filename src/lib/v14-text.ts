// Plain pages in the clear version: privacy and terms (bodies in site/content/<name>.html), the short message pages
// (newsletter confirmed, unsubscribe) and the page-not-found page. All use site/v14/pages/text.html (look="clear") and
// text.css: a compact inner banner (src/lib/v14-fit.ts fits its headline, as the articles' are) and, for privacy and
// terms, the text in a readable column under it. The wording of the legal pages is in their files and is not changed here.
import { readFileSync } from "node:fs";
import path from "node:path";
import { esc } from "./site";
import { renderV14 } from "./v14";
import { innerBanner } from "./v14-fit";

/** Buttons and forms written for a light page, set for the banner's black ground. */
function onDark(actions: string): string {
  return actions.replace(/class="btn( sec)?"/g, (_m, sec: string | undefined) => `class="btn${sec ?? ""} on-dark"`);
}

function frame(o: { small: string; title: string; lede: string; actions?: string; body?: string }): string {
  const banner = innerBanner({
    small: o.small,
    title: o.title,
    extra: o.body ? "bn-tx" : "bn-tx bn-msg", // a message page (no text under it) is v2's taller .msg banner
    narrow: !o.body,
    say: `<p class="bn-say">${esc(o.lede)}</p>`,
    side: o.actions ? onDark(o.actions) : undefined,
  });
  return o.body ? `${banner}\n<section class="sec pg tx" aria-label="${esc(o.title)}"><div class="wrap"><div class="tx-body">\n${o.body}\n</div></div></section>` : banner;
}

/** Privacy or terms: the text from site/content/<file>.html under a compact banner. */
export function renderV14Text(file: string, opts: { url: string; title: string; description: string; updated: string }): string {
  const body = readFileSync(path.join(process.cwd(), "site", "content", `${file}.html`), "utf8").trim();
  return renderV14("text", {
    url: opts.url,
    title: `${opts.title} · Benjamin Brown®`,
    description: opts.description,
    content: frame({ small: `Last updated ${opts.updated}`, title: opts.title, lede: opts.description, body }),
  });
}

/** A short message page (newsletter confirmed, unsubscribe). Not for search engines. `actions` is trusted markup (buttons, forms). */
export function renderV14Message(opts: { url: string; title: string; lede: string; actions?: string; kicker?: string }): string {
  return renderV14("text", {
    url: opts.url,
    title: `${opts.title} · Benjamin Brown®`,
    description: opts.lede,
    noindex: true,
    content: frame({ small: opts.kicker ?? "Notes", title: opts.title, lede: opts.lede, actions: opts.actions }),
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
      small: "404",
      title: "That page is not here",
      lede: "It may have moved when the site was rebuilt. The work, the method and the contact form are all one step away.",
      actions: `<a class="btn" href="/"><span>Home</span><span class="arr" aria-hidden="true">→</span></a><a class="btn sec" href="/work"><span>The work</span><span class="arr" aria-hidden="true">→</span></a><a class="btn sec" href="/contact"><span>Get in touch</span><span class="arr" aria-hidden="true">→</span></a>`,
    }),
  });
}
