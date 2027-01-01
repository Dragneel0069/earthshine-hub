import { ArrowRight, ArrowUpRight, BarChart3, CirclePlay, ClipboardCheck, Factory, FileChartColumn, Layers3, Route, ShieldCheck, Users, Zap } from 'lucide-react'
import MobileMenu from './mobile-menu'

const navigation = [
  ['Features', '#platform'],
  ['Standards', '/assurance'],
  ['Verify a report', '/verify'],
  ['Pricing', '/pricing'],
]
const features = [
  { icon: Layers3, title: 'Build an organization inventory', items: [
    'Scope 1, 2 and 3 activity records by facility and Indian financial year',
    'Bill scanning, CSV and Excel uploads, and reusable accounting or utility CSV mappings',
    'Emission-factor suggestions, evidence checks, unusual-quantity flags and prior-year comparisons',
    'Authenticated activity and interval meter imports with draft review',
  ] },
  { icon: FileChartColumn, title: 'Prepare disclosures', items: [
    'ISO 14064-1 inventory reporting controls and two-person approval',
    'Selected BRSR Core and GRI figures, resource metrics, and XBRL value checks',
    'IFRS S2 and ESRS E1 workpapers, international disclosure registers, and template-based XBRL updates',
    'Draft and issued PDFs, disclosure CSVs, inventory exports and evidence packs',
  ] },
  { icon: Users, title: 'Collect supplier evidence', items: [
    'Bulk supplier requests, a secure response inbox and selected Scope 3 imports',
    'Follow-up queues, calendar reminders and reviewable email drafts',
    'Supplier climate scorecards with assessor notes and supporting evidence',
  ] },
  { icon: Factory, title: 'Measure products and shipments', items: [
    'Cradle-to-gate product footprints with documented input allocation',
    'CBAM shipment worksheets using supplied embedded emissions intensities',
    'Group inventory consolidation with equity share and documented eliminations',
    'Lifecycle and bill-of-materials calculations, eco-design comparisons, and passport working-data exports',
  ] },
  { icon: Zap, title: 'Reconcile purchased electricity', items: [
    'Separate location-based and market-based Scope 2 results',
    'Certificate and power purchase agreement register with facility reconciliation',
    'Recorded eligibility, supporting evidence and an electricity register export',
  ] },
  { icon: Route, title: 'Plan reductions and costs', items: [
    'Reduction projects, expected and measured savings, simple payback and ROI',
    'Multi-year reduction roadmaps and science-based target preparation',
    'Industry intensity comparisons using your documented benchmark reference',
  ] },
  { icon: BarChart3, title: 'Assess risk and materiality', items: [
    'Climate risk register with assessed likelihood, severity and mitigation',
    'Impact and financial materiality assessed separately with evidence and owners',
    'Workspace collaboration with administrator, editor and viewer permissions',
    'Financed-emissions estimates, credit-loss scenarios, sustainable lending KPIs, and Sentinel-2 scene search',
  ] },
  { icon: ShieldCheck, title: 'Verify and share with confidence', items: [
    'Digital signatures and QR-based status checks for issued inventory PDFs',
    'Controlled evidence sharing with external reviewers',
    'Independent verification enquiries and guided reporting pilots',
  ] },
] as const
const links = navigation.map(([label, href]) => <a key={href} href={href}>{label}</a>)

export default function Page() {
  return <>
    <header><div className="wrap flex items-center justify-between">
      <a href="/" className="brand"><img src="/mark.svg" width="39" height="39" alt=""/>ZeroGraph</a>
      <nav className="hidden lg:flex" aria-label="Site navigation">{links}</nav>
      <div className="flex items-center gap-6">
        <a className="hidden sm:block" href="/login">Sign in</a>
        <a className="btn small" href="/signup">Get started <ArrowUpRight size={17}/></a>
        <MobileMenu>{links}<a href="/login">Sign in</a></MobileMenu>
      </div>
    </div></header>
    <main>
      <section className="hero"><div className="wrap">
        <div className="eyebrow"><span/>Carbon reporting for Indian businesses</div>
        <h1>Carbon accounting,<br/><em>made simple.</em></h1>
        <p>Collect emissions data, prepare organization inventories with ISO 14064-1 reporting controls, and issue carbon reports customers can verify.</p>
        <div className="actions flex flex-wrap gap-3">
          <a href="/free-estimate" className="btn">Try one free estimate <ArrowRight size={19}/></a>
          <a href="/demo" className="btn light"><CirclePlay size={20}/> Explore sample data</a>
        </div>
      </div></section>
      <section id="platform" className="wrap offer">
        <div className="offer-intro">
          <div className="eyebrow">Platform features</div>
          <h2>From source records to an issued inventory</h2>
          <p>Manage your company footprint, collect supplier evidence, prepare disclosures and plan reductions in one subscription workspace.</p>
        </div>
        <div className="offer-grid">
          {features.map(({icon: Icon, title, items}) => <article key={title}>
            <Icon size={25} strokeWidth={1.6} aria-hidden="true"/>
            <h3>{title}</h3>
            <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </article>)}
        </div>
      </section>
      <section className="assurance-banner" id="trust">
        <div className="wrap assurance-grid">
          <div>
            <ClipboardCheck size={31} aria-hidden="true"/>
            <h2>Give customers a report they can check</h2>
            <p>The public registry confirms an issued PDF’s status and signature. Request a separate independent verification engagement when your customer needs assurance.</p>
            <div className="actions flex flex-wrap gap-3">
              <a href="/verify" className="btn">Check a report</a>
              <a href="/assurance" className="btn light">View reporting standards</a>
            </div>
          </div>
          <div>
            <h2>Start with a sample or one estimate</h2>
            <p>Explore a fictional inventory without an account. Sign in for a one-time grid electricity estimate, then subscribe to open a company workspace.</p>
            <div className="actions flex flex-wrap gap-3">
              <a href="/pricing" className="btn">View subscription</a>
              <a href="/contact" className="btn light">Discuss a pilot</a>
            </div>
          </div>
        </div>
      </section>
    </main>
    <footer className="wrap flex flex-wrap gap-6">
      <strong className="mr-auto">ZeroGraph</strong>
      <a href="/security">Security</a><a href="/assurance">Standards</a><a href="/contact">Contact</a>
      <a href="/privacy">Privacy</a><a href="/terms">Terms</a>
    </footer>
  </>
}
