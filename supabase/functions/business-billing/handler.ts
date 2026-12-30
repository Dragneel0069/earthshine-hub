import {
  businessBilling,
  uuid,
  type Store,
  type Gateway,
  type Row,
} from "./billing.ts";

type Env = (key: string) => string | undefined;
type Requester = typeof fetch;

function database(url: string, serviceKey: string, request: Requester): Store {
  const table = url + "/rest/v1/business_subscriptions";
  const headers = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  async function rows(query: string, method: string, body?: object) {
    const response = await request(table + query, {
      headers,
      method,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(7000),
    });
    if (response.status === 409 && method === "POST") return [];
    if (!response.ok) throw Error("Storage unavailable");
    const data = await response.json();
    if (!Array.isArray(data) || data.length > 1)
      throw Error("Invalid storage response");
    return data as Row[];
  }
  return {
    async open(org) {
      return (
        (await rows("?org_id=eq." + org + "&closed_at=is.null", "GET"))[0] ??
        null
      );
    },
    async receipt(reference_id, payment) {
      const response = await request(url + "/rest/v1/rpc/zg_receipt", {
        method: "POST",
        headers,
        body: JSON.stringify({ reference_id, payment }),
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) throw Error("Receipt save failed");
    },
    async reserve(org, plan, cadence) {
      return (
        (await rows("", "POST", { org_id: org, plan_id: plan, cadence }))[0] ??
        null
      );
    },
    async update(row, patch) {
      const predicate =
        "?id=eq." +
        encodeURIComponent(row.id) +
        "&org_id=eq." +
        encodeURIComponent(row.org_id) +
        "&closed_at=is.null&subscription_id=" +
        (row.subscription_id
          ? "eq." + encodeURIComponent(row.subscription_id)
          : "is.null");
      const result = await rows(predicate, "PATCH", patch);
      return result.length === 1;
    },
  };
}

function gateway(env: Env, request: Requester): Gateway | null {
  const id = env("RAZORPAY_KEY_ID")?.trim();
  const secret = env("RAZORPAY_KEY_SECRET")?.trim();
  // A test mandate must never grant production access.
  if (!id || !/^rzp_live_[a-zA-Z0-9]+$/.test(id) || !secret || !/^[!-~]+$/.test(secret))
    return null;
  const authorization = "Basic " + btoa(id + ":" + secret);
  return async (path, body) => {
    const response = await request(
      "https://api.razorpay.com/v1" + path,
      {
        method: body ? "POST" : "GET",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": "application/json",
          Authorization: authorization,
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    if (!response.ok) throw Error("Provider unavailable");
    return response.json();
  };
}

const defaultOrigins = [
  "https://zerograph.in",
  "https://www.zerograph.in",
];

function allowedOrigins(env: Env): Set<string> {
  const set = new Set(defaultOrigins);
  const extra = env("ALLOWED_ORIGINS");
  if (extra) {
    for (const raw of extra.split(",")) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (
          parsed.protocol === "https:" ||
          (parsed.protocol === "http:" &&
            (parsed.hostname === "localhost" ||
              parsed.hostname === "127.0.0.1"))
        ) {
          set.add(parsed.origin);
        }
      } catch {
        // Ignore malformed entries in ALLOWED_ORIGINS.
      }
    }
  }
  return set;
}

export function createBillingHandler(env: Env, request: Requester = fetch) {
  const api = gateway(env, request);
  // Share a read-only check within one warm function instance. Only cache the
  // result, never the merchant's list of plans. Also bound retries on outage.
  let probe: Promise<void> | undefined;
  let expires = 0;
  async function ready() {
    if (!api || !env("SUPABASE_URL") || !env("SUPABASE_ANON_KEY") ||
        !env("SUPABASE_SERVICE_ROLE_KEY")) return false;
    if (!probe || Date.now() >= expires) {
      expires = Date.now() + 30_000;
      probe = api("/plans?count=1").then((plans) => {
        if (!Array.isArray(plans.items)) throw Error("Invalid plan response");
      });
    }
    await probe;
    return true;
  }
  return (req: Request) => handler(req, env, request, api, ready);
}

async function handler(
  req: Request, env: Env, request: Requester,
  api: Gateway | null, ready: () => Promise<boolean>,
) {
  const origins = allowedOrigins(env);
  const origin = req.headers.get("origin");
  const headers = {
    "Access-Control-Allow-Origin":
      origin && origins.has(origin) ? origin : "https://zerograph.in",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store, private",
    Vary: "Origin",
  };
  function send(value: object, status = 200) {
    return Response.json(value, { status, headers });
  }
  if (origin && !origins.has(origin)) return send({ error: "origin" }, 403);
  if (req.method === "OPTIONS")
    return new Response(null, { headers, status: 204 });
  if (req.method !== "POST") return send({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body))
      return send({ error: "request" }, 400);
    const { action, org, reference, cadence } = body;
    if (action === "availability")
      return send({ ready: await ready(), version: 2 });
    if (
      !["checkout", "status", "cancel"].includes(action) ||
      (cadence !== undefined &&
        (action !== "checkout" || !["monthly", "yearly"].includes(cadence))) ||
      typeof org !== "string" ||
      !uuid.test(org) ||
      Object.keys(body).some(
        (k) => !["org", "action", "reference", "cadence"].includes(k),
      ) ||
      (action === "cancel" &&
        (typeof reference !== "string" || !uuid.test(reference)))
    )
      return send({ error: "request" }, 400);
    const authorization = req.headers.get("authorization");
    if (!authorization?.startsWith("Bearer "))
      return send({ error: "sign_in" }, 401);
    const url = env("SUPABASE_URL"),
      anon = env("SUPABASE_ANON_KEY"),
      service = env("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) throw Error("Backend unavailable");
    const userHeaders = {
      authorization,
      apikey: anon,
      "Content-Type": "application/json",
    };
    const auth = await request(url + "/auth/v1/user", {
      headers: userHeaders,
      signal: AbortSignal.timeout(6000),
    });
    if (!auth.ok) return send({ error: "sign_in" }, 401);
    const { id } = await auth.json();
    if (typeof id !== "string" || !uuid.test(id))
      return send({ error: "sign_in" }, 401);
    // Call with the *user* token so session, AMR, active membership and the
    // admin role are rechecked for the selected organization on every request.
    const roles = await request(url + "/rest/v1/rpc/has_org_role", {
      method: "POST",
      headers: userHeaders,
      body: JSON.stringify({ _user_id: id, _org_id: org, _role: "admin" }),
      signal: AbortSignal.timeout(6000),
    });
    if (!roles.ok || (await roles.json()) !== true)
      return send({ error: "admin_required" }, 403);
    if (!api) return send({ state: "unavailable" });
    const result = await businessBilling(
      database(url, service, request),
      api,
      org,
      action,
      reference,
      undefined,
      cadence,
    );
    return send(result);
  } catch {
    // Never expose provider responses, checkout links or server credentials in logs.
    return send({ error: "temporarily_unavailable" }, 503);
  }
}
