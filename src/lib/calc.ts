// The 1% sum behind the calculators (home and /one-percent), worked out on the server for "Email me this", so the email
// only ever holds figures computed here from three checked numbers, never text a visitor typed.
//   profit        = revenue × margin
//   1% gain       = 1% of revenue, added to profit
//   value added   = 1% gain × the multiple a buyer pays on profit
//   prices up 1%  = 1% of revenue;  costs down 1% = 1% of costs (revenue − profit)

export type Currency = "gbp" | "usd";

export type CalcInput = { revenue: number; margin: number; multiple: number; currency: Currency };

export type CalcResult = CalcInput & {
  profit: number;
  gain: number;
  profitUpPct: number;
  valueAdded: number;
  pricesUp: number;
  costsDown: number;
};

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(/[^0-9.]/g, "")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Checks the three numbers. Margin may come as a percentage (12) or a fraction (0.12). Null when out of range. */
export function readCalc(b: Record<string, unknown>): CalcInput | null {
  const revenue = num(b.revenue);
  let margin = num(b.margin);
  const multiple = num(b.multiple);
  const currency = b.currency === "gbp" ? "gbp" : b.currency === "usd" ? "usd" : null;
  if (revenue === null || margin === null || multiple === null || !currency) return null;
  if (margin >= 1) margin = margin / 100;
  if (revenue < 100_000 || revenue > 10_000_000_000) return null;
  if (margin <= 0 || margin >= 1) return null;
  if (multiple <= 0 || multiple > 50) return null;
  return { revenue, margin, multiple, currency };
}

export function calc(i: CalcInput): CalcResult {
  const profit = i.revenue * i.margin;
  const gain = i.revenue * 0.01;
  return {
    ...i,
    profit,
    gain,
    profitUpPct: (gain / profit) * 100,
    valueAdded: gain * i.multiple,
    pricesUp: gain,
    costsDown: (i.revenue - profit) * 0.01,
  };
}

export function money(n: number, c: Currency): string {
  return (c === "gbp" ? "£" : "$") + Math.round(n).toLocaleString("en-GB");
}

function pct(n: number): string {
  return `${Number(n.toFixed(1)).toLocaleString("en-GB")}%`;
}

/** The lines of the email, in Ben's words, filled with the figures. */
export function calcLines(r: CalcResult): string[] {
  const m = (n: number) => money(n, r.currency);
  const multiple = Number(r.multiple.toFixed(1)).toLocaleString("en-GB");
  return [
    `Revenue: ${m(r.revenue)}. Profit margin: ${pct(r.margin * 100)}, so profit of ${m(r.profit)}. Multiple: ${multiple} times profit.`,
    `1% of your revenue, added to profit, is ${m(r.gain)} a year. That is ${pct(r.profitUpPct)} more profit.`,
    `At ${multiple} times profit, that adds ${m(r.valueAdded)} to the value of the business.`,
    `Prices up 1% adds ${m(r.pricesUp)}. Costs down 1% adds ${m(r.costsDown)}. Costs are only ${pct((1 - r.margin) * 100)} of revenue, so 1% of them is less.`,
  ];
}
