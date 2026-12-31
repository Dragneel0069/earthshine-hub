// The hold must work without loading credentials, the payment SDK or any database client.
export async function pausedBilling(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const reply = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (request.method !== "POST") return reply(405, "method");
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400, "request");
  if (body.action === "availability") {
    return Response.json({ version: 2, ready: false, paused: true }, { headers });
  }
  if (!/^Bearer [^. ]+\.[^. ]+\.[^. ]+$/.test(request.headers.get("authorization") ?? "")) {
    return reply(401, "sign_in");
  }
  return reply(503, "billing_paused");
}
