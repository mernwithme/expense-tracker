import RecurringRule from "../models/RecurringRule.js";
import Expense from "../models/Expense.js";
import { createTransaction } from "./transactionService.js";
import { notify } from "./notificationService.js";
import { validCategory } from "../utils/categories.js";
export function nextOccurrence(value, frequency, anchorDay) {
  const date = new Date(value);
  if (frequency === "weekly") {
    date.setUTCDate(date.getUTCDate() + 7);
    return date;
  }
  const next = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1),
  );
  next.setUTCDate(
    Math.min(
      anchorDay || date.getUTCDate(),
      new Date(
        Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ),
  );
  return next;
}
export async function processRecurring(now = new Date()) {
  const due = await RecurringRule.find({ active: true, nextRun: { $lte: now } })
    .sort({ nextRun: 1 })
    .limit(100);
  for (const rule of due) {
    const scheduled = rule.nextRun,
      key = "recurring:" + rule.id + ":" + scheduled.toISOString().slice(0, 10);
    // Old rules may predate category validation. Keep their template and past records intact;
    // pause them visibly rather than create misclassified transactions or block other jobs.
    if (!validCategory(rule.template.type || "Expense", rule.template.category)) {
      await notify(rule.userId, "recurring-category:" + rule.id,
        "Recurring rule needs attention",
        "Paused because its category does not match its transaction type. Create a replacement rule with a valid category.");
      await RecurringRule.updateOne({ _id: rule._id, nextRun: scheduled, active: true }, { $set: { active: false } });
      continue;
    }
    try {
      await createTransaction(
        rule.userId,
        { ...rule.template, date: scheduled.toISOString() },
        { sourceKey: key },
      );
    } catch (e) {
      if (
        e.code !== 11000 ||
        !(await Expense.exists({ userId: rule.userId, sourceKey: key }))
      )
        throw e;
    }
    await RecurringRule.updateOne(
      { _id: rule._id, nextRun: scheduled, active: true },
      {
        $set: {
          nextRun: nextOccurrence(scheduled, rule.frequency, rule.anchorDay),
        },
      },
    );
    await notify(
      rule.userId,
      key,
      "Recurring transaction recorded",
      rule.template.description,
    );
  }
}
