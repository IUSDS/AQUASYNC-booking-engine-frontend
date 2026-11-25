/*
 * The crew app's service worker (PRD §12 "offline-first"). Scoped to
 * /crew-app (the page itself and everything under it), so the console is
 * never cached by it.
 *
 * - The app shell (the HTML page) is network-first: fresh when there's
 *   signal, the last copy when there isn't.
 * - Built assets are content-hashed, so they're cache-first: a file at a
 *   given URL never changes.
 * - Nothing else is touched. Actions taken offline are queued by the app
 *   itself and synced when signal returns; the worker never replays requests.
 */
const CACHE = 'aquasync-crew-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/crew-app'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('aquasync-crew-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/crew-app', copy))
          return res
        })
        .catch(() => caches.match('/crew-app')),
    )
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/') || url.pathname === '/favicon.svg') {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(request, copy))
            }
            return res
          }),
      ),
    )
  }
})
