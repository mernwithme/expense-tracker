import mongoose from "mongoose";
import Expense from "../models/Expense.js";
import Wallet from "../models/Wallet.js";
import ReceiptImage from "../models/ReceiptImage.js";
import AIInsight from "../models/AIInsight.js";
import { toMinor, fromMinor, minorExpression } from "../utils/money.js";
import { dateValue, range, monthBounds } from "../utils/dates.js";
export const categories = [
  "Food",
  "Travel",
  "Rent",
  "Shopping",
  "Entertainment",
  "Healthcare",
  "Bills",
  "Education",
  "Others",
  "Salary",
  "Freelance",
  "Interest",
  "Gift",
];
const invalid = (msg, status = 400) =>
  Object.assign(new Error(msg), { status });
export const objectId = (value) => {
  if (
    (typeof value !== "string" &&
      !(value instanceof mongoose.Types.ObjectId)) ||
    !mongoose.isValidObjectId(value)
  )
    throw invalid("Invalid identifier");
  return new mongoose.Types.ObjectId(value);
};
const text = (value, max, required = false) => {
  if (value == null && !required) return "";
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    throw invalid("Invalid text field");
  return value.trim();
};
export async function transactionValues(userId, body, { session } = {}) {
  const amountMinor = toMinor(body.amount);
  const type = body.type || "Expense";
  if (
    !["Income", "Expense"].includes(type) ||
    !categories.includes(body.category)
  )
    throw invalid("Invalid transaction type or category");
  const data = {
    userId,
    amountMinor,
    amount: fromMinor(amountMinor),
    type,
    category: body.category,
    description: text(body.description, 200, true),
    date: body.date ? dateValue(body.date) : new Date(),
    merchant: text(body.merchant, 120),
    gst: text(body.gst, 30),
    paymentMethod: text(body.paymentMethod, 20),
  };
  if (
    !["", "Cash", "UPI", "Card", "Bank", "Other"].includes(data.paymentMethod)
  )
    throw invalid("Invalid payment method");
  if (body.walletId) {
    const walletId = objectId(body.walletId);
    if (
      !(await Wallet.exists({ _id: walletId, userId, archived: false }).session(
        session || null,
      ))
    )
      throw invalid("Wallet not found", 404);
    data.walletId = walletId;
  }
  if (body.receiptId) {
    const receiptId = objectId(body.receiptId);
    if (
      !(await ReceiptImage.exists({ _id: receiptId, userId }).session(
        session || null,
      ))
    )
      throw invalid("Receipt not found", 404);
    data.receiptId = receiptId;
  }
  return data;
}
export async function invalidateInsights(userId) {
  await AIInsight.deleteMany({ userId });
}
export async function createTransaction(
  userId,
  body,
  { session, sourceKey, importBatchId } = {},
) {
  const data = await transactionValues(userId, body, { session });
  if (sourceKey) data.sourceKey = sourceKey;
  if (importBatchId) data.importBatchId = importBatchId;
  const [doc] = await Expense.create([data], { session });
  if (!session) await invalidateInsights(userId);
  return doc;
}
export function transactionQuery(userId, params = {}) {
  const q = { userId: objectId(userId) };
  if (params.category && params.category !== "All") {
    if (!categories.includes(params.category))
      throw invalid("Invalid category");
    q.category = params.category;
  }
  if (params.type) {
    if (!["Expense", "Income"].includes(params.type))
      throw invalid("Invalid type");
    q.type = params.type;
  }
  if (params.walletId) q.walletId = objectId(params.walletId);
  if (params.startDate || params.endDate)
    q.date = range(params.startDate, params.endDate);
  if (params.search) {
    const safe = text(params.search, 100).replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );
    q.$or = ["description", "merchant", "category"].map((key) => ({
      [key]: { $regex: safe, $options: "i" },
    }));
  }
  return q;
}
export async function spendingSummary(userId, params = {}) {
  const query = transactionQuery(userId, params);
  const rows = await Expense.aggregate([
    { $match: query },
    {
      $group: {
        _id: { $ifNull: ["$type", "Expense"] },
        minor: { $sum: minorExpression },
        count: { $sum: 1 },
        max: { $max: minorExpression },
        min: { $min: minorExpression },
      },
    },
  ]);
  const e = rows.find((r) => r._id === "Expense"),
    i = rows.find((r) => r._id === "Income");
  return {
    totalExpenses: fromMinor(e?.minor || 0),
    totalIncome: fromMinor(i?.minor || 0),
    netCashFlow: fromMinor((i?.minor || 0) - (e?.minor || 0)),
    expenseCount: e?.count || 0,
    avgExpense: e ? fromMinor(Math.round(e.minor / e.count)) : 0,
    maxExpense: fromMinor(e?.max || 0),
    minExpense: fromMinor(e?.min || 0),
  };
}
export const currentPeriod = () => {
  const { start, end } = monthBounds();
  return { startDate: start.toISOString(), endDate: end.toISOString() };
};
