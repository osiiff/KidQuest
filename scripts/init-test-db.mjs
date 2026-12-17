import { execFileSync } from "node:child_process";
import pg from "pg";
import { testDatabaseUrl } from "./test-database.mjs";

try {
  const url = testDatabaseUrl();
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("BEGIN");
    const database = await db.query("SELECT current_database() AS name");
    if (!/^kidsquest_test(?:_[a-z0-9_]+)?$/i.test(database.rows[0].name)) throw new Error("Connected database has an unsafe name.");
    const objects = await db.query(`SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','S','f') LIMIT 1`);
    const types = await db.query(`SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype IN ('e','d','c') LIMIT 1`);
    if (objects.rowCount || types.rowCount) throw new Error("Database is not empty. Refusing to modify it.");
    const sql = execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.prisma", "--script"], { encoding: "utf8", env: { ...process.env, DATABASE_URL: url } });
    if (/\b(?:DROP|TRUNCATE|DELETE)\b(?!\s+CASCADE)/i.test(sql.replace(/--[^\n]*/g, ""))) throw new Error("Generated SQL contains a destructive operation; refusing to run.");
    await db.query(sql);
    await db.query("COMMIT");
    console.log("Initialized schema in the empty test database. No migrations were created.");
  } catch (error) { await db.query("ROLLBACK"); throw error; }
  finally { await db.end(); }
} catch (error) { console.error(error.message); process.exitCode = 1; }
