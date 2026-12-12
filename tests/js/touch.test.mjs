// Board touch, lichess-style (12 Dec 2026). Found with a touch-phone probe: inside spesa a thumb swipe on the
// board moved the page 355 px, and a touch the phone cancelled left the piece stuck in the air.
// These pin the fixes; the probe (scratchpad rea-tool/*-probe.mjs) checks the behaviour itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../../site/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../site/style.css', import.meta.url), 'utf8');

test('the board keeps every touch, like lichess learn and coordinate trainer (blockTouchScroll)', () => {
  assert.match(app, /Chessground\(\$\('board'\),\s*\{[^}]*blockTouchScroll:\s*true/);
});

test('the browser never starts a scroll or zoom from the board', () => {
  assert.match(css, /\.board\s*\{[^}]*touch-action:\s*none/);
});

test('a touch the phone cancels drops the dragged piece instead of leaving it stuck', () => {
  assert.match(app, /addEventListener\('touchcancel',[^\n]*cg\.cancelMove\(\)/);
});

test('no grey tap flash on the board (lichess cg-board rule)', () => {
  assert.match(css, /cg-board\s*\{[^}]*-webkit-tap-highlight-color:\s*transparent/);
});

test('on a phone the board is edge to edge with no blur behind it', () => {
  const phone = css.match(/@media \(max-width: 600px\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(phone, 'phone media query exists');
  assert.match(phone[1], /\.glass\s*\{[^}]*padding:\s*0[^}]*backdrop-filter:\s*none/);
  assert.match(phone[1], /\.board\s*\{[^}]*border-radius:\s*0/);
});
