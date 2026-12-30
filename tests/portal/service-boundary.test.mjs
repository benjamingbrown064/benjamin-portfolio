// The all-powerful server key may be used in ONE portal file only (docs/client-portal.md, "Security").
// Static checks, no server needed: part of `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs|js)$/.test(f) ? [p] : []; });
// Every file that serves the client area, studio, sign-in or portal API.
const PORTAL = [
  ...walk(path.join(ROOT, "src/lib/portal")),
  ...walk(path.join(ROOT, "src/app/client")),
  ...walk(path.join(ROOT, "src/app/studio")),
  ...walk(path.join(ROOT, "src/app/login")),
  ...walk(path.join(ROOT, "src/app/api/portal")),
];
const rel = (p) => path.relative(ROOT, p);
const SERVICE = "src/lib/portal/service.ts";
// The files that may call the service file's narrow helpers: sign-in and people (api), the email queue (mail), and
// file links after a read as the signed-in person (pages).
const MAY_IMPORT_SERVICE = new Set(["src/lib/portal/api.ts", "src/lib/portal/mail.ts", "src/lib/portal/pages.ts"]);
const SERVICE_EXPORTS = ["ServiceError", "loginAllowed", "loginTry", "createCode", "ensureUser", "removeUserIfUnneeded", "Allowed", "signUpload", "readUploaded", "fileChecked", "signDownload", "audit", "tidy", "DueMail", "takeDueMail"];

test("portal: the service key is read in one file only", () => {
  assert.ok(PORTAL.length > 10, "found the portal files");
  for (const f of PORTAL) {
    const s = readFileSync(f, "utf8");
    if (rel(f) === SERVICE) { assert.match(s, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/); continue; }
    assert.doesNotMatch(s.replace(/portalConfigured[\s\S]*?\n}/, ""), /SERVICE_ROLE|service_role|PORTAL_SERVICE/, `${rel(f)} mentions the service key`);
  }
});

test("portal: no portal file uses the site's general database helpers (src/lib/db.ts) or the public form guard that wraps them", () => {
  for (const f of PORTAL) {
    const s = readFileSync(f, "utf8");
    assert.doesNotMatch(s, /from\s+["'](?:@\/lib\/db|\.\.\/db|\.\.\/\.\.\/lib\/db|@\/lib\/guard|\.\.\/guard)["']/, `${rel(f)} imports the general service helpers`);
  }
});

test("portal: only the listed files import the service file, and it exports only its narrow helpers", () => {
  for (const f of PORTAL) {
    if (rel(f) === SERVICE) continue;
    const imports = /from\s+["'](?:\.\/service|@\/lib\/portal\/service|\.\.\/portal\/service)["']/.test(readFileSync(f, "utf8"));
    if (imports) assert.ok(MAY_IMPORT_SERVICE.has(rel(f)), `${rel(f)} imports the service file`);
  }
  const s = readFileSync(path.join(ROOT, SERVICE), "utf8");
  const exported = [...s.matchAll(/^export\s+(?:async\s+)?(?:function|const|class|type)\s+([A-Za-z]+)/gm)].map((m) => m[1]);
  assert.deepEqual(exported.sort(), [...SERVICE_EXPORTS].sort(), "the service file's exports");
  assert.doesNotMatch(s, /export\s+(?:async\s+)?function\s+(?:select|insert|update|rpc|query)\b/, "no general-purpose query helper");
});

test("portal: pages never put data into a script, and nothing in the portal logs a body, an address or a token", () => {
  for (const f of PORTAL.filter((p) => p.endsWith(".ts"))) {
    const s = readFileSync(f, "utf8");
    assert.doesNotMatch(s, /<script>(?!<\/script>)|<script [^>]*>[^<]/, `${rel(f)}: an inline script`);
    for (const m of s.matchAll(/console\.(?:error|log|warn)\(([^;]*)\)/g)) assert.doesNotMatch(m[1], /email|body|token|code\b|name|text|\be\)|, e\b/, `${rel(f)}: logs ${m[1]}`);
  }
});

test("portal: the sample pages cannot be reached beside the real ones", () => {
  const cfg = readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
  assert.doesNotMatch(cfg, /client-area/, "no rewrites to the sample");
  assert.throws(() => statSync(path.join(ROOT, "public/client-area")), "the sample's files are gone");
});
