import { htmlResponse } from "@/lib/site";
import { renderV14 } from "@/lib/v14";

export const dynamic = "force-static";

// The v14 design (site/v14/pages/one-percent.html, see docs/v14.md).
export function GET() {
  return htmlResponse(renderV14("one-percent", { url: "/one-percent" }));
}
