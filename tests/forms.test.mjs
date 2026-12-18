// Form rules checked without a server: the contact form's budget (src/lib/budget.ts) and the first read's grading
// (src/app/api/discovery/first-read.ts), each against the page that shows the same words. Node loads the .ts files
// itself (type stripping); neither file imports anything.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUDGET_BANDS, BUDGET_TYPES, checkBudget } from "../src/lib/budget.ts";
import { areaLines, lead, oldShape, readFirstRead, summaryText } from "../src/app/api/discovery/first-read.ts";

const page = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("budget: a new project and the discovery both ask it, with the page's bands", () => {
  const html = page("site/v14/pages/contact.html");
  const js = page("public/v14/js/contact.js");
  const budget = html.slice(html.indexOf('data-q="budget"'), html.indexOf('data-q="when"'));
  assert.deepEqual([...budget.matchAll(/data-opt-gbp="([^"]+)"/g)].map((m) => m[1]), BUDGET_BANDS.GBP, "£ bands match the page");
  assert.deepEqual([...budget.matchAll(/data-opt-usd="([^"]+)"/g)].map((m) => m[1]), BUDGET_BANDS.USD, "$ bands match the page");
  assert.match(budget, /class="only-disc">For the work the discovery leads to/, "a discovery line under the question");
  for (const route of BUDGET_TYPES) {
    const flow = js.match(new RegExp(`${route}: \\[([^\\]]+)\\]`));
    assert.ok(flow && flow[1].includes("'budget'"), `${route} asks the budget`);
  }
  assert.ok(!js.match(/other: \[([^\]]+)\]/)[1].includes("'budget'"), "other requests do not");
});

test("budget: the server keeps a known band and refuses anything else", () => {
  let d = { budget: "£8k to £20k", currency: "gbp", stage: "x" };
  assert.equal(checkBudget("discovery", d), null);
  assert.deepEqual(d, { budget: "£8k to £20k", currency: "GBP", stage: "x" }, "discovery keeps its budget");
  d = { budget: "$100k+", currency: "USD" };
  assert.equal(checkBudget("project", d), null);
  assert.equal(d.budget, "$100k+");
  assert.match(checkBudget("discovery", { budget: "a million", currency: "GBP" }), /budget options/);
  assert.match(checkBudget("discovery", { budget: "£8k to £20k", currency: "USD" }), /budget options/, "band in the wrong currency");
  assert.match(checkBudget("project", { budget: "£80k+" }), /budget options/, "no currency");
  d = { budget: "£80k+", currency: "GBP", brief: "y" };
  assert.equal(checkBudget("bug", d), null);
  assert.deepEqual(d, { brief: "y" }, "a bug report has no budget");
  d = { currency: "GBP" };
  assert.equal(checkBudget("discovery", d), null);
  assert.deepEqual(d, {}, "no budget picked: nothing kept");
});

test("first read: a skipped area is not answered, not open, and left out of the lead", () => {
  // B (a running business): area 01 option 4 is open, 02 option 0 solid, the rest skipped
  const picks = [4, 0, null, null, null, null, null, null, null, null];
  const r = readFirstRead({ journey: "B", picks }, "Fix the forecast");
  assert.deepEqual(r.grades, ["o", "s", "n", "n", "n", "n", "n", "n", "n", "n"]);
  assert.equal(lead(r), "One area is open. That is where I would start.", "eight skipped areas are not counted as open");
  const lines = areaLines(r);
  assert.equal(lines[0], "01 Business management and strategy: Open (I'm not sure)");
  assert.equal(lines[2], "03 Operations: Not answered");
  assert.ok(!lines.some((l) => /skipped|Open \(skipped/.test(l)));
  const { answers, signals } = oldShape(r);
  assert.equal(signals["03"], "skipped");
  assert.equal(signals["01"], "open");
  assert.ok(!("B03-0" in answers), "nothing saved as an answer for a skipped area");
  assert.match(summaryText(r, "a@example.com", "BB-D-TEST"), /03 · Operations \[skipped\]\n.*\n  → not answered/);
});

test("first read: all skipped says there is nothing to read; all answered as before", () => {
  const none = readFirstRead({ journey: "A", picks: Array(10).fill(null) }, null);
  assert.equal(lead(none), "No areas were answered, so there is nothing to read yet.");
  const solid = readFirstRead({ journey: "A", picks: Array(10).fill(0) }, null);
  assert.ok(lead(solid).startsWith("Every answer came back solid"));
  assert.equal(readFirstRead({ journey: "A", picks: Array(9).fill(0) }, null), null, "ten picks or nothing");
  assert.equal(readFirstRead({ journey: "A", picks: [9, ...Array(9).fill(0)] }, null), null, "an option out of range");
});

test("first read: the page says the same as the server", () => {
  const html = page("site/v14/pages/first-read.html");
  const js = page("public/v14/js/first-read.js");
  assert.equal((html.match(/<span class="g-n">Not answered<\/span>/g) || []).length, 10, "every area can show Not answered");
  assert.ok(html.includes('<span data-lead="none">No areas were answered, so there is nothing to read yet.'));
  assert.ok(html.includes("They are left out of the read, not counted as open."));
  assert.ok(!html.includes("count as open."), "the old wording is gone");
  assert.match(js, /if \(k === null\) return 'n';/, "the page grades a skipped area n");
  const privacy = page("site/content/privacy.html");
  assert.ok(privacy.includes("Reads that are not emailed are not kept."), "privacy page matches");
  assert.ok(privacy.includes("It does not ask for your name."));
});
