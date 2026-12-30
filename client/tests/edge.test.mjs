import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edge } from '../../app/api/edge.ts'

test('Preview checks origin and forwards only a user token to the selected function',async t=>{
  process.env.VITE_SUPABASE_URL='https://fixture.supabase.co'
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY='public-fixture'
  process.env.VERCEL_URL='fixture.vercel.app'
  const send=(name,authorization='',origin='https://fixture.vercel.app',action='status')=>
    edge(new Request('https://fixture.vercel.app/api/'+name,{
      method:'POST',headers:{origin,authorization,cookie:'private'},body:JSON.stringify({action})
    }),name)
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true}))
  const billing='business-billing'
  assert.equal((await send(billing)).status,401)
  assert.equal((await send(billing,'Bearer a.b.c','https://unrelated.vercel.app')).status,403)
  assert.equal((await send('issue-inventory','',undefined,'availability')).status,401)
  assert.equal(mock.mock.callCount(),0)
  for(const name of [billing,'issue-inventory']){
    assert.equal((await send(name,'Bearer a.b.c')).status,200)
    const [url,options]=mock.mock.calls.at(-1).arguments
    assert.equal(url,'https://fixture.supabase.co/functions/v1/'+name)
    assert.equal(options.headers.get('authorization'),'Bearer a.b.c')
    assert.equal(options.headers.has('cookie'),false)
    assert.equal(options.redirect,'error')
  }
  await send(billing,'Bearer a.b.c',undefined,'availability')
  assert.equal(mock.mock.calls.at(-1).arguments[1].headers.has('authorization'),false)
})
