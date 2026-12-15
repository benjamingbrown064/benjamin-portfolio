import { htmlResponse } from "@/lib/site";
import { renderV14 } from "@/lib/v14";

export const dynamic = "force-static";

// The v14 design (site/v14/pages/contact.html, see docs/v14.md). The form posts to /api/requests (public/v14/js/contact.js).
export function GET() {
  return htmlResponse(renderV14("contact", { url: "/contact" }));
}
