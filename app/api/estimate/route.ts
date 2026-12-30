import { factors } from '../../../client/supabase/functions/issue-inventory/library'
export async function POST(request:Request){
 const input=await request.json().catch(()=>null)
 const factor=factors(2025).find(f=>f.key===input?.key)
 const amount=input?.amount
 if(!factor?.rate || !Number.isFinite(amount)||amount<=0||amount>1e12||amount*factor.rate>1e13||amount*factor.rate<1e-9)return Response.json({error:'Check the activity and quantity.'},{status:400})
 return Response.json({...factor,kg:Number((amount*factor.rate).toPrecision(15))})
}
