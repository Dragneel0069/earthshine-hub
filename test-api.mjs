import assert from 'node:assert/strict'

const origin = process.env.TEST_ORIGIN || 'http://localhost:3000'
async function post(path, body, expectedStatus = 200) {
  const responses = []
  for (const prefix of ['/api', '/api/v1']) {
    const url = origin + prefix + '/' + path
    const response = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    })
    assert.equal(response.status, expectedStatus, url)
    assert.equal(response.headers.get('api-version'), '1', url)
    responses.push(await response.json())
  }
  assert.deepEqual(responses[0], responses[1], path)
  return responses[1]
}

assert.deepEqual(await post('estimate', {key:'grid', amount:1000}, 401), {error:'sign_in'})
for (const prefix of ['/api', '/api/v1']) {
  const result = await fetch(origin + prefix + '/estimate')
  assert.equal(result.status, 401)
  assert.match(result.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await result.json(), {error:'sign_in'})
  const invalid = await fetch(origin + prefix + '/estimate', {
    method: 'POST',
    headers: {Authorization: 'Bearer fixture.token.value', 'Content-Type': 'application/json'},
    body: JSON.stringify({key:'grid', amount:-1}),
  })
  assert.equal(invalid.status, 400)
}
assert.deepEqual(await post('business-billing', {action:'availability'}), {version:2,ready:false,paused:true})
await post('issue-inventory', {}, 401)
await post('business-billing', {action:'status', org:'ec8b3b81-e036-4a6c-ae38-291e9a28d6f1'}, 401)
assert.equal((await fetch(origin + '/api/v2/estimate', {method:'POST'})).status, 404)
for (const path of ['activity-import', 'meter-readings', 'satellite-scenes', 'zoho-bill']) {
  const feed = await fetch(origin + '/api/v1/' + path, {method:'POST'})
  assert.equal(feed.status, 401)
  assert.equal(feed.headers.get('api-version'), '1')
  assert.match(feed.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await feed.json(), {error:'sign_in'})
}
console.log('Legacy and v1 responses match. Unknown major version rejected.')
