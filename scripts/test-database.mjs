import { readFileSync, existsSync } from "node:fs";
import { parse } from "dotenv";

function readEnv(path) {
  return existsSync(path) ? parse(readFileSync(path)) : {};
}

export function testDatabaseUrl({ ignoreRuntimeDatabaseUrl = false } = {}) {
  const file = readEnv(".env.test");
  const value = file.TEST_DATABASE_URL;
  if (!value) throw new Error("Set TEST_DATABASE_URL in .env.test to a dedicated test database.");
  let test;
  try { test = new URL(value); } catch { throw new Error("Invalid TEST_DATABASE_URL."); }
  if (!["postgres:", "postgresql:"].includes(test.protocol)) throw new Error("A PostgreSQL URL is required.");
  if (test.searchParams.has("schema") && test.searchParams.get("schema") !== "public") throw new Error("Test database must use the public schema.");
  const name = decodeURIComponent(test.pathname.slice(1));
  if (!/^kidsquest_test(?:_[a-z0-9_]+)?$/i.test(name)) throw new Error("Test database name must be kidsquest_test or start with kidsquest_test_.");
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(test.hostname);
  for (const candidate of [ignoreRuntimeDatabaseUrl ? undefined : process.env.DATABASE_URL, readEnv(".env").DATABASE_URL, readEnv(".env.local").DATABASE_URL, readEnv(".env.development").DATABASE_URL, readEnv(".env.development.local").DATABASE_URL, readEnv(".env.production").DATABASE_URL, readEnv(".env.production.local").DATABASE_URL]) {
    if (!candidate) continue;
    let normal;
    try { normal = new URL(candidate); } catch { throw new Error("Cannot verify the existing DATABASE_URL; refusing to run."); }
    if (normal.hostname.toLowerCase().replace(/-pooler(?=\.)/, "") === test.hostname.toLowerCase().replace(/-pooler(?=\.)/, "")) {
      if (!local || (normal.port || "5432") === (test.port || "5432") && normal.pathname === test.pathname) {
        throw new Error("Test and existing database endpoints overlap; use a separate host or local test database.");
      }
    }
  }
  return value;
}
