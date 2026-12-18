import { htmlResponse } from "@/lib/site";
import { renderV14 } from "@/lib/v14";

export const dynamic = "force-static";

// The v14 design (site/v14/pages/work-taskbox.html, see docs/v14.md).
export function GET() {
  return htmlResponse(renderV14("work-taskbox", { url: "/work/taskbox", image: "/og/work-taskbox-logo.jpg" }));
}
