import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'

const config = JSON.parse(readFileSync(new URL('production.json', import.meta.url)))
const base = 'https://' + config.domain
const post = body => ({method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)})
async function request(url, options = {}, status = 200) {
  const response = await fetch(url, {...options, redirect:'manual', signal:AbortSignal.timeout(15000)})
  assert.equal(response.status, status, 'HTTP ' + response.status)
  return response
}

const checks = {
  homepage: async () => {
    const home = await request(base)
    assert.match(await home.text(), /Carbon accounting,.*made simple\./)
    assert.match(home.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
  },
  redirect: async () => {
    const result = await request('https://www.' + config.domain, {}, config.wwwRedirect.status)
    assert.equal(result.headers.get('location'), config.wwwRedirect.location)
  },
  dns: async () => {
    for (const [name, record] of Object.entries(config.dns)) {
      const response = await request('https://dns.google/resolve?name=' + name + '&type=' + record.type)
      const answers = (await response.json()).Answer || []
      assert.deepEqual(answers.map(answer => answer.data), [record.address], name)
    }
  },
  estimates: async () => {
    for (const path of ['/api/estimate','/api/v1/estimate']) {
      const result = await request(base + path, post({key:'grid',amount:1000}), 401)
      assert.equal(result.headers.get('api-version'), '1')
      assert.equal((await result.json()).error, 'sign_in')
    }
  },
  billing: async () => {
    const result = await request(base + '/api/v1/business-billing', post({action:'availability'}))
    const data = await result.json()
    assert.equal(data.version, 2)
    assert.ok(['paused', 'enabled'].includes(config.checkoutMode))
    assert.equal(data.ready, config.checkoutMode === 'enabled', 'Unexpected checkout readiness')
    assert.equal(data.paused ?? false, config.checkoutMode === 'paused', 'Unexpected billing hold')
    console.log('Checkout ready:', data.ready)
  },
  reportAccess: () => request(base + '/api/v1/issue-inventory', post({}), 401)
}

await Promise.all(Object.entries(checks).map(async ([name, check]) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await check()
      console.log('OK', name)
      return
    } catch (error) {
      if (attempt === 0) await delay(config.monitor.retrySeconds * 1000)
      else {
        console.error('FAILED', name, error.message)
        process.exitCode = 1
      }
    }
  }
}))
