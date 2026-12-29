import test from "node:test";
import assert from "node:assert/strict";
import { toMinor, fromMinor, minorOf, addMoney } from "../utils/money.js";
import { range, monthBounds, dateValue } from "../utils/dates.js";
import { splitAmount, calculateBalances } from "../services/splitService.js";
import { csvPreview } from "../services/importService.js";
import { forecast } from "../services/forecastService.js";
import { nextOccurrence } from "../services/recurringService.js";
import { transactionQuery } from "../services/transactionService.js";
import { parseReceiptText } from "../services/ocrService.js";
import { parseVoiceText } from "../services/voiceService.js";
import { generateCSV, generateExcel } from "../services/exportService.js";
import { runAgent } from "../services/ai/agentService.js";
import { executeTool } from "../services/ai/toolRegistry.js";
import { rateLimit } from "../middleware/security.js";
test("money uses exact integer paise, validates precision and sign", () => {
  assert.equal(toMinor("0.29"), 29);
  assert.equal(toMinor("1999.99"), 199999);
  assert.equal(fromMinor(199999), 1999.99);
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(minorOf({ amount: 1.23 }), 123);
  for (const v of ["1.001", "NaN", "0", "-10", "1e8", {}, Infinity])
    assert.throws(() => toMinor(v));
});
test("date validation and inclusive day range", () => {
  assert.throws(() => dateValue("2026-02-30"));
  assert.equal(
    range("2026-02-01", "2026-02-28").$lt.toISOString(),
    "2026-03-01T00:00:00.000Z",
  );
  assert.equal(
    monthBounds(new Date("2024-02-12")).end.toISOString(),
    "2024-02-29T23:59:59.999Z",
  );
});
test("equal, percentage and custom splitting preserve every paise", () => {
  assert.deepEqual(
    splitAmount(100, ["a", "b", "c"], "equal").map((x) => x.amountMinor),
    [34, 33, 33],
  );
  assert.equal(
    splitAmount(999, ["a", "b"], "percentage", { a: 33.33, b: 66.67 }).reduce(
      (a, b) => a + b.amountMinor,
      0,
    ),
    999,
  );
  assert.throws(() => splitAmount(100, ["a", "b"], "custom", { a: 1, b: 1 }));
  const e = {
    payerId: "a",
    amountMinor: 100,
    shares: splitAmount(100, ["a", "b"], "equal"),
  };
  assert.deepEqual(calculateBalances(["a", "b"], [e], []).suggestions, [
    { from: "b", to: "a", amountMinor: 50 },
  ]);
  assert.equal(
    calculateBalances(
      ["a", "b"],
      [e],
      [{ from: "b", to: "a", amountMinor: 50, confirmed: true }],
    ).suggestions.length,
    0,
  );
});
test("CSV maps columns, marks duplicates and rejects invalid dates", () => {
  const rows = csvPreview(
    Buffer.from(
      "Date,Details,Amount,Type\n2026-01-01,Petrol,-450,Debit\n2026-01-01,Petrol,-450,Debit\n2026-02-30,Invalid,1,Credit",
    ),
    { date: "Date", description: "Details", amount: "Amount", type: "Type" },
  );
  assert.equal(rows[0].type, "Expense");
  assert.equal(rows[0].category, "Travel");
  assert.equal(rows[0].amountMinor, 45000);
  assert.equal(rows[1].duplicate, true);
  assert.ok(rows[2].error);
});
test("recurring monthly dates preserve original anchor and leap day", () => {
  const feb = nextOccurrence("2024-01-31", "monthly", 31);
  assert.equal(feb.toISOString().slice(0, 10), "2024-02-29");
  assert.equal(
    nextOccurrence(feb, "monthly", 31).toISOString().slice(0, 10),
    "2024-03-31",
  );
});
test("forecast refuses insufficient data; range and mean are deterministic", () => {
  assert.equal(forecast([{ total: 10 }]).available, false);
  const r = forecast([{ total: 100 }, { total: 200 }, { total: 300 }]);
  assert.equal(r.estimate, 200);
  assert.deepEqual(r.typicalRange, [100, 300]);
});
test("transaction filters scope to authenticated user and escape regex metacharacters", () => {
  const q = transactionQuery("507f1f77bcf86cd799439011", {
    search: ".*",
    type: "Income",
    userId: "507f1f77bcf86cd799439012",
  });
  assert.equal(q.userId.toString(), "507f1f77bcf86cd799439011");
  assert.equal(q.$or[0].description.$regex, "\\.\\*");
  assert.equal(q.type, "Income");
  assert.throws(() => transactionQuery("invalid", {}));
});
test("receipt and voice fixtures preserve amount, date and type", () => {
  const parsed = parseReceiptText("Cafe Test\nDate 25/12/2026\nTotal 450.50");
  assert.equal(parsed.amount, 450.5);
  assert.equal(parsed.date, "2026-12-25");
  assert.equal(parseVoiceText("received salary 5000 yesterday").type, "Income");
});
test("CSV formula text is escaped; Excel workbook is generated", async () => {
  const rows = [
    {
      date: new Date("2026-01-01"),
      description: "=1+1",
      category: "Others",
      amount: 10,
      type: "Expense",
    },
  ];
  assert.match(generateCSV(rows), /['=]1\+1/);
  const excel = await generateExcel(rows);
  assert.equal(excel.subarray(0, 2).toString(), "PK");
});
test("agent uses typed read tool, authenticated identity and returns model response", async () => {
  let calls = 0,
    seen;
  const result = await runAgent({
    userId: "trusted-user",
    query: "What did I spend?",
    generate: async () => {
      if (calls++ === 0)
        return {
          functionCalls: [
            { name: "getSpendingSummary", args: { userId: "attacker" } },
          ],
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  { functionCall: { name: "getSpendingSummary", args: {} } },
                ],
              },
            },
          ],
        };
      return { text: "Expenses: ₹50" };
    },
    execute: async (name, args, userId, opts) => {
      seen = { name, userId, opts };
      return { totalExpenses: 50 };
    },
  });
  assert.equal(seen.userId, "trusted-user");
  assert.equal(seen.opts.allowDraft, false);
  assert.equal(result.source, "gemini");
  assert.deepEqual(result.executions, ["getSpendingSummary"]);
});
test("agent draft approval is not available on a read-only query and unknown tools rejected", async () => {
  let allowed = true,
    calls = 0;
  await runAgent({
    userId: "trusted",
    query: "What were my expenses?",
    generate: async () =>
      calls++ === 0
        ? {
            functionCalls: [{ name: "createTransactionDraft", args: {} }],
            candidates: [{ content: { role: "model", parts: [] } }],
          }
        : { text: "done" },
    execute: async (name, args, id, opts) => {
      allowed = opts.allowDraft;
      throw Error("blocked");
    },
  });
  assert.equal(allowed, false);
  await assert.rejects(
    () => executeTool("deleteEverything", {}, "trusted"),
    /Tool not allowed/,
  );
});
test("agent produces explicit rule-based fallback on provider error", async () => {
  const r = await runAgent({
    userId: "trusted",
    query: "Summarize",
    generate: async () => {
      throw Error("offline");
    },
    execute: async () => ({
      totalIncome: 100,
      totalExpenses: 25,
      netCashFlow: 75,
    }),
  });
  assert.equal(r.source, "rules");
  assert.match(r.response, /verified monthly totals/i);
});
test("rate limiter rejects excessive requests", () => {
  const middleware = rateLimit({ limit: 2, windowMs: 10000 });
  const req = { ip: "test" };
  let status = 0,
    passed = 0;
  const res = {
    set() {},
    status(s) {
      status = s;
      return this;
    },
    json() {},
  };
  middleware(req, res, () => passed++);
  middleware(req, res, () => passed++);
  middleware(req, res, () => passed++);
  assert.equal(passed, 2);
  assert.equal(status, 429);
});
