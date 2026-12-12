import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attackedBy, tapActive } from '../../site/play.js';

test('a knight fork attacks two of his pieces', () => {
  const fen = 'r1bqkbnr/pppppppp/8/8/8/8/PPnPPPPP/RNBQKBNR w KQkq - 0 1';
  assert.deepEqual(attackedBy(fen, 'b4c2', 'w'), ['a1', 'e1']);
});

test('a quiet move attacks nothing of his (pawns do not count)', () => {
  const fen = 'rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2';
  assert.deepEqual(attackedBy(fen, 'g8f6', 'w'), []);
});

test('the tap is on for the first 14 days, then only for a theme he keeps missing', () => {
  assert.equal(tapActive('2026-12-12', '2026-12-25', [], ['fork']), true);    // day 13
  assert.equal(tapActive('2026-12-12', '2026-12-27', [], ['fork']), false);   // day 15
  const misses = Array.from({ length: 6 }, (_, k) => ({ ok: k > 3 ? true : false, tags: ['fork'], at: '2026-12-26' }));
  assert.equal(tapActive('2026-12-12', '2026-12-27', misses, ['fork']), true); // 4 of 6 missed
  assert.equal(tapActive('2026-12-12', '2026-12-27', misses.slice(0, 5), ['fork']), false); // only 5 attempts
});

test('a piece already under attack counts, not only what the moved piece hits (his game qIwOHVbY)', () => {
  const fen = 'r1bqk2r/ppp3p1/2np1n2/2B1p1pp/2B1P3/2NP1Q2/PPP2PPP/R4RK1 w kq - 2 11';
  assert.deepEqual(attackedBy(fen, 'g4f6', 'w'), ['c5']);   // the d6 pawn attacks the bishop
});
