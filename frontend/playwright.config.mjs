import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:5173",
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? {
          launchOptions: {
            executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
            args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
          },
        }
      : {}),
  },
  // Test an actual production-mode build, including a stale absolute API variable.
  webServer: [
    { command: "node e2e/session-fixture.mjs", url: "http://127.0.0.1:5176/health", reuseExistingServer: false },
    {
      command: "npm run build && npm run preview -- --host 127.0.0.1 --port 5173 --strictPort",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: false,
      env: { DEV_API_TARGET: "http://127.0.0.1:5176", VITE_API_URL: "https://legacy-api.invalid", VITE_ENABLE_DEV_REPORT_TRIGGER: "1" },
    },
  ],
});
