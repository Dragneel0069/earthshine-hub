import assert from 'node:assert/strict'
const origin = new URL(process.env.TEST_ORIGIN || 'http://localhost:3000')
const home = await fetch(origin)
assert.equal(home.status, 200)
assert.match(await home.text(), /Carbon accounting,.*made simple\./)
for (const path of ['/platform', '/index.html']) {
  const redirect = await fetch(new URL(path + '?source=legacy', origin), {redirect: 'manual'})
  assert.equal(redirect.status, 308)
  assert.equal(new URL(redirect.headers.get('location'), origin).href, new URL('/?source=legacy', origin).href)
}
const worker = await fetch(new URL('/sw.js', origin))
assert.match(worker.headers.get('content-type'), /javascript/)
assert.match(worker.headers.get('cache-control'), /no-store/)
assert.match(await worker.text(), /registration\.unregister/)
console.log('Homepage, legacy redirects and offline upgrade script verified on', origin.host)
