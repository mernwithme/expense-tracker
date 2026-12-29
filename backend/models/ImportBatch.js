import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    name: { type: String, maxlength: 200 },
    rows: { type: [mongoose.Schema.Types.Mixed], select: false },
    status: {
      type: String,
      enum: ["preview", "committed", "rolled_back"],
      default: "preview",
    },
    count: { type: Number, default: 0 },
    expiresAt: Date,
    committedAt: Date,
  },
  { timestamps: true },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model("ImportBatch", schema);
