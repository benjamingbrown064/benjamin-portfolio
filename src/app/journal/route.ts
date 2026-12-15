import { htmlResponse } from "@/lib/site";
import { renderJournalIndex } from "@/lib/v14-journal";

export const dynamic = "force-static";

export function GET() {
  return htmlResponse(renderJournalIndex());
}
