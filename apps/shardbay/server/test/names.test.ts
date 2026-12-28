import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NAMES_EN } from '../../src/names.ts';
import { TRADERS } from '../src/world.ts';
import { PLANET_NAMES, SHIP_NAME_LENGTH, SHIP_NAMES } from '../src/rules.ts';

test('every planet and ship has an English name, and no two planets share one', () => {
  const planets = Object.values(PLANET_NAMES);
  for (const name of [...planets, ...SHIP_NAMES]) assert.ok(NAMES_EN[name], name);
  assert.equal(new Set(planets.map((name) => NAMES_EN[name])).size, planets.length);
});

test('the title font has every character the game writes; design/source/fonts.py cuts a new one', () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  const cut = new Set(read('public/fonts/title.txt'));
  const text = [...readdirSync(new URL('../../src', import.meta.url)).map((file) => `src/${file}`).filter((file) => /\.tsx?$/.test(file)), 'server/src/rules.ts'].map(read).join('');
  assert.deepEqual([...new Set(text.match(/[㐀-鿿]/g))].filter((letter) => !cut.has(letter)), []);
});

test('no two bots share a name', () => {
  assert.equal(new Set(SHIP_NAMES).size, SHIP_NAMES.length);
  assert.ok(SHIP_NAMES.length >= TRADERS);
});

test('a name given at the start fits the limit for names', () => {
  for (const name of SHIP_NAMES) assert.ok([...`${name}-999`].length <= SHIP_NAME_LENGTH, name);
});
