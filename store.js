// Saving answers: straight to Supabase, or into a local queue when offline; flush() sends the queue later.
const KEY = 'chess_queue';

export function makeStore({ insert, storage }) {
  const read = () => JSON.parse(storage.getItem(KEY) || '[]');
  const write = (q) => storage.setItem(KEY, JSON.stringify(q));

  async function trySend(table, row) {
    try {
      const r = await insert(table, row);
      return !r?.error;
    } catch {
      return false;
    }
  }

  return {
    async save(table, row) {
      if (!(await trySend(table, row))) write([...read(), { table, row }]);
    },
    async flush() {
      const left = [];
      for (const item of read()) if (!(await trySend(item.table, item.row))) left.push(item);
      write(left);
    },
  };
}
