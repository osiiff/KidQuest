import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const moduleUrl = pathToFileURL(join(process.cwd(), "scripts/test-database.mjs")).href;
function check(testUrl, normalUrl) {
  const dir = mkdtempSync(join(tmpdir(), "kidsquest-db-guard-"));
  if (testUrl) writeFileSync(join(dir, ".env.test"), `TEST_DATABASE_URL=${testUrl}\n`);
  if (normalUrl) writeFileSync(join(dir, ".env"), `DATABASE_URL=${normalUrl}\n`);
  const env = { ...process.env }; delete env.DATABASE_URL;
  return spawnSync(process.execPath, ["--input-type=module", "-e", `import { testDatabaseUrl } from ${JSON.stringify(moduleUrl)}; testDatabaseUrl();`], { cwd: dir, env, encoding: "utf8" });
}
const localTest = "postgresql://test:test@localhost:55432/kidsquest_test";
test("database guard rejects missing URL and non-test database names", () => {
  assert.notEqual(check().status, 0);
  assert.notEqual(check("postgresql://test:test@localhost:55432/production").status, 0);
});
test("database guard rejects same remote host including Neon pooler alias", () => {
  assert.notEqual(check("postgresql://test:test@ep-demo-pooler.example.com/kidsquest_test", "postgresql://user:pass@ep-demo.example.com/production").status, 0);
});
test("database guard allows a distinct local test database", () => {
  assert.equal(check(localTest, "postgresql://other:other@localhost:5432/production").status, 0);
  assert.notEqual(check(localTest, localTest).status, 0);
});
