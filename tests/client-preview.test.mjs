// The clickable client area and studio (sample data, no server). Run with `npm test` against a running copy of the site.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const PAGES = ["/client", "/client/progress", "/client/files", "/client/invoices", "/client/support", "/studio", "/studio/client", "/studio/new"];

test("client preview: every page answers, is kept out of search, says it is a sample, and every link and file on it works", async () => {
  const seen = new Set();
  for (const p of PAGES) {
    const res = await fetch(BASE + p);
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get("x-robots-tag") ?? "", /noindex/, `${p}: noindex header`);
    const html = await res.text();
    assert.match(html, /<meta name="robots" content="noindex/, `${p}: noindex`);
    assert.match(html, /sample data/i, `${p}: marked as sample`);
    for (const m of html.matchAll(/(?:href|src)="([^"#]+)/g)) if (!/^(https?:|mailto:|tel:|data:)/.test(m[1])) { assert.ok(m[1].startsWith("/"), `${p}: ${m[1]}`); seen.add(m[1]); }
  }
  for (const u of seen) assert.equal((await fetch(BASE + u)).status, 200, u);
});

test("client preview: its scripts send nothing, and it is not in the sitemap", async () => {
  for (const f of ["client", "studio", "site"]) assert.doesNotMatch(await (await fetch(`${BASE}/client-area/js/${f}.js`)).text(), /fetch\(|XMLHttpRequest|sendBeacon/, f);
  assert.doesNotMatch(await (await fetch(BASE + "/sitemap.xml")).text(), /\/(client|studio)/);
  assert.equal((await fetch(BASE + "/client/nothing-here")).status, 404);
});
