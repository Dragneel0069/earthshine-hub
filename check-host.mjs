import assert from 'node:assert/strict'
const env = process.env
const target = env.VITE_SUPABASE_URL
assert.match(target || '', /^https:\/\/[a-z0-9]+\.supabase\.co$/, 'Set a direct Supabase project URL')
assert.ok(env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'), 'Set a public sb_publishable_ key')
const response = await fetch(target + '/auth/v1/settings', {
  headers: {apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY}, redirect:'error', signal:AbortSignal.timeout(12000)
})
assert.ok(response.ok, 'Auth settings unavailable')
const {external} = await response.json()
assert.ok(external.email && external.google, 'Email and Google providers must be enabled')
console.log('Supabase public client and sign-in providers verified')
