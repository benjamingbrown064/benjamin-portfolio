import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { insert } from "@/lib/db";
import { calc, calcLines, money, readCalc } from "@/lib/calc";
import { EMAIL_RE, fail, guard, str } from "@/lib/guard";
import { sendNotice, sendReceipt } from "@/lib/mail";

// "Email me this" on the 1% calculator (/one-percent). The visitor's three numbers are checked and the sum is worked
// out again here, so the email holds only figures, never text from the page. It is kept as a lead in `requests`
// (type "calculator", the figures in `data`), so it shows in the admin feed with the other forms and counts towards
// the same rate limits. No new table.
export async function POST(request: Request) {
  const g = await guard(request, { table: "requests", perHour: 6, perDay: 300, bot: true, maxBytes: 4_000 });
  if (!g.ok) return g.response;
  const b = g.body;

  const email = str(b.email, 200);
  if (!email || !EMAIL_RE.test(email)) return fail(400, "That email address does not look right.");
  const input = readCalc(b);
  if (!input) return fail(400, "Those numbers are out of range. Move a slider and try again.");
  const result = calc(input);

  const now = new Date();
  const ref = `BB-${String(now.getUTCFullYear()).slice(2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const m = (n: number) => money(n, input.currency);
  const data = {
    revenue: m(result.revenue),
    margin: `${Number((result.margin * 100).toFixed(1))}%`,
    multiple: String(Number(result.multiple.toFixed(1))),
    gain: m(result.gain),
    value_added: m(result.valueAdded),
    currency: input.currency,
  };

  try {
    await insert("requests", {
      ref,
      type: "calculator",
      type_label: "1% calculator result",
      email,
      data,
      page: str(b.page, 300),
      ip_hash: g.ip,
      user_agent: (request.headers.get("user-agent") ?? "").slice(0, 300),
    });
  } catch (e) {
    console.error("calc-email: save failed", e);
    return fail(502, "That did not send. Please try again, or email instead.");
  }

  const sent = await sendReceipt({ kind: "calc", to: email, result });
  await sendNotice(`Calculator result emailed ${ref}: ${email}`, [["Reference", ref], ["Email", email], ["Sum", calcLines(result).join("\n")], ["Emailed", sent ? "yes" : "no, the send failed"], ["Page", str(b.page, 300)]]);
  if (!sent) return fail(502, "That did not send. Please try again, or email instead.");
  return NextResponse.json({ ok: true, ref });
}
