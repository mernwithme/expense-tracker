import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    template: { type: mongoose.Schema.Types.Mixed, required: true },
    frequency: { type: String, enum: ["weekly", "monthly"], required: true },
    nextRun: { type: Date, required: true, index: true },
    anchorDay: { type: Number, min: 1, max: 31 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export default mongoose.model("RecurringRule", schema);
