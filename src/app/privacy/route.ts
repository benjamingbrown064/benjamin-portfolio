import { htmlResponse } from "@/lib/site";
import { renderV14Text } from "@/lib/v14-text";

export const dynamic = "force-static";

export function GET() {
  return htmlResponse(
    renderV14Text("privacy", {
      url: "/privacy",
      title: "Privacy",
      description: "What this site collects, why, how long it is kept and how to have it removed.",
      updated: "15 December 2026",
    }),
  );
}
