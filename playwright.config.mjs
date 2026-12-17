import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./scripts/test-database.mjs";

testDatabaseUrl({ ignoreRuntimeDatabaseUrl: true });
if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL) throw new Error("Run with npm run test:e2e; DATABASE_URL must point to TEST_DATABASE_URL.");
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3217", trace: "retain-on-failure" },
  webServer: { command: "npm run dev -- --hostname 127.0.0.1 --port 3217", url: "http://127.0.0.1:3217/sign-in", reuseExistingServer: false, timeout: 120000 },
});
