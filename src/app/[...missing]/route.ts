import { htmlResponse } from "@/lib/site";
import { renderV14NotFound } from "@/lib/v14-text";

// Any address no other route or file answers: the v14 page-not-found page, with status 404.
// (src/app/not-found.tsx stays as the fallback for notFound() calls inside React routes.)
export const dynamic = "force-dynamic";

function notFound(): Response {
  return htmlResponse(renderV14NotFound(), 404);
}

export const GET = notFound;
export const HEAD = notFound;
