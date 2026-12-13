// Saving answers: every row goes into a local queue first, then to Supabase; it leaves the queue only once sent.
const KEY = 'chess_queue';

export function makeStore({ insert, storage }) {
  const read = () => JSON.parse(storage.getItem(KEY) || '[]');
  const write = (q) => storage.setItem(KEY, JSON.stringify(q));
  const sending = new Set();

  async function trySend(item) {
    if (sending.has(item.qid)) return;
    sending.add(item.qid);
    try {
      const r = await insert(item.table, item.row);
      if (!r?.error) write(read().filter(x => x.qid !== item.qid));
    } catch {
      /* stays queued */
    } finally {
      sending.delete(item.qid);
    }
  }

  return {
    async save(table, row) {
      const item = { qid: `${Date.now()}-${Math.random().toString(36).slice(2)}`, table, row };
      write([...read(), item]);
      await trySend(item);
    },
    async flush() {
      for (const item of read()) await trySend(item);
    },
  };
}

// Supabase returns at most 1000 rows per request: read page after page
export async function fetchAll(page, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < size) return out;
  }
}

// the day's 20/60-minute clock survives a reload
export function sessionStart(storage, today, now) {
  const saved = JSON.parse(storage.getItem('chess_session') || 'null');
  if (saved && saved.day === today) return saved.start;
  storage.setItem('chess_session', JSON.stringify({ day: today, start: now }));
  return now;
}

// only a profile that came from the server or this device's cache may be saved back
export function profileToSave(profile, source) {
  if (source === 'default') return null;
  return { id: 1, rating: profile.rating, rd: profile.rd, vol: profile.vol, started: profile.started };
}

// a promise that gives up after ms (a database that never answers must not keep the page on "Loading…")
export function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}
