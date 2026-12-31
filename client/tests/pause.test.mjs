import test from "node:test";
import assert from "node:assert/strict";
import { edge } from "../../app/api/edge.ts";
import { pausedBilling } from "../supabase/functions/business-billing/paused.ts";

test("Billing hold blocks every outgoing request even when the client requests checkout", async t => {
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("unexpected network call"); });
  for (const handle of [pausedBilling, request => edge(request, "business-billing")]) {
    const call = action => handle(new Request("https://zerograph.in/api/v1/business-billing", {
      method: "POST", headers: {authorization: "Bearer a.b.c"}, body: JSON.stringify({action})
    }));
    const availability = await call("availability");
    assert.deepEqual(await availability.json(), {version: 2, ready: false, paused: true});
    for (const action of ["status", "checkout", "cancel"]) {
      const response = await call(action);
      assert.equal(response.status, 503);
      assert.equal((await response.json()).error, "billing_paused");
    }
  }
  assert.equal(network.mock.callCount(), 0);
});
