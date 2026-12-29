import express from "express";
import { authenticateToken } from "../middleware/authMiddleware.js";
import RecurringRule from "../models/RecurringRule.js";
import SavingsGoal from "../models/SavingsGoal.js";
import Notification from "../models/Notification.js";
import { transactionValues, objectId } from "../services/transactionService.js";
import { toMinor, fromMinor } from "../utils/money.js";
import { assertCategory } from "../utils/categories.js";
import { dateValue } from "../utils/dates.js";
import { notify } from "../services/notificationService.js";
const router = express.Router(),
  wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.use(authenticateToken);
router.get(
  "/recurring",
  wrap(async (req, res) =>
    res.json({
      success: true,
      data: await RecurringRule.find({ userId: req.user.userId }).sort({
        nextRun: 1,
      }),
    }),
  ),
);
router.post(
  "/recurring",
  wrap(async (req, res) => {
    const userId = req.user.userId,
      { frequency, nextRun } = req.body;
    const date = dateValue(nextRun);
    if (
      !["weekly", "monthly"].includes(frequency) ||
      date < new Date(Date.now() - 86400000)
    )
      return res
        .status(400)
        .json({
          success: false,
          message: "Choose a valid future date and frequency",
        });
    const template = await transactionValues(userId, req.body);
    delete template.userId;
    delete template.date;
    delete template.receiptId;
    const rule = await RecurringRule.create({
      userId,
      template,
      frequency,
      nextRun: date,
      anchorDay: date.getUTCDate(),
    });
    res.status(201).json({ success: true, data: rule });
  }),
);
router.patch(
  "/recurring/:id",
  wrap(async (req, res) => {
    if (typeof req.body.active !== "boolean")
      return res
        .status(400)
        .json({ success: false, message: "Active must be a boolean" });
    const query = { _id: objectId(req.params.id), userId: req.user.userId };
    if (req.body.active) {
      const existing = await RecurringRule.findOne(query);
      if (!existing) return res.status(404).json({ success: false, message: "Recurring rule not found" });
      assertCategory(existing.template.type || "Expense", existing.template.category);
    }
    const rule = await RecurringRule.findOneAndUpdate(
      query,
      { $set: { active: req.body.active } },
      { new: true },
    );
    if (!rule)
      return res
        .status(404)
        .json({ success: false, message: "Recurring rule not found" });
    res.json({ success: true, data: rule });
  }),
);
const goalView = (g) => {
  const savedMinor = g.contributions.reduce((s, c) => s + c.amountMinor, 0);
  const months = Math.max(
    1,
    Math.ceil((+new Date(g.deadline) - Date.now()) / (30.4375 * 86400000)),
  );
  return {
    ...g.toObject(),
    target: fromMinor(g.targetMinor),
    saved: fromMinor(savedMinor),
    monthlyRequired: fromMinor(
      Math.ceil(Math.max(0, g.targetMinor - savedMinor) / months),
    ),
    progress: Math.round((savedMinor / g.targetMinor) * 100),
  };
};
router.get(
  "/goals",
  wrap(async (req, res) =>
    res.json({
      success: true,
      data: (
        await SavingsGoal.find({ userId: req.user.userId }).sort({
          deadline: 1,
        })
      ).map(goalView),
    }),
  ),
);
router.post(
  "/goals",
  wrap(async (req, res) => {
    const deadline = dateValue(req.body.deadline);
    if (deadline <= new Date())
      return res
        .status(400)
        .json({ success: false, message: "Choose a future deadline" });
    const g = await SavingsGoal.create({
      userId: req.user.userId,
      name: req.body.name,
      deadline,
      targetMinor: toMinor(req.body.target),
    });
    res.status(201).json({ success: true, data: goalView(g) });
  }),
);
router.post(
  "/goals/:id/contribute",
  wrap(async (req, res) => {
    const userId = req.user.userId,
      id = objectId(req.params.id),
      amountMinor = toMinor(req.body.amount),
      requestId = req.body.requestId;
    if (
      typeof requestId !== "string" ||
      requestId.length < 8 ||
      requestId.length > 100
    )
      return res
        .status(400)
        .json({ success: false, message: "Request ID required" });
    let goal = await SavingsGoal.findOneAndUpdate(
      {
        _id: id,
        userId,
        "contributions.requestId": { $ne: requestId },
        $expr: { $lt: [{ $size: "$contributions" }, 1000] },
      },
      { $push: { contributions: { amountMinor, requestId } } },
      { new: true },
    );
    if (!goal)
      goal = await SavingsGoal.findOne({
        _id: id,
        userId,
        "contributions.requestId": requestId,
      });
    if (!goal)
      return res
        .status(409)
        .json({
          success: false,
          message: "Goal unavailable or contribution limit reached",
        });
    const view = goalView(goal);
    if (view.progress >= 100)
      await notify(userId, "goal:" + id, "Savings goal reached", goal.name);
    res.json({ success: true, data: view });
  }),
);
router.get(
  "/notifications",
  wrap(async (req, res) =>
    res.json({
      success: true,
      data: await Notification.find({ userId: req.user.userId })
        .sort({ createdAt: -1 })
        .limit(100),
    }),
  ),
);
router.patch(
  "/notifications/:id/read",
  wrap(async (req, res) => {
    const n = await Notification.findOneAndUpdate(
      { _id: objectId(req.params.id), userId: req.user.userId },
      { $set: { readAt: new Date() } },
      { new: true },
    );
    if (!n)
      return res
        .status(404)
        .json({ success: false, message: "Notification not found" });
    res.json({ success: true, data: n });
  }),
);
export default router;
