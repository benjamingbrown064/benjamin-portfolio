import { htmlResponse } from "@/lib/site";
import { renderV14 } from "@/lib/v14";

export const dynamic = "force-static";

// Home page: the v14 design (site/v14/pages/home.html, see docs/v14.md).
export function GET() {
  return htmlResponse(renderV14("home", { url: "/" }));
}
