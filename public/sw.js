// ArrowJong service worker: keeps the game playable with no connection.
// Serves from the cache first, and refreshes the cache in the background when online,
// so a new version shows up on the next launch.
//
// Hosts such as Cloudflare Pages redirect /index.html to /. Safari refuses to show a page
// whose service worker answer was a redirect, so the page is cached under './' only, and any
// response that went through a redirect is copied into a fresh, redirect-free Response.
const CACHE = 'arrowjong-v4';
const PAGE = './';
const FILES = [PAGE, './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

/** A copy of the response without the "redirected" flag, which navigations may not use. */
async function clean(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

async function fetchClean(req) {
  return clean(await fetch(req));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(FILES.map((f) => fetchClean(new Request(f, { cache: 'reload' })).then((res) => res.ok && c.put(f, res)))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // The high score board must always be live, so /api/ requests skip the cache entirely.
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const navigate = req.mode === 'navigate';
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const key = navigate ? PAGE : req;
      const cached = await cache.match(key, { ignoreSearch: true });
      // A navigation is fetched as the plain page so the network answer is never a redirect.
      const fresh = fetchClean(navigate ? PAGE : req)
        .then((res) => {
          if (res.ok) cache.put(key, res.clone());
          return res;
        })
        .catch(() => cached);
      const res = cached || (await fresh);
      return res ? clean(res) : fetch(req);
    }),
  );
});
