import { toMinor } from "../utils/money.js";
const bad = () =>
  Object.assign(new Error("Invalid split: shares must total the expense"), {
    status: 400,
  });
export function splitAmount(amount, participants, mode, custom = {}) {
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !participants.length ||
    new Set(participants).size !== participants.length
  )
    throw bad();
  if (mode === "equal")
    return participants.map((userId, i) => ({
      userId,
      amountMinor:
        Math.floor(amount / participants.length) +
        (i < amount % participants.length ? 1 : 0),
    }));
  if (mode === "custom") {
    const result = participants.map((userId) => ({
      userId,
      amountMinor: toMinor(custom[userId], { allowZero: true }),
    }));
    if (result.reduce((a, r) => a + r.amountMinor, 0) !== amount) throw bad();
    return result;
  }
  if (mode === "percentage") {
    const weights = participants.map((id) =>
      toMinor(custom[id], { allowZero: true }),
    );
    if (weights.reduce((a, w) => a + w, 0) !== 10000) throw bad();
    const exact = weights.map((w) => BigInt(amount) * BigInt(w));
    const base = exact.map((n) => Number(n / 10000n));
    const order = exact
      .map((n, i) => ({ i, r: n % 10000n }))
      .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
    let remain = amount - base.reduce((a, b) => a + b, 0);
    for (const { i } of order) if (remain-- > 0) base[i]++;
    return participants.map((userId, i) => ({ userId, amountMinor: base[i] }));
  }
  throw bad();
}
export function calculateBalances(members, expenses, settlements) {
  const net = new Map(members.map((id) => [String(id), 0]));
  for (const e of expenses) {
    const p = String(e.payerId);
    net.set(p, (net.get(p) || 0) + e.amountMinor);
    for (const s of e.shares) {
      const id = String(s.userId);
      net.set(id, (net.get(id) || 0) - s.amountMinor);
    }
  }
  for (const s of settlements.filter((s) => s.confirmed)) {
    const f = String(s.from),
      t = String(s.to);
    net.set(f, (net.get(f) || 0) + s.amountMinor);
    net.set(t, (net.get(t) || 0) - s.amountMinor);
  }
  const debtors = [...net]
      .filter(([, n]) => n < 0)
      .map(([id, n]) => ({ id, n: -n })),
    creditors = [...net].filter(([, n]) => n > 0).map(([id, n]) => ({ id, n })),
    suggestions = [];
  let i = 0,
    j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i],
      c = creditors[j],
      amountMinor = Math.min(d.n, c.n);
    suggestions.push({ from: d.id, to: c.id, amountMinor });
    d.n -= amountMinor;
    c.n -= amountMinor;
    if (!d.n) i++;
    if (!c.n) j++;
  }
  return {
    balances: [...net].map(([userId, amountMinor]) => ({
      userId,
      amountMinor,
    })),
    suggestions,
  };
}
