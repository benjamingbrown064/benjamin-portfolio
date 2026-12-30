// The frame of every client area and studio page, from the approved sample (public/client-area until 30 Dec 2026).
// Every value that comes from the database or a person goes through esc(). Nothing is ever put into a script.
import { ACCOUNT, FILES, FOOTER, MESSAGES, OVERVIEW, PROGRESS, SYMBOLS, THEME } from "./icons";

export function esc(v: unknown): string {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
/** Plain text with its line breaks kept. */
export function para(v: unknown): string {
  return esc(v).replace(/\n/g, "<br>");
}

const TZ = "Europe/London";
export function day(v: string | null | undefined, withYear = false): string {
  if (!v) return "";
  const d = new Date(v.length === 10 ? `${v}T12:00:00Z` : v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: TZ });
}
export function when(v: string | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date().toLocaleDateString("en-GB", { timeZone: TZ }) === d.toLocaleDateString("en-GB", { timeZone: TZ });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  return today ? `Today, ${time}` : `${day(v)}, ${time}`;
}
export function ago(v: string | null | undefined): string {
  if (!v) return "not yet";
  const days = Math.floor((Date.now() - new Date(v).getTime()) / 86400000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
export function longDay(d = new Date()): string {
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
}

export const ARROW = '<span aria-hidden="true">→</span>';
export const LINK_ARROW = '<svg viewBox="0 0 240 240" aria-hidden="true"><use href="#i-arrow"/></svg>';

function head(title: string, extra = ""): string {
  return `<!doctype html>
<html lang="en-GB" data-no-cookie>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${esc(title)} · Benjamin Brown</title>
<link rel="stylesheet" href="/portal/css/site.css">
<link rel="stylesheet" href="/portal/css/common.css">
<link rel="stylesheet" href="/portal/css/client.css">
<link rel="stylesheet" href="/portal/css/studio.css">
<link rel="stylesheet" href="/portal/css/portal.css">${extra}
</head>`;
}

function foot(): string {
  return `${FOOTER}
<div class="ctoast" id="ctoast" role="status" aria-live="polite" hidden></div>
<script src="/portal/js/site.js"></script>
<script src="/portal/js/portal.js" defer></script>
</body>
</html>`;
}

type Tab = { href: string; label: string; icon: string; here: boolean; badge?: number };

function bar(o: { left: Tab[]; right: Tab[]; home: string; homeLabel: string; tag?: string; who: string; whoLines: string[]; account?: string; signOut: boolean; label: string }): string {
  const link = (t: Tab) => `<a href="${esc(t.href)}"${t.here ? ' aria-current="page"' : ""}>${esc(t.label)}${t.badge ? `<span class="nb" aria-label="${t.badge} unread">${t.badge}</span>` : ""}</a>`;
  const acct = (cls: string) => `<button class="sq lit acct ${cls}" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="acctpop" aria-label="Account: ${esc(o.who)}" title="Account">${ACCOUNT}</button>`;
  return `<header class="bar cbar">
  <div class="l">${acct("m")}<nav aria-label="${esc(o.label)}" class="bbn-links">${o.left.map(link).join("")}</nav></div>
  <a class="home" href="${esc(o.home)}" aria-label="${esc(o.homeLabel)}"><img src="/portal/img/wordmark-framed-cloud.svg" alt="" width="165" height="36"></a>
  <div class="r">
    ${o.right.length ? `<nav aria-label="${esc(o.label)}, more" class="bbn-links">${o.right.map(link).join("")}</nav>` : ""}${o.tag ? `<span class="tagst">${esc(o.tag)}</span>` : ""}
    <div class="ctl"><button class="sq dim th" id="theme" type="button" aria-label="Switch to the dark theme" title="Switch to the dark theme">${THEME}</button>${acct("d")}</div>
  </div>
  <div class="acctpop" id="acctpop" hidden>
    <p class="who"><b>${esc(o.who)}</b>${o.whoLines.map((l) => `<span>${esc(l)}</span>`).join("")}</p>
    ${o.account ? `<a href="${esc(o.account)}">Your account ${LINK_ARROW}</a>` : ""}
    <a href="/">Back to the website ${LINK_ARROW}</a>
    ${o.signOut ? `<button type="button" class="popbtn" data-signout>Sign out ${LINK_ARROW}</button>` : ""}
  </div>
</header>
<nav class="ctabs" aria-label="${esc(o.label)} sections">${[...o.left, ...o.right].map((t) => `<a href="${esc(t.href)}"${t.here ? ' aria-current="page"' : ""}>${t.icon}<span>${esc(t.label)}</span>${t.badge ? `<i class="nb" aria-hidden="true">${t.badge}</i>` : ""}</a>`).join("")}</nav>`;
}

export type ClientNav = { base: string; here: string; role: "owner" | "member" | "finance"; unread: number; who: string; company: string; email: string; preview: { client: string; back: string; role: string } | null };

export function clientPage(title: string, nav: ClientNav, main: string): string {
  const t = (p: string, label: string, icon: string, badge?: number): Tab => ({ href: nav.base + p, label, icon, here: nav.here === p, badge });
  const project = nav.role !== "finance";
  const left = project ? [t("", "Overview", OVERVIEW), t("/progress", "Progress", PROGRESS), t("/files", "Files", FILES)] : [];
  const right = [t("/messages", "Messages", MESSAGES, nav.unread), t("/account", "Account", ACCOUNT)];
  const banner = nav.preview
    ? `<div class="pvbar" role="note"><div class="wrap"><p><b>Seeing ${esc(nav.preview.client)} as ${esc(nav.preview.role === "owner" ? "the owner" : nav.preview.role === "member" ? "a team member" : "finance")} sees it.</b> Only what is published shows. Nothing here can be changed.</p><a class="bbtn sm" href="${esc(nav.preview.back)}">Back to the studio ${ARROW}</a></div></div>`
    : "";
  return `${head(title)}
<body id="top" class="inner client portal${nav.preview ? " preview" : ""}" data-area="client">
${SYMBOLS}
${banner}${bar({ left, right, home: nav.base || "/client", homeLabel: "Benjamin Brown, client area", who: nav.who, whoLines: [nav.company, nav.email], account: nav.base + "/account", signOut: !nav.preview, label: "Client area" })}
<main id="main">
${main}
</main>
${foot()}`;
}

export function studioPage(title: string, here: "today" | "clients" | "new" | "client" | "security", who: string, main: string): string {
  const t = (href: string, label: string, icon: string, on: boolean): Tab => ({ href, label, icon, here: on });
  const left = [t("/studio", "Today", OVERVIEW, here === "today"), t("/studio#clients", "Clients", PROGRESS, here === "clients" || here === "client"), t("/studio/new", "New client", FILES, here === "new")];
  return `${head(title)}
<body id="top" class="inner client portal studio" data-area="studio">
${SYMBOLS}
${bar({ left, right: [], home: "/studio", homeLabel: "Benjamin Brown, studio", tag: "Studio", who, whoLines: ["Studio, all clients"], account: "/studio/security", signOut: true, label: "Studio" })}
<main id="main">
${main}
</main>
${foot()}`;
}

/** Sign-in, second step and the full-page messages (no access, signed out, something went wrong). */
export function plainPage(title: string, main: string, opts: { login?: boolean } = {}): string {
  // The sign-in pages are the sample's sign-in (body "inner"); full-page messages use the client area's cards.
  return `${head(title)}
<body id="top" class="inner ${opts.login ? "" : "client "}portal plain" data-area="login">
${SYMBOLS}
<header class="bar cbar"><div class="l"><nav aria-label="Website" class="bbn-links"><a href="/">Back to the website</a></nav></div><a class="home" href="/" aria-label="Benjamin Brown, home"><img src="/portal/img/wordmark-framed-cloud.svg" alt="" width="165" height="36"></a><div class="r"><div class="ctl"><button class="sq dim th" id="theme" type="button" aria-label="Switch to the dark theme" title="Switch to the dark theme">${THEME}</button></div></div></header>
<main id="main">
${main}
</main>
${foot()}`;
}

export function head1(eyebrow: string, title: string, lede: string, right = ""): string {
  return `<section class="sec chead"><div class="wrap"><div class="ch"><div><p class="eyebrow">${eyebrow}</p><h1>${esc(title)}<i>.</i></h1></div><div class="chr"><p class="lede">${lede}</p>${right}</div></div></div></section>`;
}

/** A whole-page message: no access, signed out, nothing here, something went wrong. */
export function notice(eyebrow: string, title: string, lines: string[], actions = ""): string {
  return `<section class="sec crow lt state"><div class="wrap"><div class="cc ink stand msgcard"><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(title)}<i>.</i></h2>${lines.map((l) => `<p class="sub">${l}</p>`).join("")}${actions ? `<div class="acts">${actions}</div>` : ""}</div></div></section>`;
}
