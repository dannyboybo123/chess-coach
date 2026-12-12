import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeShares, sparkPath } from '../../site/progress.js';

test('theme shares: share of his misses this week, with last week for the arrow', () => {
  const a = [
    { ok: false, tags: ['fork'], at: '2026-12-11' }, { ok: false, tags: ['fork', 'pin'], at: '2026-12-10' },
    { ok: true, tags: ['pin'], at: '2026-12-10' }, { ok: false, tags: ['pin'], at: '2026-12-02' },
  ];
  assert.deepEqual(themeShares(a, '2026-12-12'), [
    { tag: 'fork', share: 2 / 3, prev: 0 },
    { tag: 'pin', share: 1 / 3, prev: 1 },
  ]);
});

test('spark path spans the box and handles one point', () => {
  assert.equal(sparkPath([['2026-01-01', 10], ['2026-01-02', 20]], 100, 40), 'M0,40 L100,0');
  assert.equal(sparkPath([['2026-01-01', 10]], 100, 40), 'M0,20 L100,20');
  assert.equal(sparkPath([], 100, 40), '');
});

test('generic tags are left out of the missed-most list', () => {
  const a = [{ ok: false, tags: ['advantage', 'fork'], at: '2026-12-11' }];
  assert.deepEqual(themeShares(a, '2026-12-12').map(t => t.tag), ['fork']);
});
