import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import User from "../models/User.js";
import Expense from "../models/Expense.js";
import ImportBatch from "../models/ImportBatch.js";
import RecurringRule from "../models/RecurringRule.js";
import Notification from "../models/Notification.js";
import { digest } from "../services/sessionService.js";
import { executeTool } from "../services/ai/toolRegistry.js";
import { processRecurring } from "../services/recurringService.js";
import { csvPreview } from "../services/importService.js";
import { expenseCategories, incomeCategories } from "../utils/categories.js";
import * as frontendCategories from "../../frontend/src/utils/categories.js";

process.env.JWT_ACCESS_SECRET = "qa-test-only-access-secret-not-production";
process.env.JWT_REFRESH_SECRET = "qa-test-only-refresh-secret-not-production";
const id = "507f1f77bcf86cd799439011";
const user = new User({ _id: id, name: "QA User", email: "qa@example.test", password: "unused-test-password" });
const auth = () => "Bearer " + user.generateAccessToken();
const lookupUser = (t) => t.mock.method(User, "findById", () => ({ select: async () => user }));
const env = (t, key, value) => {
  const previous = process.env[key];
  process.env[key] = value;
  t.after(() => {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  });
};
const origin = "https://expense-tracker-red-seven-55.vercel.app";
test("production login/refresh rotates host-only Secure HttpOnly Lax cookie and never caches credentials", async (t) => {
  env(t, "NODE_ENV", "production");
  let stored;
  t.mock.method(User, "findOne", () => ({ select: async () => user }));
  t.mock.method(user, "comparePassword", async () => true);
  t.mock.method(User, "updateOne", async (filter, change) => {
    if (change.$set) stored = change.$set.refreshToken;
    if (change.$unset && filter.refreshToken === stored) stored = undefined;
    return { modifiedCount: 1 };
  });
  t.mock.method(User, "findOneAndUpdate", async (filter, change) => {
    if (filter.refreshToken !== stored) return null;
    stored = change.$set.refreshToken;
    return user;
  });
  const login = await request(app).post("/api/auth/login").set("Origin", origin)
    .send({ email: "qa@example.test", password: "test-password" });
  assert.equal(login.status, 200);
  assert.equal(login.headers["access-control-allow-origin"], origin);
  assert.equal(login.headers["access-control-allow-credentials"], "true");
  assert.equal(login.headers["cache-control"], "no-store");
  const setCookie = login.headers["set-cookie"][0];
  for (const directive of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/api/auth", "Max-Age=604800"]) assert.ok(setCookie.includes(directive));
  assert.ok(!/Domain=/i.test(setCookie));
  assert.equal(login.body.data.refreshToken, undefined);
  const cookie = setCookie.split(";")[0];
  assert.equal(stored, digest(cookie.split("=")[1]));
  const refreshed = await request(app).post("/api/auth/refresh").set("Origin", origin).set("Cookie", cookie);
  assert.equal(refreshed.status, 200);
  assert.equal(refreshed.headers["cache-control"], "no-store");
  const rotated = refreshed.headers["set-cookie"][0].split(";")[0];
  assert.notEqual(cookie, rotated);
  assert.equal((await request(app).post("/api/auth/refresh").set("Cookie", cookie)).status, 401);
  assert.equal((await request(app).post("/api/auth/refresh").set("Cookie", rotated).set("Origin", "https://evil.example")).status, 403);
  const loggedOut = await request(app).post("/api/auth/logout").set("Cookie", rotated);
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.headers["set-cookie"][0], /Path=\/api\/auth;.*HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await request(app).post("/api/auth/refresh").set("Cookie", rotated)).status, 401);
});

test("allowed CORS preflight supports credentials, denies unknown origin", async (t) => {
  env(t, "NODE_ENV", "production");
  env(t, "FRONTEND_URL", "https://preview.example.test/");
  const ok = await request(app).options("/api/auth/refresh").set("Origin", "https://preview.example.test").set("Access-Control-Request-Method", "POST");
  assert.equal(ok.status, 204);
  assert.equal(ok.headers["access-control-allow-origin"], "https://preview.example.test");
  assert.equal(ok.headers["access-control-allow-credentials"], "true");
  const denied = await request(app).options("/api/auth/refresh").set("Origin", "https://untrusted.example").set("Access-Control-Request-Method", "POST");
  assert.equal(denied.headers["access-control-allow-origin"], undefined);
});

test("history, summary and every export reject reversed date ranges before querying transactions", async (t) => {
  lookupUser(t);
  t.mock.method(Expense, "find", () => assert.fail("invalid range must not query records"));
  for (const path of ["/api/expenses", "/api/expenses/summary", "/api/export/csv", "/api/export/excel", "/api/export/pdf"]) {
    const response = await request(app).get(path).set("Authorization", auth()).query({ startDate: "2026-12-29", endDate: "2026-12-01" });
    assert.equal(response.status, 400, path);
    assert.match(response.body.message, /End date cannot be before start date/);
  }
});

test("transaction create, update and recurring creation reject mismatched categories", async (t) => {
  lookupUser(t);
  t.mock.method(Expense, "create", () => assert.fail("invalid categories must not persist"));
  t.mock.method(RecurringRule, "create", () => assert.fail("invalid recurring rule must not persist"));
  t.mock.method(Expense, "findOne", async () => ({
    toObject: () => ({ amount: 50, type: "Expense", category: "Food", description: "QA" }),
    save: () => assert.fail("invalid update must not persist"),
  }));
  const payload = { amount: 50, description: "QA only", type: "Expense", category: "Salary" };
  for (const [type, category] of [["Expense", "Salary"], ["Income", "Food"]]) {
    const body = { ...payload, type, category };
    const created = await request(app).post("/api/expenses").set("Authorization", auth()).send(body);
    assert.equal(created.status, 400);
    assert.match(created.body.message, /valid category/);
    const scheduled = await request(app).post("/api/planner/recurring").set("Authorization", auth())
      .send({ ...body, frequency: "monthly", nextRun: new Date(Date.now() + 86400000).toISOString() });
    assert.equal(scheduled.status, 400);
  }
  const updated = await request(app).put("/api/expenses/" + id).set("Authorization", auth()).send({ type: "Income" });
  assert.equal(updated.status, 400);
  await assert.rejects(executeTool("createTransactionDraft", payload, id, { allowDraft: true }), /valid category/);
});

test("CSV preview and voice entry enforce category/type compatibility and Others remains available", async (t) => {
  lookupUser(t);
  const checked = csvPreview(Buffer.from("date,description,amount,type,category\n2026-12-01,Payroll,500,Income,\n2026-12-02,Food,-20,Expense,Salary\n2026-12-03,Other income,100,Income,\n2026-12-04,Gift,20,Income,Gift"));
  assert.equal(checked[0].category, "Salary");
  assert.match(checked[1].error, /valid category/);
  assert.equal(checked[2].category, "Others");
  assert.equal(checked[3].category, "Gift");
  t.mock.method(ImportBatch, "create", async (data) => ({ ...data, _id: id }));
  const preview = await request(app).post("/api/imports/preview").set("Authorization", auth())
    .attach("file", Buffer.from("date,description,amount,type,category\n2026-12-02,Food,-20,Expense,Salary"), "qa.csv");
  assert.equal(preview.status, 201);
  assert.match(preview.body.data.rows[0].error, /valid category/);
  const voice = await request(app).post("/api/voice/parse").set("Authorization", auth())
    .send({ text: "Received ₹350 for food reimbursement" });
  assert.equal(voice.status, 200);
  assert.equal(voice.body.data.type, "Income");
  assert.equal(voice.body.data.category, "Others");
  // UI options and persisted transaction policy must match.
  assert.deepEqual(frontendCategories.expenseCategories, expenseCategories);
  assert.deepEqual(frontendCategories.incomeCategories, incomeCategories);
});

test("existing invalid recurring templates cannot be resumed and are paused with a notification", async (t) => {
  lookupUser(t);
  const rule = { _id: id, id, userId: id, nextRun: new Date(), template: { type: "Income", category: "Food" } };
  t.mock.method(RecurringRule, "findOne", async () => rule);
  t.mock.method(RecurringRule, "findOneAndUpdate", () => assert.fail("invalid rule must not resume"));
  const resume = await request(app).patch("/api/planner/recurring/" + id).set("Authorization", auth()).send({ active: true });
  assert.equal(resume.status, 400);
  t.mock.method(RecurringRule, "find", () => ({ sort: () => ({ limit: async () => [rule] }) }));
  let paused = false, notified = false;
  t.mock.method(RecurringRule, "updateOne", async (_, update) => { paused = update.$set.active === false; });
  t.mock.method(Notification, "updateOne", async () => { notified = true; });
  t.mock.method(Expense, "create", () => assert.fail("legacy rule must not create invalid transaction"));
  await processRecurring();
  assert.ok(paused && notified);
});

test("manual report trigger is denied in production even if enabled and disabled by default in development", async (t) => {
  lookupUser(t);
  env(t, "NODE_ENV", "production");
  env(t, "ENABLE_DEV_REPORT_TRIGGER", "1");
  const production = await request(app).post("/api/reports/trigger").set("Authorization", auth());
  assert.equal(production.status, 403);
  assert.match(production.body.message, /disabled/);
  process.env.NODE_ENV = "development";
  process.env.ENABLE_DEV_REPORT_TRIGGER = "0";
  assert.equal((await request(app).post("/api/reports/trigger").set("Authorization", auth())).status, 403);
});
