import { clientRoute } from "@/lib/portal/pages";

export const dynamic = "force-dynamic";

// The client area (docs/client-portal.md). Read as the signed-in person; never cached.
export async function GET(request: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  return clientRoute(request, (await ctx.params).path ?? []);
}
