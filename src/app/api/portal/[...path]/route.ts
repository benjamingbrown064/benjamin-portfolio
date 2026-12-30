import { createHash, timingSafeEqual } from "node:crypto";
import { handle } from "@/lib/portal/api";
import { json } from "@/lib/portal/http";
import { portalEnabled } from "@/lib/portal/config";
import { scheduled } from "@/lib/portal/mail";
import { downloadRoute } from "@/lib/portal/pages";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Every client area and studio action (src/lib/portal/api.ts), file downloads, and the email queue.
export async function POST(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(request, (await ctx.params).path.join("/"));
}

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const p = (await ctx.params).path;
  if (p.length === 2 && p[0] === "file") return downloadRoute(request, p[1]);
  // The scheduler sends what is due (grouped emails wait up to 10 minutes) and tidies old sign-in tries. Same secret as
  // the nightly clean-up. Not on the schedule yet (vercel.json): see docs/client-portal.md, "Stage 1 as built".
  if (p.length === 1 && p[0] === "mail" && portalEnabled()) {
    const want = process.env.CRON_SECRET ?? "", got = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const same = want.length >= 24 && timingSafeEqual(createHash("sha256").update(want).digest(), createHash("sha256").update(got).digest());
    if (!same) return json({ ok: false, error: "Not found." }, 404);
    return json({ ok: true, ...(await scheduled()) });
  }
  return json({ ok: false, error: "Not found." }, 404);
}
