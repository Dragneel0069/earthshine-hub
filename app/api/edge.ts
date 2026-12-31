import { pausedBilling } from '../../client/supabase/functions/business-billing/paused.ts'

// Keep privileged database and payment credentials inside Supabase.
export async function edge(req: Request, name: 'business-billing' | 'issue-inventory') {
  const reply = (status: number, error: string) =>
    Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
  const origin = req.headers.get('origin')
  const sites = [process.env.APP_ORIGIN, 'https://zerograph.in', 'https://www.zerograph.in']
  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL])
    if (host) sites.push('https://' + host)
  if (process.env.NODE_ENV === 'development') sites.push(new URL(req.url).origin)
  if (origin && !sites.includes(origin)) return reply(403, 'origin')
  if (name === 'business-billing') return pausedBilling(req)
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, 'request')
  const token = req.headers.get('authorization') || ''
  if (!/^Bearer [^. ]+\.[^. ]+\.[^. ]+$/.test(token)) return reply(401, 'sign_in')
  const url = process.env.VITE_SUPABASE_URL
  const apikey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !apikey)
    return reply(503, 'temporarily_unavailable')
  const headers = new Headers({ apikey, 'Content-Type': 'application/json' })
  headers.set('Authorization', token)
  try {
    const result = await fetch(url + '/functions/v1/' + name, {
      method: 'POST', headers, body: JSON.stringify(body), redirect: 'error',
      cache: 'no-store', signal: AbortSignal.timeout(45000)
    })
    if (result.status >= 500 || !result.headers.get('content-type')?.includes('application/json'))
      return reply(503, 'temporarily_unavailable')
    return Response.json(await result.json(), {
      status: result.status, headers: { 'Cache-Control': 'private, no-store' }
    })
  } catch {
    return reply(503, 'temporarily_unavailable')
  }
}
