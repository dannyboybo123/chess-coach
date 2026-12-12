import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Europe/Rome';
const { localDay } = await import('../../site/srs.js');
const { weakestTheme } = await import('../../site/session.js');
const { puzzleTimer } = await import('../../site/play.js');
const { sessionStart, profileToSave } = await import('../../site/store.js');

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('an answer at 00:30 Italian time belongs to that day, not the day before', () => {
  assert.equal(localDay('2026-12-12T23:30:00Z'), '2026-12-13');
  const a = [{ ok: false, tags: ['fork'], at: '2026-12-05T23:30:00Z' }];   // 6 Dec 00:30 in Rome
  assert.equal(weakestTheme(a, '2026-12-13', ['fork', 'hangingPiece']), 'fork');
});

test('the solve time restarts after the threat check', () => {
  const t = puzzleTimer(1000);
  assert.equal(t.elapsed(9000), 8000);
  t.restart(20000);
  assert.equal(t.elapsed(26000), 6000);
});

test('reloading keeps the day’s clock running instead of restarting it', () => {
  const s = memoryStorage();
  assert.equal(sessionStart(s, '2026-12-12', 1000), 1000);
  assert.equal(sessionStart(s, '2026-12-12', 50000), 1000);
  assert.equal(sessionStart(s, '2026-12-13', 90000), 90000);   // a new day starts fresh
});

test('a blank default profile is never written over the real one', () => {
  const p = { rating: 1500, rd: 500, vol: 0.09, started: '2026-12-12' };
  assert.equal(profileToSave(p, 'default'), null);
  assert.deepEqual(profileToSave(p, 'server'), { id: 1, ...p });
});
