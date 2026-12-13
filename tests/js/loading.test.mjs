// Loading and animation (13 Dec 2026). The every-square probe found a movable start position shown for 1-9 s
// before the puzzle (forever if the database hangs), the opponent's move never played out, a wrong move left standing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { withTimeout } = await import('../../site/store.js');
const { bankToPuzzle } = await import('../../site/play.js');

const app = readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8');
const boardJs = readFileSync(new URL('../../site/board.js', import.meta.url), 'utf8');

test('a database that never answers gives up after the timeout instead of hanging', async () => {
  const never = new Promise(() => {});
  await assert.rejects(withTimeout(never, 30), /timeout/);
  assert.equal(await withTimeout(Promise.resolve(7), 30), 7);
});

test('the board starts empty and untouchable, not on a movable start position', () => {
  assert.match(app, /Chessground\(\$\('board'\),\s*\{[^}]*fen:\s*'8\/8\/8\/8\/8\/8\/8\/8'/);
  // never viewOnly at start: chessground then binds no touch handlers at all, and setting it false later does not rebind
  assert.doesNotMatch(app, /Chessground\(\$\('board'\),\s*\{[^}]*viewOnly/);
});

test('a bank puzzle keeps the position before the opponent move, so the move can be played out', () => {
  const p = bankToPuzzle({ id: 'x', fen: '3rr1k1/p4pp1/1pp4p/3pPQ2/1P3P2/2P3qP/P2R2P1/5RK1 w - - 1 24',
    moves: ['f1f3', 'g3e1', 'g1h2', 'e1d2'], rating: 818, themes: ['fork'] });
  assert.equal(p.prev_fen, '3rr1k1/p4pp1/1pp4p/3pPQ2/1P3P2/2P3qP/P2R2P1/5RK1 w - - 1 24');
  assert.equal(p.last_move, 'f1f3');
});

test('each puzzle opens on the earlier position and plays the opponent move', () => {
  assert.match(app, /p\.prev_fen/);
  assert.match(app, /board\.jump\(p\.prev_fen/);
  assert.match(boardJs, /animation:\s*\{\s*enabled:\s*false/);   // the jump to a new puzzle is not animated
});

test('a wrong move slides back and the right move is played out', () => {
  assert.match(app, /takeBack\(/);
});

// found by the modes probe on 13 Dec 2026: the chip row appeared after loading, pushed the board down a row, and
// chessground (which remembers where the board is) put every tap one row too low
test('the chip row keeps its space while loading, so the board never moves under his finger', () => {
  const html = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /<nav id="modes"[^>]*hidden/);
});

test('the board measures itself again for every new exercise', () => {
  assert.match(boardJs, /jump\([^)]*\)\s*\{[^}]*bounds\.clear\(\)/);
});

// found inside spesa on 13 Dec 2026: in a short frame the Done / Next buttons fell below the edge
test('on a short screen the board shrinks so the line and the buttons always fit under it', () => {
  const css = readFileSync(new URL('../../site/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.board\s*\{[^}]*width:\s*min\(100%,\s*calc\(100dvh - \d+px\)\)/);
  assert.match(css, /\.board\s*\{[^}]*margin:\s*0 auto/);
});
