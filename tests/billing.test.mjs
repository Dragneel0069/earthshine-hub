import test from "node:test";
import assert from "node:assert/strict";
import {
  businessBilling,
  allowedCheckout,
} from "../supabase/functions/business-billing/billing.ts";
import { gateway, handler } from "../supabase/functions/business-billing/handler.ts";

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
test("Only the live Razorpay credentials are usable and no billing secrets are exposed", async () => {
  for (const mode of ["", "rzp_test_Example", "rzp_live_Example"]) {
    const env = (name) =>
      name === "RAZORPAY_KEY_ID"
        ? mode
        : name === "RAZORPAY_KEY_SECRET"
          ? "private-fixture"
          : undefined;
    const r = await handler(
      new Request("https://example.org", {
        method: "POST",
        body: '{"action":"availability"}',
      }),
      env,
    );
    assert.deepEqual(await r.json(), {
      ready: mode === "rzp_live_Example",
      version: 2,
    });
  }
});
test("Billing CORS rejects Lovable origins and accepts configured HTTPS origins", async () => {
  const env = (name) =>
    name === "ALLOWED_ORIGINS"
      ? "https://zerograph.cloud.run, http://insecure.example"
      : undefined;
  const blocked = await handler(
    new Request("https://example.org", {
      method: "POST",
      headers: { origin: "https://earthshine-hub.lovable.app" },
      body: '{"action":"availability"}',
    }),
    env,
  );
  assert.equal(blocked.status, 403);
  const insecure = await handler(
    new Request("https://example.org", {
      method: "POST",
      headers: { origin: "http://insecure.example" },
      body: '{"action":"availability"}',
    }),
    env,
  );
  assert.equal(insecure.status, 403);
  const allowed = await handler(
    new Request("https://example.org", {
      method: "POST",
      headers: { origin: "https://zerograph.cloud.run" },
      body: '{"action":"availability"}',
    }),
    env,
  );
  assert.equal(allowed.status, 200);
  assert.equal(
    allowed.headers.get("Access-Control-Allow-Origin"),
    "https://zerograph.cloud.run",
  );
});
test("Razorpay gateway calls api.razorpay.com directly with HTTP Basic auth", async () => {
  const seen = [];
  const api = gateway(
    (name) =>
      ({
        RAZORPAY_KEY_ID: "rzp_live_Example",
        RAZORPAY_KEY_SECRET: "secret123",
      })[name],
    async (url, init) => {
      seen.push([url, init]);
      return Response.json({ items: [] });
    },
  );
  assert.ok(api);
  await api("/plans?count=100");
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], "https://api.razorpay.com/v1/plans?count=100");
  assert.equal(
    seen[0][1].headers.Authorization,
    "Basic " + btoa("rzp_live_Example:secret123"),
  );
});
test("Client price, unverified identity and non-admin memberships cannot start billing", async () => {
  const env = (name) =>
    ({
      SUPABASE_URL: "https://fixture.invalid",
      RAZORPAY_KEY_ID: "rzp_live_Example",
      RAZORPAY_KEY_SECRET: "private-fixture",
    })[name] || "private-fixture";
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
  const call = (data, auth) =>
    handler(
      new Request("https://example.org", {
        method: "POST",
        headers: auth ? { authorization: "Bearer fixture" } : {},
        body: JSON.stringify({ action: "checkout", org, ...data }),
      }),
      env,
      request,
    );
  assert.equal((await call({}, false)).status, 401);
  assert.equal((await call({ amount: 1 }, true)).status, 400);
  assert.equal((await call({}, true)).status, 403);
  assert.deepEqual(calls, [
    "https://fixture.invalid/auth/v1/user",
    "https://fixture.invalid/rest/v1/rpc/has_org_role",
  ]);
});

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
