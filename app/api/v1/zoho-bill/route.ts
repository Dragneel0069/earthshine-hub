import { privateReply, readBody, sessionToken, workspaceAccess, workspaceSupabase } from "../../workspaceAccess.ts"

export async function POST(request: Request) {
  const token = sessionToken(request)
  if (!token) return privateReply({ error: "sign_in" }, 401)
  if (Number(request.headers.get("content-length")) > 4096) return privateReply({ error: "request_too_large" }, 413)
  let raw: unknown
  try { raw = await readBody(request, 4096) }
  catch (error) { return privateReply({ error: error instanceof RangeError ? "request_too_large" : "invalid_json" }, error instanceof RangeError ? 413 : 400) }
  const input: Record<string, unknown> = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const { organizationId, billId } = input ?? {}
  if (typeof organizationId !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(organizationId) ||
      typeof billId !== "string" || !/^\d{1,30}$/.test(billId)) {
    return privateReply({ error: "Enter a valid Zoho Books bill ID." }, 400)
  }
  const send = workspaceSupabase(token)
  if (!send) return privateReply({ error: "temporarily_unavailable" }, 503)
  try {
    const access = await workspaceAccess(send, organizationId, ["can_view_emissions", "can_edit_emissions"])
    if ("response" in access) return access.response
    const {
      ZOHO_BOOKS_WORKSPACE_ID: installation, ZOHO_BOOKS_ORGANIZATION_ID: zohoOrg,
      ZOHO_BOOKS_CLIENT_ID: clientId, ZOHO_BOOKS_CLIENT_SECRET: clientSecret, ZOHO_BOOKS_REFRESH_TOKEN: refreshToken,
    } = process.env
    if (installation?.toLowerCase() !== organizationId.toLowerCase() || !zohoOrg ||
        !/^\d{1,30}$/.test(zohoOrg) || !clientId || !clientSecret || !refreshToken) {
      return privateReply({ error: "Zoho Books is not configured for this workspace." }, 503)
    }

    const signal = AbortSignal.timeout(12000)
    const auth = await fetch("https://accounts.zoho.in/oauth/v2/token", {
      method: "POST", redirect: "error", cache: "no-store", signal,
      body: new URLSearchParams({
        grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret,
      }),
    })
    const refresh = auth.ok ? await auth.json() : null
    if (typeof refresh?.access_token !== "string")
      return privateReply({ error: "Zoho Books could not authorize this connection." }, 503)

    const response = await fetch("https://www.zohoapis.in/books/v3/bills/" + billId + "?organization_id=" + zohoOrg, {
      redirect: "error", cache: "no-store", signal,
      headers: { Authorization: "Zoho-oauthtoken " + refresh.access_token },
    })
    if (response.status === 404) return privateReply({ error: "Bill unavailable in the connected Zoho organization." }, 404)
    const { code, bill } = response.ok ? await response.json() : {}
    if (code !== 0 || String(bill?.bill_id) !== billId || !Array.isArray(bill?.line_items) ||
        typeof bill?.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(bill.date)) {
      return privateReply({ error: "Zoho Books returned an unreadable bill." }, 503)
    }
    if (bill.line_items.length > 500) return privateReply({ error: "Choose a bill with up to 500 lines." }, 422)
    const items: unknown[] = bill.line_items
    const rows = items.flatMap((item) => {
      const line = item as { line_item_id?: unknown; quantity?: unknown; unit?: unknown; name?: unknown } | null
      const lineId = String(line?.line_item_id ?? "")
      const qty = line?.quantity
      if (!/^\d{1,30}$/.test(lineId) || typeof qty !== "number" || !Number.isFinite(qty) || qty <= 0) return []
      return [[billId, lineId, bill.date, String(qty), typeof line?.unit === "string" ? line.unit.slice(0, 40) : "",
        typeof line?.name === "string" ? line.name.slice(0, 130) : ""]]
    })
    if (!rows.length) return privateReply({ error: "No positive physical quantities were available on this bill." }, 422)
    return privateReply({
      header: ["bill id", "line id", "bill date", "quantity", "unit", "item"],
      rows,
      omitted: bill.line_items.length - rows.length,
    })
  } catch {
    return privateReply({ error: "Zoho Books is temporarily unavailable." }, 503)
  }
}
