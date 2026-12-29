import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import { startAutomationWorker } from "./queues/automationQueue.js";
await connectDB();
const close = await startAutomationWorker();
const shutdown = async () => {
  await close();
  await mongoose.disconnect();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
