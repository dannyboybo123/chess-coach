import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeShares, sparkPath } from '../../site/progress.js';
import { beforeAfter } from '../../site/progress.js';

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


test('before and after the drills: drops per game, wins kept from +3, staying in the opening lines', () => {
  const ms = (d) => Date.parse(`${d}T20:00:00`);
  const rows = [
    { ms: ms('2026-12-01'), drops: 2, up3: true, won: false, opening: { left: true } },
    { ms: ms('2026-12-02'), drops: 1, up3: true, won: true, opening: null },
    { ms: ms('2026-12-14'), drops: 0, up3: true, won: true, opening: { left: false } },
    { ms: ms('2026-12-15'), drops: 1, up3: null, won: false, opening: { left: false } },
  ];
  const b = beforeAfter(rows, '2026-12-13');
  assert.deepEqual(b.drops, { before: 1.5, after: 0.5, nb: 2, na: 2 });
  assert.deepEqual(b.kept, { before: 0.5, after: 1, nb: 2, na: 1 });
  assert.deepEqual(b.stay, { before: 0, after: 1, nb: 1, na: 2 });
  assert.deepEqual(beforeAfter([], '2026-12-13').kept, { before: null, after: null, nb: 0, na: 0 });
});
