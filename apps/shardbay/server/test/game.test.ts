// Plays the game against a real Postgres (npm run dev:db), in a database of its own, with a clock
// the test moves by hand.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { connect, migrate, transaction } from '../src/db.ts';
import { currentSeason, marketsOf,
  boardFor, historyFor, depart, depthIn, enterSeason, finishTutorial, medalOf, nameStation, readSummary, Refused, sell, setAutoSell, settle, stateFor, takeRelief, trafficOf, upgrade, type Player, type Season, type Turn,
} from '../src/game.ts';
import { costOf, firstTrip, flightCost, purseOf, pirateRisk, seeded, slotsOf, HOLDS, GOODS, travelHours, turnOffset, UPGRADE_COST, planetOf, piratesAt, goodsAt, isStation, STATION, taxOf, type GoodId } from '../src/rules.ts';
import type { State } from '../src/api-types.ts';
import { ensureSeason, runPlanets, seasonEnd, tick, PLANS } from '../src/world.ts';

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
  const trip = firstTrip(first, first.ships[0], first.me.cash)!;
  await depart(pool, at(0), player, { ship: first.ships[0].id, to: trip.to, buy: [{ good: trip.good, qty: trip.qty }], maxCost: 500 });
  await sell(pool, at(trip.hours + 0.01), await reload(player), first.ships[0].id);
  const { me } = await stateFor(pool, at(trip.hours + 0.01), await reload(player));
  assert.deepEqual([me.tutorial, me.trips], ['done', 1]);
  assert.equal(await ranked(), true);
});
test('skipping the guide changes nothing else, however often it is tapped', async () => {
  const player = await newPlayer('跳过');
  await Promise.all([1, 2, 3].map(() => finishTutorial(pool, player)));
  const { me } = await stateFor(pool, at(0), await reload(player));
  assert.deepEqual([me.cash, me.profit, me.trips, me.tutorial], [500, 0, 0, 'done']);
});

test('buy, fly, and sell: money, tax and market add up', async () => {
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
  await pool.query('UPDATE ships SET charge_at = $2 WHERE id = $1', [ship, at(0.8).now]);
  await depart(pool, at(1), player, { ship, to: there, buy: [{ good, qty: 10 }], maxCost: cost + 1 });
  const { battery } = (await stateFor(pool, at(1), player)).ships[0];
  assert.ok(Math.abs(battery.charge - 0.2) < 1e-6, `${battery.charge}`);
  assert.equal(battery.at, at(1 + distance).now.getTime(), 'it charges from landing on');
  await refuses('flying', depart(pool, at(1), player, { ship, to: here, buy: [{ good, qty: 1 }] }));

  const flying = await stateFor(pool, at(1), player);
  assert.ok(Math.abs(3000 - flying.me.cash - cost) <= 1);
  assert.ok(flying.prices[here][good] > before.prices[here][good]);
  const hours = travelHours(planetOf(season.galaxy, here), planetOf(season.galaxy, there));
  await refuses('flying', sell(pool, at(1 + hours - 0.01), player, ship));
  await sell(pool, at(1 + hours), player, ship);
  const { me, ships } = await stateFor(pool, at(1 + hours), player);
  assert.equal(me.cash, 3000 + me.profit);
  assert.equal(ships[0].lastSale!.profit, me.profit);
  assert.ok(me.tax > 0);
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
  await refuses('no_ship', upgrade(pool, at(2), mine, ship, 'hold'));
  await refuses('no_ship', sell(pool, at(2), mine, ship));
});

test('pirates take their share by themselves, once, the moment they meet the ship', async () => {
  const { good } = route((each) => GOODS[each].size === 1);
  const far = season.galaxy.planets.filter(({ id }) => id !== season.galaxy.start && goodsAt(season.galaxy, id).includes(good))
    .sort((a, b) => travelHours(planetOf(season.galaxy, season.galaxy.start), b) - travelHours(planetOf(season.galaxy, season.galaxy.start), a))[0];
  const hours = travelHours(planetOf(season.galaxy, season.galaxy.start), far);
  // Looked at on the way, or only after landing: the same loss.
  for (const watching of [true, false]) {
    const player = await newPlayer('遇劫', 5000);
    const ship = (await stateFor(pool, at(3), player)).ships[0].id;
    await depart(pool, at(3, () => 0), player, { ship, to: far.id, buy: [{ good, qty: 20 }] });
    const seen = async (share: number) => (await stateFor(pool, at(3 + hours * share), player)).ships[0];
    if (watching) {
      assert.equal((await seen(0.1)).cargo!.items[0].qty, 20);
      for (const share of [0.5, 0.6]) {
        const { cargo, notes } = await seen(share);
        assert.equal(cargo!.items[0].qty, 16);
        assert.deepEqual(notes, [{ kind: 'plundered', qty: 4 }]);
      }
    }
    const { cargo, notes } = await seen(1);
    assert.equal(cargo!.items[0].qty, 16);
    assert.equal(notes.filter((note) => note.kind === 'plundered').length, 1);
  }
  assert.equal((await pool.query<{ qty: number }>('SELECT sum(qty)::integer AS qty FROM loot WHERE good = $1', [good])).rows[0].qty, 4 + 4);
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

test('everyone begins somewhere else, away from the pirates', async () => {
  // A week of its own, so that no other test's ships are counted.
  const { rows: [week] } = await pool.query<Season>("INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) SELECT starts_at + interval '70 days', ends_at + interval '70 days', galaxy, news, depth, luck_at FROM seasons WHERE id = $1 RETURNING *", [season.id]);
  const turn: Turn = { ...at(1), season: week, random: seeded(8) };
  const planets = week.galaxy.planets.filter(({ id }) => !isStation(id) && id !== piratesAt(week.news, turn.now.getTime())!.planet);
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
  await upgrade(pool, at(5), player, ship, 'hold');
  await refuses('bad_part', upgrade(pool, at(5), player, ship, 'cash = 9, hold'));
  await refuses('not_broke', takeRelief(pool, at(5), player));
  await assert.rejects(pool.query('INSERT INTO ships (player_id, season_id, planet) SELECT player_id, season_id, planet FROM ships WHERE id = $1', [ship]), /ships_by_owner/);
  await pool.query('UPDATE entries SET cash = 100 WHERE player_id = $1', [player.id]);
  await refuses('no_money', upgrade(pool, at(5), player, ship, 'engine'));
  const state = await stateFor(pool, at(5), player);
  assert.deepEqual([state.me.cash, state.me.profit, state.ships.length, state.ships[0].hold, state.me.canTakeRelief], [100, 0, 1, 1, true]);
  await takeRelief(pool, at(5), player);
  await refuses('not_broke', takeRelief(pool, at(5), player));
  await sell(pool, at(14), player, ship);
  assert.equal((await stateFor(pool, at(14), player)).me.cash, 250);
});

test('news is made as outputs swing, tells what they really are, and is not there beforehand', async () => {
  // A season of its own, far off, so that nothing else here sees it move on.
  const { rows: [week] } = await pool.query<Season>("INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) SELECT starts_at + interval '140 days', ends_at + interval '140 days', galaxy, '[]', depth, starts_at + interval '140 days' FROM seasons WHERE id = $1 RETURNING *", [season.id]);
  await pool.query('INSERT INTO markets (season_id, planet, good, luck, level, level_at) SELECT $1, planet, good, 0, 1, $2 FROM markets WHERE season_id = $3', [week.id, week.starts_at, season.id]);
  await pool.query('INSERT INTO planets (season_id, planet, funds_at) SELECT $1, planet, $2 FROM planets WHERE season_id = $3', [week.id, week.starts_at, season.id]);
  // An hour at a time, until some good somewhere is far off.
  const dice = seeded(4);
  let [now, news, open]: [Date, Season['news'], Season['news']] = [week.starts_at, [], []];
  for (let hour = 1; hour <= 100 && (hour < 24 || !open.length); hour++) {
    now = new Date(week.starts_at.getTime() + hour * HOUR);
    await transaction(pool, (client) => runPlanets(client, { season: { ...week, news }, now, random: dice }));
    news = (await pool.query<Season>('SELECT news FROM seasons WHERE id = $1', [week.id])).rows[0].news;
    open = news.filter((item) => item.endAt > now.getTime());
  }
  assert.ok(open.length > 0 && news.every((item) => ['boom', 'slump'].includes(item.kind) && item.announceAt <= now.getTime() && !isStation(item.planet) && goodsAt(week.galaxy, item.planet).includes(item.good!)), `${news.length}`);
  const { flows } = await marketsOf(pool, { season: { ...week, news }, now, random });
  for (const item of open) assert.ok(Math.abs(flows[item.planet][item.good!].make / Math.exp(item.shift) - 1) < 0.02);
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
  // The first hour has no draw of its own: everyone starts on the opening luck.
  for (const { id } of planets) {
    const minute = turnOffset(planets, id) / 60_000;
    assert.deepEqual(changes[id], minute ? [60 + minute, 120 + minute] : [60, 120, 180], id);
  }
  for (const table of ['markets', 'planets']) await pool.query(`DELETE FROM ${table} WHERE season_id = $1`, [week.id]);
  await pool.query('DELETE FROM seasons WHERE id = $1', [week.id]);
});

test('an engine shortens the flight; weapons save cargo from pirates', async () => {
  const { start: from, planets } = season.galaxy;
  const home = planetOf(season.galaxy, from);
  const { good } = route((each) => GOODS[each].size === 1);
  const far = planets.filter(({ id }) => id !== from && goodsAt(season.galaxy, id).includes(good)).sort((a, b) => travelHours(home, b) - travelHours(home, a))[0];
  const hours = travelHours(home, far);
  const hour = 5;
  const { pirates } = await stateFor(pool, at(hour), await newPlayer('探路', 0));
  const risk = pirateRisk(from, far.id, pirates);
  // Armed or not, the same throw of the dice meets pirates.
  for (const [weapon, dice, expected] of [
    [0, risk - 0.001, 16], [3, risk - 0.001, 19],
    [0, risk + 0.001, 20], [3, risk + 0.001, 20],
  ] as const) {
    const player = await newPlayer('改装', 9000);
    const ship = (await stateFor(pool, at(hour), player)).ships[0].id;
    for (let level = 0; level < weapon; level++) await upgrade(pool, at(hour), player, ship, 'weapon');
    if (weapon) await refuses('max_level', upgrade(pool, at(hour), player, ship, 'weapon'));
    await depart(pool, at(hour, () => dice), player, { ship, to: far.id, buy: [{ good, qty: 20 }] });
    assert.equal((await stateFor(pool, at(hour + hours), player)).ships[0].cargo!.items[0].qty, expected);
  }
  const player = await newPlayer('快船', 20000);
  const ship = (await stateFor(pool, at(hour), player)).ships[0].id;
  for (let level = 0; level < 3; level++) await upgrade(pool, at(hour), player, ship, 'engine');
  await depart(pool, at(hour), player, { ship, to: far.id, buy: [{ good, qty: 5 }] });
  const { flight } = (await stateFor(pool, at(hour), player)).ships[0];
  assert.ok(Math.abs((flight!.arriveAt - flight!.departAt) / HOUR - hours * 0.7) < 0.001);
});

test('a mixed hold: sizes count, goods sell one by one, and what a planet does not buy stays aboard', async () => {
  const { galaxy } = season;
  const { start: from, planets } = galaxy;
  const lasting = (planet: string) => goodsAt(galaxy, planet);
  const wants = (planet: string, good: GoodId) => goodsAt(galaxy, planet).includes(good);
  const ofSize = (size: number) => lasting(from).filter((good) => GOODS[good].size === size);
  const [small, big, to] = ofSize(1).flatMap((one) => ofSize(2).flatMap((two) => planets.filter(({ id }) => id !== from && wants(id, one) && wants(id, two)).map(({ id }) => [one, two, id] as const)))
    .find(([one, , there]) => planets.some(({ id }) => id !== there && !wants(id, one) && lasting(there).some((good) => wants(id, good))))!;
  // From there on with the small ones and something new, to a planet that buys only the new one.
  const [next, added] = planets.filter(({ id }) => id !== to && !wants(id, small)).flatMap(({ id }) => lasting(to).filter((good) => wants(id, good)).map((good) => [id, good] as const))[0];
  const player = await newPlayer('混装', 90_000);
  const ship = (await stateFor(pool, at(6), player)).ships[0].id;
  await refuses('hold_full', depart(pool, at(6), player, { ship, to, buy: [{ good: small, qty: 5 }, { good: big, qty: 8 }] }));
  await refuses('bad_cargo', depart(pool, at(6), player, { ship, to, buy: [{ good: small, qty: 1 }, { good: small, qty: 1 }] }));
  await refuses('bad_cargo', depart(pool, at(6), player, { ship, to, buy: 'everything' }));
  await depart(pool, at(6), player, { ship, to, buy: [{ good: small, qty: 6 }, { good: big, qty: 7 }] });
  let state = await stateFor(pool, at(15), player);
  assert.equal(slotsOf(state.ships[0].cargo!.items), HOLDS[0]);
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

test('an empty ship may fly anywhere: it pays for the flight at once, and nobody robs it', async () => {
  const { start: from, planets } = season.galaxy;
  const to = planets.find(({ id }) => id !== from)!;
  const bill = flightCost(travelHours(planetOf(season.galaxy, from), to));
  const player = await newPlayer('空船', 1000);
  const ship = (await stateFor(pool, at(6), player)).ships[0].id;
  await depart(pool, at(6, () => 0), player, { ship, to: to.id }); // these dice would meet any pirates
  let state = await stateFor(pool, at(6.1), player);
  assert.deepEqual([state.me.cash, state.me.profit, state.me.trips, state.ships[0].cargo], [1000 - bill, -bill, 1, null]);
  await settle(pool, at(12), player);
  state = await stateFor(pool, at(12), player);
  assert.deepEqual([state.ships[0].planet, state.ships[0].flight, state.ships[0].notes, state.me.cash], [to.id, null, [], 1000 - bill]);
  assert.equal((await pool.query('SELECT items IS NULL AS bare FROM ships WHERE id = $1', [ship])).rows[0].bare, true);
  // Broke, it flies for what it has; and no delivery job turns it round on the way.
  await pool.query('UPDATE entries SET cash = 5 WHERE player_id = $1', [player.id]);
  await depart(pool, at(13), player, { ship, to: from });
  assert.deepEqual([(await stateFor(pool, at(13.1), player)).me.cash, (await stateFor(pool, at(13.1), player)).me.canTakeRelief], [0, false]);
  await refuses('not_broke', takeRelief(pool, at(13.1), player));
});

test('money only changes hands: what a player pays or gets, the planet gets or pays', async () => {
  const { start: here } = season.galaxy;
  const { good, to: there } = route((each) => GOODS[each].size <= 2);
  const player = await newPlayer('对账', 300_000);
  const purse = async (hour: number, planet: string) => (await stateFor(pool, at(hour), player)).funds[planet] * purseOf(depthIn(season, planet));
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
  await step(16, here, () => upgrade(pool, at(16), player, ship, 'hold'));
  const upgraded = await stateFor(pool, at(16), player);
  assert.equal(before.me.cash - upgraded.me.cash, UPGRADE_COST.hold[0]);
  assert.deepEqual(upgraded.prices[here], before.prices[here], 'an upgrade takes money, not goods');
  await step(16, here, () => depart(pool, at(16), player, { ship, to: there, buy: [{ good, qty: 20 }] }));
  await step(25, there, () => sell(pool, at(25), player, ship));
  await pool.query('UPDATE entries SET cash = 0 WHERE player_id = $1', [player.id]);
  await takeRelief(pool, at(25), player);
  const { planet } = (await stateFor(pool, at(25), player)).ships[0];
  await step(34, planet, () => sell(pool, at(34), player, ship));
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
  // Each kind of bot keeps its own hours and its own size of ship.
  assert.ok(trades.bot > 60, JSON.stringify(trades));
  const { rows: crew } = await pool.query<{ plan: keyof typeof PLANS; trips: number; hold: number }>("SELECT bot->>'plan' AS plan, max(trips) AS trips, max(hold) AS hold FROM entries JOIN players ON players.id = entries.player_id JOIN ships ON ships.player_id = players.id WHERE kind = 'bot' GROUP BY 1");
  assert.deepEqual(crew.map(({ plan }) => plan).sort(), Object.keys(PLANS).sort());
  const tripsOf = (plan: keyof typeof PLANS) => crew.find((each) => each.plan === plan)!.trips;
  assert.ok(tripsOf('worker') > 2 * tripsOf('novice') && tripsOf('worker') <= 45 && tripsOf('novice') <= 7, JSON.stringify(crew));
  assert.ok(crew.every(({ plan, hold }) => hold <= PLANS[plan].hold), JSON.stringify(crew));
  // Rush orders come every four hours, one at a time, and never the same twice in a row.
  const { rows: rushes } = await pool.query<{ planet: string; good: GoodId; boxes: number; from: Date; till: Date }>('SELECT planet, good, boxes, posted_at AS "from", coalesce(filled_at, ends_at) AS till FROM rushes WHERE posted_at >= $1 ORDER BY posted_at', [new Date(start.getTime() + 20 * HOUR)]);
  assert.ok(rushes.every((rush, i) => !i || rush.planet !== rushes[i - 1].planet || rush.good !== rushes[i - 1].good));
  assert.ok(rushes.length >= 5 && rushes.length <= 6 && rushes.every((rush) => rush.boxes >= 1 && rush.boxes * GOODS[rush.good].size <= HOLDS[0] && goodsAt(season.galaxy, rush.planet).includes(rush.good)), JSON.stringify(rushes));
  for (const { from } of rushes) {
    const open = rushes.filter((rush) => rush.from <= from && rush.till > from).map((rush) => rush.planet);
    assert.equal(open.length, 1, open.join());
  }
  const { rows: [old] } = await pool.query<{ count: number }>('SELECT count(*)::integer AS count FROM rushes WHERE ends_at <= $1 AND boxes_left > 0 AND NOT refunded', [new Date(start.getTime() + 43 * HOUR)]);
  assert.equal(old.count, 0, 'planets get back what nobody earned');
  const state = await stateFor(pool, at(44), player);
  assert.ok(aloft.some((flight) => flight.as === 'bot'));
  assert.ok(aloft.every((flight) => !('good' in flight)), 'cargo stays private');
  // The pirates sell what they took and buy supplies, only ever where they are, and keep nothing back.
  assert.ok(trades.pirate > 2, JSON.stringify(trades));
  const { rows: raids } = await pool.query<{ planet: string; at: Date }>("SELECT planet, at FROM trades WHERE actor = 'pirate'");
  assert.ok(raids.every((raid) => piratesAt(season.news, raid.at.getTime())!.planet === raid.planet));
  assert.ok((await pool.query('SELECT FROM loot')).rowCount! < 5, 'at most what was robbed in the last tick');
  assert.ok(state.news.some((item) => item.kind === 'pirates' && item.planet === state.pirates!.planet && item.endAt === season.ends_at.getTime()), 'in the news, but not for how long');
  assert.ok(Object.values(state.funds).every((funds) => funds > -1 && funds < 6), JSON.stringify(state.funds));
  assert.ok(Object.values(state.flows).every((goods) => Object.values(goods).every((flow) => flow.make > 0.03 && flow.make < 20)));
  for (const planet of Object.values(state.prices)) for (const price of Object.values(planet)) assert.ok(price > 1 && price < 5000);
  const past = await historyFor(pool, { season, now: new Date(start.getTime() + 43.8 * HOUR), random }, to);
  assert.ok(past.times.length > 60 && past.times.every((time, i) => !i || time > past.times[i - 1]), `${past.times.length} readings`);
  assert.ok(season.galaxy.goods.every((good) => past.prices[good].length === past.times.length && past.prices[good].every((price) => price > 1)));
  await refuses('bad_planet', historyFor(pool, at(44), 'nowhere'));
  assert.equal((await stateFor(pool, at(44), player)).lastSeason, null, 'the first season has none before it');
  assert.deepEqual((await boardFor(pool, season, player, 'last')).rows, []);
  {
    const { rows } = await boardFor(pool, season, player, 'now');
    assert.ok(rows.some((row) => row.as === 'bot') && rows.some((row) => row.as === 'human' && row.me), 'bots and people share the board');
    assert.ok(rows.every((row, i) => !i || row.value <= rows[i - 1].value));
  }

  const { planets } = (await currentSeason(pool, at(44).now))!.galaxy;
  const wealth = planets.filter(({ id }) => !isStation(id)).map((planet) => planet.wealth!);
  assert.ok(new Set(wealth).size > 2 && wealth.every((each) => each >= 0.6 && each <= 1.5), `${wealth}`);

  const later = season.ends_at;
  await refuses('season_over', sell(pool, { season, now: later, random }, player, ship));
  const [next, same] = await Promise.all([ensureSeason(pool, later, random), ensureSeason(pool, later, random)]);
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
  // The first three shine, and only the first names the station: a person by choice, once; a computer trader by its ship.
  const { rows: podium } = await pool.query<Player & { rank: number }>(
    "SELECT * FROM (SELECT players.id, kind, name, look, tutorial, rank() OVER (ORDER BY profit DESC)::integer AS rank FROM entries JOIN players ON players.id = player_id WHERE season_id = $1 AND tutorial = 'done' AND trips > 0) placed WHERE rank <= 4 ORDER BY rank", [season.id]);
  for (const each of podium) assert.equal(await medalOf(pool, next, each), each.rank <= 3 ? each.rank : null);
  assert.equal(await medalOf(pool, season, podium[0]), null, 'nobody came before the first season');
  const winner = podium[0];
  const stationNow = async () => planetOf((await currentSeason(pool, later))!.galaxy, 'station');
  assert.deepEqual([(await stationNow()).name, (await stationNow()).namedBy], winner.kind === 'bot' ? [`${winner.name}站`, winner.name] : [STATION.name, undefined]);
  await pool.query('UPDATE seasons SET station_name = NULL, station_by = NULL WHERE id = $1', [next.id]);
  await refuses('not_champion', nameStation(pool, nextTurn, podium[1], '老二站'));
  await refuses('bad_name', nameStation(pool, nextTurn, winner, '九个字九个字九个字'));
  await refuses('bad_name', nameStation(pool, nextTurn, winner, ' '));
  await refuses('name_taken', nameStation(pool, nextTurn, winner, '帝国要塞'));
  assert.ok((await stateFor(pool, { ...nextTurn, season: (await currentSeason(pool, later))! }, winner)).me.mayNameStation);
  await nameStation(pool, nextTurn, winner, ' 月光码头 ');
  assert.deepEqual([(await stationNow()).name, (await stationNow()).namedBy], ['月光码头', winner.name]);
  await refuses('named_already', nameStation(pool, nextTurn, winner, '再改一次'));
  assert.equal((await stateFor(pool, { ...nextTurn, season: (await currentSeason(pool, later))! }, winner)).me.mayNameStation, false);
  const { rows: [late] } = await pool.query<Player>("INSERT INTO players (kind, name, tutorial) VALUES ('human', '新来', 'new') RETURNING id, kind, name, look, tutorial");
  assert.equal((await stateFor(pool, { season: next, now: later, random }, late)).lastSeason, null, 'nothing to tell somebody who was not there');
});
