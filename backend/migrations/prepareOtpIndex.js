// Run only against a backed-up database during a maintenance window.
// OTP records are ephemeral. --apply invalidates pending registration codes.
import "dotenv/config";
import mongoose from "mongoose";
if (!process.env.MONGODB_URI) throw Error("Missing MONGODB_URI");
await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
try {
  const c = mongoose.connection.collection("otps");
  const indexes = await c
    .indexes()
    .catch((e) => (e.code === 26 ? [] : Promise.reject(e)));
  const old = indexes.find((i) => i.key.email === 1 && !i.unique);
  const legacy = await c.countDocuments({ otpHash: { $exists: false } });
  console.log(
    JSON.stringify({
      legacyRecords: legacy,
      oldNonUniqueIndex: !!old,
      mode: process.argv.includes("--apply") ? "apply" : "dry-run",
    }),
  );
  if (process.argv.includes("--apply")) {
    await c.deleteMany({});
    if (old) await c.dropIndex(old.name);
    await c.createIndex({ email: 1 }, { unique: true });
    await c.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  }
} finally {
  await mongoose.disconnect();
}
