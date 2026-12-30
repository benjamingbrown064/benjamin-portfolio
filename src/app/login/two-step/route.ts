import { twoStepRoute } from "@/lib/portal/pages";

export const dynamic = "force-dynamic";

// Ben's second step: an authenticator app (two are set up). The database gives the studio nothing until it is passed.
export function GET(request: Request) {
  return twoStepRoute(request);
}
