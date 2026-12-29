import Wallet from "../models/Wallet.js";
import Transfer from "../models/Transfer.js";
import Expense from "../models/Expense.js";
import { objectId } from "./transactionService.js";
import { minorExpression, fromMinor, toMinor } from "../utils/money.js";
export async function listWallets(userId) {
  const id = objectId(userId);
  const [wallets, tx, transfers] = await Promise.all([
    Wallet.find({ userId: id }).lean(),
    Expense.aggregate([
      { $match: { userId: id, walletId: { $ne: null } } },
      {
        $group: {
          _id: "$walletId",
          net: {
            $sum: {
              $cond: [
                { $eq: ["$type", "Income"] },
                minorExpression,
                { $multiply: [minorExpression, -1] },
              ],
            },
          },
        },
      },
    ]),
    Transfer.find({ userId: id }).lean(),
  ]);
  const balance = new Map(wallets.map((w) => [String(w._id), w.openingMinor]));
  for (const row of tx) {
    const k = String(row._id);
    balance.set(k, (balance.get(k) || 0) + row.net);
  }
  for (const t of transfers) {
    const f = String(t.fromWallet),
      s = String(t.toWallet);
    balance.set(f, (balance.get(f) || 0) - t.amountMinor);
    balance.set(s, (balance.get(s) || 0) + t.amountMinor);
  }
  return wallets.map((w) => ({
    ...w,
    balance: fromMinor(balance.get(String(w._id))),
    openingBalance: fromMinor(w.openingMinor),
  }));
}
export async function transferWallet(userId, body) {
  const fromWallet = objectId(body.fromWallet),
    toWallet = objectId(body.toWallet);
  if (fromWallet.equals(toWallet))
    throw Object.assign(new Error("Choose different wallets"), { status: 400 });
  if (
    (await Wallet.countDocuments({
      userId,
      _id: { $in: [fromWallet, toWallet] },
      archived: false,
    })) !== 2
  )
    throw Object.assign(new Error("Wallet not found"), { status: 404 });
  if (
    typeof body.requestId !== "string" ||
    !/^[a-zA-Z0-9-]{8,100}$/.test(body.requestId)
  )
    throw Object.assign(new Error("Request ID required"), { status: 400 });
  const amountMinor = toMinor(body.amount);
  try {
    return await Transfer.create({
      userId,
      fromWallet,
      toWallet,
      amountMinor,
      requestId: body.requestId,
    });
  } catch (e) {
    if (e.code !== 11000) throw e;
    const existing = await Transfer.findOne({
      userId,
      requestId: body.requestId,
    });
    if (
      !existing ||
      !existing.fromWallet.equals(fromWallet) ||
      !existing.toWallet.equals(toWallet) ||
      existing.amountMinor !== amountMinor
    )
      throw Object.assign(new Error("Request ID already used"), {
        status: 409,
      });
    return existing;
  }
}
