'use client'
import {useState} from 'react'
export default function Estimate(){
 const [message,show]=useState('')
 const [pending,busy]=useState(false)
 return <section id="estimate"><div className="wrap grid md:grid-cols-2 gap-10">
 <div><div className="eyebrow">FY 2025–26</div><h2>Estimate your emissions</h2><p>Choose one activity and enter the quantity from a bill or travel record.</p></div>
 <form onChange={()=>show('')} onSubmit={async e=>{
 e.preventDefault()
 const data=new FormData(e.currentTarget)
 busy(true)
 try{
 const r=await fetch('/api/v1/estimate',{signal:AbortSignal.timeout(12000),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:data.get('key'),amount:Number(data.get('amount'))})})
 const f=await r.json()
 show(r.ok?f.kg.toLocaleString('en-IN',{maximumSignificantDigits:10})+' kg '+(f.key==='grid'?'CO₂':'CO₂e')+' · Scope '+f.scope+' · '+data.get('amount')+' '+f.unit+' × '+f.rate+' · '+f.source:f.error)
 }catch{show('Unable to calculate. Please retry.')}finally{busy(false)}
 }}>
 <fieldset disabled={pending}><label>Activity<select name="key"><option value="grid">Grid electricity (kWh)</option><option value="diesel">Mineral diesel (litres)</option><option value="flight">International economy flight (passenger km)</option></select></label>
 <label>Quantity<input type="number" name="amount" min="0.000001" max="1000000000000" step="any" required placeholder="1,000"/></label>
 <button className="btn">{pending?'Calculating…':'Calculate emissions'}</button></fieldset>
 <output aria-live="polite">{message}</output></form></div></section>
}
