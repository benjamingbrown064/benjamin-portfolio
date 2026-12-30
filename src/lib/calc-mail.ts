// The designed email for "Email me this" on the 1% calculator (approved by Ben, 30 Dec 2026). Tables and inline styles,
// because mail apps need them. It only holds figures worked out in ./calc, never text a visitor typed. Where a mail app
// does not load web fonts, the headline falls back to Impact.
import { type CalcResult, money } from "./calc";

const HEAD = "font-family:Anton,Impact,'Arial Narrow',sans-serif;font-weight:400";
const GREY = "color:#6E6E73";
const RULE = "padding:14px 0;border-top:1px solid #E8E8ED";
const num = (n: number) => Number(n.toFixed(1)).toLocaleString("en-GB");

export function calcMailHtml(r: CalcResult, siteUrl: string, foot: string): string {
  const m = (n: number) => money(n, r.currency);
  const gain = m(r.gain);
  // A long figure is set smaller, so it stays on one line on a phone.
  const [big, small] = gain.length > 10 ? [64, 44] : [84, 64];
  const way = (cls: string, label: string, n: number) =>
    `<td class="half${cls}" width="49%" valign="top" style="background:#F5F5F7;padding:20px"><p style="margin:0 0 6px;font-size:14px;${GREY}">${label}</p><p style="margin:0;font-size:24px;font-weight:600">${m(n)}</p><p style="margin:4px 0 0;font-size:14px;${GREY}">added profit a year</p></td>`;
  const row = (label: string, value: string) => `<tr><td style="${RULE}">${label}</td><td align="right" style="${RULE};font-weight:600">${value}</td></tr>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>What 1% is worth to your business</title>
<style>
@font-face{font-family:Anton;src:url(${siteUrl}/v14/fonts/anton-latin-400-normal.woff2) format("woff2")}
@media(max-width:520px){.pad{padding-left:24px!important;padding-right:24px!important}.h{font-size:50px!important}.big{font-size:${small}px!important}.half{display:block!important;width:100%!important;box-sizing:border-box}.gap{display:none!important}.two{margin-top:12px!important}}
</style></head>
<body style="margin:0;padding:0;background:#F5F5F7">
<div style="display:none;max-height:0;overflow:hidden">${gain} more profit a year, and ${m(r.valueAdded)} on the value of the business.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1D1D1F">
<tr><td class="pad" bgcolor="#000000" style="background:#000000;padding:32px 40px 40px;color:#F5F5F7">
<p style="margin:0 0 44px;font-size:15px;font-weight:600">Benjamin Brown®</p>
<p style="margin:0 0 12px;font-size:14px;color:#A1A1A6">Your numbers</p>
<h1 class="h" style="margin:0;${HEAD};font-size:68px;line-height:1.05;text-transform:uppercase">What 1% is worth<span style="color:#E04434">.</span></h1>
</td></tr>
<tr><td class="pad" style="padding:40px 40px 8px">
<p style="margin:0;font-size:16px;line-height:1.5">1% of your revenue, added to profit, is</p>
<p class="big" style="margin:8px 0 4px;${HEAD};font-size:${big}px;line-height:1.1">${gain}</p>
<p style="margin:0 0 28px;font-size:16px;${GREY}">more profit, every year</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:16px">${row("Profit up by", `${num(r.profitUpPct)}%`)}${row("Added to the value of the business", m(r.valueAdded))}</table>
</td></tr>
<tr><td class="pad" style="padding:20px 40px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${way("", "Prices up 1%", r.pricesUp)}<td class="gap" width="2%" style="font-size:0">&nbsp;</td>${way(" two", "Costs down 1%", r.costsDown)}</tr></table>
<p style="margin:24px 0 0;font-size:14px;line-height:1.55;${GREY}">Worked out from revenue of ${m(r.revenue)}, a ${num(r.margin * 100)}% profit margin (${m(r.profit)}) and a multiple of ${num(r.multiple)} times profit.</p>
</td></tr>
<tr><td class="pad" style="padding:32px 40px 40px">
<p style="margin:0 0 24px;font-size:16px;line-height:1.55">If you want to find where your 1% is, reply to this email. It comes straight to me.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#1D1D1F" style="background:#1D1D1F;border-radius:999px"><a href="${siteUrl}/first-read" style="display:inline-block;padding:14px 24px;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600">Take the first read &rarr;</a></td></tr></table>
<p style="margin:18px 0 0;font-size:15px"><a href="${siteUrl}/one-percent" style="color:#1D1D1F">Run the numbers again</a></p>
<p style="margin:32px 0 0;font-size:16px;line-height:1.5">Ben<br><span style="${GREY}">Benjamin Brown · benjaminbrown.co</span></p>
</td></tr>
<tr><td class="pad" style="padding:24px 40px 32px;border-top:1px solid #E8E8ED;font-size:13px;line-height:1.55;${GREY}">
<p style="margin:0 0 12px">It is an illustration, not a forecast. A price rise assumes you sell the same amount, a cost saving is never free to make, and a multiple is an opinion until someone writes a cheque.</p>
<p style="margin:0">${foot}</p>
</td></tr></table></td></tr></table></body></html>`;
}
