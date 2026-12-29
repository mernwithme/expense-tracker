import Notification from "../models/Notification.js";
export async function notify(userId, key, title, message) {
  try {
    await Notification.updateOne(
      { userId, key },
      { $setOnInsert: { title, message } },
      { upsert: true },
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
}

export async function notifyBudget(user, key, title, message) {
  await notify(user._id, key, title, message);
  if (!user.emailVerified || !user.email) return;
  const n = await Notification.findOneAndUpdate(
    {
      userId: user._id,
      key,
      emailStatus: { $ne: "sent" },
      $or: [
        { emailLeaseUntil: { $exists: false } },
        { emailLeaseUntil: { $lte: new Date() } },
      ],
    },
    {
      $set: {
        emailStatus: "sending",
        emailLeaseUntil: new Date(Date.now() + 600000),
      },
    },
    { new: true },
  );
  if (!n) return;
  try {
    const { sendBudgetNotificationEmail } = await import("./emailService.js");
    await sendBudgetNotificationEmail(
      user.email,
      title,
      message,
      String(n._id),
    );
    await Notification.updateOne(
      { _id: n._id },
      { $set: { emailStatus: "sent" }, $unset: { emailLeaseUntil: 1 } },
    );
  } catch {
    await Notification.updateOne(
      { _id: n._id },
      {
        $set: {
          emailStatus: "failed",
          emailLeaseUntil: new Date(Date.now() + 3600000),
        },
      },
    );
  }
}
