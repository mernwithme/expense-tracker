import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    payerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    description: { type: String, required: true, maxlength: 200 },
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    shares: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, required: true },
        amountMinor: {
          type: Number,
          required: true,
          min: 0,
          validate: Number.isSafeInteger,
        },
      },
    ],
  },
  { timestamps: true },
);
export default mongoose.model("GroupExpense", schema);
