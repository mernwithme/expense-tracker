const auth = { bearerAuth: [] };
const operation = (
  summary,
  { publicRoute = false, post = false, query = [], schema } = {},
) => ({
  summary,
  security: publicRoute ? [] : [auth],
  ...(query.length
    ? {
        parameters: query.map((name) => ({
          in: "query",
          name,
          schema: { type: "string" },
        })),
      }
    : {}),
  ...(post
    ? {
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: schema || { type: "object" } },
          },
        },
      }
    : {}),
  responses: {
    200: { description: "Successful response" },
    400: { description: "Invalid input" },
    401: { description: "Authentication required" },
    404: { description: "Resource not found" },
    429: { description: "Rate limited" },
  },
});
const tx = {
  type: "object",
  required: ["amount", "category", "description"],
  properties: {
    amount: { type: "number", minimum: 0.01 },
    type: { enum: ["Expense", "Income"] },
    category: { type: "string" },
    description: { type: "string" },
    date: { type: "string", format: "date" },
    walletId: { type: "string" },
    paymentMethod: { type: "string" },
    merchant: { type: "string" },
    gst: { type: "string" },
    receiptId: { type: "string" },
  },
};
const pathParam = (name) => ({
  in: "path",
  name,
  required: true,
  schema: { type: "string" },
});
const withId = (summary, opts = {}) => ({
  ...operation(summary, opts),
  parameters: [pathParam("id")],
});
export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "ExpenseIQ API",
    version: "2.0.0",
    description:
      "Authenticated personal finance APIs. Money is INR; major-unit input is converted to paise.",
  },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      refreshCookie: {
        type: "apiKey",
        in: "cookie",
        name: "expenseiq_refresh",
      },
    },
  },
  paths: {
    "/auth/login": {
      post: operation("Login; sets refresh cookie", {
        publicRoute: true,
        post: true,
      }),
    },
    "/auth/send-otp": {
      post: operation("Send registration verification code", {
        publicRoute: true,
        post: true,
      }),
    },
    "/auth/verify-otp": {
      post: operation("Verify code and issue one-time token", {
        publicRoute: true,
        post: true,
      }),
    },
    "/auth/register": {
      post: operation("Register with verification token", {
        publicRoute: true,
        post: true,
      }),
    },
    "/auth/refresh": {
      post: {
        ...operation("Rotate refresh cookie"),
        security: [{ refreshCookie: [] }],
      },
    },
    "/auth/logout": {
      post: {
        ...operation("Revoke refresh cookie"),
        security: [{ refreshCookie: [] }],
      },
    },
    "/expenses": {
      get: operation("Search and list transactions", {
        query: [
          "search",
          "type",
          "category",
          "walletId",
          "startDate",
          "endDate",
          "limit",
          "skip",
          "sort",
        ],
      }),
      post: operation("Create transaction", { post: true, schema: tx }),
    },
    "/expenses/{id}": {
      get: withId("Get transaction"),
      put: withId("Update transaction", { post: true, schema: tx }),
      delete: withId("Delete transaction"),
    },
    "/expenses/summary": {
      get: operation("Income, expense and net cash flow", {
        query: ["startDate", "endDate"],
      }),
    },
    "/wallets": {
      get: operation("List calculated wallet balances"),
      post: operation("Create wallet", { post: true }),
    },
    "/wallets/transfers": {
      get: operation("Transfer history"),
      post: operation("Record atomic, idempotent wallet transfer", {
        post: true,
      }),
    },
    "/imports/preview": {
      post: {
        ...operation("Preview CSV upload"),
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file"],
                properties: {
                  file: { type: "string", format: "binary" },
                  mapping: { type: "string" },
                  walletId: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    "/imports": { get: operation("Import history") },
    "/imports/{id}/confirm": {
      post: withId("Commit selected import rows", { post: true }),
    },
    "/imports/{id}/rollback": {
      post: withId("Rollback unchanged import transactions"),
    },
    "/planner/recurring": {
      get: operation("Recurring transaction rules"),
      post: operation("Schedule rule", { post: true }),
    },
    "/planner/recurring/{id}": {
      patch: withId("Pause or resume rule", { post: true }),
    },
    "/planner/goals": {
      get: operation("Savings goals"),
      post: operation("Create goal", { post: true }),
    },
    "/planner/goals/{id}/contribute": {
      post: withId("Record contribution", { post: true }),
    },
    "/planner/notifications": { get: operation("Notifications") },
    "/planner/notifications/{id}/read": {
      patch: withId("Mark notification read"),
    },
    "/groups": {
      get: operation("Member groups"),
      post: operation("Create group", { post: true }),
    },
    "/groups/join": {
      post: operation("Accept single-use invitation", { post: true }),
    },
    "/groups/{id}": { get: withId("Group balances, splits and settlements") },
    "/groups/{id}/invite": { post: withId("Owner creates invitation") },
    "/groups/{id}/expenses": {
      post: withId("Add shared expense with equal/custom/percentage shares", {
        post: true,
      }),
    },
    "/groups/{id}/settlements": {
      post: withId("Record external settlement", { post: true }),
    },
    "/analytics/dashboard": { get: operation("Dashboard analytics") },
    "/analytics/forecast": { get: operation("Historical spending forecast") },
    "/ai/chat": {
      post: operation("Grounded tool-calling chat; may return a draft", {
        post: true,
      }),
    },
    "/ai/drafts/{id}/approve": {
      post: withId("Explicitly approve transaction draft"),
    },
    "/ai/drafts/{id}/reject": { post: withId("Reject draft") },
    "/budgets": {
      get: operation("List budgets"),
      post: operation("Set budget", { post: true }),
    },
    "/budgets/current-month": { get: operation("Budget utilization") },
    "/reports/history": { get: operation("Report history") },
    "/reports/preferences": {
      get: operation("Get preferences"),
      put: operation("Update preferences", { post: true }),
    },
    "/reports/trigger": { post: operation("Request last completed month report for requesting user") },
    "/export/csv": { get: operation("Download CSV") },
    "/export/excel": { get: operation("Download Excel") },
    "/export/pdf": { get: operation("Download PDF") },
  },
};
