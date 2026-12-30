import {ArrowRight, CirclePlay, Layers3, CalendarDays, FileChartColumn, ShieldCheck, Menu, ArrowUpRight} from 'lucide-react'
import Estimate from './estimate'
const links = <><a href="#platform">Platform</a><a href="/calculator">Calculator</a><a href="/methodology">Methodology</a><a href="/pricing">Pricing</a></>
const benefits = [
 [Layers3,'Scope 1, 2 & 3','Track direct emissions, purchased power and your value chain.','/demo/activity'],
 [CalendarDays,'Indian financial year','Organise your inventory from April through March.','/demo'],
 [FileChartColumn,'Carbon reports','Export your results as a PDF or download the underlying data.','/demo/reports'],
 [ShieldCheck,'Traceable calculations','Check the source, unit and formula behind each result.','/methodology']
] as const
export default function Page(){return <>
<header><div className="wrap flex items-center justify-between">
<a href="/" className="brand"><img src="/mark.svg" width="39" height="39" alt=""/>ZeroGraph</a>
<nav className="hidden lg:flex">{links}</nav>
<div className="flex items-center gap-6"><a className="hidden sm:block" href="/login">Sign in</a><a className="btn small" href="/signup">Get started <ArrowUpRight size={17}/></a>
<details className="lg:hidden"><summary aria-label="Menu"><Menu/></summary><nav>{links}<a href="/login">Sign in</a></nav></details></div>
</div></header>
<main><section className="hero"><div className="wrap">
<div className="eyebrow"><span/> Built for Indian businesses</div>
<h1>Carbon accounting,<br/><em>made simple.</em></h1>
<p>Turn everyday bills, fuel receipts and travel records into a clear picture of your carbon footprint.</p>
<div className="actions flex flex-wrap gap-3"><a href="/calculator" className="btn">Calculate for free <ArrowRight size={19}/></a><a href="/demo" className="btn light"><CirclePlay size={20}/> Explore demo</a></div>
</div></section>
<section id="platform" className="wrap features grid sm:grid-cols-2 lg:grid-cols-4">{benefits.map(([Icon,title,description,url])=><a key={title} href={url}><Icon size={29} strokeWidth={1.6}/><h2>{title}</h2><p>{description}</p></a>)}</section>
<Estimate/>
</main><footer className="wrap flex flex-wrap gap-6"><strong className="mr-auto">ZeroGraph</strong><a href="/marketplace">Marketplace</a><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer></>}
