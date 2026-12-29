// Loopback-only test HTTP server. No MongoDB, external providers, or real credentials.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
const cookies = new Set();
const data = { accessToken: "qa-access-token", user: { id: "qa", name: "QA Tester", email: "qa@example.test" } };
const respond = (res, status, payload) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ success: status < 400, data: payload }));
};
const rotate = (res, old) => {
  if (old) cookies.delete(old);
  const next = randomUUID();
  cookies.add(next);
  // Local fixture runs over HTTP; production Secure attribute is covered with Supertest.
  res.setHeader("Set-Cookie", "expenseiq_refresh=" + next + "; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=3600");
  respond(res, 200, data);
};
createServer((req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  const cookie = (req.headers.cookie || "").match(/(?:^|; )expenseiq_refresh=([^;]+)/)?.[1];
  if (path === "/health") return respond(res, 200, {});
  if (path === "/api/auth/login" && req.method === "POST") return rotate(res);
  if (path === "/api/auth/refresh" && req.method === "POST") {
    if (!cookies.has(cookie)) return respond(res, 401, {});
    return rotate(res, cookie);
  }
  if (path === "/api/auth/logout" && req.method === "POST") {
    cookies.delete(cookie);
    res.setHeader("Set-Cookie", "expenseiq_refresh=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0");
    return respond(res, 200, {});
  }
  if (req.headers.authorization !== "Bearer qa-access-token") return respond(res, 401, {});
  if (path === "/api/analytics/dashboard") return respond(res, 200, {
    currentMonth: { total: 0, expenseCount: 0, totalBudget: 0, budgetUsed: 0, budgetRemaining: 0, budgetPercentageUsed: 0 },
    categoryTotals: [], monthlyTrend: [], topCategories: [],
  });
  if (path === "/api/budgets/current-month") return respond(res, 200, { budgets: [] });
  if (path === "/api/ai/cached") return respond(res, 200, { insights: [] });
  return respond(res, 200, []);
}).listen(5176, "127.0.0.1");
