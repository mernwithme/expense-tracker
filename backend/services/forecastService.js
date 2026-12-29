export function forecast(months) {
  const values = months
    .map((m) => Number(m.total))
    .filter((n) => Number.isFinite(n) && n >= 0);
  if (values.length < 3)
    return {
      available: false,
      reason: "At least three completed months are required",
    };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(
    values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1),
  );
  const round = (n) => Math.round(n * 100) / 100;
  return {
    available: true,
    estimate: round(mean),
    typicalRange: [round(Math.max(0, mean - sd)), round(mean + sd)],
    sampleMonths: values.length,
    method:
      "Historical mean ± one sample standard deviation; not a probability interval",
  };
}
