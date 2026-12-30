import test from "node:test";
import assert from "node:assert/strict";
import {
  businessBilling,
  allowedCheckout,
} from "../supabase/functions/business-billing/billing.ts";
import { createBillingHandler } from "../supabase/functions/business-billing/handler.ts";

const org = "ec8b3b81-e036-4a6c-ae38-c3dc00fe9a35";
const id = "005d0e94-77e6-4b1b-ac77-291e9a28d6f1";
const now = 1800000000;
const link = "https://rzp.io/rzp/ExampleFixture";
function fixture() {
  let row, subscription, plan;
  const calls = [];
  const store = {
    open: async () => (row && !row.closed_at ? { ...row } : null),
    reserve: async (org_id, plan_id, cadence) => {
      if (row && !row.closed_at) return null;
      row = {
        id,
        org_id,
        plan_id,
        cadence,
        created_at: new Date(now * 1000).toISOString(),
        subscription_id: null,
        cancel_requested_at: null,
      };
      return { ...row };
    },
    update: async (original, patch) => {
      if (row.closed_at || row.subscription_id !== original.subscription_id)
        return false;
      Object.assign(row, patch);
      return true;
    },
  };
  async function api(path, body) {
    calls.push([path, body]);
    if (path === "/plans?count=100") return { items: plan ? [plan] : [] };
    if (path === "/plans")
      plan = { ...body, entity: "plan", id: "plan_Example" };
    if (path === "/plans" || path === "/plans/plan_Example") return plan;
    if (path === "/subscriptions")
      subscription = {
        ...body,
        entity: "subscription",
        id: "sub_Example",
        status: "created",
        short_url: link,
        paid_count: 0,
      };
    if (
      path === "/subscriptions" ||
      path === "/subscriptions/sub_Example" ||
      path === "/subscriptions/sub_Example/cancel"
    )
      return subscription;
    throw Error("Unknown endpoint");
  }
  return {
    store,
    api,
    calls,
    get sub() {
      return subscription;
    },
    get plan() {
      return plan;
    },
    get row() {
      return row;
    },
    run: (action = "status", ref, cadence) =>
      businessBilling(store, api, org, action, ref, now, cadence),
  };
}
test("A plan is created only on checkout and is exactly INR 2,999 monthly", async () => {
  const f = fixture();
  assert.deepEqual(await f.run(), { state: "available" });
  assert.equal(f.calls.length, 0);
  const result = await f.run("checkout");
  assert.equal(result.url, link);
  assert.equal(f.plan.item.amount, 299900);
  assert.equal(f.plan.item.currency, "INR");
  assert.equal(f.plan.period, "monthly");
  assert.equal(f.plan.interval, 1);
  assert.equal(f.sub.quantity, 1);
  assert.equal(f.sub.total_count, 12);
  assert.equal(f.sub.notes.billing_ref, id);
  assert.equal(f.row.subscription_id, f.sub.id);
  assert.equal((await f.run("checkout")).url, link);
  assert.equal(f.calls.filter(([p]) => p === "/subscriptions").length, 1);
});
test("Simultaneous admin requests issue a single mandate", async () => {
  const f = fixture();
  const results = await Promise.all([f.run("checkout"), f.run("checkout")]);
  assert.deepEqual(results.map((r) => r.state).sort(), ["busy", "checkout"]);
  assert.equal(f.calls.filter(([p]) => p === "/subscriptions").length, 1);
});
test("Paid period, renewal and cycle-end cancellation are provider-confirmed", async () => {
  const f = fixture();
  await f.run("checkout");
  Object.assign(f.sub, { status: "active", current_end: now + 3600 });
  assert.equal((await f.run()).state, "processing");
  f.sub.paid_count = 1;
  assert.equal((await f.run()).state, "active");
  assert.equal((await f.run("cancel", "stale")).state, "active");
  assert.equal((await f.run("cancel", id)).state, "ending");
  assert.equal((await f.run("cancel", id)).state, "ending");
  assert.deepEqual(
    f.calls.filter(([p]) => p.endsWith("/cancel")),
    [["/subscriptions/sub_Example/cancel", { cancel_at_cycle_end: true }]],
  );
  Object.assign(f.sub, { status: "cancelled", current_end: now - 1 });
  assert.equal((await f.run()).state, "ended");
  assert.ok(f.row.closed_at);
  assert.equal((await f.run("checkout")).state, "checkout");
});
test("Paused, unpaid and overdue mandates do not grant active status or start another subscription", async () => {
  const f = fixture();
  await f.run("checkout");
  Object.assign(f.sub, {
    status: "pending",
    current_end: now + 600,
    paid_count: 1,
  });
  assert.equal((await f.run("checkout")).state, "attention");
  Object.assign(f.sub, { status: "active", current_end: now - 1 });
  assert.equal((await f.run()).state, "processing");
  assert.equal(f.calls.filter(([p]) => p === "/subscriptions").length, 1);
});
test("Mismatched provider data and cross-organization responses fail closed", async () => {
  const f = fixture();
  await f.run("checkout");
  f.plan.item.amount = 1;
  await assert.rejects(f.run());
  f.plan.item.amount = 299900;
  f.sub.notes.billing_ref = "other";
  await assert.rejects(f.run());
  f.row.org_id = "other";
  await assert.rejects(f.run());
  for (const url of [
    "https://rzp.io.example.com/i/test",
    "https://example.com",
    "javascript:alert(1)",
    "http://rzp.io/i/cart",
  ])
    assert.equal(allowedCheckout(url), false);
});
const dbConfig = {
  SUPABASE_URL: "https://fixture.invalid",
  SUPABASE_ANON_KEY: "anon-fixture",
  SUPABASE_SERVICE_ROLE_KEY: "service-fixture",
};
const direct = {
  ...dbConfig,
  RAZORPAY_KEY_ID: "rzp_live_Example",
  RAZORPAY_KEY_SECRET: "merchant-fixture",
};
const serve = (config, request) => createBillingHandler(k => config[k], request);
const availability = () => new Request("https://fixture.invalid", {
  method: "POST", body: JSON.stringify({ action: "availability" }),
});
test("Missing, test or legacy credentials keep checkout offline without calling a provider", async () => {
  for (const config of [
    dbConfig,
    { ...dbConfig, RAZORPAY_CONNECTION_KEY_ID: "rzp_live_Example",
      RAZORPAY_CONNECTION_KEY: "unused", LOVABLE_API_KEY: "unused" },
    { ...direct, RAZORPAY_KEY_SECRET: "  " },
    { ...direct, RAZORPAY_KEY_ID: "rzp_test_Example" },
    { ...direct, RAZORPAY_KEY_ID: "invalid" },
    { ...direct, SUPABASE_SERVICE_ROLE_KEY: "" },
  ]) {
    let calls = 0;
    const serveRequest = serve(config, async () => { calls++; throw Error(); });
    const r = await serveRequest(availability());
    assert.deepEqual(await r.json(), { ready: false, version: 2 });
    assert.equal(calls, 0);
  }
});
test("Availability checks Razorpay read-only and shares only a readiness flag", async () => {
  const calls = [];
  const handle = serve(direct, async (url, init) => {
    calls.push([url, init]);
    return Response.json({ items: [{ id: "plan_Private" }] });
  });
  const requests = await Promise.all([handle(availability()), handle(availability())]);
  for (const r of [...requests, await handle(availability())]) {
    assert.deepEqual(await r.json(), { ready: true, version: 2 });
    assert.match(r.headers.get("Cache-Control"), /no-store/);
  }
  assert.equal(calls.length, 1);
  const [[url, init]] = calls;
  assert.equal(url, "https://api.razorpay.com/v1/plans?count=1");
  assert.equal(init.method, "GET");
  assert.equal(init.body, undefined);
  assert.equal(init.redirect, "error");
  assert.equal(init.headers.Authorization, "Basic " + btoa("rzp_live_Example:merchant-fixture"));
  assert.equal(init.headers["X-Connection-Api-Key"], undefined);
});
test("A rejected key, malformed response or network failure never enables checkout or exposes provider data", async () => {
  for (const respond of [
    () => Response.json({ error: "merchant-fixture" }, { status: 401 }),
    () => Response.json({ detail: "merchant-fixture" }),
    () => { throw Error("merchant-fixture"); },
  ]) {
    const r = await serve(direct, respond)(availability());
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { error: "temporarily_unavailable" });
  }
});
test("Client price, unverified identity and non-admin memberships cannot start billing", async () => {
  const calls = [];
  const request = async (url, init) => {
    calls.push(url);
    assert.equal(init.headers.authorization, "Bearer fixture");
    if (url.endsWith("/user")) return Response.json({ id });
    assert.deepEqual(JSON.parse(init.body), {
      _user_id: id,
      _org_id: org,
      _role: "admin",
    });
    return Response.json(false);
  };
  const handler = serve(direct, request);
  const call = (data, auth) =>
    handler(
      new Request("https://example.org", {
        method: "POST",
        headers: auth ? { authorization: "Bearer fixture" } : {},
        body: JSON.stringify({ action: "checkout", org, ...data }),
      }),
    );
  assert.equal((await call({}, false)).status, 401);
  assert.equal((await call({ amount: 1 }, true)).status, 400);
  assert.equal((await call({}, true)).status, 403);
  assert.deepEqual(calls, [
    "https://fixture.invalid/auth/v1/user",
    "https://fixture.invalid/rest/v1/rpc/has_org_role",
  ]);
});

for (const cadence of ["monthly", "yearly"]) {
  test("Direct " + cadence + " checkout verifies the administrator and persists one subscription", async () => {
    const f = fixture();
    const provider = [];
    const request = async (url, options) => {
      const { headers, method, body } = options;
      const data = body && JSON.parse(body);
      if (url.startsWith("https://api.razorpay.com/v1/")) {
        assert.equal(headers.Authorization, "Basic " + btoa("rzp_live_Example:merchant-fixture"));
        assert.equal(headers.apikey, undefined);
        assert.equal(options.redirect, "error");
        const path = url.slice("https://api.razorpay.com/v1".length);
        provider.push([method, path]);
        return Response.json(await f.api(path, data));
      }
      assert.equal(new URL(url).origin, dbConfig.SUPABASE_URL);
      if (url.includes("/business_subscriptions?")) {
        assert.equal(headers.Authorization, "Bearer service-fixture");
        if (method === "GET") return Response.json(f.row ? [f.row] : []);
        assert.equal(method, "PATCH");
        await f.store.update(f.row, data);
        return Response.json([f.row]);
      }
      if (url.endsWith("/business_subscriptions")) {
        assert.equal(headers.Authorization, "Bearer service-fixture");
        assert.equal(method, "POST");
        return Response.json([await f.store.reserve(data.org_id, data.plan_id, data.cadence)]);
      }
      assert.equal(headers.authorization, "Bearer user-fixture");
      assert.equal(headers.apikey, dbConfig.SUPABASE_ANON_KEY);
      if (url.endsWith("/auth/v1/user")) return Response.json({ id });
      assert.ok(url.endsWith("/rpc/has_org_role"));
      assert.deepEqual(data, { _user_id: id, _org_id: org, _role: "admin" });
      return Response.json(true);
    };
    const handle = serve(direct, request);
    const checkout = () => handle(new Request("https://fixture.invalid", {
      method: "POST",
      headers: { origin: "https://zerograph.in", authorization: "Bearer user-fixture" },
      body: JSON.stringify({ action: "checkout", org, cadence }),
    }));
    for (let i = 0; i < 2; i++) {
      const r = await checkout();
      assert.equal(r.status, 200);
      assert.deepEqual(await r.json(), { state: "checkout", url: link, reference: id, cadence });
    }
    assert.equal(f.row.subscription_id, f.sub.id);
    assert.equal(f.plan.item.amount, cadence === "monthly" ? 299900 : 2999000);
    assert.deepEqual(provider, [
      ["GET", "/plans?count=100"],
      ["POST", "/plans"],
      ["POST", "/subscriptions"],
      ["GET", "/plans/plan_Example"],
      ["GET", "/subscriptions/sub_Example"],
    ]);
  });
}

test("Annual plans persist only provider-confirmed access and cannot override open monthly checkout", async () => {
  const f = fixture();
  const r = await f.run("checkout", undefined, "yearly");
  assert.equal(r.cadence, "yearly");
  assert.equal(f.plan.period, "yearly");
  assert.equal(f.plan.item.amount, 2999000);
  assert.equal(f.sub.total_count, 2);
  await assert.rejects(f.run("checkout", undefined, "monthly"));
  Object.assign(f.sub, {
    status: "active",
    paid_count: 1,
    current_end: now + 86400,
  });
  await f.run();
  assert.equal(f.row.provider_state, "active");
  assert.equal(f.row.paid_until, new Date((now + 86400) * 1000).toISOString());
  f.sub.status = "halted";
  await f.run();
  assert.equal(f.row.paid_until, null);
});

test("Receipts require the right subscription, captured amount, invoice and currency", async () => {
  const f = fixture();
  await f.run("checkout");
  Object.assign(f.sub, {
    status: "active",
    current_end: now + 50000,
    paid_count: 1,
  });
  const invoice = {
    id: "inv_1234567",
    subscription_id: f.sub.id,
    payment_id: "pay_Receipt",
    currency: "INR",
  };
  const payment = {
    id: invoice.payment_id,
    invoice_id: invoice.id,
    currency: "INR",
    captured: true,
    amount: 299900,
    created_at: now,
    amount_refunded: 500,
  };
  const saved = [];
  f.store.receipt = async (ref, r) => saved.push({ ref, ...r });
  const api = async (path) =>
    path.startsWith("/invoices?")
      ? { items: [invoice] }
      : path.startsWith("/payments/")
        ? payment
        : f.api(path);
  const run = () => businessBilling(f.store, api, org, "status", null, now);
  for (const [o, k, v] of [
    [invoice, "subscription_id", "sub_Another"],
    [payment, "invoice_id", "inv_Other"],
    [payment, "amount", 1],
    [payment, "captured", false],
    [payment, "currency", "USD"],
  ]) {
    const prior = o[k];
    o[k] = v;
    await run();
    o[k] = prior;
    assert.equal(saved.length, 0);
  }
  await run();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].ref, id);
  assert.equal(saved[0].refunded, 500);
});

test("Billing allows configured HTTPS origins and local development only", async () => {
  const handle = serve({
    ...dbConfig,
    ALLOWED_ORIGINS: " https://preview.example, http://localhost:3000, http://example.org, *",
  });
  for (const [origin, ok] of [
    ["https://zerograph.in", true],
    ["https://preview.example", true],
    ["http://localhost:3000", true],
    ["http://example.org", false],
    ["https://other.example", false],
  ]) {
    const res = await handle(new Request("https://fixture.invalid", {
      method: "OPTIONS", headers: { origin },
    }));
    assert.equal(res.status, ok ? 204 : 403);
    if (ok) assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
  }
});
