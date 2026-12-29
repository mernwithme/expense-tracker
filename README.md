# ExpenseIQ

ExpenseIQ is a MERN personal finance workspace. It tracks financial records; it is not a bank, payment processor, or investment adviser. Wallet transfers and shared settlements are bookkeeping records, not real money movement.

The original deployed application is at [ExpenseIQ](https://expense-tracker-red-seven-55.vercel.app/). The production-upgrade branch is separate from that deployment until it is reviewed, migrated and merged.

## Features

- Email OTP verification with single-use registration tokens; JWT access tokens and rotating HttpOnly refresh cookies.
- Income/expense management, payment method, wallet, receipt references, search, filters, pagination and editing.
- INR amounts stored in integer paise with backward compatibility for legacy amount fields.
- Wallet balances and atomic single-document transfer records; shared expenses, equal/exact/percentage splits and recipient-confirmed settlements.
- CSV bank statements with column mapping, duplicate preview, explicit confirmation and rollback of unchanged transactions.
- Monthly budgets, reports, savings goal contributions, recurring transaction schedules and notifications.
- Receipt OCR with image validation and private storage, and voice entry with editable transaction details.
- Gemini tool-calling assistant with limited user-scoped tools, explicit draft approval and rule-based fallback. Existing spending insights and OpenAI integration are retained.
- Historical spending forecast with sample-size checks and a typical range.
- CSV, Excel and PDF export. ExcelJS replaces the old xlsx dependency.
- BullMQ/Redis background worker for recurring transactions, warnings, reminders and completed-month reports.

## Architecture

```mermaid
flowchart TD
  UI[React / Bootstrap / TanStack Query] --> API[Express REST API]
  API --> AUTH[Authorization and validation]
  AUTH --> TX[Transactions, wallets, groups, imports]
  AUTH --> AI[Gemini agent / allowlisted tools]
  AI --> D[Pending draft]
  D -->|User approval| TX
  TX --> DB[(MongoDB replica set)]
  AUTH --> DB
  WORKER[BullMQ worker] --> DB
  WORKER --> REDIS[(Redis)]
  WORKER --> MAIL[Email / PDF reports]
```

## Local setup

Requirements: Node.js 24, npm, Mongoose 9-compatible MongoDB 8 (a replica set for transactional CSV imports), and Redis for durable automation.

1. Copy `backend/.env.example` to `backend/.env`; set a development MongoDB URI and distinct strong JWT secrets. Do not commit secrets.
2. Optional: configure `GEMINI_API_KEY`, `OPENAI_API_KEY`, and Resend/SMTP credentials. Without an email provider real email OTP registration is unavailable. Without Gemini, the chat labels its verified summary as rule-based.
3. Configure `REDIS_URL` and start the worker to process recurring transactions, reminders, reports and budget notifications.

```bash
cd backend
npm ci
npm run dev
# In a separate terminal when Redis is available:
npm run worker

cd ../frontend
npm ci
npm run dev
```

Vite proxies /api to localhost:5000; Vercel uses the configured same-origin rewrite. For non-default deployments set `VITE_API_URL` and the exact `FRONTEND_URL` origin allowlist. Prefer same-origin routing for cookies; cross-site cookie restrictions differ by browser.

### Docker (development only)

Copy `backend/.env.example` to `backend/.env` and set distinct strong JWT secrets. Then:

```bash
docker compose up --build
```

App: http://localhost:5173 · API: http://localhost:5000 · readiness: /health.

The compose file provisions a single-node MongoDB replica set and Redis. It is not suitable as a public production database configuration.

## API documentation

OpenAPI JSON: `GET /openapi.json`. Interactive docs: `/docs`.

| Endpoint | Purpose |
| --- | --- |
| /api/auth | OTP, register, login, refresh, logout |
| /api/expenses | Transactions, filters, summary |
| /api/wallets | Wallets, calculated balances, transfers |
| /api/imports | CSV previews, confirmation, history, rollback |
| /api/planner | Recurring rules, goals, notifications |
| /api/groups | Membership, split expenses, settlements |
| /api/analytics | Existing analytics and forecast |
| /api/ai | Chat, insights, transaction-draft approval |
| /api/ocr | Image scan and private receipt access |
| /api/reports | Preferences, reports and user-scoped manual trigger |
| /api/export | CSV, Excel, PDF |

All financial endpoints require an access JWT. IDs and ownership are checked on the server. API inputs use rupees; canonical transaction values are paise. Reporting month boundaries use UTC.

## Testing

```bash
cd backend
npm test
# Optional full database integration test: use ONLY an isolated replica-set test server.
TEST_MONGODB_URI=mongodb://localhost:27017/?replicaSet=rs0 npm test

cd ../frontend
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

The database suite creates and drops its own randomly named test database; never pass a production connection string. The browser suite uses mocked APIs to verify UI flows independently of provider availability. GitHub Actions runs backend syntax/DB tests, frontend lint/build, Playwright and dependency audits.

## Upgrade checklist — before merging or deploying

- Back up the database and rehearse migration against a **copy** of production.
- Run `npm run migrate:money` from backend for a dry run; only use `npm run migrate:money -- --apply` after checking totals and resolving invalid legacy amounts. The migration does not infer lost income/receipt metadata.
- Run `npm run migrate:otp` for an index dry run. During a planned maintenance window, run `npm run migrate:otp -- --apply` to discard ephemeral outstanding OTPs and establish the unique email index. Users must request a new registration code.
- Existing plaintext refresh tokens are invalid after the change; users must sign in again. Existing access tokens expire normally.
- Configure a stable frontend origin, production JWT keys, database and email service, and Redis worker. Configure `TRUST_PROXY=1` only for exactly one trusted reverse proxy.
- Exercise OTP, cookie refresh, wallet transfers, receipt images, CSV import and agent approval in a staging environment before changing production.
- The worker is independently launched with `npm run worker`. The old scheduler is used only when REDIS_URL is absent; recurring rules and notifications need the worker.
- Confirm receipt storage retention policies and provider privacy settings. OCR uses heuristic extraction and always requires human review.

## Known limitations

- The limiter is bounded but process-local; a multi-replica deployment should use shared Redis/gateway rate limiting.
- One refresh session per user; simultaneous logins replace the previous refresh token.
- Financial reports use precise transaction paise where available; legacy amounts need migration. Some display/report computations round major-unit values, so validate reconciliation with real historical data.
- Import duplicate detection is heuristic; inspect valid and duplicate rows. Replica-set transactions are required for import and rollback.
- Notifications refresh every 15 seconds when their UI is open. Budget warning preferences control in-app and email warnings. Email delivery requires a configured Resend or SMTP provider.
- Provider-side report delivery and history recording cannot guarantee exactly-once delivery across a crash between sending and marking sent.
- Group settlements record a claimed external payment only after recipient confirmation; wallet balances and personal transactions do not automatically include group costs.
- Goal contributions are separate records, not wallet debits. No bank API/payment initiation.
- OCR stores private images in MongoDB (5 MB limit) and text extraction confidence is approximate; historical truncated receipts cannot be recovered.
- Predictions use historical means and sample deviation, not a trained ML model.
- Live AI/email service operation and production deployment require user-supplied configuration and staging verification.
