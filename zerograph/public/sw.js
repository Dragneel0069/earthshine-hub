// Retire the old Workbox fallback. Only refresh controlled homepage tabs.
// Do not interrupt data entry or clear local inventories and account storage.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  const windows = await self.clients.matchAll({type:'window'})
  if (!await self.registration.unregister()) return
  await Promise.allSettled(windows.map(tab => {
    const url = new URL(tab.url)
    if (url.origin === self.location.origin && /^\/(platform\/?|index\.html)?$/i.test(url.pathname)) {
      url.pathname = '/'
      return tab.navigate(url.href)
    }
  }))
})()))
