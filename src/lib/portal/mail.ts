// The client area's emails, in the 1% calculator email's design (src/lib/calc-mail.ts): the black head, the Anton
// headline with its red stop, one button. None of them carries anything private: no message text, no file names, no
// client names. They say something is waiting, and link to the page where you sign in to see it.
//
// Local runs: with PORTAL_MAIL_CAPTURE set (and only against the test project, never on the hosting), mail is written
// to that folder and nothing is sent (./config, mailCaptureDir). On the test project without it, mail goes only to the
// addresses in PORTAL_MAIL_ALLOW, so a preview cannot email a real person by mistake.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import facts from "../../../site/facts.json";
import { mailCaptureDir, onTestProject } from "./config";
import { type DueMail, takeDueMail, tidy } from "./service";

const HEAD = "font-family:Anton,Impact,'Arial Narrow',sans-serif;font-weight:400";
const GREY = "color:#6E6E73";
const FROM = process.env.MAIL_FROM || `${facts.name} <${facts.email}>`;
const SITE = facts.siteUrl;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export type Mail = { subject: string; label: string; headline: string; lines: string[]; code?: string; button?: { label: string; url: string }; foot: string };

const FOOT = "You are receiving this because you have access to a client area on benjaminbrown.co. If you did not expect it, ignore this email, or reply and tell me.";

export function mailHtml(m: Mail): string {
  const lines = m.lines.map((l) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55">${esc(l)}</p>`).join("");
  const code = m.code ? `<p style="margin:8px 0 24px;${HEAD};font-size:64px;line-height:1.1;letter-spacing:.08em">${esc(m.code)}</p>` : "";
  const button = m.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr><td bgcolor="#1D1D1F" style="background:#1D1D1F;border-radius:999px"><a href="${esc(m.button.url)}" style="display:inline-block;padding:14px 24px;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600">${esc(m.button.label)} &rarr;</a></td></tr></table>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title>
<style>
@font-face{font-family:Anton;src:url(${SITE}/v14/fonts/anton-latin-400-normal.woff2) format("woff2")}
@media(max-width:520px){.pad{padding-left:24px!important;padding-right:24px!important}.h{font-size:50px!important}}
</style></head>
<body style="margin:0;padding:0;background:#F5F5F7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1D1D1F">
<tr><td class="pad" bgcolor="#000000" style="background:#000000;padding:32px 40px 40px;color:#F5F5F7">
<p style="margin:0 0 44px;font-size:15px;font-weight:600">Benjamin Brown®</p>
<p style="margin:0 0 12px;font-size:14px;color:#A1A1A6">${esc(m.label)}</p>
<h1 class="h" style="margin:0;${HEAD};font-size:60px;line-height:1.05;text-transform:uppercase">${esc(m.headline)}<span style="color:#E04434">.</span></h1>
</td></tr>
<tr><td class="pad" style="padding:40px 40px 40px">
${code}${lines}${button}
<p style="margin:32px 0 0;font-size:16px;line-height:1.5">Ben<br><span style="${GREY}">Benjamin Brown · benjaminbrown.co</span></p>
</td></tr>
<tr><td class="pad" style="padding:24px 40px 32px;border-top:1px solid #E8E8ED;font-size:13px;line-height:1.55;${GREY}">
<p style="margin:0">${esc(m.foot)}</p>
</td></tr></table></td></tr></table></body></html>`;
}

function mailText(m: Mail): string {
  return [...(m.code ? [m.code] : []), ...m.lines, ...(m.button ? [`${m.button.label}: ${m.button.url}`] : []), "Ben\nBenjamin Brown · benjaminbrown.co", "--", m.foot].join("\n\n");
}

/* ---------- the emails ---------- */

export function codeMail(code: string): Mail {
  return {
    subject: `Your sign-in code: ${code}`,
    label: "Client area",
    headline: "Your code",
    code,
    lines: ["Type this code on the sign-in page. It works once, for the next 10 minutes.", "If you did not ask for it, ignore this email. Nobody can sign in without the code."],
    foot: "You are receiving this because this address was entered on the client sign-in page at benjaminbrown.co.",
  };
}

export function inviteMail(): Mail {
  return {
    subject: "Your client area is ready",
    label: "Client area",
    headline: "You're in",
    lines: ["I have set up a client area for our work together: the project, files and messages, in one place.", "Sign in with this email address. You get a six-digit code each time, so there is no password to remember."],
    button: { label: "Sign in", url: `${SITE}/login` },
    foot: FOOT,
  };
}

const NOTICE: Record<DueMail["kind"], { subject: string; headline: string; line: string; client: string; staff: string }> = {
  message: { subject: "You have a new message", headline: "A new message", line: "You have a new message in your client area.", client: "/client/messages", staff: "/studio" },
  update: { subject: "This week's update is ready", headline: "This week", line: "This week's update is in your client area.", client: "/client", staff: "/studio" },
  need: { subject: "Something needs you", headline: "Needs you", line: "There is something in your client area that needs you.", client: "/client", staff: "/studio" },
  file: { subject: "A client has sent a file", headline: "A new file", line: "A client has sent you a file.", client: "/client/files", staff: "/studio" },
  done: { subject: "A client has ticked something off", headline: "Ticked off", line: "A client has ticked off something you asked for.", client: "/client", staff: "/studio" },
};

export function noticeMail(kind: DueMail["kind"], staff: boolean): Mail {
  const n = NOTICE[kind];
  const subject = staff && kind === "message" ? "A client has sent a message" : n.subject;
  return { subject, label: staff ? "Studio" : "Client area", headline: n.headline, lines: [staff && kind === "message" ? "A client has sent you a message." : n.line, "Sign in to see it."], button: { label: staff ? "Open the studio" : "Open your client area", url: SITE + (staff ? n.staff : n.client) }, foot: FOOT };
}

/* ---------- sending ---------- */

/** Sends one email. Never throws and never logs the address or the contents. */
export async function sendMail(to: string, m: Mail): Promise<boolean> {
  const dir = mailCaptureDir();
  if (dir) {
    try {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(path.join(dir, `${Date.now()}-${randomUUID()}.json`), JSON.stringify({ to, subject: m.subject, code: m.code ?? null, text: mailText(m), html: mailHtml(m) }), { mode: 0o600 });
      return true;
    } catch {
      console.error("portal mail: capture failed");
      return false;
    }
  }
  if (onTestProject()) {
    const allow = (process.env.PORTAL_MAIL_ALLOW ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
    if (!allow.includes(to.toLowerCase())) return false;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], subject: m.subject, text: mailText(m), html: mailHtml(m) }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) console.error(`portal mail: send failed (${res.status})`);
    return res.ok;
  } catch {
    console.error("portal mail: send failed");
    return false;
  }
}

/** For the scheduler: send what is due, then tidy the sign-in tries. */
export async function scheduled(): Promise<{ sent: number; tidied: boolean }> {
  const sent = await flushMail();
  const tidied = await tidy().then(() => true, () => false);
  return { sent, tidied };
}

/** Sends whatever the database has queued and is due. Safe to call often and from several servers at once. */
export async function flushMail(): Promise<number> {
  let n = 0;
  try {
    for (let round = 0; round < 4; round++) {
      const due = await takeDueMail();
      if (!due.length) break;
      await Promise.all(due.map(async (d) => { if (await sendMail(d.email, noticeMail(d.kind, d.staff))) n++; }));
      if (due.length < 50) break;
    }
  } catch {
    console.error("portal mail: queue failed");
  }
  return n;
}
