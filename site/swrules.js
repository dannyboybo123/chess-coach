// Which cache rule each request gets (used by sw.js): pinned CDN libraries from the cache, our own code from the
// cache while a fresh copy loads for next time,
// the page and puzzle data from the network with the cache as fallback, the database never cached.
export function strategyFor(url, origin) {
  const u = new URL(url);
  if (u.hostname.endsWith('supabase.co')) return 'network-only';
  if (u.hostname === 'cdn.jsdelivr.net') return 'cache-first';
  if (u.origin === origin) {
    if (u.pathname.includes('/data/') || u.pathname.endsWith('/') || u.pathname.endsWith('.html')) return 'network-first';
    return 'stale-while-revalidate';
  }
  return 'network-only';
}
