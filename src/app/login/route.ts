import { loginRoute } from "@/lib/portal/pages";

export const dynamic = "force-dynamic";

// Client and studio sign-in: email, then a six-digit code (docs/client-portal.md). noindex, never cached.
export function GET(request: Request) {
  return loginRoute(request);
}
