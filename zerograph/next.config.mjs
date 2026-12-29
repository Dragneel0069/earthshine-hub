export default {
 devIndicators:false,
 async rewrites(){return {fallback:[{source:'/:path((?!api/|_next/).+)',destination:'/index.html'}]}}
}
