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

assert.equal((await post('estimate', {key:'grid', amount:1000})).kg, 675)
assert.equal((await post('estimate', {key:'diesel', amount:100})).kg, 266.155)
assert.equal((await post('estimate', {key:'flight', amount:500})).scope, 3)
await post('estimate', {key:'grid', amount:-1}, 400)
assert.deepEqual(await post('business-billing', {action:'availability'}), {version:2,ready:false,paused:true})
await post('issue-inventory', {}, 401)
await post('business-billing', {action:'status', org:'ec8b3b81-e036-4a6c-ae38-291e9a28d6f1'}, 401)
assert.equal((await fetch(origin + '/api/v2/estimate', {method:'POST'})).status, 404)
console.log('Legacy and v1 responses match. Unknown major version rejected.')
