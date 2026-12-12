import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { judge, normaliseUci, bankToPuzzle } from '../../site/play.js';

const [P20, P18] = JSON.parse(readFileSync(new URL('../fixtures/puzzles_2.json', import.meta.url)));
P18.answers.c5e3.phrase = '✓ Best.';
P18.answers.c5a3.phrase = '✓ Also good. Best was Be3.';
P20.answers.c5b4.phrase = 'Bb4 leaves your bishop on b4 undefended — Nxb4 takes it.';

test('best move is correct', () => {
  const r = judge(P18, 'c5e3');
  assert.equal(r.ok, true);
  assert.equal(r.phrase, '✓ Best.');
  assert.equal(r.done, true);
});

test('also-good move is correct, not wrong', () => {
  const r = judge(P18, 'c5a3');
  assert.equal(r.ok, true);
  assert.equal(r.phrase, '✓ Also good. Best was Be3.');
});

test('his game move is wrong with its phrase', () => {
  const r = judge(P20, 'c5b4');
  assert.equal(r.ok, false);
  assert.equal(r.phrase, 'Bb4 leaves your bishop on b4 undefended — Nxb4 takes it.');
  assert.equal(r.best, 'Ba3');
});

test('legal move missing from answers is wrong with the fallback', () => {
  const p = structuredClone(P20);
  delete p.answers.h2h3;
  const r = judge(p, 'h2h3');
  assert.equal(r.ok, false);
  assert.equal(r.phrase, "h3 isn't it — Ba3 was safer.");
});

test('castling by king onto rook or two squares', () => {
  assert.equal(normaliseUci('e1', 'h1', 'king'), 'e1g1');
  assert.equal(normaliseUci('e1', 'g1', 'king'), 'e1g1');
  assert.equal(normaliseUci('e8', 'a8', 'king'), 'e8c8');
  assert.equal(normaliseUci('e1', 'f1', 'king'), 'e1f1');
});

test('promotion gets its letter', () => {
  assert.equal(normaliseUci('e7', 'e8', 'pawn', 'queen'), 'e7e8q');
  assert.equal(normaliseUci('e7', 'e8', 'pawn', 'knight'), 'e7e8n');
});

test('bank puzzle: opponent move played first, solution checked step by step', () => {
  const b = { id: '00008', fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
    moves: ['f2g3', 'e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1'], rating: 1866, themes: ['crushing', 'hangingPiece'] };
  const p = bankToPuzzle(b);
  assert.equal(p.last_move, 'f2g3');
  assert.equal(p.side, 'w');
  assert.deepEqual(p.solution, ['e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1']);
  let r = judge(p, 'e6e7', 0);
  assert.equal(r.ok, true); assert.equal(r.done, false); assert.equal(r.reply, 'b2b1');
  r = judge(p, 'b3c1', 2);
  assert.equal(r.ok, true); assert.equal(r.reply, 'b1c1');
  r = judge(p, 'h6c1', 4);
  assert.equal(r.ok, true); assert.equal(r.done, true);
  assert.equal(judge(p, 'h6h7', 0).ok, false);
});
