import {handler} from '../../../client/supabase/functions/business-billing/handler'
export async function POST(req:Request){return handler(req,key=>process.env[key])}
