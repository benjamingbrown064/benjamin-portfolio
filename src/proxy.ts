import { NextResponse, type NextRequest } from "next/server";

// Pounds or dollars first: the v14 pages are static, so the visitor's country is handed to the page in a small cookie
// (bb_cc, a two-letter country code from Vercel's x-vercel-ip-country header). The page's first inline script reads it
// before anything paints and shows pounds to UK visitors, dollars to everyone else (site/v14/shell.html). A visitor's own
// choice on the $/£ switch is kept in their browser and always wins. Nothing else is stored, and nothing is set when the
// country is unknown (local runs), so the page falls back to dollars.
export function proxy(request: NextRequest) {
  const res = NextResponse.next();
  if (request.cookies.has("bb_cc")) return res;
  const cc = (request.headers.get("x-vercel-ip-country") ?? "").toUpperCase();
  if (/^[A-Z]{2}$/.test(cc)) res.cookies.set("bb_cc", cc, { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", secure: true });
  return res;
}

// Only the pages built on the v14 design. Add each new v14 page here (docs/v14.md).
export const config = {
  matcher: ["/", "/one-percent", "/method", "/about", "/founders", "/contact", "/work", "/work/:path*"],
};
