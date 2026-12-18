import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { insert } from "@/lib/db";
import { EMAIL_RE, fail, guard, str } from "@/lib/guard";
import { sendNotice, sendReceipt } from "@/lib/mail";
import { areaLines, JOURNEY_NAME, lead, oldShape, readFirstRead, summaryText } from "./first-read";

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export async function POST(request: Request) {
  const g = await guard(request, { table: "discovery_submissions", perHour: 4, perDay: 200, maxBytes: 120_000, bot: true });
  if (!g.ok) return g.response;
  const b = g.body;
  if (b.form === "first-read") return firstRead(b, g.ip);
  const c = obj(b.contact);
  const email = str(c.email, 200);
  if (!email || !EMAIL_RE.test(email)) return fail(400, "A valid email is needed.");

  const ref = `BB-D-${randomBytes(3).toString("hex").toUpperCase()}`;
  try {
    await insert("discovery_submissions", {
      ref,
      journey: str(b.journey, 40),
      name: str(c.name, 120),
      email,
      company: str(c.company, 160),
      answers: obj(b.answers),
      notes: obj(b.notes),
      signals: obj(b.signals),
      summary: str(b.text, 40_000),
      ip_hash: g.ip,
    });
    await sendReceipt({ kind: "discovery", to: email, name: str(c.name, 120), ref });
    await sendNotice(`New discovery ${ref}: ${str(c.name, 120) ?? email}`, [["Reference", ref], ["Name", str(c.name, 120)], ["Email", email], ["Company", str(c.company, 160)], ["Summary", str(b.text, 4000)]]);
    return NextResponse.json({ ok: true, ref });
  } catch (e) {
    console.error("discovery: save failed", e);
    return fail(502, "That did not save. Please try again, or email instead.");
  }
}

// "Email me this" on the first read (/first-read). The page sends the journey, the option number picked for each of
// the ten areas (null when skipped) and the last step's words. The picks are checked against ./first-read.ts and the
// read is worked out again here, so the visitor's email holds only the questions' own words and grades, never text from
// the page; their own words (the last step) go to Ben only. Saved in discovery_submissions in the earlier
// questionnaire's shape (answers by question id, a signal per step), with the picks kept as they came in `notes`.
// Only the email address is kept about the visitor: no name and no browser details (see site/content/privacy.html).
async function firstRead(b: Record<string, unknown>, ip: string) {
  const email = str(b.email, 200);
  if (!email || !EMAIL_RE.test(email)) return fail(400, "That email address does not look right.");
  const read = readFirstRead(b, str(b.note, 4000));
  if (!read) return fail(400, "Those answers did not come through. Please start again.");

  const ref = `BB-D-${randomBytes(3).toString("hex").toUpperCase()}`;
  const { answers, signals } = oldShape(read);
  const summary = summaryText(read, email, ref);
  try {
    await insert("discovery_submissions", {
      ref,
      journey: read.journey,
      name: null,
      email,
      company: null,
      answers,
      notes: { form: "first-read", picks: read.picks, page: str(b.page, 300) }, // no browser details: the privacy page lists what is kept
      signals,
      summary,
      ip_hash: ip,
    });
  } catch (e) {
    console.error("discovery: first read save failed", e);
    return fail(502, "That did not send. Please try again, or email instead.");
  }

  const sent = await sendReceipt({ kind: "first-read", to: email, ref, journey: JOURNEY_NAME[read.journey], lead: lead(read), areas: areaLines(read) });
  await sendNotice(`First read emailed ${ref}: ${email}`, [["Reference", ref], ["Email", email], ["Read", summary.slice(0, 8000)], ["Emailed", sent ? "yes" : "no, the send failed"], ["Page", str(b.page, 300)]]);
  if (!sent) return fail(502, "That did not send. Please try again, or email instead.");
  return NextResponse.json({ ok: true, ref });
}
