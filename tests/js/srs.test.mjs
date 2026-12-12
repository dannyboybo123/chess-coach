import { test } from 'node:test';
import assert from 'node:assert/strict';
import { next } from '../../site/srs.js';

const T = '2026-12-12';

test('a miss goes back to step 0, due tomorrow', () => {
  assert.deepEqual(next({ step: 2, due: T }, false, 9000, T), { step: 0, due: '2026-12-13' });
});

test('a slow right answer moves one step', () => {
  assert.deepEqual(next(null, true, 40000, T), { step: 0, due: '2026-12-13' });
  assert.deepEqual(next({ step: 0, due: T }, true, 40000, T), { step: 1, due: '2026-12-15' });
});

test('a right answer under 15 s skips a step', () => {
  assert.deepEqual(next({ step: 0, due: T }, true, 14000, T), { step: 2, due: '2026-12-19' });
});

test('step 3 means 21 days and stays there', () => {
  assert.deepEqual(next({ step: 2, due: T }, true, 30000, T), { step: 3, due: '2027-01-02' });
  assert.deepEqual(next({ step: 3, due: T }, true, 5000, T), { step: 3, due: '2027-01-02' });
});

test('a new puzzle solved first try under 15 s skips a step too', () => {
  assert.deepEqual(next(null, true, 9000, T), { step: 1, due: '2026-12-15' });
});
