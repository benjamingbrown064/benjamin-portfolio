// Fitting a headline into the clear version's inner banner (.bn-in), for headlines written in code (journal articles,
// the plain pages). Pages written by hand give the banner its sizes from the export (style="--k:…;--km:…"); here they
// are worked out the same way: the headline is broken into lines, and --k (desktop) and --km (phone) are the widest
// line's width in ems, so the giant type fills the column (font-size = column width / k, in clear.css).
//
// Widths come from src/lib/anton-widths.json: Anton's advances and pair kerning, measured once from the site's own font
// file (upper case, letter-spacing .005em). On a phone each segment is its own line (.ln > span becomes a block); on a
// wider screen segments are grouped into lines (.ln). Both are chosen so the widest line is as short as possible, a line
// never ends on a small joining word ("to", "the", "AI" …) when that can be helped, and the headline keeps to a few
// lines. A small margin (the export's own, about .05em) keeps the widest line inside the column.
import widths from "./anton-widths.json";
import { esc } from "./site";

const W = widths.w as Record<string, number>;
const K = widths.k as Record<string, number>;
/** The red stop's width with its gap (.bn-stop: .14em + .04em), and the red question mark's extra gap (.bn-q). */
const STOP = 0.18;
const Q_GAP = 0.03;
/** The export's headroom on --k (its 8.579 for a line measured at 8.539, its 5.896 for 5.846). */
const ROOM = 0.05;
/** Aim for lines no wider than this many ems (phone, wider screens); past them another line is added. */
const PHONE_MAX = 5.2;
const WIDE_MAX = 9.4;
const MAX_LINES = { phone: 7, wide: 3 };
/** Words a line should not end on. */
const JOINERS = new Set(["a", "an", "the", "to", "of", "and", "or", "in", "on", "for", "with", "at", "by", "is", "it", "i", "ai", "my", "your", "its", "it’s", "no.", "&"]);

/** Width in ems of a run of text set in Anton, upper case. */
export function antonWidth(text: string): number {
  const t = text.toUpperCase().replace(/[‘]/g, "’");
  let s = 0;
  for (let i = 0; i < t.length; i++) {
    s += W[t[i]] ?? 0.55;
    if (i) s += K[t[i - 1] + t[i]] ?? 0;
  }
  return s;
}

type Line = { words: string[]; w: number; cost: number };

function line(words: string[], tail: number): Line {
  const w = antonWidth(words.join(" ")) + tail;
  const last = words[words.length - 1].toLowerCase().replace(/[,:;]$/, "");
  return { words, w, cost: w + (tail === 0 && JOINERS.has(last) ? 1.2 : 0) };
}

/** Split units (words, or phone lines) into n lines, keeping the widest line's cost as small as possible. */
function split<T>(units: T[], n: number, measure: (part: T[], isLast: boolean) => { w: number; cost: number }): { parts: T[][]; w: number } | null {
  const m = units.length;
  if (n > m) return null;
  // best[i][k]: the smallest possible largest cost for units[i..] in k lines
  const best: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(Infinity));
  const cut: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(-1));
  best[m][0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let i = m - 1; i >= 0; i--) {
      for (let j = i + 1; j <= m - (k - 1); j++) {
        if (k === 1 && j !== m) continue;
        const c = Math.max(measure(units.slice(i, j), j === m).cost, best[j][k - 1]);
        if (c < best[i][k]) { best[i][k] = c; cut[i][k] = j; }
      }
    }
  }
  if (!isFinite(best[0][n])) return null;
  const parts: T[][] = [];
  for (let i = 0, k = n; k > 0; k--) { const j = cut[i][k]; parts.push(units.slice(i, j)); i = j; }
  const w = Math.max(...parts.map((p, i) => measure(p, i === parts.length - 1).w));
  return { parts, w };
}

function choose<T>(units: T[], max: number, most: number, measure: (part: T[], isLast: boolean) => { w: number; cost: number }) {
  let pick: { parts: T[][]; w: number } | null = null;
  for (let n = 1; n <= Math.min(most, units.length); n++) {
    const s = split(units, n, measure);
    if (!s) continue;
    if (!pick || s.w < pick.w - 0.01) pick = s;
    if (s.w <= max) return s;
  }
  return pick!;
}

/** The banner headline for a title: the words broken into lines and segments, with the red stop (or red question
 *  mark) at the end, and its --k and --km. Returns the markup of .bn-big's inside and the style for the section. */
export function fitHeadline(title: string): { big: string; style: string; label: string } {
  let t = title.trim();
  let end: "stop" | "q" = "stop";
  if (/\?$/.test(t)) { end = "q"; t = t.slice(0, -1); }
  else if (/[.!]$/.test(t)) t = t.slice(0, -1);
  const tail = end === "q" ? antonWidth("?") + Q_GAP : STOP;
  const words = t.split(/\s+/).filter(Boolean);
  // phone lines first, then wider-screen lines made of whole phone lines
  const phone = choose(words, PHONE_MAX, MAX_LINES.phone, (p, last) => line(p, last ? tail : 0));
  const segs = phone.parts.map((p) => p.join(" "));
  const wide = choose(segs, WIDE_MAX, MAX_LINES.wide, (p, last) => line(p.join(" ").split(" "), last ? tail : 0));
  const k = (wide.w + ROOM).toFixed(3);
  const km = (phone.w + ROOM).toFixed(3);
  const mark = end === "q" ? '<i class="bn-q">?</i>' : '<i class="bn-stop" aria-hidden="true"></i>';
  const big = wide.parts
    .map((ln, li) => `<span class="ln">${ln.map((seg, si) => {
      const lastSeg = li === wide.parts.length - 1 && si === ln.length - 1;
      return `<span>${si ? " " : ""}${esc(seg)}${lastSeg ? mark : ""}</span>`;
    }).join("")}</span>`)
    .join("");
  return { big, style: `--k:${k};--km:${km}`, label: title };
}

/* ---------- the inner banner, for pages built in code (see "Banner" in docs/v14.md for the hand-written markup) ---------- */

const PRE = `<script>(function(s){if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;s.classList.add('pre');setTimeout(function(){s.classList.remove('pre');var n=s.querySelector('.bn-nb');if(n)n.classList.add('in')},5000)})(document.currentScript.parentElement)</script>`;
/** The hundred squares, the 28th red, as every inner page has them. */
const SQUARES = `<div class="bn-sq" aria-hidden="true">${Array.from({ length: 100 }, (_, i) => (i === 27 ? '<i class="one"></i>' : "<i></i>")).join("")}</div>`;
const ARROW_DOWN = '<svg class="mark bn-ad" viewBox="0 0 44 44" aria-hidden="true"><path pathLength="1" d="M42 6 C 26 6, 12 14, 7 38"/><path pathLength="1" d="M7 40 L1 29"/><path pathLength="1" d="M7 40 L15 30"/></svg>';
const ARROW_UP = '<svg class="mark bn-au" viewBox="0 0 90 100" aria-hidden="true"><path pathLength="1" d="M4 90 C 34 96, 66 90, 76 66 C 86 42, 72 18, 40 14"/><path pathLength="1" d="M40 14 L52 4"/><path pathLength="1" d="M40 14 L50 26"/></svg>';

/** An inner banner (.bn.bn-in) with its headline fitted. `small` is the line above the headline, `pen` the handwritten
 *  note (optional), `say` the sentence under the rule (trusted markup) and `side` what sits on its right (trusted
 *  markup: buttons, the author line). `extra` adds classes to the section. */
export function innerBanner(o: { small: string; title: string; pen?: string; say: string; side?: string; extra?: string; id?: string }): string {
  const fit = fitHeadline(o.title);
  const label = `${o.small} ${o.title}`;
  return `<section class="bn bn-in${o.extra ? ` ${o.extra}` : ""}" id="${o.id ?? "top"}" style="${fit.style}" aria-label="Introduction">
  ${PRE}
  ${SQUARES}
  <div class="wrap">
    <div class="bn-hl">
      <h1 class="bn-h" aria-label="${esc(label)}"><span class="bn-t1">${esc(o.small)}</span> <span class="bn-big">${fit.big}</span></h1>${o.pen ? `
      <div class="bn-nb">${ARROW_DOWN}<p class="bn-note pen write">${esc(o.pen)}${ARROW_UP}</p></div>` : ""}
    </div>
    <div class="bn-strip">
      ${o.say}${o.side ? `\n      <div class="bn-xs">${o.side}</div>` : ""}
    </div>
  </div>
</section>`;
}
