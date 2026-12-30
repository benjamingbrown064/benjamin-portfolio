// The clickable sample of the client area (30 Dec 2026) has been replaced by the real one (docs/client-portal.md).
// Run with `npm test` against a running copy of the site.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");

test("client area: the sample pages are gone, and the real pages ask you to sign in, never cached and kept out of search", async () => {
  for (const p of ["/client-area/client.html", "/client-area/studio.html", "/client-area/js/client.js", "/client/invoices", "/client/support"]) {
    const r = await fetch(BASE + p, { redirect: "manual" });
    assert.ok(r.status === 404 || (r.status === 303 && /\/login/.test(r.headers.get("location") ?? "")), `${p}: ${r.status}`);
  }
  for (const p of ["/client", "/client/progress", "/client/files", "/client/messages", "/client/account", "/studio", "/studio/new"]) {
    const r = await fetch(BASE + p, { redirect: "manual" });
    assert.equal(r.status, 303, p);
    assert.match(r.headers.get("location") ?? "", /^\/login\?next=/, `${p}: to the sign-in`);
    assert.match(r.headers.get("cache-control") ?? "", /no-store/, `${p}: no-store`);
    assert.match(r.headers.get("x-robots-tag") ?? "", /noindex/, `${p}: noindex`);
  }
  assert.doesNotMatch(await (await fetch(BASE + "/sitemap.xml")).text(), /\/(client|studio)/);
});
