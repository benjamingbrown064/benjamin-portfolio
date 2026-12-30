import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { JOURNAL } from "./src/lib/journal";

const nextConfig: NextConfig = {
  // Files read at run time by the page renderer and the assistant.
  outputFileTracingIncludes: {
    "/api/chat": ["./site/assistant.md", "./site/pages/*.html", "./site/v14/**/*"],
    "/api/voice/llm/chat/completions": ["./site/assistant.md", "./site/pages/*.html", "./site/v14/**/*"],
    "/api/voice/llm": ["./site/assistant.md", "./site/pages/*.html", "./site/v14/**/*"],
    "/api/voice/call": ["./site/assistant.md", "./site/pages/*.html", "./site/v14/**/*"],
  },
  async redirects() {
    return [
      // One address for the site: www goes to the bare domain, so search engines and analytics see a single site.
      { source: "/:path*", has: [{ type: "host", value: "www.benjaminbrown.co" }], destination: "https://benjaminbrown.co/:path*", permanent: true },
      // Addresses from the previous site. Case studies that exist keep their address; the rest and the
      // old journal entries land on the nearest index page instead of a 404.
      { source: "/services", destination: "/method", permanent: true },
      // v14: "Discovery" is now the paid appraisal (booked from /contact). The free questionnaire that lived at /discovery
      // is the first read.
      { source: "/discovery", destination: "/first-read", permanent: true },
      { source: "/work/:slug((?!warrantyos$|taskbox$|govscape$|wilbolaw$|thundernote$|ascra$|ghost-mode$)[^/]+)", destination: "/work", permanent: false },
      // Real entries are left alone; every other /journal/... address (the old site's entries) goes to the index.
      { source: `/journal/:slug((?!(?:${JOURNAL.map((e) => e.slug).join("|") || "-"})$).*)`, destination: "/journal", permanent: false },
      // The journal has never lived at /blog, but people type it and old links use it.
      // The share picture used to be generated at this address; anything still pointing at it gets the new one.
      { source: "/opengraph-image", destination: "/og/site-make-your-team-superhuman.jpg", permanent: true },
      { source: "/blog", destination: "/journal", permanent: true },
      { source: "/blog/:path*", destination: "/journal", permanent: false },
    ];
  },
  // The client area and studio are real pages now (src/app/client, src/app/studio; docs/client-portal.md). The clickable
  // sample that used to be rewritten to these addresses is gone, so it cannot be reached beside them.
  async headers() {
    const year = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    return [
      {
        // Every response. The pages embed their own animations in frames, so framing is allowed from this site only.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
        ],
      },
      {
        // Everything but the portal. The client area, studio, sign-in and portal API send their own, stricter policy
        // and no referrer at all (src/lib/portal/http.ts); a header here would replace theirs.
        source: "/((?!client$|client/|studio$|studio/|login$|login/|api/portal/).*)",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        ],
      },
      // The portal's pages and API also set no-store, a strict content policy and no-referrer themselves (src/lib/portal/http.ts).
      ...["/client", "/client/:path*", "/studio", "/studio/:path*", "/login", "/login/:path*", "/api/portal/:path*"].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      {
        source: "/site/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }],
      },
      // Files whose address changes when their content does can be kept for a year: the bundled stylesheets
      // (hash in the name) and anything asked for with a ?v= fingerprint. Later rules win over the hour above.
      { source: "/site/css/:path*", headers: year },
      { source: "/site/:path*", has: [{ type: "query", key: "v" }], headers: year },
    ];
  },
};

// Sentry wraps the server routes so errors are sent before a request ends. Source maps are uploaded to Sentry only
// when SENTRY_AUTH_TOKEN is set (Vercel production builds), so errors point at the real source lines. Browser maps
// are deleted after upload so they are never served; previews and local builds upload nothing.
const uploadMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);
// Turbopack's own debug-ID line is switched off: Sentry adds its own at upload, and with both present every server
// file gained two extra top lines while the map allowed for one, so Sentry could not place any stack frame.
nextConfig.turbopack = { ...nextConfig.turbopack, debugIds: false };
export default withSentryConfig(nextConfig, {
  org: "one-beyond-rj",
  project: "benjaminbrown-website",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !uploadMaps, deleteSourcemapsAfterUpload: true },
});
