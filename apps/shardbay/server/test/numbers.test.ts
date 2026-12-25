import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MARKDOWN, markdown, PLAN, planWithNumbers } from '../tools/numbers.ts';

test('the documents show the numbers the game uses (otherwise: npm run numbers)', () => {
  assert.equal(readFileSync(MARKDOWN, 'utf8'), markdown());
  const plan = readFileSync(PLAN, 'utf8');
  assert.equal(plan, planWithNumbers(plan));
});
