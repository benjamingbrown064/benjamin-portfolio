import { htmlResponse } from "@/lib/site";
import { renderV14Text } from "@/lib/v14-text";

export const dynamic = "force-static";

export function GET() {
  return htmlResponse(
    renderV14Text("terms", {
      url: "/terms",
      title: "Terms",
      description: "The terms for using this site, its assistant and its forms.",
      updated: "12 November 2026",
    }),
  );
}
