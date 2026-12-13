import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, limitMinutes, weakestTheme } from '../../site/session.js';

const T = '2026-12-12';
const own = (id, date) => ({ id, date, fen: 'x', answers: {}, tags: ['fork'] });
const bankItem = (id, rating, themes = ['hangingPiece']) =>
  ({ id, fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24', moves: ['f2g3', 'e6e7'], rating, themes });

test('due repeats first, then at most 10 new own puzzles newest first, then bank', () => {
  const puzzles = Array.from({ length: 14 }, (_, i) => own(`g-${i}`, `2026-12-${String(i + 1).padStart(2, '0')}`));
  const cards = [{ puzzle_id: 'g-0', step: 1, due: T }, { puzzle_id: 'g-1', step: 1, due: '2026-12-20' }];
  const bank = { hangingPiece: [bankItem('b1', 1500), bankItem('b2', 1900)] };
  const q = build(T, puzzles, bank, cards, { rating: 1500 }, []);
  assert.equal(q[0].id, 'g-0');                                  // due today
  const news = q.filter(p => p.id.startsWith('g-') && p.id !== 'g-0');
  assert.equal(news.length, 10);
  assert.equal(news[0].id, 'g-13');                              // newest first
  assert.ok(!q.some(p => p.id === 'g-1'));                       // not due, already seen
  assert.deepEqual(q.filter(p => p.source === 'bank').map(p => p.id), ['bank-b1', 'bank-b2']); // near first, b2 (400 above) only after widening
});

test('weakest theme = most misses in the last 7 days, default hanging piece', () => {
  const a = [{ ok: false, tags: ['fork'], at: '2026-12-11' }, { ok: false, tags: ['fork', 'pin'], at: '2026-12-10' },
    { ok: false, tags: ['pin'], at: '2026-11-01' }];
  assert.equal(weakestTheme(a, T, ['fork', 'pin', 'hangingPiece']), 'fork');
  assert.equal(weakestTheme([], T, ['fork', 'hangingPiece']), 'hangingPiece');
});

test('daily limit is 20 minutes through 28 Jan 2027, 60 after', () => {
  assert.equal(limitMinutes('2027-01-28'), 20);
  assert.equal(limitMinutes('2027-01-29'), 60);
});

test('generic tags (advantage, crushing, equality) never count as the weakest theme', () => {
  const a = [1, 2, 3].map(() => ({ ok: false, tags: ['advantage', 'crushing', 'fork'], at: '2026-12-11' }));
  assert.equal(weakestTheme(a, T, ['fork', 'advantage', 'hangingPiece']), 'fork');
});

test('the bank fill widens the rating band, then moves to the next theme, instead of running dry', () => {
  const bank = { hangingPiece: [bankItem('far', 1950)], fork: [bankItem('f1', 1500, ['fork'])] };
  let q = build(T, [], bank, [], { rating: 1500 }, []);
  assert.ok(q.some(p => p.id === 'bank-far'));                    // widened past ±150
  q = build(T, [], bank, [{ puzzle_id: 'bank-far', step: 1, due: '2026-12-20' }], { rating: 1500 }, []);
  assert.ok(q.some(p => p.id === 'bank-f1'));                     // hanging pieces used up → forks
});

test('a second open the same day does not start a fresh 10 + 30: what was new today is taken off', () => {
  const puzzles = Array.from({ length: 14 }, (_, i) => own(`g-${i}`, `2026-12-${String(i + 1).padStart(2, '0')}`));
  const bank = { hangingPiece: Array.from({ length: 40 }, (_, k) => bankItem(`b${k}`, 1500)) };
  const q = build(T, puzzles, bank, [], { rating: 1500 }, [], { ownNew: 7, bankNew: 25 });
  assert.equal(q.filter(p => p.id.startsWith('g-')).length, 3);
  assert.equal(q.filter(p => p.source === 'bank').length, 5);
});

test('puzzles brought back by a game mistake come right after the due repeats', () => {
  const puzzles = [own('g-a', '2026-12-01'), own('g-b', '2026-12-02')];
  const cards = [{ puzzle_id: 'g-a', step: 2, due: '2026-12-30' }, { puzzle_id: 'g-b', step: 0, due: T }];
  const q = build(T, puzzles, {}, cards, { rating: 1500 }, [], { relearn: ['g-a'] });
  assert.deepEqual(q.map(p => p.id), ['g-b', 'g-a']);
});

test('game mistakes count with puzzle misses when choosing the lichess theme', () => {
  const bank = { hangingPiece: [bankItem('h', 1500)], pin: [bankItem('p', 1500, ['pin'])] };
  const q = build(T, [], bank, [], { rating: 1500 }, [], { gameMisses: [{ ok: false, tags: ['pin'], at: '2026-12-11T20:00:00Z' }] });
  assert.equal(q[0].id, 'bank-p');
});
