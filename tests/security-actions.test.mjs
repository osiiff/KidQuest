import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as zod from "zod";
import { randomUUID } from "node:crypto";

function load(path, mocks) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } });
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${outputText}\n})`)((name) => {
    assert.ok(Object.hasOwn(mocks, name), `Unmocked dependency: ${name}`);
    return mocks[name];
  }, mod, mod.exports);
  return mod.exports;
}

function teacherFixture() {
  let teacher = "a", active = true;
  const tasks = [{ id: "task-a", teacherId: "a", shareToken: null }, { id: "task-b", teacherId: "b", shareToken: null }];
  const questions = [{ id: "question-b", taskId: "task-b", correctAnswer: "yes", options: ["yes", "no"] }];
  const matches = (t, w) => (!w.id || t.id === w.id) && (!w.teacherId || t.teacherId === w.teacherId) && (w.shareToken === undefined || t.shareToken === w.shareToken);
  const prisma = { task: {
    findFirst: async ({ where }) => tasks.find(t => matches(t, where) && (!where.teacher || active)) ?? null,
    updateMany: async ({ where, data }) => { const t = tasks.find(t => matches(t, where)); if (!t) return { count: 0 }; Object.assign(t, data); return { count: 1 }; },
    update: async ({ where, data }) => { const t = tasks.find(t => matches(t, where)); if (!t) throw Error("not found"); Object.assign(t, data); return t; },
  }, question: {
    delete: async ({ where }) => { const q = questions.find(q => q.id === where.id && tasks.some(t => t.id === q.taskId && t.teacherId === where.task.teacherId)); if (!q) throw Error("not found"); return q; },
    findFirst: async ({ where }) => questions.find(q => q.id === where.id && tasks.some(t => t.id === q.taskId && t.shareToken === where.task.shareToken && active)) ?? null,
  } };
  const identity = { parse: value => value };
  const actions = load("lib/actions/teacher.action.ts", {
    "node:crypto": { randomUUID }, "../guards/teacher.guards": { requireTeacher: async () => { if (!active) throw Error("expired"); return { id: teacher }; } },
    "../prisma": { prisma }, "zod": zod,
    "../validators": { insertQuestionSchema: identity, insertTasksSchema: identity, updateQuestionSchema: identity, updateTasksSchema: identity },
    "next/cache": { revalidatePath() {} }, "../format-error": { formatError: e => e.message },
  });
  return { actions, setTeacher: value => { teacher = value; }, expire: () => { active = false; }, tasks };
}

test("teacher cannot edit another teacher's task or delete their question", async () => {
  const { actions } = teacherFixture();
  assert.equal((await actions.updateTeacherTask({ id: "task-b" })).success, false);
  assert.equal((await actions.deleteTeacherQuestion("question-b")).success, false);
  assert.equal(await actions.getTeacherTaskById("task-b"), null);
});

test("share copy, revoke, regenerate and foreign question checks", async () => {
  const { actions } = teacherFixture();
  const first = await actions.shareTeacherTask("task-a");
  assert.equal((await actions.shareTeacherTask("task-a")).token, first.token);
  assert.equal((await actions.checkSharedTaskAnswer(first.token, "question-b", "yes")).success, false);
  assert.equal((await actions.disableShareLink("task-a")).success, true);
  assert.equal(await actions.getSharedTask(first.token), null);
  const second = await actions.shareTeacherTask("task-a");
  assert.notEqual(first.token, second.token);
  assert.equal(await actions.getSharedTask(first.token), null);
});

test("expired subscription denies teacher actions and shared answers", async () => {
  const { actions, expire, setTeacher } = teacherFixture();
  setTeacher("b");
  const share = await actions.shareTeacherTask("task-b");
  assert.equal((await actions.checkSharedTaskAnswer(share.token, "question-b", "yes")).isCorrect, true);
  expire();
  await assert.rejects(actions.getTeacherSubjects());
  assert.equal(await actions.getSharedTask(share.token), null);
  assert.equal((await actions.checkSharedTaskAnswer(share.token, "question-b", "yes")).success, false);
});

test("admin actions deny non-admin direct calls", async () => {
  const actions = load("lib/actions/subject.action.ts", {
    "@/auth-guard": { requireAdmin: async () => { throw Error("Access denied"); } },
    "../prisma": { prisma: {} }, "../generated/prisma/client": {}, "../format-error": { formatError: e => e.message },
    "next/cache": { revalidatePath() {} }, "zod": zod, "../validators": {},
  });
  assert.equal((await actions.deleteSubject("subject")).success, false);
  assert.equal((await actions.createTask({})).success, false);
  await assert.rejects(actions.getAllSubjects({ query: "" }));
});

test("public subject and age queries constrain tasks to public ownership", async () => {
  const seen = [];
  const actions = load("lib/actions/subject.action.ts", {
    "@/auth-guard": {}, "../prisma": { prisma: { subject: { findMany: async q => { seen.push(q); return []; }, findUnique: async q => { seen.push(q); return null; } }, task: { findMany: async q => { seen.push(q); return []; } } } },
    "../generated/prisma/client": {}, "../format-error": {}, "next/cache": {}, "zod": zod, "../validators": {},
  });
  await actions.getLatestSubjects(); await actions.getSubjectBySlug("x"); await actions.getTaskByGroup("all");
  assert.equal(seen[0].include.tasks.where.teacherId, null);
  assert.equal(seen[1].include.tasks.where.teacherId, null);
  assert.equal(seen[2].where.teacherId, null);
});

function paymentFixture(role = "user") {
  const row = { id: "00000000-0000-4000-8000-000000000001", userId: "u1", providerPaymentId: null, status: "PENDING", updatedAt: new Date(), price: { toNumber: () => 9.99 }, plan: "MONTHLY" };
  let currentRole = role, requests = [], captures = 0;
  const matches = w => Object.entries(w).every(([k, v]) => row[k] === v);
  const subscription = {
    findFirst: async ({ where }) => matches(where) ? { ...row } : null,
    updateMany: async ({ where, data }) => { if (!matches(where)) return { count: 0 }; Object.assign(row, data, { updatedAt: new Date() }); return { count: 1 }; },
  };
  const prisma = { subscription, $transaction: async fn => fn({ subscription, user: { updateMany: async ({ where, data }) => { if (where.role === currentRole) currentRole = data.role; return { count: 1 }; } } }) };
  const order = { id: "ORDER123", status: "COMPLETED", purchase_units: [{ payments: { captures: [{ status: "COMPLETED", amount: { currency_code: "USD", value: "9.99" } }] } }] };
  const actions = load("lib/actions/subscription.actions.ts", {
    "@/auth-guard": {}, "@/auth": { auth: async () => ({ user: { id: "u1" } }), updateSession: async () => {} },
    "../prisma": { prisma }, "zod": zod, "../validators": {},
    "../generated/prisma/client": { Prisma: { Decimal: class { constructor(value) { this.value = Number(value); } equals(value) { return this.value === value.toNumber(); } } } },
    "../format-error": { formatError: e => e.message }, "next/cache": {},
    "../paypal": { paypal: { createOrder: async (price, key) => { requests.push([price, key]); await Promise.resolve(); return { id: "ORDER123" }; }, capturePayment: async () => { captures++; return order; }, getOrder: async () => order } },
  });
  return { actions, row, requests, getRole: () => currentRole, getCaptures: () => captures };
}

test("concurrent creation uses one idempotency key and preserves the order", async () => {
  const f = paymentFixture();
  const results = await Promise.all([f.actions.createSubscriptionPayment(), f.actions.createSubscriptionPayment()]);
  assert.ok(results.every(result => result.success && result.paypalOrderId === "ORDER123"));
  assert.ok(f.requests.every(([, key]) => key === f.row.id));
  assert.equal(f.row.providerPaymentId, "ORDER123");
  await f.actions.createSubscriptionPayment();
  assert.ok(f.requests.length <= 2);
});

test("confirmation is repeatable and retains admin role", async () => {
  const f = paymentFixture("admin");
  await f.actions.createSubscriptionPayment();
  assert.equal((await f.actions.approveSubscriptionPayment({ orderId: "ORDER123" })).success, true);
  assert.equal((await f.actions.approveSubscriptionPayment({ orderId: "ORDER123" })).success, true);
  assert.equal(f.getRole(), "admin");
  assert.equal(f.getCaptures(), 1);
  assert.equal((await f.actions.approveSubscriptionPayment({ orderId: "FOREIGN" })).success, false);
});

test("shared functions reject missing or malformed tokens before querying", async () => {
  const { actions } = teacherFixture();
  assert.equal(await actions.getSharedTask(undefined), null);
  assert.equal(await actions.getSharedTask("invalid"), null);
  assert.equal((await actions.checkSharedTaskAnswer(undefined, "question-b", "yes")).success, false);
});
