import { test, expect } from "@playwright/test";
const session = {
  accessToken: "mock-token",
  user: { id: "user1", name: "Demo User", email: "demo@example.test" },
};
const respond = (route, data, status = 200) =>
  route.fulfill({ status, json: { success: status < 400, data } });
async function mockAPI(page, { signedIn = true } = {}) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url()),
      p = url.pathname,
      m = route.request().method();
    if (p === "/api/auth/refresh")
      return respond(route, signedIn ? session : {}, signedIn ? 200 : 401);
    if (p === "/api/auth/login") return respond(route, session);
    if (p === "/api/analytics/dashboard")
      return respond(route, {
        currentMonth: {
          total: 100,
          expenseCount: 1,
          totalBudget: 1000,
          budgetUsed: 100,
          budgetRemaining: 900,
          budgetPercentageUsed: 10,
        },
        categoryTotals: [],
        monthlyTrend: [],
        topCategories: [],
      });
    if (p === "/api/budgets/current-month")
      return respond(route, { budgets: [] });
    if (p === "/api/ai/cached") return respond(route, { insights: [] });
    if (p === "/api/ai/chat/history") return respond(route, { history: [] });
    if (p === "/api/ai/chat" && m === "POST")
      return respond(route, {
        response: "Review the draft",
        source: "gemini",
        executions: ["createTransactionDraft"],
        drafts: [
          {
            id: "draft1",
            amount: 450,
            type: "Expense",
            description: "Petrol",
            category: "Travel",
            date: "2026-12-28",
          },
        ],
      });
    if (p === "/api/wallets" && m === "GET")
      return respond(route, [
        { _id: "wallet1", name: "Cash wallet", kind: "Cash", balance: 200 },
      ]);
    if (p === "/api/expenses" && m === "GET")
      return respond(route, {
        expenses: [
          {
            _id: "tx1",
            type: "Expense",
            amount: 40,
            description: "Coffee",
            category: "Food",
            date: "2026-12-28",
          },
        ],
        pagination: { total: 1, hasMore: false },
      });
    if (p === "/api/imports/preview")
      return respond(route, {
        id: "batch1",
        rows: [
          {
            index: 2,
            date: "2026-12-28",
            description: "Bus",
            type: "Expense",
            amount: 40,
            duplicate: false,
          },
          {
            index: 3,
            date: "2026-12-28",
            description: "Bus",
            type: "Expense",
            amount: 40,
            duplicate: true,
          },
        ],
      });
    return respond(route, []);
  });
}
test("protected finance route redirects when session is missing", async ({
  page,
}) => {
  await mockAPI(page, { signedIn: false });
  await page.goto("/finance");
  await expect(page).toHaveURL(/\/login$/);
});
test("transaction form saves income, wallet and metadata", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/expenses/new");
  await page.getByLabel("Transaction type").selectOption("Income");
  await page.getByLabel("Wallet", { exact: true }).selectOption("wallet1");
  await page.getByLabel("Amount (₹)").fill("120.29");
  await page.getByLabel("Category").selectOption("Salary");
  await page.getByLabel("Description").fill("Salary payment");
  const pending = page.waitForRequest(
    (r) => r.url().endsWith("/api/expenses") && r.method() === "POST",
  );
  await page.getByRole("button", { name: "Save transaction" }).click();
  const body = (await pending).postDataJSON();
  expect(body).toMatchObject({
    type: "Income",
    walletId: "wallet1",
    amount: "120.29",
    category: "Salary",
  });
  await expect(page.getByText("Transaction saved successfully!")).toBeVisible();
});
test("finance workspace shows wallets and CSV duplicate preview", async ({
  page,
}) => {
  await mockAPI(page);
  await page.goto("/finance");
  await expect(
    page.getByRole("heading", { name: "Cash wallet", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Imports", exact: true }).click();
  await page
    .getByLabel("CSV file (max 1 MB)")
    .setInputFiles({
      name: "statement.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("date,description,amount\n2026-12-28,Bus,-40"),
    });
  await page.getByRole("button", { name: "Preview CSV" }).click();
  await expect(page.getByText("Duplicate", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Select row 3")).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Confirm 1 transactions" }),
  ).toBeEnabled();
});
test("history edit carries transaction data to form", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/expenses");
  await expect(page.getByText("Coffee")).toBeVisible();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Edit transaction" }),
  ).toBeVisible();
  await expect(page.getByLabel("Description")).toHaveValue("Coffee");
});
test("AI draft requires explicit approval", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/dashboard");
  await page.getByText("AI Assistant", { exact: true }).click();
  await page
    .getByPlaceholder("Ask AI about your spending, budget, or savings...")
    .fill("Add petrol 450");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    page.getByText("Transaction draft — approval required"),
  ).toBeVisible();
  const approved = page.waitForRequest(
    (r) =>
      r.url().endsWith("/api/ai/drafts/draft1/approve") &&
      r.method() === "POST",
  );
  await page.getByRole("button", { name: "Confirm transaction" }).click();
  await approved;
  await expect(
    page.getByText("Transaction saved.", { exact: true }),
  ).toBeVisible();
});
