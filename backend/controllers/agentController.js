import TransactionDraft from "../models/TransactionDraft.js";
import Expense from "../models/Expense.js";
import { chat } from "../services/ai/agentService.js";
import { createTransaction, objectId } from "../services/transactionService.js";
export async function agentChat(req, res, next) {
  try {
    res.json({
      success: true,
      data: await chat(req.user.userId, req.body.query),
    });
  } catch (e) {
    next(e);
  }
}
export async function approveDraft(req, res, next) {
  try {
    const userId = req.user.userId,
      id = objectId(req.params.id),
      draft = await TransactionDraft.findOne({
        _id: id,
        userId,
        expiresAt: { $gt: new Date() },
      });
    if (!draft || draft.status === "rejected")
      return res
        .status(404)
        .json({ success: false, message: "Draft expired or unavailable" });
    // Atomically mark approved before saving; the unique source key allows safe retry after interruption.
    if (draft.status === "pending") {
      const claimed = await TransactionDraft.updateOne(
        { _id: id, userId, status: "pending" },
        { $set: { status: "approved" } },
      );
      if (
        !claimed.modifiedCount &&
        !(await TransactionDraft.exists({
          _id: id,
          userId,
          status: "approved",
        }))
      )
        return res
          .status(409)
          .json({ success: false, message: "Draft no longer available" });
    }
    const sourceKey = "ai-draft:" + id;
    let transaction = await Expense.findOne({ userId, sourceKey });
    if (!transaction) {
      try {
        transaction = await createTransaction(userId, draft.payload, {
          sourceKey,
        });
      } catch (e) {
        if (e.code !== 11000) throw e;
        transaction = await Expense.findOne({ userId, sourceKey });
      }
    }
    await TransactionDraft.updateOne(
      { _id: id, userId },
      { $set: { transactionId: transaction._id } },
    );
    res.json({ success: true, data: { transaction } });
  } catch (e) {
    next(e);
  }
}
export async function rejectDraft(req, res, next) {
  try {
    const r = await TransactionDraft.updateOne(
      {
        _id: objectId(req.params.id),
        userId: req.user.userId,
        status: "pending",
      },
      { $set: { status: "rejected" } },
    );
    if (!r.modifiedCount)
      return res
        .status(409)
        .json({ success: false, message: "Draft unavailable" });
    res.json({ success: true });
  } catch (e) {
    next(e);
  }
}
