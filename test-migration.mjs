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
const methodology = await fetch(new URL('/methodology', origin), {redirect:'manual'})
assert.equal(methodology.status, 308)
assert.equal(new URL(methodology.headers.get('location'), origin).pathname, '/assurance')
const worker = await fetch(new URL('/sw.js', origin))
assert.match(worker.headers.get('content-type'), /javascript/)
assert.match(worker.headers.get('cache-control'), /no-store/)
assert.match(await worker.text(), /registration\.unregister/)
console.log('Homepage, legacy redirects and offline upgrade script verified on', origin.host)

for (const path of ['/', '/pricing', '/free-estimate', '/assurance', '/demo/reports', '/calculator', '/verify/example', '/blog/understanding-scope-emissions']) {
  const page = await fetch(new URL(path, origin))
  assert.equal(page.status, 200, path)
  assert.match(page.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
  assert.equal(page.headers.get('x-frame-options'), 'DENY')
  if (path !== '/') assert.match(await page.text(), /id="root"/, path)
}
for (const path of ['/marketplace', '/missing-page-check', '/blog/missing-article', '/demo/missing-view']) {
  assert.equal((await fetch(new URL(path, origin))).status, 404, path)
}
const hero = await fetch(new URL('/hills.webp', origin))
assert.equal(hero.headers.get('content-type'), 'image/webp')
assert.ok((await hero.arrayBuffer()).byteLength < 350000)
console.log('Application routes, 404s, browser protections and hero image verified')
