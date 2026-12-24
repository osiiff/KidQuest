import requireZod from 'zod';
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToString } from "react-dom/server";

function loadModule(path, mocks) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: path,
  });
  const compiledModule = { exports: {} };
  const requireMock = (name) => {
    assert.ok(Object.hasOwn(mocks, name), `Unmocked dependency: ${name}`);
    return mocks[name];
  };
  const run = vm.runInThisContext(`(function(require, module, exports) {${outputText}\n})`, { filename: path });
  run(requireMock, compiledModule, compiledModule.exports);
  return compiledModule.exports;
}

const id = "39d0fd73-2454-46ff-9a7e-1428f942585a";
function setup({ userId = "owner", status = "PENDING", payment = {} } = {}) {
  const actions = loadModule("lib/actions/subscription.actions.ts", {
    "@/auth": { auth: async () => ({ user: { id: userId } }) },
    "@/auth-guard": {}, "../validators": {}, "../generated/prisma/client": {},
    "../format-error": {}, "../paypal": {}, "next/cache": {},
    zod: requireZod,
    "../prisma": { prisma: { subscription: { findFirst: async ({ where }) => {
      if (where.id !== id || where.userId !== "owner" || where.status) return null;
      return { id, status, stripePaymentIntentId: "pi_test",
        price: { mul: n => ({ toNumber: () => 10 * n }) } };
    } } } },
  });
  const reads = [];
  const page = loadModule("app/(root)/subscription/[id]/success/page.tsx", {
    "react/jsx-runtime": jsxRuntime,
    "@/lib/actions/subscription.actions": actions,
    "next/link": "a",
    "next/navigation": { notFound() { throw Error("404"); } },
    stripe: class {
      paymentIntents = { retrieve: async key => {
        reads.push(key);
        return { id: key, metadata: { subscriptionId: id }, currency: "usd",
          amount: 1000, amount_received: 1000, status: "succeeded", ...payment };
      } };
    },
  }).default;
  const render = async (query = "pi_test") => renderToString(await page({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({ payment_intent: query, redirect_status: "succeeded" }),
  }));
  return { render, reads };
}

test("legacy Stripe return and refresh only retrieve the saved payment", async () => {
  const { render, reads } = setup({ payment: { metadata: { orderId: id } } });
  assert.match(await render(), /being activated/);
  assert.doesNotMatch(await render(), /Teacher Panel/);
  assert.deepEqual(reads, ["pi_test", "pi_test"]);
});

test("active owner sees the teacher link after verified payment", async () => {
  const html = await setup({ status: "ACTIVE" }).render();
  assert.match(html, /Payment successful/);
  assert.match(html, /href="\/teacher"/);
});

test("invalid returns are rejected before contacting Stripe", async () => {
  for (const [userId, query] of [["other"], [null], ["owner", "pi_other"], ["owner", ["pi_test"]], ["owner", null]]) {
    const { render, reads } = setup({ userId });
    await assert.rejects(render(query), /404/);
    assert.deepEqual(reads, []);
  }
});

test("reject mismatched Stripe data and ignore redirect_status", async () => {
  for (const payment of [{ id: "pi_other" }, { metadata: {} },
    { metadata: { subscriptionId: "other", orderId: id } },
    { currency: "eur" }, { amount: 1 }, { amount_received: 1 }]) {
    await assert.rejects(setup({ payment }).render(), /404/);
  }
  const html = await setup({ status: "ACTIVE", payment: { status: "processing" } }).render();
  assert.doesNotMatch(html, /Payment successful|Teacher Panel/);
});

