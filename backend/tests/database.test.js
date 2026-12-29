import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import crypto from "node:crypto";
import app from "../app.js";
import User from "../models/User.js";
import Otp from "../models/Otp.js";
import Expense from "../models/Expense.js";
import Wallet from "../models/Wallet.js";
import Transfer from "../models/Transfer.js";
import ImportBatch from "../models/ImportBatch.js";
import { getCategoryWiseTotals } from "../utils/aggregations.js";
const uri = process.env.TEST_MONGODB_URI;
test(
  "database integration: OTP one-use, refresh, user isolation, accurate totals, wallet transfer and CSV import",
  { skip: !uri },
  async () => {
    process.env.JWT_ACCESS_SECRET = "test-access-only-" + crypto.randomUUID();
    process.env.JWT_REFRESH_SECRET = "test-refresh-only-" + crypto.randomUUID();
    const dbName = "expenseiq_test_" + crypto.randomBytes(5).toString("hex");
    await mongoose.connect(uri, { dbName });
    try {
      await Promise.all(
        [User, Otp, Expense, Wallet, Transfer, ImportBatch].map((m) =>
          m.init(),
        ),
      );
      const email = "first@example.test",
        otp = "123456";
      await Otp.create({
        email,
        otpHash: crypto
          .createHmac("sha256", process.env.JWT_ACCESS_SECRET)
          .update(email + ":" + otp)
          .digest("hex"),
        expiresAt: new Date(Date.now() + 300000),
      });
      const verified = await request(app)
        .post("/api/auth/verify-otp")
        .send({ email, otp });
      assert.equal(verified.status, 200);
      const verificationToken = verified.body.data.verificationToken;
      const registered = await request(app)
        .post("/api/auth/register")
        .send({
          name: "First User",
          email,
          password: "Password123!",
          verificationToken,
        });
      assert.equal(registered.status, 201);
      assert.ok(registered.headers["set-cookie"][0].includes("HttpOnly"));
      assert.equal(
        (await request(app).post("/api/auth/verify-otp").send({ email, otp }))
          .status,
        400,
      );
      const refresh = await request(app)
        .post("/api/auth/refresh")
        .set("Cookie", registered.headers["set-cookie"][0].split(";")[0]);
      assert.equal(refresh.status, 200);
      assert.equal(
        (
          await request(app)
            .post("/api/auth/refresh")
            .set("Cookie", registered.headers["set-cookie"][0].split(";")[0])
        ).status,
        401,
      );
      const token = refresh.body.data.accessToken,
        auth = "Bearer " + token;
      const second = await User.create({
        name: "Second User",
        email: "second@example.test",
        password: "Password123!",
        emailVerified: true,
      });
      const auth2 = "Bearer " + second.generateAccessToken();
      const create = async (type, amount) =>
        request(app)
          .post("/api/expenses")
          .set("Authorization", auth)
          .send({
            amount,
            type,
            description: type,
            category: type === "Income" ? "Salary" : "Food",
            date: "2026-01-15",
          });
      const inc = await create("Income", "100.29"),
        exp = await create("Expense", "30.10");
      assert.equal(inc.status, 201);
      assert.equal(exp.status, 201);
      const id = exp.body.data.expense._id;
      assert.equal(
        (
          await request(app)
            .get("/api/expenses/" + id)
            .set("Authorization", auth2)
        ).status,
        404,
      );
      assert.equal(
        (
          await request(app)
            .delete("/api/expenses/" + id)
            .set("Authorization", auth2)
        ).status,
        404,
      );
      const summary = await request(app)
        .get("/api/expenses/summary")
        .set("Authorization", auth);
      assert.equal(summary.body.data.netCashFlow, 70.19);
      const cats = await getCategoryWiseTotals(
        registered.body.data.user.id,
        new Date("2026-01-01"),
        new Date("2026-01-31T23:59:59Z"),
      );
      assert.equal(cats.length, 1);
      assert.equal(cats[0].total, 30.1);
      const make = async (name) =>
        (
          await request(app)
            .post("/api/wallets")
            .set("Authorization", auth)
            .send({ name, kind: "Cash", openingBalance: 100 })
        ).body.data;
      const a = await make("A"),
        b = await make("B");
      const transfer = {
        fromWallet: a._id,
        toWallet: b._id,
        amount: 25,
        requestId: "test-transfer-01",
      };
      assert.equal(
        (
          await request(app)
            .post("/api/wallets/transfers")
            .set("Authorization", auth)
            .send(transfer)
        ).status,
        201,
      );
      await request(app)
        .post("/api/wallets/transfers")
        .set("Authorization", auth)
        .send(transfer);
      const wallets = (
        await request(app).get("/api/wallets").set("Authorization", auth)
      ).body.data;
      assert.equal(wallets.find((w) => w.name === "A").balance, 75);
      assert.equal(wallets.find((w) => w.name === "B").balance, 125);
      const preview = await request(app)
        .post("/api/imports/preview")
        .set("Authorization", auth)
        .attach(
          "file",
          Buffer.from(
            "date,description,amount,type\n2026-01-18,Bus,-12,Expense",
          ),
          "statement.csv",
        );
      assert.equal(preview.status, 201);
      const batchId = preview.body.data.id;
      assert.equal(
        (
          await request(app)
            .post("/api/imports/" + batchId + "/confirm")
            .set("Authorization", auth2)
            .send({})
        ).status,
        409,
      );
      const confirmed = await request(app)
        .post("/api/imports/" + batchId + "/confirm")
        .set("Authorization", auth)
        .send({});
      assert.equal(confirmed.status, 200);
      assert.equal(
        (
          await request(app)
            .post("/api/imports/" + batchId + "/rollback")
            .set("Authorization", auth)
        ).status,
        200,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
