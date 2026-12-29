import { parse } from "csv-parse/sync";
import crypto from "node:crypto";
import { toMinor, fromMinor } from "../utils/money.js";
import { dateValue } from "../utils/dates.js";
import { categories } from "./transactionService.js";
export const fingerprint = (row) =>
  crypto
    .createHash("sha256")
    .update(
      JSON.stringify([
        row.date.slice(0, 10),
        row.amountMinor,
        row.type,
        row.description.trim().toLowerCase(),
        String(row.walletId || ""),
      ]),
    )
    .digest("hex");
export function categorize(description) {
  const d = description.toLowerCase();
  if (/petrol|fuel|uber|ola|train|bus/.test(d)) return "Travel";
  if (/food|restaurant|swiggy|zomato|cafe|grocery/.test(d)) return "Food";
  if (/salary|payroll/.test(d)) return "Salary";
  if (/rent/.test(d)) return "Rent";
  if (/electric|internet|recharge/.test(d)) return "Bills";
  return "Others";
}
export function csvPreview(buffer, mapping = {}, walletId) {
  const all = parse(buffer, {
    bom: true,
    columns: true,
    trim: true,
    skip_empty_lines: true,
    max_record_size: 4096,
  });
  if (!all.length || all.length > 500)
    throw Object.assign(new Error("CSV must contain 1–500 rows"), {
      status: 400,
    });
  const keys = {
    date: "date",
    description: "description",
    amount: "amount",
    type: "type",
    category: "category",
    ...mapping,
  };
  const seen = new Set();
  return all.map((record, index) => {
    try {
      const date = String(record[keys.date] || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
        throw new Error("Use YYYY-MM-DD dates");
      dateValue(date);
      const description = String(record[keys.description] || "").trim();
      if (!description || description.length > 200)
        throw new Error("Description required (max 200 characters)");
      const signed = toMinor(String(record[keys.amount] || ""), {
        allowNegative: true,
      });
      const raw = String(record[keys.type] || "").toLowerCase();
      const type =
        raw === "income" || raw === "credit"
          ? "Income"
          : raw === "expense" || raw === "debit"
            ? "Expense"
            : signed < 0
              ? "Expense"
              : "Income";
      const category = categories.includes(record[keys.category])
        ? record[keys.category]
        : categorize(description);
      const data = {
        date,
        description,
        type,
        category,
        amountMinor: Math.abs(signed),
        amount: fromMinor(Math.abs(signed)),
        walletId,
      };
      const key = fingerprint(data),
        duplicate = seen.has(key);
      seen.add(key);
      return { ...data, key, index: index + 2, duplicate };
    } catch (e) {
      return { index: index + 2, error: e.message };
    }
  });
}
