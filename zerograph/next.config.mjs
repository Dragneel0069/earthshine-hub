export default {
  devIndicators: false,
  async redirects() {
    return ["/platform", "/index.html"].map(source => ({
      source, destination: "/", permanent: true
    }))
  },
  async rewrites() {
    return { fallback: [{source: '/:path((?!api/|_next/).+)', destination: '/workspace-shell.html'}] }
  },
  async headers() {
    return [{source:'/sw.js',headers:[{key:'Cache-Control',value:'no-store'}]}]
  }
}
