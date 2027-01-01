import {supabase} from '../integrations/supabase/client'
export async function invoke(name:'issue-inventory'|'satellite-scenes'|'zoho-bill',options:{body:unknown}){
 const {data:{session}}=await supabase.auth.getSession()
 const headers=new Headers({'Content-Type':'application/json'})
 if(session) headers.set('Authorization','Bearer '+session.access_token)
 const response=await fetch('/api/v1/'+name,{signal:AbortSignal.timeout(50000),method:'POST',headers,body:JSON.stringify(options.body)})
 return response.ok?{data:await response.json(),error:null}:{data:null,error:{context:response}}
}
