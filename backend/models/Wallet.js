import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    kind: {
      type: String,
      enum: ["Bank", "Cash", "UPI", "Card", "Other"],
      required: true,
    },
    openingMinor: {
      type: Number,
      required: true,
      validate: Number.isSafeInteger,
    },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true },
);
schema.index({ userId: 1, name: 1 }, { unique: true });
export default mongoose.model("Wallet", schema);
