import assert from 'node:assert/strict'
const base = process.env.TEST_ORIGIN || 'http://localhost:3000'
async function post(path,body,status=200){
 const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.equal(r.status,status)
 return r.json()
}
assert.equal((await post('estimate',{key:'grid',amount:1000})).kg,675)
assert.equal((await post('estimate',{key:'diesel',amount:100})).kg,266.155)
assert.equal((await post('estimate',{key:'flight',amount:500})).scope,3)
await post('estimate',{key:'grid',amount:-1},400)
await post('issue-inventory',{},401)
await post('business-billing',{action:'status',org:'ec8b3b81-e036-4a6c-ae38-291e9a28d6f1'},401)
console.log('API checks passed')
