import { test } from 'node:test';
import assert from 'node:assert/strict';
import { update, DEFAULT } from '../../site/glicko.js';

test("Glickman's worked example (tau 0.5)", () => {
  const p = update({ rating: 1500, rd: 200, vol: 0.06 },
    [{ rating: 1400, rd: 30, score: 1 }, { rating: 1550, rd: 100, score: 0 }, { rating: 1700, rd: 300, score: 0 }], 0.5);
  assert.equal(p.rating.toFixed(2), '1464.05');
  assert.equal(p.rd.toFixed(2), '151.52');
});

test('win vs an equal puzzle raises the rating, a loss lowers it, RD shrinks', () => {
  const w = update(DEFAULT, [{ rating: 1500, rd: 100, score: 1 }]);
  const l = update(DEFAULT, [{ rating: 1500, rd: 100, score: 0 }]);
  assert.ok(w.rating > 1500 && l.rating < 1500);
  assert.ok(w.rd < DEFAULT.rd && w.rd >= 45);
});

test('lichess defaults', () => {
  assert.deepEqual(DEFAULT, { rating: 1500, rd: 500, vol: 0.09 });
});
