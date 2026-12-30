import { htmlResponse } from "@/lib/site";
import { renderV14Message } from "@/lib/v14-text";

export const dynamic = "force-dynamic";

// Where the confirmation link in the newsletter email lands. ?x=1 means the link was old or already removed.
export function GET(request: Request) {
  const bad = new URL(request.url).searchParams.has("x");
  return htmlResponse(
    renderV14Message(
      bad
        ? { url: "/subscribed", title: "That link did not work", lede: "It may be an old link, or the address has since been removed. Sign up again from Notes and a fresh link comes to you.", actions: `<form method="get" action="/journal"><button class="btn" type="submit"><span>Go to Notes</span><span class="arr" aria-hidden="true">→</span></button></form>` }
        : { url: "/subscribed", title: "You are subscribed", lede: "Thanks for confirming. The Handover comes to you each week, and every one has an unsubscribe link.", actions: `<form method="get" action="/journal"><button class="btn" type="submit"><span>Read Notes</span><span class="arr" aria-hidden="true">→</span></button></form>` },
    ),
  );
}
