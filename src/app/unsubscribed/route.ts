import { htmlResponse } from "@/lib/site";
import { renderV14Message } from "@/lib/v14-text";

export const dynamic = "force-static";

export function GET() {
  return htmlResponse(renderV14Message({ url: "/unsubscribed", title: "You are unsubscribed", lede: "This address has been removed from The Handover. If that was a mistake, you can sign up again from Notes.", actions: `<form method="get" action="/journal"><button class="btn" type="submit"><span>Go to Notes</span><span class="arr" aria-hidden="true">→</span></button></form>` }));
}
