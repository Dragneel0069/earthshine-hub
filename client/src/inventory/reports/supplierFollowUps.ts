import type { Exchange } from "./api.ts";

const day = 86_400_000;
const followUpDelay = 7 * day;
const expiryWindow = 3 * day;

type SupplierRequest = Pick<
  Exchange, "id" | "kind" | "expires" | "created" | "revoked" | "responded" | "submitted" | "response" | "decision"
>;

export function pendingSuppliers<T extends SupplierRequest>(requests: T[], now: number) {
  return requests
    .filter((request) => request.kind === "supplier" && !request.revoked &&
      !request.decision && !request.responded && !request.submitted && !request.response &&
      Date.parse(request.expires) > now)
    .sort((a, b) => Date.parse(a.expires) - Date.parse(b.expires));
}

export function followUpStatus(request: SupplierRequest, now: number) {
  if (Date.parse(request.expires) <= now) return "Access ended";
  if (Date.parse(request.expires) - now <= expiryWindow) return "Expires within 3 days";
  if (request.created && now - Date.parse(request.created) >= followUpDelay) return "Follow-up due";
  return "Awaiting response";
}

export function needsFollowUp(request: SupplierRequest, now: number) {
  const status = followUpStatus(request, now);
  return status === "Follow-up due" || status === "Expires within 3 days";
}

function calendarStamp(time: number) {
  return new Date(time).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function supplierCalendar(requests: SupplierRequest[], now: number) {
  const events = pendingSuppliers(requests, now).flatMap((request) => {
    if (!/^[a-f\d-]{36}$/i.test(request.id)) return [];
    const deadline = Date.parse(request.expires);
    const expiryReminder = deadline - expiryWindow;
    const created = Date.parse(request.created ?? "");
    // Existing calendars remain stable when exported again. Past reminders belong in the in-app queue.
    const milestones = [
      { key: "follow-up", time: created + followUpDelay, summary: "Review a pending ZeroGraph supplier request" },
      { key: "expiry", time: expiryReminder, summary: "Review supplier request before ZeroGraph access ends" },
    ];
    return milestones
      .filter(({ key, time }) => time > now && time < deadline && (key !== "follow-up" || time < expiryReminder))
      .flatMap(({ key, time, summary }) => [
        "BEGIN:VEVENT",
        "UID:supplier-" + key + "-" + request.id + "@zerograph.in",
        "DTSTAMP:" + calendarStamp(now),
        "DTSTART:" + calendarStamp(time),
        "SUMMARY:" + summary,
        "URL:https://zerograph.in/reports",
        "BEGIN:VALARM",
        "TRIGGER:PT0S",
        "ACTION:DISPLAY",
        "DESCRIPTION:Open Reports and check pending supplier requests",
        "END:VALARM",
        "END:VEVENT",
      ]);
  });
  return events.length ? [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ZeroGraph//Supplier follow-ups//EN",
    ...events, "END:VCALENDAR", "",
  ].join("\r\n") : "";
}

export function supplierReminderDraft(
  request: Pick<Exchange, "recipient" | "topic" | "expires">,
  year: number,
) {
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/i.test(request.recipient))
    return null;
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "long", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata", timeZoneName: "short",
  }).format(new Date(request.expires));
  const body = [
    "Hello,",
    "",
    "Could you respond to our supplier data request for FY " + year + "–" + (year + 1) + "?",
    "Requested activity: " + request.topic.replace(/[\r\n]+/g, " "),
    "Access ends " + date + ".",
    "",
    "Open https://zerograph.in/exchange and sign in with the email address that received this message.",
    "",
    "Thank you",
  ].join("\r\n");
  return "mailto:" + encodeURIComponent(request.recipient).replace(/%40/g, "@") +
    "?subject=" + encodeURIComponent("Reminder for your ZeroGraph supplier request") +
    "&body=" + encodeURIComponent(body);
}
