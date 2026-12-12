import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strategyFor } from '../../site/swrules.js';

const ORIGIN = 'https://dannyboybo123.github.io';

test('offline: code and pinned libraries from cache, puzzle data network-first, the database never cached', () => {
  assert.equal(strategyFor(`${ORIGIN}/chess-coach/app.js`, ORIGIN), 'stale-while-revalidate');  // updates reach the phone
  assert.equal(strategyFor('https://cdn.jsdelivr.net/npm/chessops@0.15.2/chess/+esm', ORIGIN), 'cache-first');
  assert.equal(strategyFor(`${ORIGIN}/chess-coach/data/puzzles.json`, ORIGIN), 'network-first');
  assert.equal(strategyFor(`${ORIGIN}/chess-coach/`, ORIGIN), 'network-first');
  assert.equal(strategyFor('https://btvqqtewuefuipeoqlou.supabase.co/rest/v1/chess_cards', ORIGIN), 'network-only');
});
