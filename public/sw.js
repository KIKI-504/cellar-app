const CACHE = 'cellar-v2'

// Shown only when a page cannot be reached and there is no saved copy. It keeps trying
// by itself, so coming back to the app never leaves a blank screen.
const RETRY_PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cellar</title><style>html,body{height:100%;margin:0;background:#f5f0e8;color:#6b1e2e;font-family:Georgia,serif}div{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-size:22px}button{font:13px monospace;letter-spacing:.1em;text-transform:uppercase;background:none;border:1px solid #6b1e2e;color:#6b1e2e;padding:10px 18px}</style></head><body><div><span>Reconnecting…</span><button onclick="location.reload()">Try again</button></div><script>setTimeout(function(){location.reload()},2500);window.addEventListener('online',function(){location.reload()});document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')location.reload()})</script></body></html>`

self.addEventListener('install', () => { self.skipWaiting() })

// Activate — clear caches from previous versions
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

// Pages: network first. When the phone has just woken the app the first request often
// fails, so try once more before falling back to the saved copy. A saved copy that was a
// redirect is never used (Safari shows a blank page for those).
async function handleNavigation(request) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(request)
      if (response.ok && !response.redirected && response.type === 'basic') {
        const clone = response.clone()
        caches.open(CACHE).then(cache => cache.put(request, clone)).catch(() => {})
      }
      return response
    } catch (e) {
      if (attempt === 0) await new Promise(r => setTimeout(r, 700))
    }
  }
  const cached = await caches.match(request)
  if (cached && !cached.redirected) return cached
  return new Response(RETRY_PAGE, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  // Never intercept Supabase or Anthropic calls — let the app handle its own errors
  if (url.hostname.includes('supabase.co') || url.hostname.includes('anthropic.com')) return

  // Next.js API routes — always network, no caching
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    if (url.origin !== self.location.origin) return
    event.respondWith(handleNavigation(request))
    return
  }

  // Static assets (JS, CSS, fonts, images) — cache first, then network
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/static/') ||
    request.destination === 'style' ||
    request.destination === 'script' ||
    request.destination === 'font' ||
    request.destination === 'image'
  ) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached
        return fetch(request).then(response => {
          if (response.ok) {
            const clone = response.clone()
            caches.open(CACHE).then(cache => cache.put(request, clone)).catch(() => {})
          }
          return response
        })
      })
    )
  }
})
