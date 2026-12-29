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
if (process.argv.includes('--server')) {
  assert.equal(env.SUPABASE_URL,target,'Server and browser must use the same project')
  for (const key of ['SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','APP_ORIGIN'])
    assert.ok(env[key], 'Missing '+key)
  assert.equal(new URL(env.APP_ORIGIN).origin,env.APP_ORIGIN)
  assert.ok(env.APP_ORIGIN.startsWith('https://'))
  assert.notEqual(env.SUPABASE_ANON_KEY,env.SUPABASE_SERVICE_ROLE_KEY)
  console.log('Server settings present. Verify authenticated workflows before release.')
}
