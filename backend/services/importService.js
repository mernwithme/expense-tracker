import { parse } from "csv-parse/sync";
import crypto from "node:crypto";
import { toMinor, fromMinor } from "../utils/money.js";
import { dateValue } from "../utils/dates.js";
import { validCategory, assertCategory } from "../utils/categories.js";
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
export function categorize(description, type = "Expense") {
  const d = description.toLowerCase();
  if (type === "Income") {
    if (/salary|payroll|paycheck/.test(d)) return "Salary";
    if (/freelance|contract/.test(d)) return "Freelance";
    if (/interest/.test(d)) return "Interest";
    if (/gift/.test(d)) return "Gift";
    return "Others";
  }
  if (/petrol|fuel|uber|ola|train|bus/.test(d)) return "Travel";
  if (/food|restaurant|swiggy|zomato|cafe|grocery/.test(d)) return "Food";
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
      const explicitCategory = String(record[keys.category] || "").trim();
      if (explicitCategory) assertCategory(type, explicitCategory);
      const category = explicitCategory || categorize(description, type);
      if (!validCategory(type, category)) throw new Error("Invalid category");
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
