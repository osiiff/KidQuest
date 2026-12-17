import { test, expect } from "@playwright/test";
import pg from "pg";
import { hashSync } from "bcrypt-ts-edge";
import { randomUUID } from "node:crypto";

const run = randomUUID();
const password = `Test-${randomUUID()}!`;
const users = Object.fromEntries(["user", "admin", "teacherA", "teacherB", "expired"].map(role => [role, { id: randomUUID(), email: `${role.toLowerCase()}-${run}@example.invalid` }]));
const subject = `e2e-subject-${run}`, taskA = `e2e-task-a-${run}`, taskB = `e2e-task-b-${run}`;
const shareToken = randomUUID();
const publicTask = `e2e-public-${run}`;

test.beforeAll(async () => {
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  await db.query("BEGIN");
  try {
    for (const [kind, user] of Object.entries(users)) {
      const role = kind === "user" ? "user" : kind === "admin" ? "admin" : "teacher";
      await db.query('INSERT INTO "User" (id, name, email, password, role, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())', [user.id, `E2E ${kind}`, user.email, hashSync(password, 10), role]);
      if (role === "teacher") await db.query('INSERT INTO "Subscription" (id, "userId", plan, status, "endDate", price, "updatedAt") VALUES ($1, $2, $3, $4, now() + ($5 * interval \'1 day\'), $6, now())', [randomUUID(), user.id, 'MONTHLY', 'ACTIVE', kind === 'expired' ? -1 : 7, '9.99']);
    }
    await db.query('INSERT INTO "Subject" (id, name, slug, description, image, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())', [subject, `E2E subject ${run}`, subject, 'E2E subject', '/math.png']);
    for (const [id, owner, token] of [[taskA, users.teacherA.id, shareToken], [taskB, users.teacherB.id, null]]) {
      await db.query('INSERT INTO "Task" (id, title, slug, description, image, "subjectId", "teacherId", "shareToken", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())', [id, id, id, 'E2E task description', '/math.png', subject, owner, token]);
    }
    await db.query('INSERT INTO "Task" (id, title, slug, description, image, "subjectId", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, now())', [publicTask, publicTask, publicTask, 'Public task', '/math.png', subject]);
    for (const [id, task] of [[`question-${run}`, taskA], [`public-question-${run}`, publicTask]]) {
      await db.query('INSERT INTO "Question" (id, text, options, "correctAnswer", "taskId", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())', [id, 'What is two plus two?', ['4', '5'], '4', task]);
    }
    await db.query("COMMIT");
  } catch (error) { await db.query("ROLLBACK"); throw error; } finally { await db.end(); }
});

async function login(page, user) {
  await page.goto('/sign-in');
  await page.locator('#email').fill(user.email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

test('teacher sees only their own task', async ({ page }) => {
  await login(page, users.teacherA);
  await page.goto('/teacher/subjects');
  await page.getByText(`E2E subject ${run}`).click();
  await expect(page.getByText(taskA, { exact: true })).toBeVisible();
  await expect(page.getByText(taskB, { exact: true })).toHaveCount(0);
});

test('expired teacher and ordinary user cannot open teacher panel', async ({ browser }) => {
  for (const user of [users.expired, users.user]) {
    const page = await browser.newPage();
    await login(page, user);
    await page.goto('/teacher');
    await expect(page).not.toHaveURL(/\/teacher/);
    await page.close();
  }
});

test('anonymous learner answers shared question and sees progress and score', async ({ page }) => {
  await page.goto(`/shared/${shareToken}`);
  await expect(page.getByText('What is two plus two?')).toBeVisible();
  await page.getByRole('button', { name: '4', exact: true }).click();
  await expect(page.getByText('Correct!')).toBeVisible();
  await expect(page.getByText('Your score: 1 / 1')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
});

for (const width of [320, 375, 390, 768, 1024, 1440]) {
  test(`shared task has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/shared/${shareToken}`);
    await expect(page.getByText('What is two plus two?')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
}


test('new synthetic user can register', async ({ page }) => {
  await page.goto('/sign-up');
  await page.locator('#name').fill('E2E Registration');
  await page.locator('#email').fill(`register-${run}@example.invalid`);
  await page.locator('#password').fill(password);
  await page.locator('#confirmPassword').fill(password);
  await page.getByRole('button', { name: 'Sign up', exact: true }).click();
  await expect(page).not.toHaveURL(/sign-up/);
});

test('ordinary task works for a signed-in user', async ({ page }) => {
  await login(page, users.user);
  await page.goto(`/tasks/${publicTask}`);
  await expect(page.getByText('What is two plus two?')).toBeVisible();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await expect(page.getByText('Wrong!')).toBeVisible();
  await expect(page.getByText('Your score: 0 / 1')).toBeVisible();
});
