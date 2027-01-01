function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function estimate(request: Request, kwh: number | null) {
  const token = request.headers.get('authorization') || ''
  if (!/^Bearer [^. ]+\.[^. ]+\.[^. ]+$/.test(token)) return reply({ error: 'sign_in' }, 401)
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !key)
    return reply({ error: 'temporarily_unavailable' }, 503)
  try {
    const result = await fetch(url + '/rest/v1/rpc/zg_free_estimate', {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: token },
      body: JSON.stringify({ p_kwh: kwh }),
    })
    if (result.status === 401 || result.status === 403) return reply({ error: 'verify_sign_in' }, 403)
    if (!result.ok) return reply({ error: 'temporarily_unavailable' }, 503)
    return reply(await result.json())
  } catch {
    return reply({ error: 'temporarily_unavailable' }, 503)
  }
}

export function GET(request: Request) {
  return estimate(request, null)
}

export async function POST(request: Request) {
  if (!/^Bearer [^. ]+\.[^. ]+\.[^. ]+$/.test(request.headers.get('authorization') || ''))
    return reply({ error: 'sign_in' }, 401)
  const input = await request.json().catch(() => null)
  const amount = input?.amount
  if (input?.key !== 'grid' || typeof amount !== 'number' ||
    !Number.isFinite(amount) || amount < 0.001 || amount > 1e12)
    return reply({ error: 'Enter grid electricity consumption from 0.001 to 1 trillion kWh.' }, 400)
  return estimate(request, amount)
}
