import { test } from 'node:test';
import assert from 'node:assert/strict';
import { puzzleMinutes, practise, mergeUsed, pickMode, newToday, doneToday, comeBack, gameMisses, relearn, winFresh } from '../../site/day.js';

const T = '2026-12-14';
const at = (s) => new Date(s).toISOString();

test('puzzles get 12 of the 20 minutes, 36 of the 60 from February', () => {
  assert.equal(puzzleMinutes('2027-01-28'), 12);
  assert.equal(puzzleMinutes('2027-01-29'), 36);
});

test('the clock counts only time spent practising: hidden page or 2 minutes without a move add nothing', () => {
  assert.equal(practise(1000, { gap: 1000, sinceAction: 5000, visible: true }), 2000);
  assert.equal(practise(1000, { gap: 1000, sinceAction: 5000, visible: false }), 1000);
  assert.equal(practise(1000, { gap: 1000, sinceAction: 121000, visible: true }), 1000);
  assert.equal(practise(1000, { gap: 60000, sinceAction: 1000, visible: true }), 6000);   // a phone waking up: no jump
});

test('the day continues from the larger of this device and the server, only for today', () => {
  assert.equal(mergeUsed({ day: T, ms: 300000 }, 200000, T), 300000);
  assert.equal(mergeUsed({ day: T, ms: 100000 }, 200000, T), 200000);
  assert.equal(mergeUsed({ day: '2026-12-13', ms: 900000 }, null, T), 0);
});

test('puzzles until 12 minutes, then the drills that have something left, then puzzles again', () => {
  const counts = { puzzles: 20, openings: 2, win: 0, endgames: 1 };
  assert.equal(pickMode(5 * 60000, T, counts), 'puzzles');
  assert.equal(pickMode(12 * 60000, T, counts), 'openings');
  assert.equal(pickMode(12 * 60000, T, { ...counts, openings: 0 }), 'endgames');
  assert.equal(pickMode(12 * 60000, T, { puzzles: 3, openings: 0, win: 0, endgames: 0 }), 'puzzles');
  assert.equal(pickMode(0, T, { puzzles: 0, openings: 1, win: 0, endgames: 0 }), 'openings');
});

test('new today and done today come from the saved cards, so every device sees the same day', () => {
  const cards = [
    { puzzle_id: 'g-1', first_day: T, last_at: at('2026-12-14T10:00:00') },
    { puzzle_id: 'bank-x', first_day: T, last_at: at('2026-12-14T10:00:00') },
    { puzzle_id: 'g-2', first_day: '2026-12-13', last_at: at('2026-12-14T11:00:00') },
    { puzzle_id: 'open-a', first_day: T, last_at: at('2026-12-14T11:00:00') },
  ];
  const own = (id) => !id.startsWith('bank-') && !/^(open|win|end)-/.test(id);
  assert.equal(newToday(cards, T, own), 1);
  assert.equal(doneToday(cards, T, own), 2);
  assert.equal(newToday(cards, T, (id) => id.startsWith('bank-')), 1);
});

test('a drilled opening he left in a later game comes back; one left before the drill does not', () => {
  const cards = [{ puzzle_id: 'open-ruy', step: 1, due: '2026-12-16', last_at: at('2026-12-13T15:00:00') },
    { puzzle_id: 'open-scotch', step: 1, due: '2026-12-16', last_at: at('2026-12-13T15:00:00') }];
  const checks = [
    { ms: Date.parse('2026-12-13T20:00:00'), opening: { lines: ['ruy'], left: true } },
    { ms: Date.parse('2026-12-13T09:00:00'), opening: { lines: ['scotch'], left: true } },
    { ms: Date.parse('2026-12-13T21:00:00'), opening: { lines: ['petrov'], left: true } },   // never drilled
  ];
  assert.deepEqual([...comeBack(checks, cards)], ['ruy']);
});

test('mistakes in real games count like missed puzzles for the theme choice', () => {
  const m = gameMisses([{ ms: Date.parse('2026-12-13T20:00:00'), tags: ['fork', 'short'] }, { ms: 1, tags: [] }]);
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].tags, ['fork', 'short']);
  assert.equal(m[0].ok, false);
});

test('a learned puzzle comes back when a later game has a mistake of the same theme, one per theme, at most 3', () => {
  const puzzles = [{ id: 'g-1', tags: ['fork'] }, { id: 'g-2', tags: ['fork'] }, { id: 'g-3', tags: ['pin'] }, { id: 'g-4', tags: ['advantage'] }];
  const old = at('2026-12-10T10:00:00');
  const cards = [
    { puzzle_id: 'g-1', step: 1, due: '2026-12-20', last_at: old },
    { puzzle_id: 'g-2', step: 2, due: '2026-12-20', last_at: old },
    { puzzle_id: 'g-3', step: 0, due: '2026-12-15', last_at: old },          // not learned yet
    { puzzle_id: 'g-4', step: 2, due: '2026-12-20', last_at: old },          // generic tag only
  ];
  const checks = [{ ms: Date.parse('2026-12-13T20:00:00'), tags: ['fork', 'pin', 'advantage'] }];
  assert.deepEqual(relearn(checks, cards, puzzles, T), ['g-2']);
  const after = [{ ms: Date.parse('2026-12-09T20:00:00'), tags: ['fork'] }];  // the game came before he learned it
  assert.deepEqual(relearn(after, cards, puzzles, T), []);
});

test('Win positions per day: 2, or 4 when he kept fewer than 2 in 3 of his last 10 games at +3', () => {
  const rows = (won, lost) => [...Array(won).fill(true), ...Array(lost).fill(false)].map((w, k) => ({ ms: k, up3: true, won: w }));
  assert.equal(winFresh(rows(8, 2)), 2);
  assert.equal(winFresh(rows(5, 5)), 4);
  assert.equal(winFresh(rows(1, 1)), 2);                                     // under 3 games: no change yet
  assert.equal(winFresh([...rows(0, 10), ...rows(10, 0).map(r => ({ ...r, ms: r.ms + 100 }))]), 2);   // only the last 10 count
});
