import { studioRoute } from "@/lib/portal/pages";

export const dynamic = "force-dynamic";

// The studio: Ben's side of the client area. Needs the second sign-in step; never cached.
export async function GET(request: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  return studioRoute(request, (await ctx.params).path ?? []);
}
