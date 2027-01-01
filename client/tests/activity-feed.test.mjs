import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../../app/api/v1/activity-import/route.ts";

test("activity feed enforces workspace access and imports drafts once", async (t) => {
  const environment = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];
  const prior = environment.map((name) => process.env[name]);
  [process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY] =
    ["https://fixture.supabase.co", "sb_publishable_fixture"];
  t.after(() => environment.forEach((name, index) => {
    if (prior[index] === undefined) delete process.env[name];
    else process.env[name] = prior[index];
  }));

  const organizationId = "10000000-0000-4000-8000-000000000a01";
  const userId = "10000000-0000-4000-8000-000000000002";
  const actorToken = "Bearer fixture.header.signature";
  const batch = {
    organizationId, feed: "meter", factor: "grid", year: 2025,
    records: [{ reference: "bill-1", start: "2025-04-01", end: "2025-04-30",
      quantity: 1000, unit: "kWh", facility: "Pune" }],
  };
  const request = (data, token = actorToken) => new Request("https://fixture.zerograph.in/api/v1/activity-import", {
    method: "POST", headers: { Authorization: token, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  let allowed = false;
  let canView = false;
  let race = false;
  let stored = [];
  let writes = 0;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const target = new URL(url);
    calls.push(target.pathname);
    assert.equal(target.origin, "https://fixture.supabase.co");
    assert.equal(options.headers.Authorization, actorToken);
    if (target.pathname === "/auth/v1/user") return Response.json({ id: userId });
    if (target.pathname === "/rest/v1/rpc/has_permission") {
      const { _permission, ...identity } = JSON.parse(options.body);
      assert.deepEqual(identity, { _user_id: userId, _org_id: organizationId });
      assert.ok(["can_view_emissions", "can_edit_emissions"].includes(_permission));
      return Response.json(_permission === "can_view_emissions" ? canView : allowed);
    }
    assert.equal(target.pathname, "/rest/v1/emissions_records");
    if (options.method === "GET") {
      assert.equal(target.searchParams.get("org_id"), "eq." + organizationId);
      return Response.json(stored);
    }
    writes++;
    if (race) return new Response(null, { status: 409 });
    stored = JSON.parse(options.body);
    assert.equal(stored[0].org_id, organizationId);
    assert.equal(stored[0].created_by, userId);
    assert.equal(stored[0].status, "draft");
    assert.equal(stored[0].co2e_kg, 675);
    return new Response(null, { status: 201 });
  });

  assert.equal((await POST(request(batch, ""))).status, 401);
  assert.equal((await POST(request({ ...batch, unexpected: true }))).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await POST(request(batch))).status, 403);
  assert.equal(calls.includes("/rest/v1/emissions_records"), false);
  allowed = true;
  assert.equal((await POST(request(batch))).status, 403);
  assert.equal(calls.includes("/rest/v1/emissions_records"), false);
  canView = true;
  race = true;
  const retry = await POST(request(batch));
  assert.equal(retry.status, 409);
  assert.deepEqual(await retry.json(), { error: "retry_batch" });
  race = false;
  const created = await POST(request(batch));
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { imported: 1, skipped: 0 });
  const repeated = await POST(request({ ...batch, organizationId: organizationId.toUpperCase() }));
  assert.equal(repeated.status, 200);
  assert.deepEqual(await repeated.json(), { imported: 0, skipped: 1 });
  const changed = await POST(request({ ...batch, records: [{ ...batch.records[0], quantity: 1200 }] }));
  assert.equal(changed.status, 409);
  assert.equal((await changed.json()).error, "source_conflict");
  assert.equal(writes, 2);
});
