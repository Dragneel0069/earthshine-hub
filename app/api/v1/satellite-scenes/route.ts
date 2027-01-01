import { privateReply, readBody, sessionToken, workspaceAccess, workspaceSupabase } from "../../workspaceAccess.ts"

const provider = "https://earth-search.aws.element84.com/v1"
const collection = "sentinel-2-l2a"
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

function day(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = Date.parse(value + "T00:00:00Z")
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? date : null
}

export async function POST(request: Request) {
  const token = sessionToken(request)
  if (!token) return privateReply({ error: "sign_in" }, 401)
  if (Number(request.headers.get("content-length")) > 4096) return privateReply({ error: "request_too_large" }, 413)
  let raw: unknown
  try { raw = await readBody(request, 4096) }
  catch (error) { return privateReply({ error: error instanceof RangeError ? "request_too_large" : "invalid_json" }, error instanceof RangeError ? 413 : 400) }
  const input: Record<string, unknown> = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const start = day(input.start)
  const end = day(input.end)
  const { organizationId, latitude, longitude } = input ?? {}
  if (typeof organizationId !== "string" || !uuid.test(organizationId) ||
      typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -89 || latitude > 89 ||
      typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -179.99 || longitude > 179.99 ||
      start === null || end === null || start > end || end > Date.now() || end - start > 31 * 86400000) {
    return privateReply({ error: "Use valid site coordinates and a date range of up to 32 dates." }, 400)
  }
  const send = workspaceSupabase(token)
  if (!send) return privateReply({ error: "temporarily_unavailable" }, 503)
  try {
    const access = await workspaceAccess(send, organizationId, ["can_generate_reports"])
    if ("response" in access) return access.response
    const query = new URLSearchParams({
      collections: collection,
      bbox: [longitude - 0.01, latitude - 0.01, longitude + 0.01, latitude + 0.01].map((n) => n.toFixed(5)).join(","),
      datetime: new Date(start).toISOString() + "/" + new Date(end + 86400000 - 1).toISOString(),
      limit: "15",
    })
    const response = await fetch(provider + "/search?" + query, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) return privateReply({ error: "The satellite catalogue is temporarily unavailable." }, 503)
    const result = await response.json()
    if (!Array.isArray(result?.features)) return privateReply({ error: "The satellite catalogue returned an unexpected response." }, 503)
    const features: unknown[] = result.features
    return privateReply({ scenes: features.slice(0, 15).flatMap((feature) => {
      const scene = feature as { id?: unknown; properties?: Record<string, unknown> } | null
      if (typeof scene?.id !== "string" || !/^[a-z0-9_-]{1,120}$/i.test(scene.id)) return []
      const date = scene.properties?.datetime
      const cloud = scene.properties?.["eo:cloud_cover"]
      return [{
        id: scene.id,
        date: typeof date === "string" && Number.isFinite(Date.parse(date)) ? date : null,
        cloud: typeof cloud === "number" && cloud >= 0 && cloud <= 100 ? cloud : null,
        url: provider + "/collections/" + collection + "/items/" + encodeURIComponent(scene.id),
      }]
    }) })
  } catch {
    return privateReply({ error: "The satellite catalogue is temporarily unavailable." }, 503)
  }
}
