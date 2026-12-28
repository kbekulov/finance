import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("renders a read-only fictional tracker", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  for (const token of ["Kinance", "Demo data", "All records are fictional", "ledger-stack",
    "daily-expense-chart", "strength-panel", "credit-repaid", "expense-table-summary"]) {
    assert.ok(html.includes(token), token);
  }
  assert.doesNotMatch(html, /<form\b|data-merchant|merchant-address/i);
});

test("both clients use the same synthetic schema and bounded dates", async () => {
  const files = ["data/finance-history.json","data/strength-history.json","index.html","script.js","app/page.tsx"];
  const [fin, fit, html, script, page] = await Promise.all(files.map(file => readFile(new URL("../" + file, import.meta.url), "utf8")));
  const finance = JSON.parse(fin), strength = JSON.parse(fit);
  assert.equal(finance.version,7);
  assert.equal(strength.version,3);
  assert.equal(finance.currency,"EUR");
  assert.equal(finance.timezone,strength.timezone);
  assert.equal(finance.months.length,3);
  assert.equal(strength.entries.length,3);
  let prev = "", ids = new Set();
  for (const cycle of finance.months) {
    assert.ok(cycle.month > prev); prev = cycle.month;
    assert.ok(cycle.savingsGoal < cycle.salary);
    assert.ok(cycle.expenses.some(x => x.recurring));
    for (const row of [...cycle.additionalIncome,...cycle.expenses]) {
      assert.ok(row.id.startsWith(cycle.month + "-demo-") && !ids.has(row.id));
      ids.add(row.id);
      assert.ok(row.amount > 0 && row.date >= cycle.period.start && row.date <= cycle.period.end);
      assert.ok(row.noteTranslations.en.startsWith("Sample ") && row.noteTranslations.ru.length > 0);
      assert.ok(!("merchant" in row));
    }
  }
  assert.ok(strength.entries.every(x => /^demo-strength-\d+$/.test(x.id) && x.weightKg > 0));
  for (const entry of [html, page]) assert.match(entry, /All records are fictional/);
  for (const file of files.slice(0,2)) for (const client of [script,page]) assert.ok(client.includes(file));
});
