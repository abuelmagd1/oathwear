// Minimal service worker: cache-first for the app shell/static assets so
// repeat visits load instantly and the last-seen version still works
// offline; everything else (API calls, images, HTML navigation) goes to
// the network first so the storefront never shows stale prices, stock,
// or order data — it only falls back to the cache if the network is
// actually unreachable.
const CACHE_NAME = 'oathwear-shell-v3'
const SHELL_ASSETS = ['/', '/manifest.json', '/logo-mark.png', '/icon-192.png', '/icon-512.png']

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_ASSETS)).catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return

  // Never cache Supabase API calls — orders, stock, and prices must
  // always be current, never served stale from a service worker cache.
  if (request.url.includes('supabase.co')) return

  // Never route Meta Pixel traffic (the fbevents.js script and its tracking
  // beacons) through the cache: caching a tracking request is pointless and
  // could replay a stale response instead of letting the beacon go out.
  if (request.url.includes('facebook.com') || request.url.includes('facebook.net')) return

  event.respondWith(
    fetch(request)
      .then(response => {
        const copy = response.clone()
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {})
        return response
      })
      .catch(() => caches.match(request).then(cached => cached || caches.match('/')))
  )
})

// ---------- Push notifications (admin: new-order alerts) ----------
// This fires even if no OATHWEAR tab is open at all — that's the whole
// point of Web Push over anything the page's own JS could do, which
// only runs while a tab is actually open. The Edge Function
// (send-order-notification) is what actually decides *when* to send one
// and to whom; this is just "how a browser displays whatever it receives".
self.addEventListener('push', event => {
  let data = { title: 'OATHWEAR', body: 'You have a new notification.', url: '/admin/orders' }
  try {
    if (event.data) data = { ...data, ...event.data.json() }
  } catch {
    // Not JSON for some reason — fall back to the defaults above rather
    // than crashing the push handler and silently dropping the
    // notification entirely.
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: data.url },
      vibrate: [100, 50, 100]
    })
  )
})

// Tapping the notification focuses an already-open OATHWEAR tab and
// navigates it, instead of always opening a brand new one — closer to
// how a real app's notification tap behaves.
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/admin/orders'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl)
          return client.focus()
        }
      }
      return self.clients.openWindow(targetUrl)
    })
  )
})

// If the browser expires or rotates this device's push subscription on its
// own, create a replacement immediately instead of leaving the device
// silently unsubscribed. The page (PushKeepAlive) then saves the new
// endpoint to the database the next time an admin opens the site.
self.addEventListener('pushsubscriptionchange', event => {
  const oldOptions = event.oldSubscription && event.oldSubscription.options
  if (!oldOptions || !oldOptions.applicationServerKey) return
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: oldOptions.applicationServerKey })
      .catch(() => {})
  )
})
