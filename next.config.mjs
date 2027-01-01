const pages = [
  'owner', 'verify', 'verify/:id', 'exchange',
  'pricing', 'billing', 'assurance', 'free-estimate', 'pilots', 'security', 'contact',
  'login', 'forgot-password', 'reset-password', 'signup', 'privacy', 'terms',
  'blog', 'quiz', 'tools/industry', 'certifications', 'demo', 'dashboard',
  'blog/understanding-scope-emissions', 'blog/getting-started-carbon-accounting',
  'blog/csrd-compliance-guide', 'blog/carbon-offsets-guide'
]
for (const page of ['activity', 'calculator', 'reports', 'data-import', 'factors', 'plan', 'settings', 'help']) {
  pages.push(page, 'demo/' + page)
}

const redirects = {
  platform: '/', 'index.html': '/', about: '/', knowledge: '/', suppliers: '/',
  integrations: '/', cbam: '/', calculators: '/calculator', compliance: '/reports',
  consultation: '/contact', methodology: '/assurance'
}
const policy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'self' blob:",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co",
  "upgrade-insecure-requests"
].join('; ')

export default {
  devIndicators: false,
  async redirects() {
    return Object.entries(redirects).map(([path, destination]) => ({
      source: '/' + path, destination, permanent: true
    }))
  },
  async rewrites() {
    return {
      fallback: pages.map(page => ({
        source: '/' + page, destination: '/workspace-shell.html'
      }))
    }
  },
  async headers() {
    return [
      {source: '/:path*', headers: [
        {key: 'Content-Security-Policy', value: policy},
        {key: 'X-Frame-Options', value: 'DENY'},
        {key: 'X-Content-Type-Options', value: 'nosniff'},
        {key: 'Referrer-Policy', value: 'no-referrer'},
        {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()'}
      ]},
      ...['/api', '/api/v1'].map(prefix => ({
        source: prefix + '/:operation(estimate|business-billing|issue-inventory)',
        headers: [{key: 'API-Version', value: '1'}]
      })),
      {source: '/api/v1/:operation(activity-import|meter-readings|satellite-scenes|zoho-bill)', headers: [{key: 'API-Version', value: '1'}]},
      {source: '/sw.js', headers: [{key: 'Cache-Control', value: 'no-store'}]}
    ]
  }
}
