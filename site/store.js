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

// the profile row (id 1) always exists, so an empty answer without an error means the key was refused
export function keyAccepted(profileResult) {
  if (profileResult.error) return null;
  return (profileResult.data || []).length > 0;
}
