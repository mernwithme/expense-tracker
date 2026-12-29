import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    key: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    readAt: Date,
    emailStatus: { type: String, enum: ["sending", "sent", "failed"] },
    emailLeaseUntil: Date,
  },
  { timestamps: true },
);
schema.index({ userId: 1, key: 1 }, { unique: true });
schema.index({ userId: 1, createdAt: -1 });
export default mongoose.model("Notification", schema);
