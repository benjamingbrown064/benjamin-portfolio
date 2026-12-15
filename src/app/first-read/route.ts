import { htmlResponse } from "@/lib/site";
import { renderV14 } from "@/lib/v14";

export const dynamic = "force-static";

// The first read, the free ten-question read of a business (site/v14/pages/first-read.html, see docs/v14.md).
// "Email me this" posts to /api/discovery (form "first-read"). The earlier /discovery address redirects here.
export function GET() {
  return htmlResponse(renderV14("first-read", { url: "/first-read" }));
}
