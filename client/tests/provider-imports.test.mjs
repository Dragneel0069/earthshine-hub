import assert from "node:assert/strict";
import test from "node:test";
import { POST as findScenes } from "../../app/api/v1/satellite-scenes/route.ts";
import { POST as loadBill } from "../../app/api/v1/zoho-bill/route.ts";

test("provider requests require workspace access and return only the selected public or physical data", async (t) => {
  const org = "10000000-0000-4000-8000-00000000a001";
  const env = {
    VITE_SUPABASE_URL: "https://fixture.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "sb_fixture",
    ZOHO_BOOKS_WORKSPACE_ID: org, ZOHO_BOOKS_ORGANIZATION_ID: "12",
    ZOHO_BOOKS_CLIENT_ID: "fixture-client", ZOHO_BOOKS_CLIENT_SECRET: "fixture-secret",
    ZOHO_BOOKS_REFRESH_TOKEN: "fixture-refresh",
  };
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, val] of Object.entries(before)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  });
  const build = (data, authorization = "Bearer demo.body.signature") => new Request("https://fixture.zerograph.in", {
    method: "POST", headers: { authorization }, body: JSON.stringify(data),
  });
  let permitted = false;
  const hosts = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    hosts.push(url.host);
    if (url.host === "fixture.supabase.co") {
      if (url.pathname.endsWith("/user")) return Response.json({ id: "fixture-user" });
      return Response.json(permitted);
    }
    if (url.host === "earth-search.aws.element84.com") {
      assert.equal(url.searchParams.get("collections"), "sentinel-2-l2a");
      assert.equal(options.redirect, "error");
      return Response.json({ features: [
        { id: "scene-ok", properties: { datetime: "2025-01-28T05:44:24Z", "eo:cloud_cover": 12, leak: "private" } },
        { id: "../malicious", properties: {} },
      ] });
    }
    if (url.host === "accounts.zoho.in") {
      assert.equal(options.body.get("grant_type"), "refresh_token");
      return Response.json({ access_token: "fixture-access" });
    }
    assert.equal(url.host, "www.zohoapis.in");
    assert.equal(url.searchParams.get("organization_id"), "12");
    assert.equal(options.headers.Authorization, "Zoho-oauthtoken fixture-access");
    return Response.json({ code: 0, bill: { bill_id: "34", date: "2025-04-01", line_items: [
      { line_item_id: "56", quantity: 25, unit: "kWh", name: "Electricity", rate: 470 },
      { line_item_id: "99", name: "Service" },
    ] } });
  });
  const search = { organizationId: org, latitude: 18.51, longitude: 73.85, start: "2025-01-01", end: "2025-01-31" };
  const bill = { organizationId: org, billId: "34" };
  assert.equal((await findScenes(build(search, ""))).status, 401);
  assert.equal((await findScenes(build({ ...search, start: "2025-02-30" }))).status, 400);
  assert.equal((await loadBill(build(bill))).status, 403);
  assert.ok(hosts.every((host) => host === "fixture.supabase.co"));
  permitted = true;
  const scenes = await (await findScenes(build(search))).json();
  assert.deepEqual(scenes.scenes, [{
    id: "scene-ok", date: "2025-01-28T05:44:24Z", cloud: 12,
    url: "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/scene-ok",
  }]);
  assert.equal((await loadBill(build({ ...bill, organizationId: "10000000-0000-4000-8000-00000000a002" }))).status, 503);
  assert.equal(hosts.includes("accounts.zoho.in"), false);
  const loaded = await (await loadBill(build(bill))).json();
  assert.deepEqual(loaded.rows, [["34", "56", "2025-04-01", "25", "kWh", "Electricity"]]);
  assert.equal(loaded.omitted, 1);
});
