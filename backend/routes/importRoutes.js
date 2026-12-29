import express from "express";
import multer from "multer";
import mongoose from "mongoose";
import ImportBatch from "../models/ImportBatch.js";
import Expense from "../models/Expense.js";
import Wallet from "../models/Wallet.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
import { rateLimit } from "../middleware/security.js";
import { csvPreview, fingerprint } from "../services/importService.js";
import {
  createTransaction,
  invalidateInsights,
  objectId,
} from "../services/transactionService.js";
import { minorOf } from "../utils/money.js";
const router = express.Router(),
  wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next),
  upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 1024 * 1024, files: 1, fields: 2 },
  });
router.use(authenticateToken, rateLimit({ limit: 15, windowMs: 60000 }));
router.get(
  "/",
  wrap(async (req, res) =>
    res.json({
      success: true,
      data: await ImportBatch.find({ userId: req.user.userId })
        .sort({ createdAt: -1 })
        .limit(50),
    }),
  ),
);
router.post(
  "/preview",
  upload.single("file"),
  wrap(async (req, res) => {
    if (!req.file || !/\.csv$/i.test(req.file.originalname))
      return res
        .status(400)
        .json({ success: false, message: "Choose a CSV file" });
    let mapping;
    try {
      mapping = JSON.parse(req.body.mapping || "{}");
      if (!mapping || Array.isArray(mapping) || typeof mapping !== "object")
        throw Error();
    } catch {
      return res
        .status(400)
        .json({ success: false, message: "Invalid column mapping" });
    }
    const userId = req.user.userId,
      walletId = req.body.walletId || undefined;
    if (
      walletId &&
      !(await Wallet.exists({
        _id: objectId(walletId),
        userId,
        archived: false,
      }))
    )
      return res
        .status(404)
        .json({ success: false, message: "Wallet not found" });
    let rows;
    try {
      rows = csvPreview(req.file.buffer, mapping, walletId);
    } catch (e) {
      return res.status(400).json({ success: false, message: e.message });
    }
    const valid = rows.filter((r) => !r.error),
      dates = valid.map((r) => r.date).sort();
    if (dates.length) {
      const existing = await Expense.find({
        userId,
        date: {
          $gte: new Date(dates[0]),
          $lte: new Date(dates.at(-1) + "T23:59:59.999Z"),
        },
      })
        .select("date amount amountMinor description type walletId sourceKey")
        .limit(10001)
        .lean();
      if (existing.length > 10000)
        return res
          .status(400)
          .json({ success: false, message: "Import a smaller date range" });
      const keys = new Set(
        existing.map((r) =>
          fingerprint({
            ...r,
            date: r.date.toISOString(),
            amountMinor: minorOf(r),
            type: r.type || "Expense",
          }),
        ),
      );
      for (const row of valid) if (keys.has(row.key)) row.duplicate = true;
    }
    const batch = await ImportBatch.create({
      userId,
      name: req.file.originalname.slice(0, 200),
      rows,
      expiresAt: new Date(Date.now() + 3600000),
    });
    res.status(201).json({ success: true, data: { id: batch._id, rows } });
  }),
);
router.post(
  "/:id/confirm",
  wrap(async (req, res) => {
    const userId = req.user.userId,
      id = objectId(req.params.id),
      session = await mongoose.startSession();
    let count = 0;
    try {
      await session.withTransaction(async () => {
        const batch = await ImportBatch.findOne({
          _id: id,
          userId,
          status: "preview",
          expiresAt: { $gt: new Date() },
        })
          .select("+rows")
          .session(session);
        if (!batch)
          throw Object.assign(
            new Error("Import preview not found or already confirmed"),
            { status: 409 },
          );
        const selected = Array.isArray(req.body.indices)
          ? new Set(req.body.indices)
          : null;
        count = 0;
        for (const row of batch.rows) {
          if (
            row.error ||
            row.duplicate ||
            (selected && !selected.has(row.index))
          )
            continue;
          await createTransaction(userId, row, {
            session,
            sourceKey: "csv:" + row.key,
            importBatchId: id,
          });
          count++;
        }
        if (!count)
          throw Object.assign(new Error("No eligible transactions selected"), {
            status: 400,
          });
        batch.status = "committed";
        batch.count = count;
        batch.committedAt = new Date();
        batch.expiresAt = undefined;
        batch.rows = [];
        await batch.save({ session });
      });
    } finally {
      await session.endSession();
    }
    await invalidateInsights(userId);
    res.json({ success: true, data: { count } });
  }),
);
router.post(
  "/:id/rollback",
  wrap(async (req, res) => {
    const userId = req.user.userId,
      id = objectId(req.params.id),
      session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const batch = await ImportBatch.findOne({
          _id: id,
          userId,
          status: "committed",
        }).session(session);
        if (!batch)
          throw Object.assign(new Error("Committed import not found"), {
            status: 404,
          });
        if (
          await Expense.exists({
            userId,
            importBatchId: id,
            updatedAt: { $gt: batch.committedAt },
          }).session(session)
        )
          throw Object.assign(
            new Error(
              "Imported transactions have been edited; rollback blocked",
            ),
            { status: 409 },
          );
        await Expense.deleteMany({ userId, importBatchId: id }, { session });
        batch.status = "rolled_back";
        await batch.save({ session });
      });
    } finally {
      await session.endSession();
    }
    await invalidateInsights(userId);
    res.json({ success: true });
  }),
);
export default router;
