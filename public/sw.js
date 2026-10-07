// Minimal service worker: makes the app installable. It deliberately caches
// nothing, so patient and medication data is never served stale or offline.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>FamilyDoc</title><body style="font-family:sans-serif;padding:2rem;text-align:center"><h1>You are offline</h1><p>FamilyDoc needs an internet connection. Please reconnect and try again.</p>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        )
    )
  )
})
