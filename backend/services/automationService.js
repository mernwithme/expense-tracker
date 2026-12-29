import mongoose from "mongoose";
import Budget from "../models/Budget.js";
import User from "../models/User.js";
import RecurringRule from "../models/RecurringRule.js";
import { getCategoryWiseTotals } from "../utils/aggregations.js";
import { monthBounds } from "../utils/dates.js";
import { notify, notifyBudget } from "./notificationService.js";
import { processRecurring } from "./recurringService.js";
import { processMonthlyReports } from "./monthlyReportScheduler.js";
export async function runAutomation() {
  const now = new Date();
  await processRecurring(now);
  const upcoming = await RecurringRule.find({
    active: true,
    nextRun: { $gt: now, $lte: new Date(+now + 3 * 86400000) },
  }).limit(500);
  for (const rule of upcoming)
    await notify(
      rule.userId,
      "upcoming:" + rule.id + ":" + rule.nextRun.toISOString().slice(0, 10),
      "Upcoming recurring payment",
      rule.template.description,
    );
  const { month, start, end } = monthBounds(now);
  const users = await User.find({ "emailPreferences.budgetAlerts": true })
    .select("_id email emailVerified")
    .lean();
  for (const user of users) {
    const budgets = await Budget.find({ userId: user._id, month });
    if (!budgets.length) continue;
    const totals = await getCategoryWiseTotals(
      new mongoose.Types.ObjectId(user._id),
      start,
      end,
    );
    for (const b of budgets) {
      const spent = totals.find((t) => t.category === b.category)?.total || 0;
      const pct = b.monthlyLimit
        ? spent / b.monthlyLimit
        : spent > 0
          ? Infinity
          : 0;
      if (pct >= 1)
        await notifyBudget(
          user,
          "budget:" + month + ":" + b.category + ":100",
          "Budget reached",
          b.category + " spending has reached the budget.",
        );
      else if (pct >= 0.8)
        await notifyBudget(
          user,
          "budget:" + month + ":" + b.category + ":80",
          "Budget warning",
          b.category + " spending has reached 80% of the budget.",
        );
    }
  }
}
export async function runClosedMonthReport() {
  const now = new Date();
  const prev = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
  );
  await processMonthlyReports(prev.getUTCMonth() + 1, prev.getUTCFullYear());
}
