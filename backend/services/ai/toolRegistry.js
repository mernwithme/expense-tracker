import {
  spendingSummary,
  currentPeriod,
  transactionValues,
} from "../transactionService.js";
import {
  getCategoryWiseTotals,
  getMonthlyTrend,
} from "../../utils/aggregations.js";
import { monthBounds } from "../../utils/dates.js";
import { listWallets } from "../walletService.js";
import { expenseCategories, incomeCategories, categories } from "../../utils/categories.js";
import Budget from "../../models/Budget.js";
import RecurringRule from "../../models/RecurringRule.js";
import SavingsGoal from "../../models/SavingsGoal.js";
import TransactionDraft from "../../models/TransactionDraft.js";
import { fromMinor } from "../../utils/money.js";
const string = { type: "STRING" },
  number = { type: "NUMBER" },
  empty = { type: "OBJECT", properties: {} };
const def = (name, description, parameters = empty) => ({
  name,
  description,
  parameters,
});
export const declarations = [
  def(
    "getSpendingSummary",
    "Current month verified income, spending and net cash flow",
  ),
  def("getCategoryBreakdown", "Current month category spending totals"),
  def("compareMonthlySpending", "Last six recorded months of expense totals"),
  def("getWalletBalance", "List user wallets and calculated balances"),
  def("getBudgetStatus", "Current month category budget limits and spending"),
  def("getUpcomingBills", "Upcoming recurring payments in the next 30 days"),
  def("getSavingsGoalProgress", "Current savings goal amounts and progress"),
  def(
    "suggestBudget",
    "Return current spending and existing budgets to ground a suggestion; does not write",
  ),
  def(
    "createTransactionDraft",
    "Prepare one transaction for explicit user approval; never saves a transaction",
    {
      type: "OBJECT",
      properties: {
        amount: number,
        type: { type: "STRING", enum: ["Income", "Expense"] },
        category: { type: "STRING", enum: categories, description: `Expense: ${expenseCategories.join(", ")}; Income: ${incomeCategories.join(", ")}` },
        description: string,
        date: { type: "STRING", description: "YYYY-MM-DD" },
        paymentMethod: {
          type: "STRING",
          enum: ["Cash", "UPI", "Card", "Bank", "Other", ""],
        },
        walletId: string,
      },
      required: ["amount", "type", "category", "description", "date"],
    },
  ),
];
export async function executeTool(
  name,
  args,
  userId,
  { allowDraft = false } = {},
) {
  const { start, end, month } = monthBounds();
  switch (name) {
    case "getSpendingSummary":
      return spendingSummary(userId, currentPeriod());
    case "getCategoryBreakdown":
      return getCategoryWiseTotals(userId, start, end);
    case "compareMonthlySpending":
      return getMonthlyTrend(userId, 6);
    case "getWalletBalance":
      return (await listWallets(userId)).map((w) => ({
        id: String(w._id),
        name: w.name,
        kind: w.kind,
        balance: w.balance,
      }));
    case "getBudgetStatus":
    case "suggestBudget": {
      const [budgets, spent] = await Promise.all([
        Budget.find({ userId, month }).lean(),
        getCategoryWiseTotals(userId, start, end),
      ]);
      return budgets.map((b) => ({
        category: b.category,
        limit: b.monthlyLimit,
        spent: spent.find((s) => s.category === b.category)?.total || 0,
      }));
    }
    case "getUpcomingBills":
      return (
        await RecurringRule.find({
          userId,
          active: true,
          nextRun: {
            $gte: new Date(),
            $lte: new Date(Date.now() + 30 * 86400000),
          },
        }).limit(20)
      ).map((r) => ({
        date: r.nextRun,
        amount: r.template.amount,
        category: r.template.category,
      }));
    case "getSavingsGoalProgress":
      return (await SavingsGoal.find({ userId }).limit(30)).map((g) => ({
        target: fromMinor(g.targetMinor),
        saved: fromMinor(
          g.contributions.reduce((s, c) => s + c.amountMinor, 0),
        ),
        deadline: g.deadline,
      }));
    case "createTransactionDraft": {
      if (!allowDraft)
        throw Error(
          "Transaction draft already prepared or write draft unavailable",
        );
      const checked = await transactionValues(userId, args || {});
      delete checked.userId;
      const draft = await TransactionDraft.create({
        userId,
        payload: checked,
        expiresAt: new Date(Date.now() + 15 * 60000),
      });
      return {
        draftId: String(draft._id),
        payload: checked,
        requiresConfirmation: true,
      };
    }
    default:
      throw Error("Tool not allowed");
  }
}
