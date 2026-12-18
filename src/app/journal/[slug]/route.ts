import { JOURNAL } from "@/lib/journal";
import { htmlResponse } from "@/lib/site";
import { renderJournalArticle, renderJournalIndex } from "@/lib/v14-journal";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return JOURNAL.map((e) => ({ slug: e.slug }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const html = renderJournalArticle(slug);
  return html ? htmlResponse(html) : htmlResponse(renderJournalIndex(), 404);
}
