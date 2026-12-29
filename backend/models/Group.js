import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100, trim: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    inviteHash: { type: String, select: false },
    inviteExpiresAt: Date,
  },
  { timestamps: true },
);
schema.index({ members: 1 });
export default mongoose.model("Group", schema);
