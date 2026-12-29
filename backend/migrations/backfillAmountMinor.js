import "dotenv/config";
import mongoose from "mongoose";
import Expense from "../models/Expense.js";
import { toMinor } from "../utils/money.js";
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
await mongoose.connect(process.env.MONGODB_URI);
try {
  let valid = 0,
    invalid = 0;
  for await (const tx of Expense.find({
    amountMinor: { $exists: false },
  }).cursor()) {
    try {
      const minor = toMinor(tx.amount);
      valid++;
      if (process.argv.includes("--apply"))
        await Expense.updateOne(
          { _id: tx._id, amountMinor: { $exists: false } },
          { $set: { amountMinor: minor } },
        );
    } catch {
      invalid++;
    }
  }
  console.log(
    JSON.stringify({
      mode: process.argv.includes("--apply") ? "apply" : "dry-run",
      valid,
      invalid,
    }),
  );
  if (invalid) process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
