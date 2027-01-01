type Permission = "can_view_emissions" | "can_edit_emissions" | "can_generate_reports"

export const privateReply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
})

export const sessionToken = (request: Request) => {
  const token = request.headers.get("authorization") || ""
  return /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(token) ? token : null
}

export function workspaceSupabase(token: string) {
  const url = process.env.VITE_SUPABASE_URL
  const apikey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !apikey) return null
  const signal = AbortSignal.timeout(12000)
  return (path: string, body?: unknown) => fetch(url + path, {
    method: body === undefined ? "GET" : "POST",
    redirect: "error",
    cache: "no-store",
    signal,
    headers: { apikey, Authorization: token, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

export async function workspaceAccess(
  send: NonNullable<ReturnType<typeof workspaceSupabase>>,
  organizationId: string,
  permissions: Permission[],
): Promise<{ userId: string } | { response: Response }> {
  const who = await send("/auth/v1/user")
  if (who.status === 401 || who.status === 403) return { response: privateReply({ error: "sign_in" }, 401) }
  if (!who.ok) return { response: privateReply({ error: "temporarily_unavailable" }, 503) }
  const user = await who.json()
  if (typeof user?.id !== "string") return { response: privateReply({ error: "temporarily_unavailable" }, 503) }
  const checks = await Promise.all(permissions.map((permission) => send("/rest/v1/rpc/has_permission", {
    _user_id: user.id, _org_id: organizationId, _permission: permission,
  })))
  if (checks.some(({ status }) => status === 401 || status === 403))
    return { response: privateReply({ error: "workspace_access_required" }, 403) }
  if (checks.some(({ ok }) => !ok)) return { response: privateReply({ error: "temporarily_unavailable" }, 503) }
  if (!(await Promise.all(checks.map((check) => check.json()))).every((granted) => granted === true))
    return { response: privateReply({ error: "workspace_access_required" }, 403) }
  return { userId: user.id }
}

export async function readBody(request: Request, maxBytes: number) {
  const reader = request.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder()
  let body = ''
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return JSON.parse(body + decoder.decode()) as unknown
    bytes += value.byteLength
    if (bytes > maxBytes) {
      await reader.cancel()
      throw new RangeError('Request exceeds the size limit.')
    }
    body += decoder.decode(value, { stream: true })
  }
}
