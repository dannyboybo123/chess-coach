import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeStore } from '../../site/store.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('a failed save waits in the queue and flush sends it later', async () => {
  const storage = memoryStorage();
  const sent = [];
  let online = false;
  const insert = async (table, row) => (online ? (sent.push([table, row]), { error: null }) : { error: { message: 'offline' } });
  const s = makeStore({ insert, storage });
  await s.save('chess_attempts', { puzzle_id: 'p1', ok: true });
  assert.equal(JSON.parse(storage.getItem('chess_queue')).length, 1);
  online = true;
  await s.flush();
  assert.equal(JSON.parse(storage.getItem('chess_queue')).length, 0);
  assert.deepEqual(sent, [['chess_attempts', { puzzle_id: 'p1', ok: true }]]);
});

test('a thrown network error is queued too', async () => {
  const storage = memoryStorage();
  const s = makeStore({ insert: async () => { throw new Error('net'); }, storage });
  await s.save('chess_cards', { puzzle_id: 'p2' });
  assert.equal(JSON.parse(storage.getItem('chess_queue')).length, 1);
});

import { fetchAll, keyAccepted } from '../../site/store.js';

test('all cards are read, not only the first 1000', async () => {
  const rows = Array.from({ length: 2500 }, (_, k) => ({ puzzle_id: `p${k}` }));
  const page = async (from, to) => ({ data: rows.slice(from, to + 1), error: null });
  assert.equal((await fetchAll(page, 1000)).length, 2500);
});

test('a wrong device key is detected: the seeded profile row comes back empty', () => {
  assert.equal(keyAccepted({ data: [], error: null }), false);
  assert.equal(keyAccepted({ data: [{ rating: 1625 }], error: null }), true);
  assert.equal(keyAccepted({ data: null, error: { message: 'offline' } }), null);   // unknown: offline
});

test('an answer is queued before it is sent, so closing the tab mid-send loses nothing', async () => {
  const storage = memoryStorage();
  let release;
  const insert = () => new Promise(res => { release = () => res({ error: null }); });
  const s = makeStore({ insert, storage });
  const pending = s.save('chess_attempts', { puzzle_id: 'p3' });
  assert.equal(JSON.parse(storage.getItem('chess_queue')).length, 1);   // already safe
  release(); await pending;
  assert.equal(JSON.parse(storage.getItem('chess_queue')).length, 0);   // removed once sent
});
