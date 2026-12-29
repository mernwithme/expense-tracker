import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    from: { type: mongoose.Schema.Types.ObjectId, required: true },
    to: { type: mongoose.Schema.Types.ObjectId, required: true },
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    confirmed: { type: Boolean, default: false },
    requestId: { type: String, required: true },
  },
  { timestamps: true },
);
schema.index({ groupId: 1, from: 1, requestId: 1 }, { unique: true });
export default mongoose.model("Settlement", schema);
