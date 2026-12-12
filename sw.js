// Offline support: keeps the page, its libraries and today's puzzles on the phone.
import { strategyFor } from './swrules.js';

const CACHE = 'chess-coach-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const rule = strategyFor(e.request.url, self.location.origin);
  if (rule === 'network-only') return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (rule === 'stale-while-revalidate') {
      const hit = await cache.match(e.request);
      const fresh = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; });
      return hit || fresh;
    }
    if (rule === 'cache-first') {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request)) || Response.error();
    }
  })());
});
