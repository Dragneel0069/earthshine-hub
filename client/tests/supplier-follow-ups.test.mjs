import assert from "node:assert/strict";
import test from "node:test";
import {
  followUpStatus, pendingSuppliers, supplierCalendar, supplierReminderDraft,
} from "../src/inventory/reports/supplierFollowUps.ts";

const request = {
  id: "00000000-0000-4000-8000-000000000001",
  kind: "supplier",
  recipient: "accounts+ghg@example.test",
  topic: "July electricity",
  created: "2026-07-01T03:30:00Z",
  expires: "2026-07-31T03:30:00Z",
};

test("Supplier follow-ups start at seven days and prioritize imminent expiry", () => {
  assert.equal(followUpStatus(request, Date.parse("2026-07-08T03:29:59Z")), "Awaiting response");
  assert.equal(followUpStatus(request, Date.parse("2026-07-08T03:30:00Z")), "Follow-up due");
  assert.equal(followUpStatus(request, Date.parse("2026-07-28T03:30:00Z")), "Expires within 3 days");
  assert.equal(followUpStatus(request, Date.parse(request.expires)), "Access ended");
});

test("Answered, closed and auditor requests never enter the supplier queue", () => {
  const variants = [
    { responded: "2026-07-04" }, { submitted: "2026-07-04" }, { response: {} },
    { revoked: "2026-07-04" }, { decision: "accept" }, { kind: "audit" },
    { expires: "2026-07-04" }, { expires: "not-a-date" },
  ];
  const earlier = { ...request, expires: "2026-07-29T03:30:00Z" };
  const requests = variants.map((patch) => ({ ...request, ...patch }));
  assert.deepEqual(pendingSuppliers([request, ...requests, earlier], Date.parse("2026-07-08")), [earlier, request]);
});

test("Calendar exports use stable upcoming events and keep supplier details private", () => {
  const before = supplierCalendar([request], Date.parse("2026-07-04"));
  assert.match(before, /DTSTART:20260708T033000Z/);
  assert.match(before, /DTSTART:20260728T033000Z/);
  assert.match(before, /BEGIN:VALARM/);
  assert.ok(!before.includes(request.topic) && !before.includes(request.recipient));
  const later = supplierCalendar([request], Date.parse("2026-07-29"));
  assert.equal(later, "");
  assert.equal(supplierCalendar([{ ...request, responded: "2026-07-02" }], Date.parse("2026-07-04")), "");
});

test("Reminder drafts encode the recipient and body without permitting extra recipients", () => {
  const draft = new URL(supplierReminderDraft({ ...request, topic: "Utilities\r\n&bcc=other@example.test" }, 2026));
  assert.equal(draft.pathname, "accounts%2Bghg@example.test");
  assert.equal(draft.searchParams.get("bcc"), null);
  assert.match(draft.searchParams.get("body"), /31 July 2026/);
  assert.match(draft.searchParams.get("body"), /https:\/\/zerograph\.in\/exchange/);
  assert.equal(supplierReminderDraft({ ...request, recipient: "one@example.test,two@example.test" }, 2026), null);
});
