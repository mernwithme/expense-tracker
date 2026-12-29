import User from "../models/User.js";
import Otp from "../models/Otp.js";
import {
  digest,
  startSession,
  rotateSession,
  endSession,
} from "../services/sessionService.js";
const profile = (u) => ({ id: u._id, name: u.name, email: u.email });
const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });
export const register = async (req, res, next) => {
  try {
    const { name, email, password, verificationToken } = req.body;
    if (
      typeof verificationToken !== "string" ||
      verificationToken.length !== 64
    )
      return fail(res, 400, "Verify your email first.");
    if (await User.exists({ email }))
      return fail(res, 409, "Unable to register this email.");
    const verified = await Otp.findOneAndDelete({
      email,
      verified: true,
      expiresAt: { $gt: new Date() },
      verificationHash: digest(verificationToken),
    });
    if (!verified)
      return fail(res, 400, "Verification expired. Request a new code.");
    const user = await User.create({
      name,
      email,
      password,
      emailVerified: true,
    });
    const accessToken = await startSession(user, res);
    res
      .status(201)
      .json({ success: true, data: { user: profile(user), accessToken } });
  } catch (e) {
    next(e);
  }
};
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password)))
      return fail(res, 401, "Invalid email or password");
    const accessToken = await startSession(user, res);
    res.json({ success: true, data: { user: profile(user), accessToken } });
  } catch (e) {
    next(e);
  }
};
export const refreshToken = async (req, res, next) => {
  try {
    const data = await rotateSession(req, res);
    if (!data) return fail(res, 401, "Session expired. Please sign in.");
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
};
export const logout = async (req, res, next) => {
  try {
    await endSession(req, res);
    res.json({ success: true, message: "Logged out" });
  } catch (e) {
    next(e);
  }
};
export const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) return fail(res, 404, "User not found");
    res.json({ success: true, data: { user: profile(user) } });
  } catch (e) {
    next(e);
  }
};
