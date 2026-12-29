import crypto from "node:crypto";
import Otp from "../models/Otp.js";
import User from "../models/User.js";
import { sendOtpEmail } from "../services/emailService.js";
import { digest } from "../services/sessionService.js";
const hashCode = (email, otp) =>
  crypto
    .createHmac("sha256", process.env.JWT_ACCESS_SECRET)
    .update(email + ":" + otp)
    .digest("hex");
const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });
export const sendOtp = async (req, res, next) => {
  try {
    const { email, name } = req.body;
    if (await User.exists({ email }))
      return fail(
        res,
        400,
        "Unable to send verification code for this address.",
      );
    const now = new Date(),
      otp = crypto.randomInt(100000, 1000000).toString();
    const existing = await Otp.findOne({ email });
    if (existing && existing.lastSentAt > new Date(now - 60000))
      return fail(res, 429, "Please wait before requesting another code.");
    const active = existing && existing.expiresAt > now;
    if (active && existing.attempts >= 3)
      return fail(res, 429, "Too many requests. Wait until the code expires.");
    const data = {
      otpHash: hashCode(email, otp),
      expiresAt: new Date(+now + 300000),
      verified: false,
      failedAttempts: 0,
      lastSentAt: now,
      attempts: active ? existing.attempts + 1 : 1,
    };
    let record;
    if (existing) {
      record = await Otp.findOneAndUpdate(
        { _id: existing._id, lastSentAt: existing.lastSentAt },
        { $set: data, $unset: { verificationHash: 1, otp: 1 } },
        { new: true },
      );
      if (!record)
        return fail(res, 429, "Please wait before requesting another code.");
    } else {
      try {
        record = await Otp.create({ email, ...data });
      } catch (e) {
        if (e.code === 11000)
          return fail(res, 429, "Please wait before requesting another code.");
        throw e;
      }
    }
    try {
      await sendOtpEmail(email, name || "", otp);
    } catch {
      await Otp.deleteOne({ _id: record._id, lastSentAt: now });
      return fail(
        res,
        503,
        "Unable to deliver verification email. Please retry.",
      );
    }
    res.json({
      success: true,
      message: "Verification code sent to your email.",
    });
  } catch (e) {
    next(e);
  }
};
export const resendOtp = sendOtp;
export const verifyOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const criteria = {
      email,
      expiresAt: { $gt: new Date() },
      verified: false,
      failedAttempts: { $lt: 5 },
    };
    const verificationToken = crypto.randomBytes(32).toString("hex");
    const record = await Otp.findOneAndUpdate(
      { ...criteria, otpHash: hashCode(email, otp) },
      {
        $set: {
          verified: true,
          verificationHash: digest(verificationToken),
          expiresAt: new Date(Date.now() + 300000),
        },
      },
      { new: true },
    );
    if (!record) {
      await Otp.updateOne(criteria, { $inc: { failedAttempts: 1 } });
      return fail(res, 400, "Invalid or expired verification code.");
    }
    res.json({
      success: true,
      message: "Email verified successfully.",
      data: { verificationToken },
    });
  } catch (e) {
    next(e);
  }
};
