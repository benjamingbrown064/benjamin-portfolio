import { htmlResponse } from "@/lib/site";
import { renderV14 } from "@/lib/v14";
import { journalLatest } from "@/lib/v14-journal";

export const dynamic = "force-static";

// Home page: the v14 design (site/v14/pages/home.html, see docs/v14.md). The notes strip near the end is the newest
// three Notes entries, built from the journal list by src/lib/v14-journal.ts.
export function GET() {
  return htmlResponse(renderV14("home", { url: "/", content: journalLatest(3) }));
}
