import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { State } from '../src/api-types.ts';
import { eventOf, STATS } from '../../src/track.ts';

const state = (me: object, ship: object) => ({ me: { name: '秘密船名', profit: 0, trips: 1, ...me }, ships: [{ craft: null, hold: 0, cargo: null, ...ship }] }) as unknown as State;

test('moves are counted with what is needed to read them, and nothing that tells who it was', () => {
  const before = state({}, {});
  assert.deepEqual(eventOf('depart', before, state({}, { cargo: { items: [] } })), { name: 'depart', data: { trip: 1, craft: 'starter', empty: false } });
  assert.deepEqual(eventOf('depart', before, state({ trips: 4 }, { craft: 'pirate' })), { name: 'depart', data: { trip: 4, craft: 'pirate', empty: true } });
  assert.deepEqual(eventOf('sell', before, state({ profit: 30 }, {})), { name: 'sell', data: { trip: 1, result: 'gain' } });
  assert.deepEqual(eventOf('sell', before, state({ profit: -5 }, {})), { name: 'sell', data: { trip: 1, result: 'loss' } });
  assert.deepEqual(eventOf('upgrade', before, state({}, { craft: 'freighter', hold: 1 })), { name: 'upgrade', data: { craft: 'freighter', level: 1 } });
  assert.deepEqual(eventOf('crate', before, { ...state({ trips: 3 }, { cargo: { items: [] } }), crates: 2 } as State), { name: 'crate', data: { trip: 3, left: 2 } });
  for (const action of ['name', 'look', 'auto', 'tutorial', 'summary']) assert.equal(eventOf(action, before, before), null);
  for (const action of ['depart', 'sell', 'upgrade', 'loan', 'crate']) assert.ok(!JSON.stringify(eventOf(action, before, before)).includes('秘密船名'));
});
test('what follows the # in an address, where an account can be, is left out', () => {
  assert.equal(STATS.attributes['data-exclude-hash'], 'true');
});
