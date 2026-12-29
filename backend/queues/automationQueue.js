import IORedis from "ioredis";
import { Queue, Worker } from "bullmq";
import {
  runAutomation,
  runClosedMonthReport,
} from "../services/automationService.js";
export async function startAutomationWorker() {
  if (!process.env.REDIS_URL)
    throw new Error("REDIS_URL required for durable automation worker");
  const connection = new IORedis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });
  const queue = new Queue("expenseiq-automation", { connection });
  const opts = {
    attempts: 4,
    backoff: { type: "exponential", delay: 30000 },
    removeOnComplete: 50,
    removeOnFail: 200,
  };
  await queue.upsertJobScheduler(
    "automation-minute",
    { every: 60000 },
    { name: "automation", data: {}, opts },
  );
  await queue.upsertJobScheduler(
    "report-daily",
    { every: 86400000 },
    { name: "reports", data: {}, opts },
  );
  const worker = new Worker(
    "expenseiq-automation",
    (job) =>
      job.name === "reports" ? runClosedMonthReport() : runAutomation(),
    { connection, concurrency: 1 },
  );
  worker.on("failed", (job, err) =>
    console.error(
      JSON.stringify({ event: "job_failed", id: job?.id, error: err.name }),
    ),
  );
  return async () => {
    await worker.close();
    await queue.close();
    await connection.quit();
  };
}
