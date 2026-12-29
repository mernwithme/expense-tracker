import express from "express";
import Wallet from "../models/Wallet.js";
import Transfer from "../models/Transfer.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
import { toMinor } from "../utils/money.js";
import { listWallets, transferWallet } from "../services/walletService.js";
const router = express.Router(),
  wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.use(authenticateToken);
router.get(
  "/",
  wrap(async (req, res) =>
    res.json({ success: true, data: await listWallets(req.user.userId) }),
  ),
);
router.post(
  "/",
  wrap(async (req, res) => {
    const { name, kind, openingBalance = 0 } = req.body;
    const wallet = await Wallet.create({
      userId: req.user.userId,
      name,
      kind,
      openingMinor: toMinor(openingBalance, {
        allowZero: true,
        allowNegative: true,
      }),
    });
    res.status(201).json({ success: true, data: wallet });
  }),
);
router.get(
  "/transfers",
  wrap(async (req, res) =>
    res.json({
      success: true,
      data: await Transfer.find({ userId: req.user.userId })
        .sort({ date: -1 })
        .limit(100),
    }),
  ),
);
router.post(
  "/transfers",
  wrap(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await transferWallet(req.user.userId, req.body),
      }),
  ),
);
export default router;
