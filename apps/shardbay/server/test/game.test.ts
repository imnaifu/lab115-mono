// Plays the game against a real Postgres (npm run dev:db), in a database of its own, with a clock
// the test moves by hand.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { connect, migrate, transaction } from '../src/db.ts';
import { announced, currentSeason, marketsOf,
  boardFor, historyFor, depart, fundsAt, depthIn, enterSeason, finishTutorial, medalOf, openCrate, readSummary, Refused, resetShip, sell, setAutoSell, settle, stateFor, borrow, trafficOf, upgrade, type Player, type Season, type Turn,
} from '../src/game.ts';
import { CRATE, crateBoxes, buySlots, type Craft, BATTERY, DEAREST, PRICE_POWER, isHome, saleOf, createEvents, eventAt, THEMES, costOf, firstTrip, flightCost, purseOf, seeded, slotsOf, LEAST_HOLD, RUSH, CRAFTS, CRAFT_IDS, GOODS, robberyChance, travelHours, turnOffset, UPGRADE_COST, planetOf, goodsAt, isStation, STATION, taxOf, type GoodId, type Item } from '../src/rules.ts';
import type { State } from '../src/api-types.ts';
import { ALL_IN_H, BOT_SLEEP_H, botSleepLeft, ensureSeason, humansToday, runPlanets, seasonEnd, tick, craftAt, CREW, PLANS, TRADERS } from '../src/world.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://shardbay:shardbay-dev@127.0.0.1:55442/shardbay';
const DATABASE = `shardbay_test_${process.pid}`;
const HOUR = 3_600_000;
let admin: pg.Client;
let pool: pg.Pool;
let season: Season;
const start = new Date('2026-12-21T00:00:00Z'); // a Monday
const random = seeded(11);
const at = (hours: number, dice: () => number = () => 0.99): Turn => ({ season, now: new Date(start.getTime() + hours * HOUR), random: dice });
const refuses = (code: string, move: Promise<unknown>) => assert.rejects(move, (error: unknown) => error instanceof Refused && error.code === code);

async function newPlayer(name: string, cash?: number): Promise<Player> {
  const { rows } = await pool.query<Player>("INSERT INTO players (kind, name, tutorial) VALUES ('human', $1, $2) RETURNING id, kind, name, look, tutorial", [name, cash === undefined ? 'new' : 'done']);
  await transaction(pool, (client) => enterSeason(client, rows[0], at(0), season.galaxy.start));
  if (cash !== undefined) await pool.query('UPDATE entries SET cash = $2 WHERE player_id = $1', [rows[0].id, cash]);
  return rows[0];
}
/** A good and somewhere that buys it, from where the tests' ships begin. */
function route(suits: (good: GoodId) => boolean = (good) => GOODS[good].base <= 100, from = season.galaxy.start): { good: GoodId; to: string } {
  for (const good of goodsAt(season.galaxy, from).filter(suits)) {
    const to = season.galaxy.planets.find(({ id }) => id !== from && goodsAt(season.galaxy, id).includes(good));
    if (to) return { good, to: to.id };
  }
  throw new Error('no such route');
}
const reload = async (player: Player) => (await pool.query<Player>('SELECT id, kind, name, look, tutorial FROM players WHERE id = $1', [player.id])).rows[0];

before(async () => {
  admin = new pg.Client(ADMIN_URL);
  await admin.connect();
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${DATABASE}`;
  pool = connect(url.href);
  await migrate(pool);
  await migrate(pool); // a second start changes nothing
  season = await ensureSeason(pool, start, random);
});
after(async () => {
  await pool.end();
  await admin.query(`DROP DATABASE ${DATABASE}`);
  await admin.end();
});

test('a newcomer has the money at once, and ranks from the first sale on', async () => {
  const player = await newPlayer('新人');
  const first = await stateFor(pool, at(0), player);
  assert.deepEqual([first.me.cash, first.me.tutorial], [500, 'new']);
  const ranked = async () => (await boardFor(pool, season, player, 'now')).rows.some((row) => row.me);
  assert.equal(await ranked(), false);
  const real = firstTrip({ season: first.season, ...(await marketsOf(pool, at(0))) }, first.ships[0], first.me.cash)!;
  assert.deepEqual(first.firstTrip, { to: real.to, good: real.good, hours: real.hours }, 'where to go, but not what it pays');
  const trip = { ...first.firstTrip!, qty: real.qty };
  await depart(pool, at(0), player, { ship: first.ships[0].id, to: trip.to, buy: [{ good: trip.good, qty: trip.qty }], maxCost: 500 });
  await sell(pool, at(trip.hours + 0.01), await reload(player), first.ships[0].id);
  const { me } = await stateFor(pool, at(trip.hours + 0.01), await reload(player));
  assert.deepEqual([me.tutorial, me.trips], ['done', 1]);
  assert.equal(await ranked(), true);
});
test('a player sees current prices only where the ship is docked, and none in flight', async () => {
  const player = await newPlayer('看价', 3000);
  const here = season.galaxy.start;
  const { good, to: there } = route((each) => GOODS[each].size === 1);
  const docked = await stateFor(pool, at(1), player);
  const seen = ({ prices, flows, funds, season: { coef } }: typeof docked) => [prices, flows, funds, coef].map((each) => Object.keys(each));
  assert.deepEqual(seen(docked), [[here], [here], [here], [here]]);
  assert.equal(docked.firstTrip, null, 'only for newcomers');
  await historyFor(pool, at(1), player, here);
  await depart(pool, at(1), player, { ship: docked.ships[0].id, to: there, buy: [{ good, qty: 5 }] });
  const flying = await stateFor(pool, at(1.01), player);
  assert.deepEqual(seen(flying), [[], [], [], []]);
  assert.deepEqual(Object.keys(flying.ships[0].cargo!), ['items'], 'no estimate that would tell the price there');
  const hours = travelHours(planetOf(season.galaxy, here), planetOf(season.galaxy, there));
  assert.deepEqual(seen(await stateFor(pool, at(1.01 + hours), player)), [[there], [there], [there], [there]]);
});
test('prices elsewhere are as old as the flight there is long, and freshen on the way', async () => {
  const player = await newPlayer('旧闻', 3000);
  const here = season.galaxy.start;
  const { good, to: there } = route((each) => GOODS[each].size === 1);
  const away = (from: string, to: string) => travelHours(planetOf(season.galaxy, from), planetOf(season.galaxy, to));
  const hours = away(here, there);
  // A reading every 10 minutes from the 40th hour on, each price telling when it was read.
  const minutes = Array.from({ length: 6 * 12 }, (_, i) => i * 10);
  for (const minute of minutes) {
    const prices = Object.fromEntries(season.galaxy.planets.map(({ id }) => [id, { [good]: minute }]));
    await pool.query('INSERT INTO price_history (season_id, at, prices) VALUES ($1, $2, $3)', [season.id, at(40 + minute / 60).now, JSON.stringify(prices)]);
  }
  try {
    const heardAt = async (hour: number) => {
      const { heard, prices } = await stateFor(pool, at(hour), player);
      for (const [planet, each] of Object.entries(heard)) {
        const { times, prices: past } = await historyFor(pool, at(hour), player, planet);
        assert.deepEqual([times.at(-1), past[good].at(-1)], [each.at, each.prices[good]], 'the chart ends where the price is from');
      }
      for (const [planet, each] of Object.entries(heard)) assert.equal(each.prices[good], Math.round((each.at - at(40).now.getTime()) / 60_000), planet);
      return { heard, docked: Object.keys(prices), age: (planet: string) => (at(hour).now.getTime() - heard[planet].at) / 3_600_000 };
    };
    assert.deepEqual(Object.keys((await heardAt(40.01)).heard), [], 'no news from before the first reading');
    for (const { id } of season.galaxy.planets) if (id !== here) assert.deepEqual((await historyFor(pool, at(40.01), player, id)).times, [], id);
    const docked = await heardAt(48);
    assert.deepEqual(Object.keys(docked.heard).sort(), season.galaxy.planets.map(({ id }) => id).filter((id) => id !== here).sort());
    for (const planet of Object.keys(docked.heard)) assert.ok(docked.age(planet) >= away(here, planet) - 1e-6 && docked.age(planet) < away(here, planet) + 1 / 6 + 1e-6, planet);
    await depart(pool, at(48), player, { ship: (await stateFor(pool, at(48), player)).ships[0].id, to: there, buy: [{ good, qty: 1 }] });
    const nearly = await heardAt(48 + hours * 0.9);
    assert.deepEqual(nearly.docked, [], 'nothing current in flight');
    assert.ok(nearly.age(there) >= hours * 0.1 - 1e-6 && nearly.age(there) < hours * 0.1 + 1 / 6 + 1e-6, `${nearly.age(there)} for a flight of ${hours}`);
    for (const planet of Object.keys(docked.heard)) assert.ok(nearly.heard[planet].at >= docked.heard[planet].at, `${planet} never gets older`);
  } finally {
    await pool.query('DELETE FROM price_history WHERE season_id = $1 AND at >= $2', [season.id, at(40).now]);
  }
});
test('skipping the guide changes nothing else, however often it is tapped', async () => {
  const player = await newPlayer('跳过');
  await Promise.all([1, 2, 3].map(() => finishTutorial(pool, player)));
  const { me } = await stateFor(pool, at(0), await reload(player));
  assert.deepEqual([me.cash, me.profit, me.trips, me.tutorial], [500, 0, 0, 'done']);
});

test('buy, fly, and sell: money and market add up', async () => {
  const player = await newPlayer('阿明', 3000);
  const here = season.galaxy.start;
  const { good, to: there } = route((each) => GOODS[each].size === 1);
  const before = await stateFor(pool, at(1), player);
  const ship = before.ships[0].id;
  const cost = costOf(good, before.prices[here][good], 10, depthIn(season, here)) + flightCost(travelHours(planetOf(season.galaxy, here), planetOf(season.galaxy, there)));
  assert.ok(cost < 3000, `${good} ${before.prices[here][good]}`);
  await refuses('hold_full', depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: 21 }] }));
  await refuses('bad_cargo', depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: 1.5 }] }));
  await refuses('bad_cargo', depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: -5 }] }));
  const unsold = season.galaxy.goods.find((each) => !goodsAt(season.galaxy, here).includes(each))!;
  await refuses('bad_cargo', depart(pool, at(1), player, { ship, to: there, buy: [{ good: unsold, qty: 1 }] }));
  const unwilling = season.galaxy.planets.find(({ id }) => id !== here && !goodsAt(season.galaxy, id).includes(good))!.id;
  await refuses('not_wanted', depart(pool, at(1), player, { ship, to: unwilling, buy: [{ good, qty: 1 }] }));
  await refuses('bad_destination', depart(pool, at(1), player, { ship, to: here, buy: [{ good, qty: 1 }] }));
  await refuses('price_moved', depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: 10 }], maxCost: cost - 5 }));
  const distance = travelHours(planetOf(season.galaxy, here), planetOf(season.galaxy, there));
  // A battery just short of the trip: refused, and nothing is bought. A little later in port it will do.
  await pool.query('UPDATE ships SET charge = $2, charge_at = $3 WHERE id = $1', [ship, distance - 0.2, at(0.95).now]);
  await refuses('no_charge', depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: 10 }] }));
  assert.equal((await stateFor(pool, at(1), player)).me.cash, 3000);
  await pool.query('UPDATE ships SET charge_at = $2 WHERE id = $1', [ship, at(0.6).now]);
  await depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: 10 }], maxCost: cost + 1 });
  const { battery } = (await stateFor(pool, at(1), player)).ships[0];
  assert.ok(Math.abs(battery.charge - 0.2) < 1e-6, `${battery.charge}`);
  assert.equal(battery.at, at(1 + distance).now.getTime(), 'it charges from landing on');
  await refuses('flying', depart(pool, at(1), player, { ship, to: here, buy: [{ good, qty: 1 }] }));

  const flying = await stateFor(pool, at(1), player);
  const { prices: moved } = await marketsOf(pool, at(1));
  assert.ok(Math.abs(3000 - flying.me.cash - cost) <= 1);
  assert.ok(moved[here][good] > before.prices[here][good]);
  const hours = travelHours(planetOf(season.galaxy, here), planetOf(season.galaxy, there));
  await refuses('flying', sell(pool, at(1 + hours - 0.01), player, ship));
  await sell(pool, at(1 + hours), player, ship);
  const { me, ships } = await stateFor(pool, at(1 + hours), player);
  assert.equal(me.cash, 3000 + me.profit);
  assert.equal(ships[0].lastSale!.profit, me.profit);
  await refuses('empty', sell(pool, at(1 + hours), player, ship));
});

test('food and gel arrive whole, however long the trip', async () => {
  const good: GoodId = 'gel';
  const player = await newPlayer('不坏', 90_000);
  const { id: ship } = (await stateFor(pool, at(3), player)).ships[0];
  await pool.query('UPDATE ships SET planet = $2 WHERE id = $1', [ship, STATION.id]);
  const to = season.galaxy.planets.find(({ id }) => id !== STATION.id && goodsAt(season.galaxy, id).includes(good))!.id;
  await depart(pool, at(3), player, { ship, to, buy: [{ good, qty: 8 }] });
  const { ships } = await stateFor(pool, at(8), player);
  assert.deepEqual([ships[0].flight, ships[0].cargo!.items.map(({ qty }) => qty)], [null, [8]]);
});

test('two taps at once buy only once', async () => {
  const player = await newPlayer('手快', 1000);
  const ship = (await stateFor(pool, at(2), player)).ships[0].id;
  const { good, to } = route();
  const move = { ship, to, buy: [{ good, qty: 5 }] };
  const results = await Promise.allSettled([1, 2, 3, 4].map(() => depart(pool, at(2), player, move)));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal((await pool.query('SELECT 1 FROM trades WHERE player_id = $1', [player.id])).rowCount, 1);
});

test("nobody can touch another player's ship", async () => {
  const [mine, theirs] = [await newPlayer('甲', 1000), await newPlayer('乙', 1000)];
  const ship = (await stateFor(pool, at(2), theirs)).ships[0].id;
  await refuses('no_ship', upgrade(pool, at(2), mine, ship, 'freighter'));
  await refuses('no_ship', sell(pool, at(2), mine, ship));
});

test('a pirate ship robs whoever is on its lane, either way, once a trip, until its hold is full', async () => {
  const { good } = route((each) => GOODS[each].size === 1);
  const home = planetOf(season.galaxy, season.galaxy.start);
  const far = season.galaxy.planets.filter(({ id }) => id !== home.id && goodsAt(season.galaxy, id).includes(good)).sort((a, b) => travelHours(home, b) - travelHours(home, a))[0];
  const fly = async (name: string, hour: number, craft: string | null, qty: number, dice = 0, back = false) => {
    const player = await newPlayer(name, 20_000);
    const ship = (await stateFor(pool, at(hour), player)).ships[0].id;
    if (craft) await upgrade(pool, at(hour), player, ship, craft);
    if (back) await pool.query('UPDATE ships SET planet = $2 WHERE id = $1', [ship, far.id]);
    await depart(pool, at(hour, () => dice), player, { ship, to: back ? home.id : far.id, ...(qty ? { buy: [{ good, qty }] } : {}) });
    // What is really aboard, which its owner only learns on landing; and what the owner is told.
    const real = async (_later: number) => { const { items, notes } = (await pool.query('SELECT items, notes FROM ships WHERE id = $1', [ship])).rows[0]; return { cargo: items && { items: items as Item[] }, notes }; };
    return Object.assign(real, { odds: async (later: number) => (await stateFor(pool, at(later), player)).ships[0].flight!.odds, told: async (later: number) => { const { cargo, notes } = (await stateFor(pool, at(later), player)).ships[0]; return [cargo?.items[0].qty, notes.map(({ kind }) => kind)]; } });
  };
  const plain = await fly('遇劫', 40, 'freighter', 20);
  const hunter = await fly('黑帆', 40.1, 'pirate', 0);
  assert.deepEqual([(await plain(40.1)).cargo!.items[0].qty, (await plain(40.1)).notes], [14, [{ kind: 'plundered', goods: [{ good, qty: 6 }], who: '黑帆' }]]);
  assert.deepEqual([(await hunter(40.1)).cargo!.items.map(({ qty, cost }: Item) => [qty, cost]), (await hunter(40.1)).notes], [[[6, 0]], [{ kind: 'raided', goods: [{ good, qty: 6 }], who: '遇劫' }]]);
  // Both see how likely it was, and not whether it happened.
  const chance = robberyChance(home.id, far.id, 'freighter');
  assert.deepEqual([await plain.odds(40.1), await hunter.odds(40.1)].map((odds) => odds!.toFixed(6)), [chance, chance].map((odds) => odds.toFixed(6)));
  // Neither owner is told before landing.
  assert.deepEqual([await plain.told(40.1), await hunter.told(40.1)], [[20, []], [undefined, []]]);
  // Another pirate ship, the other way: the first victim isn't robbed again, nor is a pirate.
  const second = await fly('红帆', 40.2, 'pirate', 0, 0, true);
  assert.equal((await plain.odds(40.2))!.toFixed(6), (1 - (1 - chance) ** 2).toFixed(6), 'its odds rise as if it had not been robbed yet');
  assert.equal(await second.odds(40.2), 0);
  assert.deepEqual([(await second(40.2)).cargo, (await plain(40.2)).cargo!.items[0].qty], [null, 14]);
  // Whoever takes off later meets both; the one that left first robs, once. Good luck gets a ship through.
  const late = await fly('后来', 40.3, 'freighter', 35);
  assert.equal((await late(40.3)).cargo!.items[0].qty, 24);
  const lucky = await fly('走运', 40.4, 'freighter', 35, 0.99);
  assert.equal((await lucky(40.4)).cargo!.items[0].qty, 35);
  // 6 + 11 aboard, 28 slots: the next one gives what fits.
  const full = await fly('装满', 40.5, 'freighter', 35);
  assert.deepEqual([(await hunter(40.5)).cargo!.items[0].qty, (await full(40.5)).cargo!.items[0].qty], [CRAFTS.pirate.holds[1], 24]);
  // Nothing appears or vanishes on the way.
  assert.equal((await plain(40.5)).cargo!.items[0].qty, 14);
  assert.deepEqual([await plain.told(40.5), await full.told(40.5), await hunter.told(40.5)], [[20, []], [35, []], [undefined, []]]);
  assert.deepEqual([await plain.told(49), await hunter.told(49)], [[14, ['plundered']], [CRAFTS.pirate.holds[1], ['raided', 'raided', 'raided']]]);
  // With room for 14: whoever left first gives first, the smuggler 8 and the freighter what still fits. The starter ship between them is left alone.
  const sly = await fly('面罩', 50, 'smuggler', 26);
  const novice = await fly('开局', 50.1, null, 20);
  const heavy = await fly('大船', 50.2, 'freighter', 35);
  const half = await fly('半满', 50.3, 'pirate', 14);
  assert.deepEqual(await Promise.all([sly, novice, heavy].map(async (ship) => (await ship(50.3)).cargo!.items[0].qty)), [18, 20, 29]);
  // Nor does it count in anybody's odds, whichever of the two takes off later.
  assert.deepEqual([await novice.odds(50.3), (await half.odds(50.3))!.toFixed(6)], [0, (1 - (1 - chance) ** 2).toFixed(6)]);
  const later = await fly('晚走', 50.4, null, 20);
  assert.deepEqual([(await later(50.4)).cargo!.items[0].qty, (await later(50.4)).notes, await later.odds(50.4)], [20, [], 0]);
});

test('a pirate ship buys only half a hold, loot aboard included, but flies with more', async () => {
  const { good, to } = route((each) => GOODS[each].size === 1);
  const player = await newPlayer('半舱', 20_000);
  const ship = (await stateFor(pool, at(55), player)).ships[0].id;
  await upgrade(pool, at(55), player, ship, 'pirate');
  await refuses('loot_room', depart(pool, at(55), player, { ship, to, buy: [{ good, qty: 15 }] }));
  await pool.query('UPDATE ships SET items = $2 WHERE id = $1', [ship, JSON.stringify([{ good, qty: 20, cost: 0 }])]);
  await refuses('loot_room', depart(pool, at(55), player, { ship, to, buy: [{ good, qty: 1 }] }));
  await depart(pool, at(55), player, { ship, to });
  assert.equal((await stateFor(pool, at(55), player)).ships[0].cargo!.items[0].qty, 20);
});

test('customs takes part of a caught smuggler\'s cargo, once, and nobody else\'s', async () => {
  const { good, to } = route((each) => GOODS[each].size === 1);
  for (const [craft, dice, expected] of [['smuggler', 0, 14], ['smuggler', 0.99, 20], ['freighter', 0, 20]] as const) {
    const player = await newPlayer('过关', 20_000);
    const ship = (await stateFor(pool, at(60), player)).ships[0].id;
    await upgrade(pool, at(60), player, ship, craft);
    await depart(pool, at(60), player, { ship, to, buy: [{ good, qty: 20 }] });
    for (const hour of [65, 66]) {
      const { cargo, notes } = (await stateFor(pool, at(hour, () => dice), player)).ships[0];
      assert.equal(cargo!.items[0].qty, expected);
      assert.equal(notes.filter((note) => note.kind === 'seized').length, expected < 20 ? 1 : 0);
    }
    const before = await stateFor(pool, at(66), player);
    assert.deepEqual(Object.keys(before.prices), [to]);
    await sell(pool, at(66), player, ship);
    const { me } = await stateFor(pool, at(66), player);
    // Only a smuggler sells untaxed.
    const gain = me.cash - before.me.cash;
    const off = (rate: number) => Math.abs(gain - saleOf(good, before.prices[to][good], expected, depthIn(season, to), before.funds[to], rate).revenue);
    assert.ok(craft === 'smuggler' ? off(0) < off(taxOf(good, to)) : off(taxOf(good, to)) < off(0), `${craft} ${gain}`);
  }
});

/** Puts goods in customs' hands, or takes everything out of them. */
const holds = async (goods: Partial<Record<GoodId, number>>) => {
  await pool.query('DELETE FROM seized WHERE season_id = $1', [season.id]);
  for (const [good, boxes] of Object.entries(goods)) await pool.query('INSERT INTO seized (season_id, good, boxes) VALUES ($1, $2, $3)', [season.id, good, boxes]);
};
/** Docked at the station with `items` aboard. */
async function atStation(name: string, cash: number, items: object[] = [], craft: Craft | null = null, hold = 0): Promise<{ player: Player; ship: number }> {
  const player = await newPlayer(name, cash);
  const { rows: [{ id }] } = await pool.query<{ id: number }>('UPDATE ships SET planet = $2, items = $3, craft = $4, hold = $5 WHERE player_id = $1 RETURNING id', [player.id, STATION.id, items.length ? JSON.stringify(items) : null, craft, hold]);
  return { player, ship: id };
}
test('what customs takes is all there is in the crates, whoever it was taken from', async () => {
  await holds({});
  const { good, to } = route();
  for (let round = 1; round <= 2; round++) {
    const player = await newPlayer(`没收${round}`, 5000);
    const { rows: [{ id }] } = await pool.query<{ id: number }>("UPDATE ships SET craft = 'smuggler', hold = 1, planet = $2 WHERE player_id = $1 RETURNING id", [player.id, season.galaxy.start]);
    await depart(pool, at(0), player, { ship: id, to, buy: [{ good, qty: 10 }], maxCost: 5000 });
    await setAutoSell(pool, at(9, () => 0), player, id, 'ask');
    const { ships: [ship] } = await stateFor(pool, at(9), player);
    const taken = ship.notes.flatMap((note) => (note.kind === 'seized' ? note.goods : []));
    assert.deepEqual(taken, [{ good, qty: 3 }]);
    const { rows } = await pool.query('SELECT good, boxes FROM seized WHERE season_id = $1', [season.id]);
    assert.deepEqual(rows, [{ good, boxes: 3 * round }]);
  }
});
test('a crate is paid for before anybody knows what is in it, and goes to another planet before it is sold', async () => {
  await holds({ blaster: crateBoxes('blaster') * 2 + 1, relic: 1 });
  const { player, ship } = await atStation('拆箱', 2000, [{ good: 'blaster', qty: 2, cost: 100 }]);
  const now = at(1, () => 0);
  const seen = await stateFor(pool, now, player);
  assert.equal(seen.crates, 3);
  assert.ok(!JSON.stringify(seen).includes('seized'), 'nor can it be read off the answer');
  // Not off the state, which rounds it to some 20 credits.
  const treasury = async () => (await fundsAt(pool, now, STATION.id, false)) * purseOf(depthIn(season, STATION.id));
  const purse = await treasury();
  await openCrate(pool, now, player, ship);
  const boxes = crateBoxes('blaster');
  const after = await stateFor(pool, now, player);
  assert.deepEqual([after.me.cash, after.crates], [2000 - CRATE.price, 2]);
  assert.ok(Math.abs((await treasury()) - purse - CRATE.price) < 1, 'the station has the money');
  assert.deepEqual(after.ships[0].cargo!.items, [{ good: 'blaster', qty: 2 + boxes, cost: 100 + CRATE.price, fresh: { qty: boxes, cost: CRATE.price } }]);

  // The two from elsewhere can be sold here, the ones from the crate can't.
  await sell(pool, now, player, ship);
  const left = await stateFor(pool, now, player);
  assert.deepEqual(left.ships[0].cargo!.items, [{ good: 'blaster', qty: boxes, cost: CRATE.price, fresh: { qty: boxes, cost: CRATE.price } }]);
  assert.deepEqual(left.ships[0].lastSale!.items.map(({ qty }) => qty), [2]);
  await refuses('just_opened', sell(pool, now, player, ship));
  await refuses('just_opened', sell(pool, now, player, ship, 'blaster'));

  // Once it has flown it is cargo like any other, at the station too.
  const { to } = route((each) => each === 'blaster', STATION.id);
  await depart(pool, now, player, { ship, to, maxCost: 100 });
  assert.ok(!('fresh' in (await stateFor(pool, now, player)).ships[0].cargo!.items[0]));
  await depart(pool, at(12), player, { ship, to: STATION.id, maxCost: 100 });
  await sell(pool, at(24), player, ship);
  assert.equal((await stateFor(pool, at(24), player)).ships[0].cargo, null);
});
test('no crate without room, money, stock, or the station', async () => {
  await holds({ rime: crateBoxes('rime') - 1 });
  const { player, ship } = await atStation('空手', 5000);
  await refuses('no_crates', openCrate(pool, at(1), player, ship)); // one box short of a crate
  await holds({ rime: crateBoxes('rime') });
  const full = await atStation('满舱', 5000, [{ good: 'rime', qty: LEAST_HOLD - CRATE.slots + 1, cost: 10 }]);
  await refuses('crate_room', openCrate(pool, at(1), full.player, full.ship));
  const pirate = await atStation('半舱', 5000, [{ good: 'rime', qty: buySlots({ craft: 'pirate', hold: 1 }) - CRATE.slots + 1, cost: 10 }], 'pirate', 1);
  await refuses('loot_room', openCrate(pool, at(1), pirate.player, pirate.ship));
  const poor = await atStation('差一块', CRATE.price - 1);
  await refuses('no_money', openCrate(pool, at(1), poor.player, poor.ship));
  const away = await newPlayer('不在站里', 5000);
  await refuses('no_crates_here', openCrate(pool, at(1), away, (await stateFor(pool, at(1), away)).ships[0].id));
  await refuses('no_ship', openCrate(pool, at(1), away, ship));
  // One left, and two after it at the same moment.
  const other = await atStation('同时', 5000);
  const outcomes = await Promise.allSettled([openCrate(pool, at(1), player, ship), openCrate(pool, at(1), other.player, other.ship)]);
  assert.deepEqual(outcomes.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
  assert.equal((await stateFor(pool, at(1), player)).crates, 0);
});
test('selling by itself on arrival, or waiting for the player', async () => {
  const { good, to } = route((each) => GOODS[each].size <= 2);
  for (const mode of ['now', 'ask'] as const) {
    const player = await newPlayer('省心', 5000);
    const ship = (await stateFor(pool, at(4), player)).ships[0].id;
    await depart(pool, at(4), player, { ship, to, buy: [{ good, qty: 10 }] });
    await setAutoSell(pool, at(4), player, ship, mode);
    await refuses('bad_mode', setAutoSell(pool, at(4), player, ship, 'profit'));
    await settle(pool, at(13), player);
    const state = await stateFor(pool, at(13), player);
    assert.equal(state.ships[0].cargo === null, mode === 'now');
    assert.equal(state.ships[0].lastSale?.auto ?? null, mode === 'now' ? true : null);
  }
});

test('everyone begins somewhere else', async () => {
  // A week of its own, so that no other test's ships are counted.
  const { rows: [week] } = await pool.query<Season>("INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) SELECT starts_at + interval '70 days', ends_at + interval '70 days', galaxy, news, depth, luck_at FROM seasons WHERE id = $1 RETURNING *", [season.id]);
  const turn: Turn = { ...at(1), season: week, random: seeded(8) };
  const planets = week.galaxy.planets.filter(({ id }) => !isStation(id));
  for (let i = 0; i < planets.length * 2; i++) {
    const { rows } = await pool.query<Player>("INSERT INTO players (kind, name, tutorial) VALUES ('human', '散开', 'done') RETURNING id, kind, name, look, tutorial");
    await transaction(pool, (client) => enterSeason(client, rows[0], turn));
  }
  const { rows } = await pool.query<{ planet: string; ships: number }>('SELECT planet, count(*)::integer AS ships FROM ships WHERE season_id = $1 GROUP BY planet', [week.id]);
  assert.deepEqual(rows.map((row) => row.planet).sort(), planets.map(({ id }) => id).sort());
  assert.ok(rows.every((row) => row.ships === 2));
  await pool.query('DELETE FROM players WHERE name = $1', ['散开']);
  await pool.query('DELETE FROM seasons WHERE id = $1', [week.id]);
});

test('upgrades, one ship each, and the way back from broke', async () => {
  const player = await newPlayer('大户', 20000);
  const ship = (await stateFor(pool, at(5), player)).ships[0].id;
  await upgrade(pool, at(5), player, ship, 'freighter');
  await refuses('bad_craft', upgrade(pool, at(5), player, ship, 'cash = 9, hold'));
  await refuses('not_broke', borrow(pool, at(5), player));
  await assert.rejects(pool.query('INSERT INTO ships (player_id, season_id, planet) SELECT player_id, season_id, planet FROM ships WHERE id = $1', [ship]), /ships_by_owner/);
  await pool.query('UPDATE entries SET cash = 100 WHERE player_id = $1', [player.id]);
  await refuses('no_money', upgrade(pool, at(5), player, ship, 'freighter'));
  const state = await stateFor(pool, at(5), player);
  assert.deepEqual([state.me.cash, state.me.profit, state.ships.length, state.ships[0].hold, state.me.canBorrow], [100, 0, 1, 1, true]);
  await borrow(pool, at(5), player);
  await refuses('not_broke', borrow(pool, at(5), player));
  const owing = (await stateFor(pool, at(5), player)).me;
  assert.deepEqual([owing.cash, owing.debt, owing.profit, owing.canBorrow], [400, 300, 0, false]);
  // Borrowed money buys no ship, however much there is of it, but a second loan is there for whoever loses the first.
  await pool.query('UPDATE entries SET cash = 9000 WHERE player_id = $1', [player.id]);
  await refuses('in_debt', upgrade(pool, at(5), player, ship, 'freighter'));
  await pool.query('UPDATE entries SET cash = 0 WHERE player_id = $1', [player.id]);
  await borrow(pool, at(5), player);
  // Half of each sale goes to the debt until it is paid, and the profit is what it would have been without.
  const { good, to } = route();
  await pool.query('UPDATE entries SET debt = 500 WHERE player_id = $1', [player.id]);
  for (const [qty, hour] of [[2, 6], [GOODS[good].base * 20 > 4000 ? 5 : 20, 7]]) {
    await pool.query('UPDATE ships SET planet = $2, items = $3 WHERE id = $1', [ship, to, JSON.stringify([{ good, qty, cost: 10 }])]);
    const before = (await stateFor(pool, at(hour), player)).me;
    await sell(pool, at(hour), player, ship);
    const after = (await stateFor(pool, at(hour), player)).me;
    const income = after.profit - before.profit + 10;
    assert.equal(before.debt - after.debt, Math.min(before.debt, Math.floor(income / 2)));
    assert.equal(after.cash - before.cash, income - (before.debt - after.debt));
  }
});

test('an event moves its planet from its hour on, and nobody hears of it before it is announced', async () => {
  // A season of its own, far off, so that nothing else here sees it move on.
  const { rows: [bare] } = await pool.query<Season>("INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) SELECT starts_at + interval '140 days', ends_at + interval '140 days', galaxy, '[]', depth, starts_at + interval '140 days' FROM seasons WHERE id = $1 RETURNING *", [season.id]);
  await pool.query('INSERT INTO markets (season_id, planet, good, luck, level, level_at) SELECT $1, planet, good, 0, 1, $2 FROM markets WHERE season_id = $3', [bare.id, bare.starts_at, season.id]);
  await pool.query('INSERT INTO planets (season_id, planet, funds_at) SELECT $1, planet, $2 FROM planets WHERE season_id = $3', [bare.id, bare.starts_at, season.id]);
  const start = bare.starts_at.getTime();
  const week: Season = { ...bare, news: createEvents(bare.galaxy, start, bare.ends_at.getTime(), seeded(4)) };
  const seen = { stock: 0, make: 0, need: 0 };
  let before: Awaited<ReturnType<typeof marketsOf>>['prices'] | null = null;
  for (let hour = 1; hour <= 100; hour++) {
    const turn = { season: week, now: new Date(start + hour * HOUR), random };
    await transaction(pool, (client) => runPlanets(client, turn));
    const known = announced(turn);
    assert.deepEqual(known.filter((item) => item.announceAt > turn.now.getTime() || item.endAt <= turn.now.getTime()), []);
    const { flows, prices } = await marketsOf(pool, turn);
    for (const item of known) {
      const { what: side } = THEMES[item.kind];
      const on = item.startAt <= turn.now.getTime();
      if (side === 'stock') {
        // Once, in the hour it starts; a price can't go past the dearest there is.
        const [good] = item.goods;
        if (!before || item.startAt <= turn.now.getTime() - HOUR) continue;
        const [was, is] = [before[item.planet][good], prices[item.planet][good]];
        const due = Math.min(DEAREST * GOODS[good].base, was * Math.exp(-item.shift * PRICE_POWER));
        assert.ok(Math.abs(Math.log(is / due)) < 0.35, `${item.kind} ${good} ${was} ${is}`);
        seen.stock++;
        continue;
      }
      const { make, inputs, wants } = flows[item.planet][item.goods[0]];
      const moved = Math.log(side === 'need' ? wants : make / inputs);
      // Ordinary wandering and wealth are small beside it.
      assert.ok(Math.abs(moved - eventAt(known, item.planet, item.goods[0], side, turn.now.getTime())) < (side === 'need' ? 1e-9 : 0.65), `${item.kind} ${on} ${moved} ${item.shift}`);
      if (on) seen[side]++;
    }
    before = prices;
  }
  assert.ok(seen.stock > 0 && seen.make > 0 && seen.need > 0, JSON.stringify(seen));
  await pool.query('DELETE FROM markets WHERE season_id = $1', [week.id]);
  await pool.query('DELETE FROM planets WHERE season_id = $1', [week.id]);
  await pool.query('DELETE FROM seasons WHERE id = $1', [week.id]);
});

test('planets change their output one after another, each once an hour', async () => {
  const { rows: [week] } = await pool.query<Season>("INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) SELECT starts_at + interval '210 days', ends_at + interval '210 days', galaxy, '[]', depth, starts_at + interval '210 days' FROM seasons WHERE id = $1 RETURNING *", [season.id]);
  await pool.query('INSERT INTO markets (season_id, planet, good, luck, level, level_at) SELECT $1, planet, good, 0, 1, $2 FROM markets WHERE season_id = $3', [week.id, week.starts_at, season.id]);
  await pool.query('INSERT INTO planets (season_id, planet, funds_at) SELECT $1, planet, $2 FROM planets WHERE season_id = $3', [week.id, week.starts_at, season.id]);
  // An hour at a time, until some good somewhere is far off.
  const dice = seeded(5);
  const { planets } = week.galaxy;
  const lucks = async () => Object.fromEntries((await pool.query<{ planet: string; luck: string }>("SELECT planet, string_agg(luck::text, ' ' ORDER BY good) AS luck FROM markets WHERE season_id = $1 GROUP BY planet", [week.id])).rows.map((row) => [row.planet, row.luck]));
  const changes: Record<string, number[]> = Object.fromEntries(planets.map(({ id }) => [id, []]));
  let before = await lucks();
  for (let minute = 1; minute <= 180; minute++) {
    await transaction(pool, (client) => runPlanets(client, { season: week, now: new Date(week.starts_at.getTime() + minute * 60_000), random: dice }));
    const after = await lucks();
    for (const { id } of planets) if (after[id] !== before[id]) changes[id].push(minute);
    before = after;
  }
  for (const { id } of planets) {
    const minute = turnOffset(planets, id) / 60_000;
    assert.deepEqual(changes[id], minute ? [minute, 60 + minute, 120 + minute] : [60, 120, 180], id);
  }
  for (const table of ['markets', 'planets']) await pool.query(`DELETE FROM ${table} WHERE season_id = $1`, [week.id]);
  await pool.query('DELETE FROM seasons WHERE id = $1', [week.id]);
});

test('each kind of ship has its own speed, and the battery goes by the distance', async () => {
  const { good, to } = route((each) => GOODS[each].size === 1);
  const way = travelHours(planetOf(season.galaxy, season.galaxy.start), planetOf(season.galaxy, to));
  for (const craft of ['freighter', 'smuggler', 'pirate'] as const) {
    const player = await newPlayer('换船', 30_000);
    const ship = (await stateFor(pool, at(5), player)).ships[0].id;
    for (let level = 0; level < 3; level++) await upgrade(pool, at(5), player, ship, craft);
    await refuses('max_level', upgrade(pool, at(5), player, ship, craft));
    await depart(pool, at(5), player, { ship, to, buy: [{ good, qty: 5 }] });
    const { flight, battery, hold } = (await stateFor(pool, at(5), player)).ships[0];
    assert.equal(hold, 3);
    assert.ok(Math.abs((flight!.arriveAt - flight!.departAt) / HOUR - way * CRAFTS[craft].time) < 0.001);
    assert.ok(Math.abs(battery.charge - (BATTERY.hours - way)) < 0.001, `${battery.charge}`);
  }
  // Another kind only by way of the first ship, which pays half of the old one.
  const player = await newPlayer('反悔', 30_000);
  const ship = (await stateFor(pool, at(5), player)).ships[0].id;
  for (let level = 0; level < 3; level++) await upgrade(pool, at(5), player, ship, 'freighter');
  const before = (await stateFor(pool, at(5), player)).me.cash;
  await refuses('other_craft', upgrade(pool, at(5), player, ship, 'pirate'));
  await resetShip(pool, at(5), player, ship);
  const plain = await stateFor(pool, at(5), player);
  assert.deepEqual([plain.me.cash - before, plain.ships[0].craft, plain.ships[0].hold], [8250, null, 0]);
  await refuses('no_craft', resetShip(pool, at(5), player, ship));
  await upgrade(pool, at(5), player, ship, 'pirate');
  const after = await stateFor(pool, at(5), player);
  assert.deepEqual([after.me.cash - before, after.ships[0].craft, after.ships[0].hold], [7250, 'pirate', 1]);
});

test('a mixed hold: sizes count, goods sell one by one, and what a planet does not buy stays aboard', async () => {
  const { galaxy } = season;
  const { start: from, planets } = galaxy;
  const lasting = (planet: string) => goodsAt(galaxy, planet);
  const wants = (planet: string, good: GoodId) => goodsAt(galaxy, planet).includes(good);
  const ofSize = (size: number) => lasting(from).filter((good) => GOODS[good].size === size);
  const [small, big, to] = ofSize(1).flatMap((one) => ofSize(2).flatMap((two) => planets.filter(({ id }) => id !== from && wants(id, one) && wants(id, two)).map(({ id }) => [one, two, id] as const)))
    .find(([one, two, there]) => planets.some(({ id }) => id !== there && !wants(id, one) && lasting(there).some((good) => good !== two && wants(id, good))))!;
  // From there on with the small ones and something new, to a planet that buys only the new one.
  const [next, added] = planets.filter(({ id }) => id !== to && !wants(id, small)).flatMap(({ id }) => lasting(to).filter((good) => good !== big && wants(id, good)).map((good) => [id, good] as const))[0];
  const player = await newPlayer('混装', 90_000);
  const ship = (await stateFor(pool, at(6), player)).ships[0].id;
  await refuses('hold_full', depart(pool, at(6), player, { ship, to, buy: [{ good: small, qty: 5 }, { good: big, qty: 8 }] }));
  await refuses('bad_cargo', depart(pool, at(6), player, { ship, to, buy: [{ good: small, qty: 1 }, { good: small, qty: 1 }] }));
  await refuses('bad_cargo', depart(pool, at(6), player, { ship, to, buy: 'everything' }));
  await depart(pool, at(6), player, { ship, to, buy: [{ good: small, qty: 6 }, { good: big, qty: 7 }] });
  let state = await stateFor(pool, at(15), player);
  assert.equal(slotsOf(state.ships[0].cargo!.items), LEAST_HOLD);
  await refuses('empty', sell(pool, at(15), player, ship, added));
  await sell(pool, at(15), player, ship, big);
  state = await stateFor(pool, at(15), player);
  assert.deepEqual(state.ships[0].cargo!.items.map((item) => [item.good, item.qty]), [[small, 6]]);

  await depart(pool, at(15), player, { ship, to: next, buy: [{ good: added, qty: 2 }] });
  await setAutoSell(pool, at(15), player, ship, 'now');
  await settle(pool, at(24), player);
  state = await stateFor(pool, at(24), player);
  assert.deepEqual([state.ships[0].cargo!.items.map((item) => [item.good, item.qty]), state.ships[0].autoSell], [[[small, 6]], 'ask']);
  assert.deepEqual(state.ships[0].lastSale!.items.map((item) => [item.good, item.qty]), [[added, 2]]);
  await refuses('not_wanted', sell(pool, at(24), player, ship));

  // Out of money with cargo nobody here buys: the ship still gets away, for whatever is left.
  await pool.query('UPDATE entries SET cash = 5 WHERE player_id = $1', [player.id]);
  const buyer = planets.find(({ id }) => id !== next && wants(id, small))!.id;
  await depart(pool, at(24), player, { ship, to: buyer });
  assert.equal((await stateFor(pool, at(24), player)).me.cash, 0);
  await sell(pool, at(33), player, ship);
  state = await stateFor(pool, at(33), player);
  assert.ok(state.ships[0].cargo === null && state.me.cash > 0);
});

test('any ship may fly empty, and pays for it out of its profit', async () => {
  const { start: from, planets } = season.galaxy;
  const to = planets.find(({ id }) => id !== from)!;
  const player = await newPlayer('空船', 1000);
  const ship = (await stateFor(pool, at(6), player)).ships[0].id;
  await depart(pool, at(6), player, { ship, to: to.id });
  const state = await stateFor(pool, at(6), player);
  const cost = flightCost(travelHours(planetOf(season.galaxy, from), to));
  assert.deepEqual([state.me.cash, state.me.profit, state.ships[0].flight?.to, state.ships[0].cargo], [1000 - cost, -cost, to.id, null]);
  const landed = (await stateFor(pool, at(12), player)).ships[0];
  assert.deepEqual([landed.flight, landed.planet, landed.cargo], [null, to.id, null]);
});

test('money only changes hands: what a player pays or gets, the planet gets or pays', async () => {
  const { start: here } = season.galaxy;
  const { good, to: there } = route((each) => GOODS[each].size <= 2);
  const player = await newPlayer('对账', 300_000);
  const purse = async (hour: number, planet: string) => (await marketsOf(pool, at(hour))).funds[planet] * purseOf(depthIn(season, planet));
  // The page gets the purse to a thousandth, so two looks at it can be that far out.
  const near = (a: number, b: number, planet: string) => assert.ok(Math.abs(a - b) <= purseOf(depthIn(season, planet)) / 1000 + 2, `${a} ${b}`);
  const ship = (await stateFor(pool, at(16), player)).ships[0].id;
  let [cash, funds] = [300_000, await purse(16, here)];
  const step = async (hour: number, planet: string, move: () => Promise<void>) => {
    [cash, funds] = [(await stateFor(pool, at(hour), player)).me.cash, await purse(hour, planet)];
    await move();
    const after = (await stateFor(pool, at(hour), player)).me.cash;
    assert.notEqual(after, cash);
    near((await purse(hour, planet)) - funds, cash - after, planet);
  };
  const before = await stateFor(pool, at(16), player);
  await step(16, here, () => upgrade(pool, at(16), player, ship, 'freighter'));
  const upgraded = await stateFor(pool, at(16), player);
  assert.equal(before.me.cash - upgraded.me.cash, UPGRADE_COST[0]);
  assert.deepEqual(upgraded.prices[here], before.prices[here], 'an upgrade takes money, not goods');
  await step(16, here, () => depart(pool, at(16), player, { ship, to: there, buy: [{ good, qty: 20 / GOODS[good].size }] }));
  await step(25, there, () => sell(pool, at(25), player, ship));
  await pool.query('UPDATE entries SET cash = 0 WHERE player_id = $1', [player.id]);
  const untouched = await purse(25, there);
  await borrow(pool, at(25), player);
  assert.equal(await purse(25, there), untouched, 'no planet pays for a loan');
});

test('a rush order pays its price to whoever comes first, out of money set aside, and the rest goes to the market', async () => {
  const { good, to } = route();
  const [first, second] = [await newPlayer('先到', 5000), await newPlayer('后到', 5000)];
  const [one, two] = [(await stateFor(pool, at(0), first)).ships[0].id, (await stateFor(pool, at(0), second)).ships[0].id];
  const price = Math.round(GOODS[good].base * 20);
  const { rows: [rush] } = await pool.query<{ id: number }>(
    'INSERT INTO rushes (season_id, planet, good, price, boxes, boxes_left, posted_at, ends_at) VALUES ($1, $2, $3, $4, 3, 3, $5, $6) RETURNING id', [season.id, to, good, price, start, new Date(start.getTime() + 6 * HOUR)]);
  const before = (await stateFor(pool, at(0), first)).rushes.find((each) => each.id === rush.id)!;
  assert.deepEqual([before.left, before.price, before.planet], [3, price, to]);
  await depart(pool, at(0), first, { ship: one, to, buy: [{ good, qty: 2 }] });
  await depart(pool, at(0.05), second, { ship: two, to, buy: [{ good, qty: 2 }] });
  const state = await stateFor(pool, at(5), first);
  const market = () => pool.query<{ level: number }>('SELECT level FROM markets WHERE season_id = $1 AND planet = $2 AND good = $3', [season.id, to, good]).then(({ rows }) => rows[0].level);
  const stock = await market();
  await sell(pool, at(5), first, one);
  assert.equal(await market(), stock, 'the boxes never reach the stock');
  const paid = (await stateFor(pool, at(5), first)).me.cash - state.me.cash;
  assert.ok(Math.abs(paid - 2 * price * (1 - taxOf(good))) <= 1, `${paid}`);
  // One box left for the second: the other goes at the market price.
  await sell(pool, at(5), second, two);
  const after = await stateFor(pool, at(5), second);
  assert.ok(!after.rushes.some((each) => each.id === rush.id), 'filled');
  assert.deepEqual(after.ships[0].lastSale!.notes.filter((note) => note.kind === 'rush'), [{ kind: 'rush', good, qty: 1, price }]);
  assert.ok(await market() !== stock);
  // Whoever was on the way with the same good hears who got there first.
  const late = await newPlayer('迟到', 5000);
  await pool.query('UPDATE rushes SET posted_at = $2, filled_at = $3 WHERE id = $1', [rush.id, at(5).now, new Date(at(5.1).now.getTime() + 60_000)]);
  const ship = (await stateFor(pool, at(5.1), late)).ships[0].id;
  await depart(pool, at(5.1), late, { ship, to, buy: [{ good, qty: 2 }] });
  assert.ok((await stateFor(pool, at(10), late)).ships[0].notes.some((note) => note.kind === 'missed' && note.who === '后到'));
});

test('weeks end on Sunday 14:00 UTC', () => {
  assert.equal(seasonEnd(new Date('2026-12-23T08:00:00Z')).toISOString(), '2026-12-27T14:00:00.000Z');
  assert.equal(seasonEnd(new Date('2026-12-27T14:00:01Z')).toISOString(), '2027-01-03T14:00:00.000Z');
  assert.equal(seasonEnd(new Date('2026-12-26T08:00:00Z')).toISOString(), '2027-01-03T14:00:00.000Z');
});

test('somebody who only opened the page takes no bot\'s place; whoever has sold something does', async () => {
  const visitor = await newPlayer('路人', 500);
  const { now } = at(1);
  await pool.query('UPDATE players SET seen_at = $2 WHERE id = $1', [visitor.id, now]);
  const before = await humansToday(pool, now);
  const deal = (qty: number) => pool.query("INSERT INTO trades (season_id, player_id, actor, name, planet, good, qty, total, at) VALUES ($1, $2, 'human', '路人', $3, $4, $5, 10, $6)", [season.id, visitor.id, route().to, route().good, qty, now]);
  await deal(1);
  assert.equal(await humansToday(pool, now), before, 'buying is not enough');
  await deal(-1);
  assert.equal(await humansToday(pool, now), before + 1);
  await pool.query('UPDATE players SET seen_at = $2 WHERE id = $1', [visitor.id, new Date(now.getTime() - 25 * HOUR)]);
  assert.equal(await humansToday(pool, now), before, 'gone for a day');
  await pool.query('DELETE FROM trades WHERE player_id = $1', [visitor.id]);
});

test('each bot sleeps its hours every day, and never more than about a third of them at once', () => {
  const places = Array.from({ length: TRADERS }, (_, place) => place);
  const day = Array.from({ length: 24 * 60 }, (_, minute) => new Date(start.getTime() + minute * 60_000));
  for (const place of places) assert.equal(Math.round(day.filter((now) => botSleepLeft(place, now) > 0).length / 60), BOT_SLEEP_H);
  for (const now of day) {
    const asleep = places.filter((place) => botSleepLeft(place, now) > 0).length;
    assert.ok(Math.abs(asleep - (TRADERS * BOT_SLEEP_H) / 24) <= 1, `${asleep} asleep`);
  }
});

test('the world runs by itself, people trade alongside, and a new week starts clean', async () => {
  const player = await newPlayer('围观', 5000);
  const ship = (await stateFor(pool, at(20), player)).ships[0].id;
  const { good, to } = route();
  // The other tests' people were last here days ago, so bots take their places.
  await pool.query("UPDATE players SET seen_at = $1 WHERE kind = 'human'", [new Date(start.getTime() - 48 * HOUR)]);
  const aloft: State['traffic'] = [];
  for (let minute = 0; minute < 24 * 60; minute += 20) {
    const now = new Date(start.getTime() + 20 * HOUR + minute * 60_000);
    // A person's move in the middle of a tick must neither fail nor block it.
    const mine = minute === 40 ? depart(pool, { season, now, random }, player, { ship, to, buy: [{ good, qty: 3 }] }) : null;
    await Promise.all([tick(pool, now, random), mine]);
    aloft.push(...(await trafficOf(pool, { season, now, random })));
  }
  const { rows } = await pool.query<{ actor: string; count: number }>('SELECT actor, count(*)::integer AS count FROM trades GROUP BY actor');
  const trades = Object.fromEntries(rows.map((row) => [row.actor, row.count]));
  // Every kind of bot is about, with its own size of ship.
  assert.ok(trades.bot > 60, JSON.stringify(trades));
  const { rows: crew } = await pool.query<{ plan: keyof typeof PLANS; trips: number; hold: number; craft: string | null }>("SELECT bot->>'plan' AS plan, max(trips) AS trips, max(hold) AS hold, max(craft) AS craft FROM entries JOIN players ON players.id = entries.player_id JOIN ships ON ships.player_id = players.id WHERE kind = 'bot' GROUP BY 1");
  assert.deepEqual(crew.map(({ plan }) => plan).sort(), Object.keys(PLANS).sort());
  const tripsOf = (plan: keyof typeof PLANS) => crew.find((each) => each.plan === plan)!.trips;
  // The battery keeps them from flying around the clock, but nobody idles.
  assert.ok(crew.every(({ trips }) => trips >= 3 && trips <= 40) && tripsOf('worker') > 5, JSON.stringify(crew));
  assert.ok(crew.every(({ plan, hold }) => hold <= PLANS[plan].hold), JSON.stringify(crew));
  // The busiest never upgrade anything; the others do.
  assert.equal(crew.find(({ plan }) => plan === 'worker')!.craft, null);
  assert.ok(crew.filter(({ craft }) => craft).length >= 2, JSON.stringify(crew));
  // Nobody trades in their sleep, except on joining the season.
  const { rows: places } = await pool.query<{ id: string }>("SELECT id FROM players WHERE kind = 'bot' ORDER BY created_at, id");
  const { rows: deals } = await pool.query<{ player_id: string; at: Date; first: Date }>("SELECT player_id, at, min(at) OVER (PARTITION BY player_id) AS first FROM trades WHERE actor = 'bot'");
  for (const deal of deals) {
    if (deal.at.getTime() === deal.first.getTime()) continue;
    const place = places.findIndex(({ id }) => id === deal.player_id);
    assert.equal(botSleepLeft(place, deal.at), 0, `bot ${place} traded asleep at ${deal.at.toISOString()}`);
  }
  // Every kind of bot that upgrades has as many of each kind of ship.
  for (const plan of Object.keys(PLANS) as (keyof typeof PLANS)[]) {
    const crafts = Array.from({ length: TRADERS }, (_, place) => place).filter((place) => CREW[place % CREW.length] === plan).map((place) => craftAt(place));
    for (const craft of CRAFT_IDS) assert.equal(crafts.filter((each) => each === craft).length, PLANS[plan].hold ? crafts.length / CRAFT_IDS.length : 0, `${plan} ${craft}`);
  }
  // Rush orders come every four hours or an hour after the last was filled, one at a time, and never the same twice in a row.
  const { rows: rushes } = await pool.query<{ planet: string; good: GoodId; boxes: number; from: Date; till: Date; filled: Date | null }>('SELECT planet, good, boxes, posted_at AS "from", coalesce(filled_at, ends_at) AS till, filled_at AS filled FROM rushes WHERE posted_at >= $1 ORDER BY posted_at', [new Date(start.getTime() + 20 * HOUR)]);
  assert.ok(rushes.every((rush, i) => !i || rush.planet !== rushes[i - 1].planet || rush.good !== rushes[i - 1].good));
  assert.ok(rushes.length >= 5 && rushes.every((rush) => rush.boxes >= 1 && rush.boxes * GOODS[rush.good].size <= LEAST_HOLD && goodsAt(season.galaxy, rush.planet).includes(rush.good)), JSON.stringify(rushes));
  // The world looks every 20 minutes here, so the next may be that much late.
  for (const [i, rush] of rushes.slice(1).entries()) {
    const due = Math.min(rushes[i].from.getTime() + RUSH.every * HOUR, rushes[i].filled ? rushes[i].filled!.getTime() + RUSH.again * HOUR : Infinity);
    assert.ok(rush.from.getTime() >= due && rush.from.getTime() <= due + HOUR / 3, JSON.stringify(rushes));
  }
  assert.ok(rushes.some(({ filled }, i) => filled && i < rushes.length - 1), 'one was filled early');
  // One may be filled the very minute it is posted, by a ship that had the goods aboard.
  for (const { from } of rushes) {
    const open = rushes.filter((rush) => rush.from === from || (rush.from < from && rush.till > from)).map((rush) => rush.planet);
    assert.equal(open.length, 1, open.join());
  }
  const { rows: [old] } = await pool.query<{ count: number }>('SELECT count(*)::integer AS count FROM rushes WHERE ends_at <= $1 AND boxes_left > 0 AND NOT refunded', [new Date(start.getTime() + 43 * HOUR)]);
  assert.equal(old.count, 0, 'planets get back what nobody earned');
  const state = await stateFor(pool, at(44), player);
  const botNames = new Set((await pool.query<{ name: string }>("SELECT name FROM players WHERE kind = 'bot'")).rows.map(({ name }) => name));
  assert.ok(aloft.some((flight) => botNames.has(flight.name)));
  assert.ok(aloft.every((flight) => !('good' in flight)), 'cargo stays private');
  const market = await marketsOf(pool, at(44));
  assert.ok(Object.values(market.funds).every((funds) => funds > -1 && funds < 6), JSON.stringify(market.funds));
  assert.ok(Object.entries(market.flows).every(([planet, goods]) => Object.entries(goods).every(([good, { make }]) => (isHome(season.galaxy, planet, good as GoodId) ? make > 0.03 && make < 20 : make === 0))));
  for (const planet of Object.values(market.prices)) for (const price of Object.values(planet)) assert.ok(price > 1 && price < 5000);
  const past = await historyFor(pool, { season, now: new Date(start.getTime() + 43.8 * HOUR), random }, player, state.ships[0].planet);
  assert.ok(past.times.length > 60 && past.times.every((time, i) => !i || time > past.times[i - 1]), `${past.times.length} readings`);
  assert.ok(season.galaxy.goods.every((good) => past.prices[good].length === past.times.length && past.prices[good].every((price) => price > 1)));
  await refuses('bad_planet', historyFor(pool, at(44), player, 'nowhere'));
  assert.equal((await stateFor(pool, at(44), player)).lastSeason, null, 'the first season has none before it');
  assert.deepEqual((await boardFor(pool, season, player, 'last')).rows, []);
  {
    const { rows } = await boardFor(pool, season, player, 'now');
    assert.ok(rows.some((row) => botNames.has(row.name)) && rows.some((row) => row.me), 'bots and people share the board');
    assert.ok(rows.every((row, i) => !i || row.value <= rows[i - 1].value));
  }

  const { planets } = (await currentSeason(pool, at(44).now))!.galaxy;
  const wealth = planets.filter(({ id }) => !isStation(id)).map((planet) => planet.wealth!);
  assert.ok(new Set(wealth).size > 2 && wealth.every((each) => each >= 0.6 && each <= 1.5), `${wealth}`);

  const later = season.ends_at;
  await refuses('season_over', sell(pool, { season, now: later, random }, player, ship));
  const [next, same] = await Promise.all([ensureSeason(pool, later, random), ensureSeason(pool, later, random)]);
  const { rows: [bots] } = await pool.query<{ count: number; times: number; late: number }>(
    `SELECT count(*)::integer AS count, count(DISTINCT bot_next_at)::integer AS times, count(*) FILTER (WHERE bot_next_at <= $1 OR bot_next_at > $1::timestamptz + $2 * interval '1 hour')::integer AS late
     FROM players WHERE kind = 'bot'`, [later, ALL_IN_H]);
  assert.ok(bots.count > 0 && bots.times === bots.count && bots.late === 0, 'every bot joins within the hour, one at a time');
  assert.equal(next.id, same.id);
  assert.notEqual(next.id, season.id);
  const fresh = await stateFor(pool, { season: next, now: later, random }, player);
  assert.deepEqual([fresh.me.cash, fresh.me.profit, fresh.ships.length, fresh.ships[0].cargo], [500, 0, 1, null]);
  // The week that ended stays to be seen: the same ranks as when it closed, and how each player did.
  const { rows: final } = await boardFor(pool, season, player, 'now');
  assert.deepEqual((await boardFor(pool, next, player, 'last')).rows, final);
  const mine = final.find((row) => row.me)!;
  assert.deepEqual([fresh.lastSeason!.season, fresh.lastSeason!.rank, fresh.lastSeason!.profit], [season.id, mine.rank, mine.value]);
  assert.deepEqual(fresh.lastSeason!.top.map((row) => [row.rank, row.name, row.profit]), final.slice(0, 3).map((row) => [row.rank, row.name, row.value]));
  // It is there until it is closed; a made-up season to come can't hide the ones after.
  const nextTurn = { season: next, now: later, random };
  await refuses('bad_season', readSummary(pool, nextTurn, player, 'all'));
  await readSummary(pool, nextTurn, player, 0);
  assert.ok((await stateFor(pool, nextTurn, player)).lastSeason);
  await readSummary(pool, nextTurn, player, 1e6);
  assert.equal((await stateFor(pool, nextTurn, player)).lastSeason, null);
  assert.equal((await pool.query('SELECT summary_read FROM players WHERE id = $1', [player.id])).rows[0].summary_read, season.id);
  assert.deepEqual((await boardFor(pool, next, player, 'now')).rows, [], 'nobody has flown yet');
  // The first three shine, and the station goes by the first one's ship.
  const { rows: podium } = await pool.query<Player & { rank: number }>(
    "SELECT * FROM (SELECT players.id, kind, name, look, tutorial, rank() OVER (ORDER BY profit DESC)::integer AS rank FROM entries JOIN players ON players.id = player_id WHERE season_id = $1 AND tutorial = 'done' AND trips > 0) placed WHERE rank <= 4 ORDER BY rank", [season.id]);
  for (const each of podium) assert.equal(await medalOf(pool, next, each), each.rank <= 3 ? each.rank : null);
  assert.equal(await medalOf(pool, season, podium[0]), null, 'nobody came before the first season');
  const winner = podium[0];
  const stationNow = async () => planetOf((await currentSeason(pool, later))!.galaxy, 'station');
  assert.deepEqual([(await stationNow()).name, (await stationNow()).namedBy], [`${winner.name}空间站`, winner.name]);
  const { rows: [late] } = await pool.query<Player>("INSERT INTO players (kind, name, tutorial) VALUES ('human', '新来', 'new') RETURNING id, kind, name, look, tutorial");
  assert.equal((await stateFor(pool, { season: next, now: later, random }, late)).lastSeason, null, 'nothing to tell somebody who was not there');
});
