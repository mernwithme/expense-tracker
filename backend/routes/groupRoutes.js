import express from "express";
import crypto from "node:crypto";
import { authenticateToken } from "../middleware/authMiddleware.js";
import Group from "../models/Group.js";
import GroupExpense from "../models/GroupExpense.js";
import Settlement from "../models/Settlement.js";
import { objectId } from "../services/transactionService.js";
import { digest } from "../services/sessionService.js";
import { toMinor } from "../utils/money.js";
import { splitAmount, calculateBalances } from "../services/splitService.js";
const router = express.Router(),
  wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.use(authenticateToken);
router.get(
  "/",
  wrap(async (req, res) =>
    res.json({
      success: true,
      data: await Group.find({ members: req.user.userId })
        .populate("members", "name")
        .sort({ createdAt: -1 }),
    }),
  ),
);
router.post(
  "/",
  wrap(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await Group.create({
          name: req.body.name,
          ownerId: req.user.userId,
          members: [req.user.userId],
        }),
      }),
  ),
);
router.post(
  "/join",
  wrap(async (req, res) => {
    if (typeof req.body.code !== "string" || req.body.code.length !== 48)
      return res
        .status(400)
        .json({ success: false, message: "Invalid invite" });
    const group = await Group.findOneAndUpdate(
      {
        inviteHash: digest(req.body.code),
        inviteExpiresAt: { $gt: new Date() },
        $expr: { $lt: [{ $size: "$members" }, 30] },
      },
      {
        $addToSet: { members: req.user.userId },
        $unset: { inviteHash: 1, inviteExpiresAt: 1 },
      },
      { new: true },
    );
    if (!group)
      return res
        .status(404)
        .json({ success: false, message: "Invite expired or invalid" });
    res.json({ success: true, data: group });
  }),
);
router.use("/:id", async (req, res, next) => {
  try {
    req.group = await Group.findOne({
      _id: objectId(req.params.id),
      members: req.user.userId,
    });
    if (!req.group)
      return res
        .status(404)
        .json({ success: false, message: "Group not found" });
    next();
  } catch (e) {
    next(e);
  }
});
router.post(
  "/:id/invite",
  wrap(async (req, res) => {
    if (String(req.group.ownerId) !== req.user.userId)
      return res
        .status(403)
        .json({ success: false, message: "Group owner required" });
    const code = crypto.randomBytes(24).toString("hex");
    await Group.updateOne(
      { _id: req.group._id },
      {
        $set: {
          inviteHash: digest(code),
          inviteExpiresAt: new Date(Date.now() + 86400000),
        },
      },
    );
    res.json({ success: true, data: { code } });
  }),
);
router.get(
  "/:id",
  wrap(async (req, res) => {
    const [expenses, settlements] = await Promise.all([
      GroupExpense.find({ groupId: req.group._id }).sort({ createdAt: -1 }),
      Settlement.find({ groupId: req.group._id }).sort({ createdAt: -1 }),
    ]);
    res.json({
      success: true,
      data: {
        expenses,
        settlements,
        ...calculateBalances(req.group.members, expenses, settlements),
      },
    });
  }),
);
router.post(
  "/:id/expenses",
  wrap(async (req, res) => {
    const participants = (
      Array.isArray(req.body.participants)
        ? req.body.participants
        : req.group.members.map(String)
    ).map(String);
    const members = new Set(req.group.members.map(String));
    if (participants.some((id) => !members.has(id)))
      return res
        .status(400)
        .json({
          success: false,
          message: "Only group members may participate",
        });
    const amountMinor = toMinor(req.body.amount),
      shares = splitAmount(
        amountMinor,
        participants,
        req.body.mode || "equal",
        req.body.custom,
      );
    const e = await GroupExpense.create({
      groupId: req.group._id,
      payerId: req.user.userId,
      description: req.body.description,
      amountMinor,
      shares,
    });
    res.status(201).json({ success: true, data: e });
  }),
);
router.post(
  "/:id/settlements",
  wrap(async (req, res) => {
    const to = objectId(req.body.to),
      from = objectId(req.user.userId),
      requestId = req.body.requestId;
    if (
      !req.group.members.some((id) => id.equals(to)) ||
      from.equals(to) ||
      typeof requestId !== "string" ||
      requestId.length < 8 ||
      requestId.length > 100
    )
      return res
        .status(400)
        .json({ success: false, message: "Invalid settlement" });
    const amountMinor = toMinor(req.body.amount);
    const existing = await Settlement.findOne({
      groupId: req.group._id,
      from,
      requestId,
    });
    if (existing) return res.json({ success: true, data: existing });
    const s = await Settlement.create({
      groupId: req.group._id,
      from,
      to,
      amountMinor,
      requestId,
    });
    res.status(201).json({ success: true, data: s });
  }),
);
router.patch(
  "/:id/settlements/:settlementId/confirm",
  wrap(async (req, res) => {
    const s = await Settlement.findOneAndUpdate(
      {
        _id: objectId(req.params.settlementId),
        groupId: req.group._id,
        to: req.user.userId,
      },
      { $set: { confirmed: true } },
      { new: true },
    );
    if (!s)
      return res
        .status(404)
        .json({ success: false, message: "Settlement not found" });
    res.json({ success: true, data: s });
  }),
);
export default router;
