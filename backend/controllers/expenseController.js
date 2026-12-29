import Expense from "../models/Expense.js";
import {
  createTransaction,
  transactionValues,
  transactionQuery,
  objectId,
  invalidateInsights,
  spendingSummary,
} from "../services/transactionService.js";
const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });
export const createExpense = async (req, res, next) => {
  try {
    const expense = await createTransaction(req.user.userId, req.body);
    res.status(201).json({ success: true, data: { expense } });
  } catch (e) {
    next(e);
  }
};
export const getExpenses = async (req, res, next) => {
  try {
    const query = transactionQuery(req.user.userId, req.query);
    const limit = Number(req.query.limit ?? 100),
      skip = Number(req.query.skip ?? 0);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(skip) ||
      skip < 0 ||
      skip > 100000
    )
      return fail(res, 400, "Invalid pagination");
    const sort =
      req.query.sort === "amount"
        ? { amount: -1, _id: -1 }
        : req.query.sort === "oldest"
          ? { date: 1, _id: 1 }
          : { date: -1, _id: -1 };
    const [expenses, total] = await Promise.all([
      Expense.find(query).sort(sort).skip(skip).limit(limit).lean(),
      Expense.countDocuments(query),
    ]);
    res.json({
      success: true,
      data: {
        expenses,
        pagination: {
          total,
          limit,
          skip,
          hasMore: total > skip + expenses.length,
        },
      },
    });
  } catch (e) {
    next(e);
  }
};
export const getExpenseById = async (req, res, next) => {
  try {
    const expense = await Expense.findOne({
      _id: objectId(req.params.id),
      userId: req.user.userId,
    });
    if (!expense) return fail(res, 404, "Transaction not found");
    res.json({ success: true, data: { expense } });
  } catch (e) {
    next(e);
  }
};
export const updateExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findOne({
      _id: objectId(req.params.id),
      userId: req.user.userId,
    });
    if (!expense) return fail(res, 404, "Transaction not found");
    const data = await transactionValues(req.user.userId, {
      ...expense.toObject(),
      ...req.body,
    });
    for (const k of ["walletId", "receiptId"])
      if (!data[k]) expense[k] = undefined;
    Object.assign(expense, data);
    await expense.save();
    await invalidateInsights(req.user.userId);
    res.json({ success: true, data: { expense } });
  } catch (e) {
    next(e);
  }
};
export const deleteExpense = async (req, res, next) => {
  try {
    const expense = await Expense.findOneAndDelete({
      _id: objectId(req.params.id),
      userId: req.user.userId,
    });
    if (!expense) return fail(res, 404, "Transaction not found");
    await invalidateInsights(req.user.userId);
    res.json({ success: true });
  } catch (e) {
    next(e);
  }
};
export const getExpenseSummary = async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await spendingSummary(req.user.userId, req.query),
    });
  } catch (e) {
    next(e);
  }
};
