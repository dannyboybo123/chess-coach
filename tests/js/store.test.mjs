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
