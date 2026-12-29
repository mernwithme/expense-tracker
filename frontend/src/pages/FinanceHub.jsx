import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { categoriesForType, validCategory } from "../utils/categories";
const money = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });
const day = (v) => String(v || "").slice(0, 10);
const keys = [
  "Wallets",
  "Imports",
  "Recurring",
  "Goals",
  "Groups",
  "Forecast",
  "Notifications",
];
const today = () => new Date().toISOString().slice(0, 10);
const requestId = () => crypto.randomUUID();
const form = (e) => Object.fromEntries(new FormData(e.currentTarget));
function useData(path, options = {}) {
  return useQuery({
    queryKey: [path],
    queryFn: async () => (await api.get(path)).data.data,
    ...options,
  });
}
function Panel({ title, children }) {
  return (
    <section className="card border-0 shadow-sm p-3 p-lg-4 mb-3">
      <h2 className="h5 fw-bold mb-3">{title}</h2>
      {children}
    </section>
  );
}
function Field({ name, label, type = "text", required = true, ...props }) {
  return (
    <label className="form-label w-100">
      {label}
      <input
        className="form-control mt-1"
        name={name}
        type={type}
        required={required}
        {...props}
      />
    </label>
  );
}
function Select({ name, label, options, required = true, ...props }) {
  return (
    <label className="form-label w-100">
      {label}
      <select
        className="form-select mt-1"
        name={name}
        required={required}
        {...props}
      >
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
function ErrorState({ query }) {
  return query.isPending ? (
    <p role="status">Loading…</p>
  ) : query.isError ? (
    <div className="alert alert-danger">
      Unable to load data.{" "}
      <button className="btn btn-link" onClick={() => query.refetch()}>
        Retry
      </button>
    </div>
  ) : null;
}
function useAction() {
  const client = useQueryClient();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [success, setSuccess] = useState("");
  const run = async (fn, message = "Changes saved") => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const result = await fn();
      await client.invalidateQueries();
      setSuccess(message);
      return result;
    } catch (e) {
      setError(e.response?.data?.message || e.message || "Request failed");
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, success, run };
}
function Feedback({ action }) {
  return (
    <>
      {action.error && (
        <div className="alert alert-danger" role="alert">
          {action.error}
        </div>
      )}
      {action.success && (
        <div className="alert alert-success" role="status">
          {action.success}
        </div>
      )}
    </>
  );
}
function WalletOptions({ wallets, optional = false }) {
  return [
    ...(optional ? [{ value: "", label: "Unassigned" }] : []),
    ...wallets.map((w) => ({ value: w._id, label: w.name })),
  ];
}
function Wallets() {
  const q = useData("/wallets"),
    t = useData("/wallets/transfers"),
    action = useAction(),
    wallets = q.data || [];
  return (
    <>
      <Feedback action={action} />
      <ErrorState query={q} />
      <div className="row g-3 mb-4">
        {wallets.map((w) => (
          <div className="col-sm-6 col-lg-4" key={w._id}>
            <div className="card p-3 shadow-sm border-0 h-100">
              <span className="text-muted small">{w.kind}</span>
              <h3 className="h5">{w.name}</h3>
              <strong className="fs-3">{money(w.balance)}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="row g-3">
        <div className="col-md-6">
          <Panel title="Add wallet">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = form(e),
                  target = e.currentTarget;
                action.run(async () => {
                  await api.post("/wallets", data);
                  target.reset();
                });
              }}
            >
              <Field name="name" label="Wallet name" maxLength={80} />
              <Select
                label="Wallet type"
                name="kind"
                options={["Bank", "Cash", "UPI", "Card", "Other"]}
              />
              <Field
                name="openingBalance"
                label="Opening balance (₹)"
                type="number"
                step="0.01"
                defaultValue="0"
              />
              <button disabled={action.busy} className="btn btn-primary">
                Create wallet
              </button>
            </form>
          </Panel>
        </div>
        <div className="col-md-6">
          <Panel title="Transfer between wallets">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = form(e);
                action.run(() =>
                  api.post("/wallets/transfers", {
                    ...data,
                    requestId: requestId(),
                  }),
                );
              }}
            >
              <Select
                label="From wallet"
                name="fromWallet"
                options={WalletOptions({ wallets })}
              />
              <Select
                label="To wallet"
                name="toWallet"
                options={WalletOptions({ wallets })}
              />
              <Field
                type="number"
                min=".01"
                step=".01"
                name="amount"
                label="Amount (₹)"
              />
              <button
                disabled={action.busy || wallets.length < 2}
                className="btn btn-primary"
              >
                Record transfer
              </button>
              <p className="small text-muted mt-2">
                Records a transfer; does not move money at your bank.
              </p>
            </form>
          </Panel>
        </div>
      </div>
      <Panel title="Transfer history">
        <ErrorState query={t} />
        {(t.data || []).map((x) => (
          <div className="border-bottom py-2" key={x._id}>
            {wallets.find((w) => w._id === x.fromWallet)?.name} →{" "}
            {wallets.find((w) => w._id === x.toWallet)?.name}
            <strong className="float-end">{money(x.amountMinor / 100)}</strong>
          </div>
        ))}
        {t.data?.length === 0 && (
          <p className="text-muted">No transfers recorded.</p>
        )}
      </Panel>
    </>
  );
}
function Imports() {
  const wallets = useData("/wallets").data || [],
    q = useData("/imports"),
    action = useAction(),
    [preview, setPreview] = useState(null),
    [selected, setSelected] = useState([]);
  return (
    <>
      <Feedback action={action} />
      <Panel title="Bank statement CSV">
        <p className="text-muted">
          Dates must use YYYY-MM-DD. Positive amounts are income and negative
          amounts are expenses unless a type column overrides this. Preview all
          records before confirming.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const map = {};
            for (const k of [
              "date",
              "description",
              "amount",
              "type",
              "category",
            ]) {
              map[k] = f.get(k);
              f.delete(k);
            }
            f.set("mapping", JSON.stringify(map));
            action.run(async () => {
              const { data } = await api.post("/imports/preview", f);
              setPreview(data.data);
              setSelected(
                data.data.rows
                  .filter((r) => !r.error && !r.duplicate)
                  .map((r) => r.index),
              );
            }, "Preview ready");
          }}
        >
          <Field
            name="file"
            label="CSV file (max 1 MB)"
            type="file"
            accept=".csv,text/csv"
          />
          <Select
            name="walletId"
            label="Wallet"
            options={WalletOptions({ wallets, optional: true })}
            required={false}
          />
          <div className="row">
            {["date", "description", "amount", "type", "category"].map((k) => (
              <div className="col-sm-4" key={k}>
                <Field name={k} label={k + " column"} defaultValue={k} />
              </div>
            ))}
          </div>
          <button className="btn btn-primary" disabled={action.busy}>
            Preview CSV
          </button>
        </form>
      </Panel>
      {preview && (
        <Panel title="Review import">
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th>Include</th>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.index}>
                    <td>
                      <input
                        aria-label={"Select row " + r.index}
                        type="checkbox"
                        disabled={!!r.error || r.duplicate}
                        checked={selected.includes(r.index)}
                        onChange={(e) =>
                          setSelected((old) =>
                            e.target.checked
                              ? [...old, r.index]
                              : old.filter((i) => i !== r.index),
                          )
                        }
                      />
                    </td>
                    <td>{r.date}</td>
                    <td>{r.description}</td>
                    <td>{r.type}</td>
                    <td>{r.category || "—"}</td>
                    <td>{r.amount != null ? money(r.amount) : "—"}</td>
                    <td>{r.error || (r.duplicate ? "Duplicate" : "Ready")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="btn btn-primary"
            disabled={action.busy || !selected.length}
            onClick={() =>
              action.run(async () => {
                await api.post("/imports/" + preview.id + "/confirm", {
                  indices: selected,
                });
                setPreview(null);
              }, "Transactions imported")
            }
          >
            Confirm {selected.length} transactions
          </button>
        </Panel>
      )}
      <Panel title="Import history">
        <ErrorState query={q} />
        {(q.data || []).map((b) => (
          <div
            className="border-bottom py-2 d-flex justify-content-between align-items-center"
            key={b._id}
          >
            <span>
              {b.name} · {b.status} · {b.count} rows
            </span>
            {b.status === "committed" && (
              <button
                className="btn btn-outline-danger btn-sm"
                disabled={action.busy}
                onClick={() => {
                  if (
                    confirm("Remove unchanged transactions from this import?")
                  )
                    action.run(() =>
                      api.post("/imports/" + b._id + "/rollback"),
                    );
                }}
              >
                Rollback
              </button>
            )}
          </div>
        ))}
      </Panel>
    </>
  );
}
function Recurring() {
  const q = useData("/planner/recurring"),
    wallets = useData("/wallets").data || [],
    action = useAction();
  const [type, setType] = useState("Expense"), [category, setCategory] = useState("Food");
  return (
    <>
      <Feedback action={action} />
      <Panel title="Recurring transaction or subscription">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = form(e);
            action.run(() => api.post("/planner/recurring", data));
          }}
        >
          <div className="row g-2">
            <div className="col-md-6">
              <Field name="description" label="Description" />
            </div>
            <div className="col-md-6">
              <Field
                name="amount"
                label="Amount (₹)"
                type="number"
                step=".01"
                min=".01"
              />
            </div>
            <div className="col-md-6">
              <Select
                name="type"
                label="Type"
                options={["Expense", "Income"]}
                value={type}
                onChange={(event) => {
                  const next = event.target.value;
                  setType(next);
                  if (!validCategory(next, category)) setCategory("");
                }}
              />
            </div>
            <div className="col-md-6">
              <Select name="category" label="Category" value={category} onChange={e => setCategory(e.target.value)} options={[{ value: "", label: "Choose a category" }, ...categoriesForType(type)]} />
            </div>
            <div className="col-md-6">
              <Select
                name="walletId"
                label="Wallet"
                options={WalletOptions({ wallets, optional: true })}
                required={false}
              />
            </div>
            <div className="col-md-6">
              <Select
                name="frequency"
                label="Frequency"
                options={["monthly", "weekly"]}
              />
            </div>
            <div className="col-md-6">
              <Field
                name="nextRun"
                label="First occurrence"
                type="date"
                min={today()}
                defaultValue={today()}
              />
            </div>
          </div>
          <button disabled={action.busy} className="btn btn-primary">
            Schedule transaction
          </button>
        </form>
      </Panel>
      <Panel title="Upcoming payments">
        <ErrorState query={q} />
        {(q.data || []).map((r) => (
          <div
            className="d-flex gap-3 justify-content-between align-items-center border-bottom py-3"
            key={r._id}
          >
            <div>
              <strong>{r.template.description}</strong>
              <div className="small text-muted">
                {money(r.template.amount)} · {r.frequency} · {day(r.nextRun)}
              </div>
              {!validCategory(r.template.type || "Expense", r.template.category) && <p role="status" className="small text-warning-emphasis mb-0">Category needs correction. Pause this rule and create a replacement.</p>}
            </div>
            <button
              disabled={action.busy || (!r.active && !validCategory(r.template.type || "Expense", r.template.category))}
              className="btn btn-outline-secondary btn-sm"
              onClick={() =>
                action.run(() =>
                  api.patch("/planner/recurring/" + r._id, {
                    active: !r.active,
                  }),
                )
              }
            >
              {r.active ? "Pause" : "Resume"}
            </button>
          </div>
        ))}
        <p className="small text-muted mt-2">
          Automatic processing requires the configured background worker.
        </p>
      </Panel>
    </>
  );
}
function Goals() {
  const q = useData("/planner/goals"),
    action = useAction();
  return (
    <>
      <Feedback action={action} />
      <Panel title="New savings goal">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = form(e);
            action.run(() => api.post("/planner/goals", data));
          }}
        >
          <Field name="name" label="Goal name" />
          <Field
            name="target"
            type="number"
            min=".01"
            step=".01"
            label="Target amount (₹)"
          />
          <Field type="date" name="deadline" label="Deadline" min={today()} />
          <button className="btn btn-primary" disabled={action.busy}>
            Create goal
          </button>
        </form>
      </Panel>
      <ErrorState query={q} />
      <div className="row g-3">
        {(q.data || []).map((g) => (
          <div className="col-lg-6" key={g._id}>
            <Panel title={g.name}>
              <h3 className="h4">
                {money(g.saved)} / {money(g.target)}
              </h3>
              <progress
                className="w-100"
                max={100}
                value={Math.min(g.progress, 100)}
                aria-label="Goal progress"
              />
              <p className="text-muted small">
                {g.progress}% · Deadline {day(g.deadline)} · Approx.{" "}
                {money(g.monthlyRequired)}/month
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = form(e);
                  action.run(() =>
                    api.post("/planner/goals/" + g._id + "/contribute", {
                      ...data,
                      requestId: requestId(),
                    }),
                  );
                }}
              >
                <Field
                  type="number"
                  name="amount"
                  label="Record contribution (₹)"
                  step=".01"
                  min=".01"
                />
                <button
                  className="btn btn-outline-primary"
                  disabled={action.busy}
                >
                  Add contribution
                </button>
              </form>
              <p className="small text-muted mt-2">
                Tracks a goal; does not debit a wallet.
              </p>
            </Panel>
          </div>
        ))}
      </div>
    </>
  );
}
function Groups() {
  const q = useData("/groups"),
    action = useAction(),
    [id, setId] = useState(""),
    [code, setCode] = useState(""),
    [mode, setMode] = useState("equal");
  const group = (q.data || []).find((g) => g._id === id),
    details = useData("/groups/" + id, { enabled: !!id }),
    { user } = useAuth();
  const names = new Map((group?.members || []).map((m) => [m._id, m.name]));
  return (
    <>
      <Feedback action={action} />
      <Panel title="Shared expense groups">
        <div className="row">
          <form
            className="col-md-6"
            onSubmit={(e) => {
              e.preventDefault();
              const data = form(e);
              action.run(() => api.post("/groups", data));
            }}
          >
            <Field name="name" label="New group name" />
            <button className="btn btn-primary" disabled={action.busy}>
              Create group
            </button>
          </form>
          <form
            className="col-md-6"
            onSubmit={(e) => {
              e.preventDefault();
              const data = form(e);
              action.run(() => api.post("/groups/join", data));
            }}
          >
            <Field name="code" label="Invite code" />
            <button className="btn btn-outline-primary" disabled={action.busy}>
              Join group
            </button>
          </form>
        </div>
        <ErrorState query={q} />
        <div className="mt-3">
          <Select
            name="group"
            label="Select group"
            value={id}
            required={false}
            onChange={(e) => {
              setId(e.target.value);
              setCode("");
            }}
            options={[
              { value: "", label: "Choose group" },
              ...(q.data || []).map((g) => ({ value: g._id, label: g.name })),
            ]}
          />
        </div>
      </Panel>
      {group && (
        <>
          <Panel title={group.name}>
            <p>Members: {[...names.values()].join(", ")}</p>
            {group.ownerId === user.id && (
              <button
                className="btn btn-outline-primary btn-sm mb-2"
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    const r = await api.post("/groups/" + id + "/invite");
                    setCode(r.data.data.code);
                  }, "24-hour single-use invite created")
                }
              >
                Generate invite
              </button>
            )}
            {code && (
              <p className="text-break">
                <strong>Share privately:</strong> {code}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const raw = form(e);
                const custom = {};
                for (const [mid] of names) custom[mid] = raw["share_" + mid];
                action.run(() =>
                  api.post("/groups/" + id + "/expenses", {
                    description: raw.description,
                    amount: raw.amount,
                    mode,
                    custom,
                    participants: [...names.keys()],
                  }),
                );
              }}
            >
              <Field name="description" label="Expense paid by you" />
              <Field
                name="amount"
                label="Total amount (₹)"
                type="number"
                min=".01"
                step=".01"
              />
              <Select
                label="Split method"
                name="mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                options={["equal", "custom", "percentage"]}
              />
              {mode !== "equal" &&
                [...names].map(([mid, name]) => (
                  <Field
                    key={mid}
                    name={"share_" + mid}
                    label={
                      name + (mode === "custom" ? " share (₹)" : " share (%)")
                    }
                    type="number"
                    min="0"
                    step=".01"
                  />
                ))}
              <button className="btn btn-primary" disabled={action.busy}>
                Record shared expense
              </button>
            </form>
          </Panel>
          <Panel title="Balances and settlements">
            <ErrorState query={details} />
            {details.data?.balances.map((b) => (
              <div key={b.userId} className="border-bottom py-2">
                {names.get(b.userId)}{" "}
                <strong className="float-end">
                  {money(b.amountMinor / 100)}
                </strong>
              </div>
            ))}
            {details.data?.suggestions.map((s, i) => (
              <div
                className="d-flex align-items-center justify-content-between py-2"
                key={i}
              >
                <span>
                  {names.get(s.from)} owes {names.get(s.to)}{" "}
                  {money(s.amountMinor / 100)}
                </span>
                {s.from === user.id && (
                  <button
                    disabled={action.busy}
                    className="btn btn-outline-primary btn-sm"
                    onClick={() =>
                      action.run(() =>
                        api.post("/groups/" + id + "/settlements", {
                          to: s.to,
                          amount: s.amountMinor / 100,
                          requestId: requestId(),
                        }),
                      )
                    }
                  >
                    Record settlement
                  </button>
                )}
              </div>
            ))}
            {details.data?.settlements.map((s) => (
              <div className="border-top py-2" key={s._id}>
                {names.get(s.from)} → {names.get(s.to)}{" "}
                {money(s.amountMinor / 100)} ·{" "}
                {s.confirmed ? "Confirmed" : "Pending confirmation"}{" "}
                {!s.confirmed && s.to === user.id && (
                  <button
                    className="btn btn-sm btn-success"
                    disabled={action.busy}
                    onClick={() =>
                      action.run(() =>
                        api.patch(
                          "/groups/" +
                            id +
                            "/settlements/" +
                            s._id +
                            "/confirm",
                        ),
                      )
                    }
                  >
                    Confirm received
                  </button>
                )}
              </div>
            ))}
            <p className="small text-muted">
              Settlements are records of external payments, not actual payments.
              Group balances are separate from personal wallets.
            </p>
          </Panel>
          <Panel title="Shared expense history">
            {details.data?.expenses.map((e) => (
              <div className="border-bottom py-2" key={e._id}>
                {e.description} · {names.get(e.payerId)} paid{" "}
                {money(e.amountMinor / 100)}
              </div>
            ))}
          </Panel>
        </>
      )}
    </>
  );
}
function Forecast() {
  const q = useData("/analytics/forecast");
  return (
    <Panel title="Expense forecast">
      <ErrorState query={q} />
      {q.data &&
        (q.data.available ? (
          <>
            <div className="row g-3">
              <div className="col-md-4">
                <div className="p-3 bg-light rounded">
                  Estimated spending<h3>{money(q.data.estimate)}</h3>
                </div>
              </div>
              <div className="col-md-4">
                <div className="p-3 bg-light rounded">
                  Typical range
                  <h3 className="h5">
                    {q.data.typicalRange.map(money).join(" – ")}
                  </h3>
                </div>
              </div>
              <div className="col-md-4">
                <div className="p-3 bg-light rounded">
                  Current month<h3>{money(q.data.currentExpenses)}</h3>
                </div>
              </div>
            </div>
            <p className="mt-3">
              {q.data.method} · {q.data.sampleMonths} completed months.
            </p>
            {q.data.unusualSpending && (
              <div className="alert alert-warning">
                Current spending is above the historical typical range.
              </div>
            )}
          </>
        ) : (
          <p>{q.data.reason}</p>
        ))}
    </Panel>
  );
}
function Notifications() {
  const q = useData("/planner/notifications", { refetchInterval: 15000 }),
    action = useAction();
  return (
    <Panel title="Notifications">
      <Feedback action={action} />
      <ErrorState query={q} />
      {q.data?.length === 0 && (
        <p className="text-muted">No notifications yet.</p>
      )}
      {(q.data || []).map((n) => (
        <div
          key={n._id}
          className="border-bottom py-3 d-flex justify-content-between gap-2"
        >
          <div>
            <strong>{n.title}</strong>
            <div>{n.message}</div>
            <small className="text-muted">
              {day(n.createdAt)} · {n.readAt ? "Read" : "Unread"}
            </small>
          </div>
          {!n.readAt && (
            <button
              className="btn btn-outline-primary btn-sm align-self-start"
              disabled={action.busy}
              onClick={() =>
                action.run(() =>
                  api.patch("/planner/notifications/" + n._id + "/read"),
                )
              }
            >
              Mark read
            </button>
          )}
        </div>
      ))}
    </Panel>
  );
}
const pages = {
  Wallets,
  Imports,
  Recurring,
  Goals,
  Groups,
  Forecast,
  Notifications,
};
export default function FinanceHub() {
  const [tab, setTab] = useState("Wallets"),
    Page = pages[tab];
  return (
    <div className="min-vh-100 bg-gradient-light">
      <header className="bg-white shadow-sm py-3">
        <div className="container d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h1 className="h3 mb-0 fw-bold">ExpenseIQ</h1>
            <p className="text-muted mb-0">Finance workspace</p>
          </div>
          <Link className="btn btn-outline-primary" to="/dashboard">
            Dashboard
          </Link>
        </div>
      </header>
      <main className="container py-4">
        <nav className="nav nav-pills gap-2 mb-4" aria-label="Finance sections">
          {keys.map((k) => (
            <button
              type="button"
              key={k}
              className={"nav-link " + (tab === k ? "active" : "")}
              onClick={() => setTab(k)}
              aria-current={tab === k ? "page" : undefined}
            >
              {k}
            </button>
          ))}
        </nav>
        <Page />
      </main>
    </div>
  );
}
