import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { testDatabaseUrl } from "../../scripts/test-database.mjs";

const url = testDatabaseUrl({ ignoreRuntimeDatabaseUrl: true });
if (process.env.DATABASE_URL !== url || process.env.TEST_DATABASE_URL !== url) throw new Error("Use npm run test:integration.");

test("PostgreSQL constraints, ownership, expiry and share revocation", async () => {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query("BEGIN");
  try {
    const run = randomUUID(), a = randomUUID(), b = randomUUID();
    const subject = `subject-${run}`, task = `task-${run}`, token = randomUUID();
    await db.query('INSERT INTO "User" (id, name, email, role, "updatedAt") VALUES ($1, $2, $3, $4, now()), ($5, $6, $7, $4, now())', [a, 'Teacher A', `${a}@example.invalid`, 'teacher', b, 'Teacher B', `${b}@example.invalid`]);
    await db.query('INSERT INTO "Subject" (id, name, slug, description, image, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())', [subject, 'Test', subject, 'Test subject', '/math.png']);
    await db.query('INSERT INTO "Task" (id, title, slug, description, image, "subjectId", "teacherId", "shareToken", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())', [task, 'Test task', task, 'Test task', '/math.png', subject, a, token]);
    await db.query('INSERT INTO "Subscription" (id, "userId", plan, status, "endDate", price, "updatedAt") VALUES ($1, $2, $3, $4, now() - interval \'1 day\', $5, now())', [randomUUID(), a, 'MONTHLY', 'ACTIVE', '9.99']);
    const foreign = await db.query('UPDATE "Task" SET title = $1 WHERE id = $2 AND "teacherId" = $3', ['wrong', task, b]);
    assert.equal(foreign.rowCount, 0);
    const active = await db.query('SELECT 1 FROM "Subscription" WHERE "userId" = $1 AND status = $2 AND "endDate" > now()', [a, 'ACTIVE']);
    assert.equal(active.rowCount, 0);
    await db.query('SAVEPOINT duplicate_slug');
    await assert.rejects(db.query('INSERT INTO "Task" (id, title, slug, description, image, "subjectId", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, now())', [`other-${run}`, 'Other', task, 'Other', '/math.png', subject]), e => e.code === '23505');
    await db.query('ROLLBACK TO SAVEPOINT duplicate_slug');
    await db.query('SAVEPOINT duplicate_token');
    await assert.rejects(db.query('INSERT INTO "Task" (id, title, slug, description, image, "subjectId", "shareToken", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, now())', [`other-${run}`, 'Other', `other-${run}`, 'Other', '/math.png', subject, token]), e => e.code === '23505');
    await db.query('ROLLBACK TO SAVEPOINT duplicate_token');
    await db.query('UPDATE "Task" SET "shareToken" = NULL WHERE id = $1 AND "teacherId" = $2', [task, a]);
    assert.equal((await db.query('SELECT 1 FROM "Task" WHERE "shareToken" = $1', [token])).rowCount, 0);
  } finally {
    await db.query("ROLLBACK");
    await db.end();
  }
});
