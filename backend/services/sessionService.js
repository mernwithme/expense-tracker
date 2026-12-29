import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
export const digest = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
const cookieName = "expenseiq_refresh";
const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Cookies are delivered through the same-origin /api proxy.
  sameSite: "lax",
  path: "/api/auth",
});
export const getRefreshCookie = (req) => {
  const value = (req.headers.cookie || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookieName + "="));
  return value?.slice(cookieName.length + 1) || "";
};
const issueRefresh = (userId) =>
  jwt.sign(
    { userId, jti: crypto.randomUUID() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "7d", algorithm: "HS256" },
  );
export async function startSession(user, res) {
  const token = issueRefresh(user._id.toString());
  await User.updateOne(
    { _id: user._id },
    { $set: { refreshToken: digest(token) } },
  );
  res.cookie(cookieName, token, {
    ...cookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return user.generateAccessToken();
}
export async function rotateSession(req, res) {
  const old = getRefreshCookie(req);
  if (!old) return null;
  let decoded;
  try {
    decoded = jwt.verify(old, process.env.JWT_REFRESH_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return null;
  }
  const token = issueRefresh(decoded.userId);
  const user = await User.findOneAndUpdate(
    { _id: decoded.userId, refreshToken: digest(old) },
    { $set: { refreshToken: digest(token) } },
    { new: true },
  );
  if (!user) return null;
  res.cookie(cookieName, token, {
    ...cookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return {
    accessToken: user.generateAccessToken(),
    user: { id: user._id, name: user.name, email: user.email },
  };
}
export async function endSession(req, res) {
  const token = getRefreshCookie(req);
  if (token)
    await User.updateOne(
      { refreshToken: digest(token) },
      { $unset: { refreshToken: 1 } },
    );
  res.clearCookie(cookieName, cookieOptions());
}
