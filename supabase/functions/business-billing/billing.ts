// Pure server-side billing flow. Razorpay handles card/UPI details and renewals.
// No action accepts a price, provider URL, plan ID or payment assertion from a visitor.
type Json = Record<string, unknown>;
export type Row = {
  id: string;
  org_id: string;
  plan_id: string;
  subscription_id: string | null;
  cancel_requested_at: string | null;
  created_at: string;
};
export type Store = {
  open(org: string): Promise<Row | null>;
  reserve(org: string, plan: string): Promise<Row | null>;
  update(row: Row, patch: Json): Promise<boolean>;
};
export type Gateway = (path: string, payload?: Json) => Promise<Json>;
export const cycleLimit = 12;
const amount = 299900; // INR in paise
const tag = "zerograph-business-monthly-v1";
const planPattern = /^plan_[a-zA-Z0-9]{6,64}$/;
const subPattern = /^sub_[a-zA-Z0-9]{6,64}$/;
const closed = ["expired", "cancelled", "completed"];
export const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function object(o: unknown): Json {
  return o && typeof o === "object" && !Array.isArray(o) ? (o as Json) : {};
}
function validPlan(p: Json) {
  const item = object(p.item);
  return (
    p.entity === "plan" &&
    typeof p.id === "string" &&
    planPattern.test(p.id) &&
    p.period === "monthly" &&
    p.interval === 1 &&
    item.currency === "INR" &&
    item.amount === amount &&
    object(p.notes).product === tag
  );
}

async function findPlan(api: Gateway) {
  // Reuse only our own exact-price plan. A plan is a template and creating
  // it moves no money. Creation is lazy, only after an admin requests checkout.
  const plans = await api("/plans?count=100");
  if (!Array.isArray(plans.items)) throw Error("Missing plans");
  const existing = plans.items.map(object).find(validPlan);
  const result =
    existing ??
    (await api("/plans", {
      period: "monthly",
      interval: 1,
      item: {
        name: "ZeroGraph Business",
        amount,
        currency: "INR",
        description: "Monthly subscription for one organization",
      },
      notes: { product: tag },
    }));
  if (!validPlan(result)) throw Error("Invalid billing plan");
  return String(result.id);
}

export function allowedCheckout(value: unknown): value is string {
  // Razorpay-issued subscription short links only, never a customer return URL.
  return (
    typeof value === "string" &&
    /^https:\/\/rzp\.io\/(?:i|l|rzp|r|s)\/[A-Za-z0-9_-]+$/.test(value)
  );
}

function validateSubscription(sub: Json, row: Row) {
  if (
    sub.entity !== "subscription" ||
    typeof sub.id !== "string" ||
    !subPattern.test(sub.id) ||
    (row.subscription_id && sub.id !== row.subscription_id) ||
    sub.plan_id !== row.plan_id ||
    sub.quantity !== 1 ||
    sub.total_count !== cycleLimit ||
    object(sub.notes).billing_ref !== row.id ||
    sub.offer_id != null
  )
    throw Error("Unexpected subscription");
}

function describe(sub: Json, row: Row, now: number) {
  validateSubscription(sub, row);
  const state = String(sub.status);
  const until = typeof sub.current_end === "number" ? sub.current_end : 0;
  const paid =
    Number.isInteger(sub.paid_count) &&
    Number(sub.paid_count) > 0 &&
    until > now;
  const common = { reference: row.id, until: until || null };
  if (
    state === "created" &&
    !row.cancel_requested_at &&
    allowedCheckout(sub.short_url) &&
    Number(sub.expire_by) > now
  ) {
    return { state: "checkout", url: sub.short_url, reference: row.id };
  }
  if (paid && ["active", "completed", "cancelled"].includes(state)) {
    return {
      ...common,
      state:
        row.cancel_requested_at ||
        state !== "active" ||
        sub.remaining_count === 0
          ? "ending"
          : "active",
    };
  }
  if (closed.includes(state)) return { state: "ended" };
  if (["pending", "halted", "paused"].includes(state))
    return { ...common, state: "attention" };
  return { state: "processing" };
}

export async function businessBilling(
  store: Store,
  api: Gateway,
  org: string,
  action: "status" | "checkout" | "cancel",
  reference: unknown,
  now = Math.floor(Date.now() / 1000),
) {
  const stamp = new Date(now * 1000).toISOString();
  let row = await store.open(org);
  if (row && row.org_id !== org) throw Error("Organization mismatch");
  if (row && !row.subscription_id) {
    // Never send a link to the customer before persistence. A reservation
    // interrupted by a timeout can be retired after the request has exited.
    if (
      Date.parse(row.created_at) > (now - 180) * 1000 ||
      !(await store.update(row, { closed_at: stamp }))
    )
      return { state: "busy" };
    row = null;
  }
  if (row) {
    if (
      !planPattern.test(row.plan_id) ||
      !row.subscription_id ||
      !subPattern.test(row.subscription_id)
    )
      throw Error("Invalid record");
    const path = "/subscriptions/" + row.subscription_id;
    const [plan, sub] = await Promise.all([
      api("/plans/" + row.plan_id),
      api(path),
    ]);
    if (plan.id !== row.plan_id || !validPlan(plan))
      throw Error("Plan verification failed");
    const result = describe(sub, row, now);
    if (action === "cancel") {
      if (
        row.id !== reference ||
        result.state !== "active" ||
        row.cancel_requested_at
      )
        return result;
      const response = await api(path + "/cancel", {
        cancel_at_cycle_end: true,
      });
      validateSubscription(response, row);
      if (!(await store.update(row, { cancel_requested_at: stamp })))
        throw Error("Recheck subscription");
      return describe(response, { ...row, cancel_requested_at: stamp }, now);
    }
    if (result.state !== "ended") return result;
    if (!(await store.update(row, { closed_at: stamp })))
      return { state: "busy" };
    if (action === "status") return result;
  }
  if (action !== "checkout") return { state: "available" };
  const plan = await findPlan(api);
  const slot = await store.reserve(org, plan);
  if (!slot) return { state: "busy" };
  const sub = await api("/subscriptions", {
    plan_id: plan,
    quantity: 1,
    total_count: cycleLimit,
    customer_notify: true,
    expire_by: now + 86400,
    notes: { billing_ref: slot.id },
  });
  validateSubscription(sub, slot);
  if (!(await store.update(slot, { subscription_id: sub.id })))
    throw Error("Unable to save checkout");
  return describe(sub, slot, now);
}
