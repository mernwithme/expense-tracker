import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
test("protected routes reject unauthenticated callers", async () => {
  for (const endpoint of [
    "/api/expenses",
    "/api/wallets",
    "/api/imports",
    "/api/planner/goals",
    "/api/groups",
    "/api/analytics/forecast",
    "/api/ai/chat/history",
    "/api/reports/preferences",
  ]) {
    const res = await request(app).get(endpoint);
    assert.equal(res.status, 401, endpoint);
  }
  const trigger = await request(app).post("/api/reports/trigger");
  assert.equal(trigger.status, 401);
});
test("untrusted authentication origin is blocked", async () => {
  const res = await request(app)
    .post("/api/auth/refresh")
    .set("Origin", "https://untrusted.vercel.app");
  assert.equal(res.status, 403);
});
test("health is unavailable without a connected database", async () =>
  assert.equal((await request(app).get("/health")).status, 503));
test("invalid OTP and invalid registration payload fail validation", async () => {
  assert.equal(
    (
      await request(app)
        .post("/api/auth/verify-otp")
        .send({ email: "invalid", otp: "123" })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/auth/register")
        .send({ name: "X", email: "bad", password: "x" })
    ).status,
    400,
  );
});
