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
    if (p === "/api/reports/preferences") return respond(route, { preferences: { monthlyReport: true, budgetAlerts: true, aiInsights: true } });
    if (p === "/api/reports/history") return respond(route, { history: [] });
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


test("production build uses same-origin HTTP cookie across login, reload, and logout", async ({ page, context }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email address").fill("qa@example.test");
  await page.getByLabel("Password").fill("fixture-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Quick Actions" })).toBeVisible();
  const before = (await context.cookies()).find(c => c.name === "expenseiq_refresh");
  expect(before).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/api/auth", domain: "127.0.0.1" });
  const refresh = page.waitForResponse(r => r.url().endsWith("/api/auth/refresh") && r.status() === 200);
  await page.reload();
  await refresh;
  await expect(page.getByRole("heading", { name: "Quick Actions" })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
  const after = (await context.cookies()).find(c => c.name === "expenseiq_refresh");
  expect(after.value).not.toBe(before.value);
  expect(await page.evaluate(() => localStorage.getItem("refreshToken"))).toBeNull();
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("transient restore error shows retry rather than discarding the session", async ({ page }) => {
  await mockAPI(page);
  let first = true;
  await page.route("**/api/auth/refresh", async route => {
    if (first) {
      first = false;
      return respond(route, {}, 503);
    }
    return respond(route, session);
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("alert")).toContainText("Unable to restore your session");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Retry session" }).click();
  await expect(page.getByRole("heading", { name: "Quick Actions" })).toBeVisible();
});

test("history rejects reversed range, prevents invalid request and recovers when corrected", async ({ page }) => {
  await mockAPI(page);
  let invalidRequests = 0;
  page.on("request", request => {
    const u = new URL(request.url());
    const start = u.searchParams.get("startDate"), end = u.searchParams.get("endDate");
    if (u.pathname === "/api/expenses" && start && end && start > end) invalidRequests++;
  });
  await page.goto("/expenses");
  await expect(page.getByText("Coffee")).toBeVisible();
  await page.getByLabel("Start date").fill("2026-12-29");
  await page.getByLabel("End date").fill("2026-12-01");
  await expect(page.getByRole("alert")).toHaveText("End date cannot be before start date.");
  await expect(page.getByText("No transaction records found.")).not.toBeVisible();
  expect(invalidRequests).toBe(0);
  await page.getByLabel("End date").fill("2026-12-29");
  await expect(page.getByText("Coffee")).toBeVisible();
});

test("transaction categories switch with type without retaining an incompatible category", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/expenses/new");
  const category = page.getByLabel("Category *");
  await expect(category.locator("option", { hasText: "Salary" })).toHaveCount(0);
  await category.selectOption("Food");
  await page.getByLabel("Transaction type").selectOption("Income");
  await expect(category).toHaveValue("");
  await expect(category.locator("option", { hasText: "Food" })).toHaveCount(0);
  await category.selectOption("Interest");
  await page.getByLabel("Transaction type").selectOption("Expense");
  await expect(category).toHaveValue("");
  await expect(category.locator("option", { hasText: "Interest" })).toHaveCount(0);
});

test("recurring transaction category is type-specific and submits valid income", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/finance");
  await page.getByRole("button", { name: "Recurring", exact: true }).click();
  const category = page.getByRole("combobox", { name: "Category", exact: true });
  await expect(category.locator("option", { hasText: "Salary" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Type", exact: true }).selectOption("Income");
  await expect(category).toHaveValue("");
  await expect(category.locator("option", { hasText: "Food" })).toHaveCount(0);
  await category.selectOption("Freelance");
  await page.getByLabel("Description").fill("QA recurring income");
  await page.getByLabel("Amount (₹)").fill("100");
  const posted = page.waitForRequest(r => r.url().endsWith("/api/planner/recurring") && r.method() === "POST");
  await page.getByRole("button", { name: "Schedule transaction" }).click();
  expect((await posted).postDataJSON()).toMatchObject({ type: "Income", category: "Freelance" });
});

for (const [trigger, title] of [
  ["AI Assistant", "ExpenseIQ AI Assistant"],
  ["Scan Receipt", "OCR Receipt Scanner (Tesseract)"],
  ["Voice Entry", "Voice Expense Entry"],
  ["Download Report", "Download Financial Report"],
]) {
  test(title + " has dialog semantics, initial focus, tab containment and Escape dismissal", async ({ page }) => {
    await mockAPI(page);
    await page.goto("/dashboard");
    const opener = page.getByRole("button", { name: trigger, exact: true });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    const close = dialog.getByRole("button", { name: "Close dialog" });
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
}

test("report date fields are labelled and reversed report range blocks download", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Download Report" }).click();
  const dialog = page.getByRole("dialog", { name: "Download Financial Report" });
  await dialog.getByLabel("Start Date").fill("2026-12-29");
  await dialog.getByLabel("End Date").fill("2026-12-01");
  await expect(dialog.getByRole("alert")).toHaveText("End date cannot be before start date.");
  await expect(dialog.getByRole("button", { name: "Download PDF" })).toBeDisabled();
  await dialog.getByLabel("End Date").fill("2026-12-29");
  await expect(dialog.getByRole("button", { name: "Download PDF" })).toBeEnabled();
});

test("production settings hide developer trigger even with stale opt-in and footer describes server storage", async ({ page }) => {
  await mockAPI(page);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Save Preferences" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Developer: Trigger Report Now/ })).toHaveCount(0);
  await expect(page.getByText(/stored in ExpenseIQ’s server-side database/)).toBeVisible();
  await expect(page.getByText("All data is stored locally and securely.")).toHaveCount(0);
});
