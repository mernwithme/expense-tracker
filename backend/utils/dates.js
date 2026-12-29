const invalid = (message = "Invalid date range") =>
  Object.assign(new Error(message), { status: 400 });
export function dateValue(value) {
  if (typeof value !== "string" && !(value instanceof Date)) throw invalid();
  const d = new Date(value);
  if (!Number.isFinite(+d)) throw invalid();
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    d.toISOString().slice(0, 10) !== value
  )
    throw invalid();
  return d;
}
export function range(start, end) {
  const q = {};
  if (start) q.$gte = dateValue(start);
  if (end) {
    const d = dateValue(end);
    if (typeof end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(end)) {
      d.setUTCDate(d.getUTCDate() + 1);
      q.$lt = d;
    } else q.$lte = d;
  }
  if (q.$gte && ((q.$lt && q.$gte >= q.$lt) || (q.$lte && q.$gte > q.$lte)))
    throw invalid("End date cannot be before start date.");
  return q;
}
export function monthBounds(date = new Date()) {
  const y = date.getUTCFullYear(),
    m = date.getUTCMonth();
  return {
    month: `${y}-${String(m + 1).padStart(2, "0")}`,
    start: new Date(Date.UTC(y, m, 1)),
    end: new Date(Date.UTC(y, m + 1, 1) - 1),
  };
}
