import { spawnSync } from "node:child_process";
import { testDatabaseUrl } from "./test-database.mjs";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";

try {
  const testUrl = testDatabaseUrl();
  const testEnv = parse(readFileSync(".env.test"));
  const env = { ...process.env, PAYPAL_CLIENT_ID: testEnv.TEST_PAYPAL_CLIENT_ID || "test-not-configured", PAYPAL_APP_SECRET: testEnv.TEST_PAYPAL_APP_SECRET || "test-not-configured", TEST_DATABASE_URL: testUrl, DATABASE_URL: testUrl, AUTH_SECRET: "kidquest-test-only-auth-secret-32-characters", AUTH_URL: "http://127.0.0.1:3217", NEXTAUTH_URL: "http://127.0.0.1:3217", PAYPAL_API_URL: "https://api-m.sandbox.paypal.com" };
  const command = process.argv[2];
  const commands = { e2e: ["playwright", "test"], integration: ["node", "--test", "tests/integration/postgres.test.mjs"] };
  if (!commands[command]) throw new Error("Choose e2e or integration.");
  const [bin, ...args] = commands[command];
  const nodeArgs = bin === "playwright" ? ["node_modules/@playwright/test/cli.js", ...args] : args;
  const run = spawnSync(process.execPath, [...nodeArgs, ...process.argv.slice(3)], { env, stdio: "inherit" });
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
