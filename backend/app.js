import express from "express";
import swaggerUi from "swagger-ui-express";
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./routes/authRoutes.js";
import expenseRoutes from "./routes/expenseRoutes.js";
import budgetRoutes from "./routes/budgetRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import exportRoutes from "./routes/exportRoutes.js";
import ocrRoutes from "./routes/ocrRoutes.js";
import voiceRoutes from "./routes/voiceRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";

import mongoose from "mongoose";
import { openapi } from "./docs/openapi.js";
import walletRoutes from "./routes/walletRoutes.js";
import importRoutes from "./routes/importRoutes.js";
import plannerRoutes from "./routes/plannerRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import { allowedOrigins, rateLimit } from "./middleware/security.js";
export const app = express();
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || allowedOrigins().has(origin)),
    credentials: true,
  }),
);
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));
app.use("/api", rateLimit({ limit: 300, windowMs: 60000 }));
app.use((req, res, next) => {
  const started = Date.now();
  res.on("finish", () =>
    console.info(
      JSON.stringify({
        event: "request",
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Date.now() - started,
      }),
    ),
  );
  next();
});
app.get("/openapi.json", (req, res) => res.json(openapi));
app.use(
  "/docs",
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'"],
        "style-src": ["'self'", "'unsafe-inline'"],
        "img-src": ["'self'", "data:"],
      },
    },
  }),
  swaggerUi.serve,
  swaggerUi.setup(openapi),
);
app.get("/", (req, res) =>
  res.json({ success: true, message: "ExpenseIQ API" }),
);
app.get("/health", (req, res) =>
  res
    .status(mongoose.connection.readyState === 1 ? 200 : 503)
    .json({
      success: mongoose.connection.readyState === 1,
      database: mongoose.connection.readyState === 1 ? "ready" : "unavailable",
    }),
);
app.use("/api/auth", authRoutes);
app.use("/api/wallets", walletRoutes);
app.use("/api/imports", importRoutes);
app.use("/api/planner", plannerRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/expenses", expenseRoutes);
app.use(
  "/api/expenses/ocr",
  rateLimit({ limit: 10, windowMs: 60000 }),
  ocrRoutes,
);
app.use("/api/expenses/voice", voiceRoutes);
app.use("/api/ocr", rateLimit({ limit: 10, windowMs: 60000 }), ocrRoutes);
app.use("/api/voice", voiceRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/ai", rateLimit({ limit: 30, windowMs: 60000 }), aiRoutes);
app.use("/api/export", exportRoutes);
app.use(
  "/api/reports",
  rateLimit({ limit: 10, windowMs: 60000 }),
  reportRoutes,
);

app.use((req, res) =>
  res.status(404).json({ success: false, message: "Route not found" }),
);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(
    JSON.stringify({ event: "request_error", name: err.name, code: err.code }),
  );
  const status =
    err.status ||
    err.statusCode ||
    (err.code === 11000
      ? 409
      : ["CastError", "ValidationError", "MulterError"].includes(err.name)
        ? 400
        : 500);
  res
    .status(status)
    .json({
      success: false,
      message:
        status >= 500
          ? "Internal server error"
          : err.code === 11000
            ? "Duplicate record"
            : err.name === "CastError"
              ? "Invalid identifier"
              : err.message,
    });
});
export default app;
