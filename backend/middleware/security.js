export const allowedOrigins = () =>
  new Set([
    ...(process.env.NODE_ENV !== "production"
      ? [
          "http://localhost:5173",
          "http://localhost:5174",
          "http://localhost:5175",
          "http://127.0.0.1:5173",
          "http://127.0.0.1:5174",
          "http://127.0.0.1:5175",
        ]
      : []),
    "https://expense-tracker-red-seven-55.vercel.app",
    ...(process.env.FRONTEND_URL || "")
      .split(",")
      .map((s) => s.trim().replace(/\/$/, ""))
      .filter(Boolean),
  ]);
export function requireTrustedOrigin(req, res, next) {
  const origin = req.get("origin");
  if (origin && !allowedOrigins().has(origin))
    return res
      .status(403)
      .json({ success: false, message: "Untrusted request origin" });
  if (req.get("sec-fetch-site") === "cross-site" && !origin)
    return res
      .status(403)
      .json({ success: false, message: "Untrusted request" });
  next();
}
// Single-process limiter; use a shared store or gateway when deploying multiple replicas.
export function rateLimit({ limit, windowMs, key = (req) => req.ip }) {
  const buckets = new Map();
  let cleanup = 0;
  return (req, res, next) => {
    const now = Date.now();
    if (now > cleanup) {
      for (const [k, v] of buckets) if (v.until <= now) buckets.delete(k);
      cleanup = now + windowMs;
    }
    const k = String(key(req));
    let b = buckets.get(k);
    if (!b || b.until <= now) {
      if (buckets.size >= 10000)
        return res
          .status(503)
          .json({ success: false, message: "Service busy" });
      b = { count: 0, until: now + windowMs };
      buckets.set(k, b);
    }
    if (++b.count > limit) {
      res.set("Retry-After", String(Math.ceil((b.until - now) / 1000)));
      return res
        .status(429)
        .json({
          success: false,
          message: "Too many requests. Please try again later.",
        });
    }
    next();
  };
}
