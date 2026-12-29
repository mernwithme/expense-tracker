import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    targetMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    deadline: { type: Date, required: true },
    contributions: [
      {
        amountMinor: {
          type: Number,
          required: true,
          min: 1,
          validate: Number.isSafeInteger,
        },
        date: { type: Date, default: Date.now },
        requestId: { type: String, required: true },
      },
    ],
  },
  { timestamps: true },
);
export default mongoose.model("SavingsGoal", schema);
