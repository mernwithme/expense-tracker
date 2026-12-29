export function toMinor(
  value,
  { allowZero = false, allowNegative = false } = {},
) {
  if (typeof value !== "string" && typeof value !== "number")
    throw Object.assign(new Error("Invalid amount"), { status: 400 });
  const str = String(value).trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(str))
    throw Object.assign(
      new Error("Amount must have at most two decimal places"),
      { status: 400 },
    );
  const neg = str.startsWith("-"),
    [whole, frac = ""] = str.replace(/^-/, "").split(".");
  const minor =
    (Number(whole) * 100 + Number(frac.padEnd(2, "0"))) * (neg ? -1 : 1);
  if (
    !Number.isSafeInteger(minor) ||
    Math.abs(minor) > 1000000000000 ||
    (!allowNegative && minor < 0) ||
    (!allowZero && minor === 0)
  )
    throw Object.assign(new Error("Amount out of range"), { status: 400 });
  return minor;
}
export const minorOf = (row) =>
  row.amountMinor ?? Math.round(Number(row.amount) * 100);
export const fromMinor = (minor) => minor / 100;
export const addMoney = (a, b) =>
  (Math.round(a * 100) + Math.round(b * 100)) / 100;
export const minorExpression = {
  $ifNull: ["$amountMinor", { $round: [{ $multiply: ["$amount", 100] }, 0] }],
};
export const expenseOnly = { type: { $ne: "Income" } };
