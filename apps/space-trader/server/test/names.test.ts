import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAMES_EN } from '../../src/names.ts';
import { PLANET_NAMES, SHIP_NAMES } from '../src/rules.ts';

test('every planet and ship has an English name, and no two planets share one', () => {
  const planets = Object.values(PLANET_NAMES).flat();
  for (const name of [...planets, ...SHIP_NAMES]) assert.ok(NAMES_EN[name], name);
  assert.equal(new Set(planets.map((name) => NAMES_EN[name])).size, planets.length);
});
