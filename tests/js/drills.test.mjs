// The three drills added on 13 Dec 2026: openings, keeping a won position, basic endgames. Pure logic only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Europe/Rome';
const d = await import('../../site/drills.js');

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ruy = { id: 'w-ruy-berlin', side: 'w', name: 'Ruy Lopez: Berlin', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O'] };

test('a line is turned into moves the board understands, castling included', () => {
  const u = d.lineUcis(ruy);
  assert.deepEqual(u.slice(0, 3), ['e2e4', 'e7e5', 'g1f3']);
  assert.equal(u[6], 'e1g1');
});

test('his move in a line: the book move is right, anything else is shown the book move', () => {
  assert.deepEqual(d.lineMove(ruy, 0, 'e2e4'), { ok: true, want: 'e2e4', san: 'e4' });
  const r = d.lineMove(ruy, 2, 'b1c3');
  assert.equal(r.ok, false);
  assert.equal(r.san, 'Nf3');
  assert.match(r.phrase, /Nf3/);
});

test('whose move it is in a line follows the side he plays', () => {
  assert.equal(d.isHisPly(ruy, 0), true);
  assert.equal(d.isHisPly(ruy, 1), false);
  assert.equal(d.isHisPly({ ...ruy, side: 'b' }, 1), true);
});

test('today’s openings: due lines first, then up to three new ones in file order', () => {
  const lines = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, side: 'w', moves: ['e4'] }));
  const cards = [{ puzzle_id: 'open-d', due: '2026-12-13' }, { puzzle_id: 'open-a', due: '2026-12-20' }];
  assert.deepEqual(d.dueToday(lines, cards, '2026-12-13', 'open-', 3).map(l => l.id), ['d', 'b', 'c', 'e']);
});

test('engine scores: mate counts as a huge score and keeps its sign', () => {
  assert.equal(d.scoreCp({ cp: 120 }), 120);
  assert.ok(d.scoreCp({ mate: 3 }) > 9000);
  assert.ok(d.scoreCp({ mate: -2 }) < -9000);
});

test('reading Stockfish output lines', () => {
  assert.deepEqual(d.parseInfo('info depth 12 seldepth 18 multipv 1 score cp -35 nodes 9 pv e7e5'), { cp: -35 });
  assert.deepEqual(d.parseInfo('info depth 9 score mate 2 pv h5f7'), { mate: 2 });
  assert.equal(d.parseInfo('info string NNUE evaluation'), null);
  assert.equal(d.parseBest('bestmove e2e4 ponder e7e5'), 'e2e4');
  assert.equal(d.parseBest('bestmove (none)'), null);
});

test('keeping the win: under +1.5 fails at once, +2.5 after ten moves passes', () => {
  assert.equal(d.winVerdict(140, 3), 'fail');
  assert.equal(d.winVerdict(320, 3), 'go');
  assert.equal(d.winVerdict(260, 10), 'pass');
  assert.equal(d.winVerdict(200, 10), 'fail');
  assert.equal(d.winVerdict(9990, 2), 'go');
});

test('endgame goals', () => {
  assert.equal(d.endVerdict({ goal: 'mate', limit: 20 }, { mated: true, moves: 9, cp: 0 }).v, 'pass');
  assert.match(d.endVerdict({ goal: 'mate', limit: 20 }, { stalemate: true, moves: 9, cp: 0 }).why, /[Ss]talemate/);
  assert.equal(d.endVerdict({ goal: 'mate', limit: 20 }, { moves: 20, cp: 9000 }).v, 'fail');
  assert.equal(d.endVerdict({ goal: 'mate', limit: 20 }, { moves: 5, cp: 50 }).v, 'fail');      // gave the queen away
  assert.equal(d.endVerdict({ goal: 'mate', limit: 20 }, { moves: 5, cp: 9000 }).v, 'go');
  // the page's small engine often scores K+Q v K as about +9 without seeing the mate: still winning (modes probe, 13 Dec)
  assert.equal(d.endVerdict({ goal: 'mate', limit: 20 }, { moves: 5, cp: 900 }).v, 'go');
  assert.equal(d.endVerdict({ goal: 'promote', limit: 15 }, { promoted: true, moves: 6, cp: 900 }).v, 'pass');
  assert.equal(d.endVerdict({ goal: 'promote', limit: 15 }, { moves: 6, cp: 0 }).v, 'fail');
  assert.equal(d.endVerdict({ goal: 'hold', limit: 12 }, { moves: 12, cp: -40 }).v, 'pass');
  assert.equal(d.endVerdict({ goal: 'hold', limit: 12 }, { moves: 4, cp: -600 }).v, 'fail');
  assert.equal(d.endVerdict({ goal: 'hold', limit: 12 }, { drawn: true, moves: 4, cp: 0 }).v, 'pass');
});

test('what the game over looks like from his side', () => {
  const mate = d.gameState('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(mate.mated, true);
  const stale = d.gameState('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stale.stalemate, true);
  assert.equal(d.gameState('8/8/4k3/8/8/4K3/8/8 w - - 0 1').drawn, true);
  assert.equal(d.gameState(START).over, false);
});

test('a move played on a fen gives the new fen and its SAN', () => {
  const r = d.playUci(START, 'g1f3');
  assert.equal(r.san, 'Nf3');
  assert.match(r.fen, /5N2/);
});

test('a won position is used only if the page’s own engine also sees +2.5 or more', () => {
  assert.equal(d.winUsable(420), true);
  assert.equal(d.winUsable(180), false);
});

test('the day keeps its openings: one first seen today is taken off the fresh ones; a line left in a game comes back', () => {
  const lines = ['a', 'b', 'c', 'd'].map(id => ({ id }));
  const cards = [{ puzzle_id: 'open-a', step: 0, due: '2026-12-14', first_day: '2026-12-13' },
    { puzzle_id: 'open-b', step: 1, due: '2026-12-20', first_day: '2026-12-13' }];
  assert.deepEqual(d.dueToday(lines, cards, '2026-12-13', 'open-', 3).map(l => l.id), ['c']);
  assert.deepEqual(d.dueToday(lines, cards, '2026-12-13', 'open-', 3, new Set(['b'])).map(l => l.id), ['b', 'c']);
});
