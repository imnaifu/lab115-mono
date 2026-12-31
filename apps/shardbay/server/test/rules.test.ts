import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ROBBERY_ODDS, CRATE, crateBoxes, cratesIn, sellable, HOMES, DEAREST, levelOf, stockOf, STOCK_HALF_LIFE_H, isHome, useAt, knownFor, firstTrip, FIRST_TRIP_LEAST, flightCost, fundsAfter, paysAt, purseOf, withFlight, costOf, createGalaxy, GOODS, GOOD_IDS, LEAST_HOLD, maxQty, levelAfter, createEvents, eventAt, jumpIn, EVENTS, raises, THEMES, goodsAt, openingLuck, PLANET_SPOTS, ROUTES, STATION, WEALTH, wealthAfter, depthAt, isStation, sizeName, feeAt, taxOf, saleWithRush, PLANET_TRADE, priceOf, inputEffect, inputsFor, RECIPES, workOf, workShare, saleOf, seeded, START_CASH, standardStock, stepLuck, STEP_MS, lossOf, CRAFTS, CRAFT_IDS, CUSTOMS, LAWLESS, LEVELS, robberyChance, searchChance, slotsIn, buySlots, refundOf, upgradeTo, feeFor, planetOf, travelHours, UPGRADE_COST, type GoodId,
  BATTERY, chargeNow, chargeWait, nextTurn, turnOffset, safetyOf, rushBoxes, scarcest, wantOf, type EventKind, type News,
} from '../src/rules.ts';

test('every galaxy fits the rules', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    assert.equal(galaxy.planets.length, 7, 'six planets and the station');
    assert.equal(galaxy.planets.filter(({ id }) => isStation(id)).length, 1);
    for (const { id, x, y } of galaxy.planets) assert.deepEqual({ x, y }, isStation(id) ? { x: STATION.x, y: STATION.y } : PLANET_SPOTS[id], 'always in the same place');
    assert.deepEqual(galaxy.goods, GOOD_IDS);
    // Seven goods to a planet and all of them at the station.
    assert.ok(Object.entries(galaxy.markets).every(([id, list]) => list.length === (isStation(id) ? GOOD_IDS.length : 7)));
    for (const good of GOOD_IDS) assert.ok(Object.values(galaxy.markets).filter((list) => list.includes(good)).length >= 3, good);
    const hours = galaxy.planets.flatMap((a) => galaxy.planets.filter((b) => b !== a).map((b) => travelHours(a, b)));
    assert.ok(Math.min(...hours) >= ROUTES.shortest && Math.max(...hours) <= ROUTES.longest, `${Math.min(...hours)} to ${Math.max(...hours)}`);
    for (const good of galaxy.goods) {
      const factors = galaxy.planets.map((planet) => galaxy.coef[planet.id][good]);
      assert.ok(Math.max(...factors) / Math.min(...factors) > 1.25 && Math.max(...factors) / Math.min(...factors) < 8.5, `${good} ${factors}`);
    }
  }
});

test('splitting an order gains nothing', () => {
  const depth = 1000;
  const stock = stockOf('water', 72, depth); // 72 apiece: a thin stock
  const priceAt = (boxes: number) => priceOf('water', boxes / standardStock('water', depth));
  assert.ok(Math.abs(costOf('water', 72, 100, depth) - costOf('water', 72, 50, depth) - costOf('water', priceAt(stock - 50), 50, depth)) <= 1);
  const parts = [saleOf('water', 72, 50, depth, 1), saleOf('water', priceAt(stock + 50), 50, depth, 1)];
  assert.ok(Math.abs(saleOf('water', 72, 100, depth, 1).revenue - parts[0].revenue - parts[1].revenue) <= 3);
  assert.equal(costOf('water', 72, Math.ceil(stock), depth), Infinity);
});

test('buying and selling on the spot loses money', () => {
  for (const good of Object.keys(GOODS) as (keyof typeof GOODS)[]) {
    const price = GOODS[good].base;
    assert.ok(saleOf(good, priceOf(good, 1 - 10 / standardStock(good, 1000)), 10, 1000, 1).revenue < costOf(good, price, 10, 1000), good);
  }
});

test('a rush can make a good dear but never empty the shelf', () => {
  // Thirty of the biggest ships with all the money in the world, one straight after another.
  let price = GOODS.rime.base;
  let stock = standardStock('rime', 1000);
  const full = stock;
  for (let ship = 0; ship < 30; ship++) {
    const qty = maxQty('rime', price, 1e9, 120, 1000);
    assert.ok(qty <= stock / 2 && Number.isFinite(costOf('rime', price, qty, 1000)));
    stock -= qty;
    price = priceOf('rime', stock / full);
  }
  assert.ok(stock >= 1 && price > GOODS.rime.base * 10);
});

test('maxQty is affordable and one more is not', () => {
  const qty = maxQty('rime', 21.3, 333, 120, 1000);
  assert.ok(costOf('rime', 21.3, qty, 1000) <= 333 && costOf('rime', 21.3, qty + 1, 1000) > 333);
  assert.equal(maxQty('relic', 800, 1e6, 20, 1000), 2);
});

test('the guide always finds a newcomer a trip that pays, wherever they start', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    const prices = Object.fromEntries(galaxy.planets.map(({ id }) => [id, Object.fromEntries(galaxy.goods.map((good) => [good, GOODS[good].base * galaxy.coef[id][good]]))])) as Record<string, Record<GoodId, number>>;
    const world = { season: { ...galaxy, depth: 1000 }, prices, funds: Object.fromEntries(galaxy.planets.map(({ id }) => [id, 1])) };
    for (const { id } of galaxy.planets) {
      const trip = firstTrip(world, { planet: id, craft: null, hold: 0 }, START_CASH)!;
      assert.ok(trip.gain >= FIRST_TRIP_LEAST && trip.to !== id, `${seed} ${id}`);
      const cost = costOf(trip.good, prices[id][trip.good], trip.qty, 1000 * planetOf(galaxy, id).size);
      assert.ok(cost + flightCost(trip.hours) <= START_CASH && trip.qty * GOODS[trip.good].size <= LEAST_HOLD);
    }
  }
});

test('every sale pays the trade tax on top of the good\'s own', () => {
  for (const [good, rate] of [['rime', 0.03], ['water', 0.05], ['sword', 0.08], ['relic', 0.12]] as const) {
    const { revenue, tax } = saleOf(good, 1000, 20, 1000, 1);
    assert.ok(Math.abs(tax / (revenue + tax) - rate) < 0.001, good);
  }
});

test('a stock goes back to where output and need meet, half the way in 3 hours', () => {
  const hour = 3_600_000;
  assert.ok(Math.abs(levelAfter(2, 1, 1, 0, 3 * hour) - 1.5) < 1e-9);
  assert.ok(Math.abs(levelAfter(0.2, 1.3, 1, 0, 99 * hour) - 1 / 1.3) < 1e-3);
  // Half the stock, half as much again.
  assert.ok(Math.abs(priceOf('rime', 0.5) / GOODS.rime.base - 1.5) < 1e-9 && Math.abs(levelOf('rime', priceOf('rime', 0.3)) - 0.3) < 1e-9);
  // In one go or in two.
  const half = levelAfter(2, 1.2, 1, 0, 3 * hour);
  assert.ok(Math.abs(levelAfter(2, 1.2, 1, 0, 8 * hour) - levelAfter(half, 1.2, 1, 3 * hour, 8 * hour)) < 1e-9);
});

test('with nobody trading, events move prices and nothing runs away, inputs included', () => {
  const hour = 3_600_000;
  const strays: { off: number; on: boolean }[] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const random = seeded(seed);
    const galaxy = createGalaxy(random);
    const { planets, goods, coef } = galaxy;
    const events = createEvents(galaxy, 0, 168 * hour, random);
    for (const { id } of planets) {
      const all = <T>(value: (good: GoodId) => T) => Object.fromEntries(goods.map((good) => [good, value(good)])) as Record<GoodId, T>;
      let luck = all(() => openingLuck(random));
      let level = all((good) => 1 / coef[id][good]);
      // The same market with no events and no luck, to compare with: it settles away from where it opened.
      let calm = level;
      for (let at = 0; at < 168 * hour; at += STEP_MS) {
        const calmMake = all((good) => Number(isHome(galaxy, id, good)) * inputsFor(good, goods, (input) => calm[input], coef[id]));
        const calmWork = all((good) => workOf(good, goods, (made) => calmMake[made]));
        calm = all((good) => levelAfter(calm[good], coef[id][good], calmMake[good], 0, STEP_MS, calmWork[good] * useAt(galaxy, id, good)));
        luck = all((good) => stepLuck(luck[good], random));
        const make = all((good) => Number(isHome(galaxy, id, good)) * Math.exp(luck[good] + eventAt(events, id, good, 'make', at)) * inputsFor(good, goods, (input) => level[input], coef[id]));
        const work = all((good) => workOf(good, goods, (made) => make[made]) * Math.exp(eventAt(events, id, good, 'need', at)));
        level = all((good) => levelAfter(level[good] * Math.exp(jumpIn(events, id, good, at - STEP_MS, at)), coef[id][good], make[good], 0, STEP_MS, work[good] * useAt(galaxy, id, good)));
        for (const good of goods) if (isHome(galaxy, id, good)) strays.push({ off: Math.abs(Math.log(level[good] / calm[good])), on: events.some((item) => item.planet === id && item.goods.includes(good) && item.startAt <= at - 2 * hour && at < item.endAt) });
      }
    }
  }
  const middle = (offs: number[]) => offs.sort((a, b) => a - b)[offs.length >> 1];
  const [quiet, stirred] = [false, true].map((on) => middle(strays.filter((each) => each.on === on).map((each) => each.off)));
  // Within a tenth or so on an ordinary day; about double or half when an event nears its end.
  assert.ok(quiet < 0.15, `quiet ${quiet}`);
  assert.ok(stirred > 0.5 && stirred < 0.95, `stirred ${stirred}`);
  const furthest = strays.reduce((most, { off }) => Math.max(most, off), 0);
  // The furthest is a boom while a big delivery of what the good is made of is still there; how much inputs help is capped.
  assert.ok(furthest < Math.log(6), `furthest ${Math.exp(furthest)}`);
});

test('made goods take one input or two, the scarcer one decides, and making them uses the inputs up', () => {
  const all = Object.fromEntries(GOOD_IDS.map((good) => [good, 1])) as Record<GoodId, number>;
  const counts = GOOD_IDS.map((good) => RECIPES[good]?.length ?? 0);
  assert.deepEqual([1, 2].map((count) => counts.filter((each) => each === count).length), [3, 4]);
  for (const good of GOOD_IDS) for (const input of RECIPES[good] ?? []) assert.ok(!RECIPES[input] && GOOD_IDS.includes(input), 'one step from the ground up');
  const level = (scarce: GoodId) => (input: GoodId) => (input === scarce ? 0.6 : 1.4);
  assert.equal(inputsFor('gel', GOOD_IDS, level('rime'), all), inputEffect(0.6, 1));
  assert.equal(inputsFor('gel', GOOD_IDS, level('algae'), all), inputEffect(0.6, 1));
  assert.equal(inputsFor('spice', GOOD_IDS, level('rime'), all), 1);
  // At the usual pace nothing changes; twice the swords take more crystals and steel, and no scrap.
  const swords = (good: GoodId) => (good === 'sword' ? 2 : 1);
  for (const good of GOOD_IDS) assert.equal(workOf(good, GOOD_IDS, () => 1), 1);
  assert.ok(Math.abs(workOf('gem', GOOD_IDS, swords) - 1 - workShare('gem', 'sword')) < 1e-9 && workOf('scrap', GOOD_IDS, swords) === 1);
  for (const good of GOOD_IDS) {
    assert.ok(workOf(good, GOOD_IDS, () => 0.001) > 0.2, `${good} is still wanted when hardly anything is made of it`);
    assert.equal(workOf(good, GOOD_IDS, () => 0), 1, `${good} is used as usual where nothing is made of it at all`);
  }
  const hour = 3_600_000;
  assert.ok(levelAfter(1, 1, 1, 0, 4 * hour, workOf('gem', GOOD_IDS, swords)) < 1);
});

test('whoever makes a good hardly ever makes what goes into it', () => {
  let [beside, all] = [0, 0];
  for (let seed = 1; seed <= 100; seed++) {
    const { homes } = createGalaxy(seeded(seed));
    for (const good of GOOD_IDS) for (const input of RECIPES[good] ?? []) { all++; if (homes[good].some((id) => homes[input].includes(id))) beside++; }
  }
  assert.ok(beside / all < 0.05, `${beside} of ${all}`);
});

test('a planet usually makes what its kind makes', () => {
  let [right, wrong] = [0, 0];
  for (let seed = 1; seed <= 100; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    for (const { id } of galaxy.planets.filter((planet) => !isStation(planet.id))) for (const good of galaxy.goods) {
      const cheap = PLANET_TRADE[id].makes.includes(good) ? 1 : PLANET_TRADE[id].lacks.includes(good) ? -1 : 0;
      if (cheap) -Math.log(galaxy.coef[id][good]) * cheap > -0.05 ? right++ : wrong++;
    }
  }
  assert.ok(wrong / (right + wrong) < 0.25, `${wrong} of ${right + wrong}`);
});

test('up to four events are on at a time, each on its own planet and of its own kind', () => {
  const hour = 3_600_000;
  const end = 168 * hour;
  const seen = new Set<string>();
  let [on, looks] = [0, 0];
  for (let seed = 1; seed <= 100; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    const events = createEvents(galaxy, 0, end, seeded(seed));
    for (const item of events) {
      const { what, times, home, known, pick = Infinity } = THEMES[item.kind];
      seen.add(item.kind);
      assert.ok(!isStation(item.planet) && item.goods.length >= 1 && item.goods.length <= pick && new Set(item.goods).size === item.goods.length);
      assert.ok(item.goods.every((good) => goodsAt(galaxy, item.planet).includes(good) && isHome(galaxy, item.planet, good) === home));
      assert.equal(item.shift, Math.log(times));
      assert.equal(raises(item), ['war', 'festival', 'plague', 'storm', 'strike'].includes(item.kind));
      assert.equal(item.startAt - item.announceAt, known ? EVENTS.ahead * hour : 0);
      assert.ok(item.endAt === end || item.endAt - item.startAt === EVENTS.lasts * hour);
      const [good] = item.goods;
      const rates = (['make', 'need'] as const).map((side) => eventAt(events, item.planet, good, side, item.startAt));
      assert.deepEqual(rates, [what === 'make' ? item.shift : 0, what === 'need' ? item.shift : 0]);
      assert.equal(jumpIn(events, item.planet, good, item.startAt - 1, item.startAt), what === 'stock' ? item.shift : 0);
      assert.equal(jumpIn(events, item.planet, good, item.startAt, item.endAt), 0, 'a stock jumps only once');
    }
    for (const { id } of galaxy.planets) assert.ok(events.filter((item) => item.planet === id).every((item, i, own) => !i || item.kind !== own[i - 1].kind), 'never the same twice running');
    for (let at = 12 * hour; at < end - 12 * hour; at += hour) {
      const open = events.filter((item) => item.startAt <= at && at < item.endAt);
      assert.ok(open.length <= EVENTS.atOnce && new Set(open.map(({ planet }) => planet)).size === open.length && new Set(open.map(({ kind }) => kind)).size === open.length);
      on += open.length;
      looks++;
    }
  }
  assert.equal(seen.size, Object.keys(THEMES).length);
  assert.ok(on / looks > 1.5 && on / looks < 2.5, `${on / looks}`);
});

test('losses are spread over a mixed hold and never take the last box of a kind', () => {
  assert.deepEqual(lossOf([{ qty: 20 }], 0.2), [4]);
  assert.deepEqual(lossOf([{ qty: 10 }, { qty: 2 }, { qty: 1 }], 0.5), [6, 1, 0]);
  assert.deepEqual(lossOf([{ qty: 1 }, { qty: 1 }], 0.5), [0, 0]);
});

test('three kinds of ship: the first upgrade picks one, the rest make it bigger, and going back to the first ship pays half', () => {
  for (const { holds } of Object.values(CRAFTS)) assert.ok(holds.length === LEVELS + 1 && holds[0] === LEAST_HOLD && holds.every((hold, i) => !i || hold > holds[i - 1]));
  assert.equal(slotsIn({ craft: null, hold: 0 }), LEAST_HOLD);
  for (const craft of CRAFT_IDS) {
    assert.deepEqual(upgradeTo({ craft: null, hold: 0 }, craft), { hold: 1, price: 1000 });
    assert.deepEqual(upgradeTo({ craft, hold: 1 }, craft), { hold: 2, price: 3500 });
    assert.equal(upgradeTo({ craft, hold: LEVELS }, craft), null);
  }
  assert.equal(upgradeTo({ craft: 'freighter', hold: 1 }, 'pirate'), null);
  assert.deepEqual([1, 2, 3].map(refundOf), [500, 2250, 8250]);
  assert.deepEqual([1, 2, 3].map((hold) => buySlots({ craft: 'pirate', hold })), [14, 19, 25]);
  for (const craft of [null, 'freighter', 'smuggler'] as const) assert.equal(buySlots({ craft, hold: 1 }), slotsIn({ craft, hold: 1 }));
  assert.ok(CRAFTS.pirate.time < CRAFTS.smuggler.time && CRAFTS.smuggler.time < CRAFTS.freighter.time);
});

test('wild space has more robberies, calm space stricter customs, and only smugglers are searched or untaxed', () => {
  const planets = Object.keys(LAWLESS);
  for (const from of planets) {
    for (const to of planets.filter((each) => each !== from)) {
      const [freighter, smuggler, pirate] = CRAFT_IDS.map((craft) => robberyChance(from, to, craft));
      assert.ok(freighter === smuggler && smuggler > 0 && pirate === 0 && freighter <= 0.3 + 1e-9 && freighter === robberyChance(to, from, 'freighter'));
      assert.equal(robberyChance(from, to, null), 0, 'nobody robs a starter ship');
    }
    assert.ok(searchChance(from, 'smuggler') >= CUSTOMS.least - 1e-9 && searchChance(from, 'smuggler') <= CUSTOMS.most + 1e-9);
    assert.deepEqual([searchChance(from, 'freighter'), searchChance(from, 'pirate'), searchChance(from, null)], [0, 0, 0]);
  }
  // What the page says the odds lie between.
  const near = (one: number, other: number) => Math.abs(one - other) < 1e-9;
  assert.ok(near(robberyChance('moon', 'ring', 'freighter'), ROBBERY_ODDS.least) && near(robberyChance('rust', 'dune', 'freighter'), ROBBERY_ODDS.most));
  assert.ok(robberyChance('rust', 'dune', 'freighter') > robberyChance('moon', 'ring', 'freighter') && searchChance('rust', 'smuggler') < searchChance('moon', 'smuggler'));
  assert.ok(planets.every((planet) => safetyOf(planet) >= 45 && safetyOf(planet) <= 95));
  const sale = (craft: 'smuggler' | 'freighter') => saleWithRush('relic', 800, 3, 1000, 1, undefined, feeFor(STATION.id, craft));
  assert.equal(sale('smuggler').tax, 0);
  assert.ok(Math.abs(sale('smuggler').revenue - sale('freighter').revenue - sale('freighter').tax) <= 1);
});

test('a poor planet pays less, never nothing, and splitting a sale changes nothing', () => {
  assert.deepEqual([paysAt(1), paysAt(0.5), paysAt(0), paysAt(-3)], [1, 1, 0.3, 0.3]);
  const depth = 1000;
  const stock = standardStock('relic', depth);
  for (const funds of [2, 0.6, 0.3, 0.02, -0.5]) {
    const whole = saleOf('relic', 800, 60, depth, funds);
    const first = saleOf('relic', 800, 30, depth, funds);
    const second = saleOf('relic', priceOf('relic', (stock + 30) / stock), 30, depth, first.funds);
    assert.ok(Math.abs(whole.revenue - first.revenue - second.revenue) <= 3, `${funds}`);
    assert.ok(Math.abs(whole.funds - second.funds) < 1e-3);
    assert.ok(Math.abs((funds - whole.funds) * purseOf(depth) - whole.revenue) < 1e-6, 'what the seller gets, the planet pays');
  }
  assert.ok(saleOf('relic', 800, 10, 1000, 0.1).revenue < saleOf('relic', 800, 10, 1000, 1).revenue);
  assert.ok(Math.abs(fundsAfter(0, 0, 12 * 3_600_000) - 0.5) < 1e-9);
});

test('every upgrade costs more than the last, and the flight is part of what cargo costs', () => {
  assert.deepEqual([0.5, 1.5, 4].map(flightCost), [21, 23, 28]);
  const loaded = withFlight([{ good: 'rime', qty: 7, cost: 100 }, { good: 'blaster', qty: 3, cost: 500 }, { good: 'sword', qty: 1, cost: 300 }], 41);
  // Known apart from what was paid for the goods, and adding up over several flights.
  assert.deepEqual([loaded, withFlight(loaded, 41)].map((items) => items.reduce((sum, { flown }) => sum + flown!, 0)), [41, 82]);
  assert.equal(loaded.reduce((sum, { cost }) => sum + cost, 0), 941);
  assert.ok(UPGRADE_COST.every((cost, i) => !i || cost > UPGRADE_COST[i - 1]));
});

test('every planet makes three goods and nobody else makes them, and a full load moves an ordinary market a little', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const { planets, goods, coef, homes, markets } = createGalaxy(seeded(seed));
    for (const { id } of planets) assert.equal(goods.filter((good) => homes[good].includes(id)).length, isStation(id) ? 0 : HOMES.each);
    for (const good of goods) {
      assert.ok(homes[good].length === 1 || homes[good].length === 2, `${seed} ${good}`);
      assert.ok(homes[good].every((id) => markets[id].includes(good)), 'what a planet makes, it sells');
      const usual = planets.map(({ id }) => id).sort((a, b) => coef[a][good] - coef[b][good]);
      assert.ok(homes[good].includes(usual[0]), 'cheapest where it is made');
    }
  }
  // Unattended, the stock where it isn't made only shrinks, slowly, and the price stops at DEAREST.
  const hour = 3_600_000;
  const after = (hours: number) => levelAfter(0.5, 2, 0, 0, hours * hour, STOCK_HALF_LIFE_H / HOMES.lastsH);
  assert.ok(after(6) > 0.4 && after(24) < after(6) && after(999) === HOMES.least, `${after(6)} ${after(24)}`);
  assert.equal(priceOf('water', after(999)), GOODS.water.base * DEAREST);
  // Little of what is dear: a full load of anything moves an ordinary market by 5 to 20%.
  for (const good of Object.keys(GOODS) as (keyof typeof GOODS)[]) {
    const share = 120 / GOODS[good].size / standardStock(good, 1000);
    assert.ok(share > 0.05 && share < 0.2, `${good} ${share}`);
  }
});

test('goods come from one or two places and get dearer with the distance from there', () => {
  let ends = 0;
  let neighbours = 0;
  let [count, odd] = [0, 0];
  for (let seed = 1; seed <= 100; seed++) {
    const { planets, goods, coef } = createGalaxy(seeded(seed));
    const pairs = planets.flatMap((a) => planets.filter((b) => b !== a).map((b) => ({ a: a.id, b: b.id, hours: travelHours(a, b) }))).sort((x, y) => x.hours - y.hours);
    for (const good of goods) {
      const gap = ({ a, b }: { a: string; b: string }) => Math.abs(Math.log(coef[a][good] / coef[b][good]));
      ends += gap(pairs.at(-1)!);
      neighbours += gap(pairs[0]);
      count++;
      const makers = [...planets].sort((a, b) => coef[a.id][good] - coef[b.id][good]);
      const cheapest = makers[0];
      const farOnes = makers.slice(-1)[0];
      assert.ok(coef[farOnes.id][good] / coef[cheapest.id][good] > 1.3, `${seed} ${good}`);
      if (PLANET_TRADE[cheapest.id].lacks.includes(good)) odd++;
    }
  }
  assert.ok(odd / count < 0.02, `${odd} of ${count} made where they are short`);
  assert.ok(ends / count > 2 * (neighbours / count), `${ends / count} ${neighbours / count}`);
});

test('every planet trades eight goods, three it makes and two it needs among them, and no cargo is without a buyer', () => {
  const gaps: number[] = [];
  const needs: number[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    const { planets, goods, coef } = galaxy;
    const markets = galaxy.markets;
    assert.deepEqual(markets.station, goods, 'the station trades everything');
    for (const { id } of planets.filter((planet) => !isStation(planet.id))) {
      assert.equal(new Set(markets[id]).size, 7);
      const { makes, lacks } = knownFor(galaxy, id);
      assert.deepEqual([...makes, ...lacks].sort(), [...markets[id]].sort(), 'every good is made here or needed here');
      assert.equal(makes.length, HOMES.each);
      needs.push(...lacks.map((good) => coef[id][good]));
      const reach = planets.filter((other) => other.id !== id && markets[id].some((good) => markets[other.id].includes(good)));
      assert.ok(reach.length >= 3, `${seed} ${id} ${reach.length}`);
      // The best a planet's own goods can do elsewhere.
      gaps.push(Math.max(...makes.flatMap((good) => planets.filter((other) => markets[other.id].includes(good)).map((other) => coef[other.id][good] / coef[id][good]))));
    }
    for (const good of goods) assert.ok(planets.some(({ id }) => !isStation(id) && markets[id].includes(good) && !galaxy.homes[good].includes(id)), `${seed} ${good} has a planet to go to`);
  }
  gaps.sort((a, b) => a - b);
  assert.ok(needs.filter((usual) => usual < 1).length < 0.1 * needs.length, 'what is needed is nearly always dear');
  assert.ok(gaps[gaps.length >> 1] > 1.4 && gaps[Math.floor(gaps.length / 10)] > 1.15, `${gaps[gaps.length >> 1]} ${gaps[Math.floor(gaps.length / 10)]}`);
});

test('the station trades everything, takes a fee, and is left alone', () => {
  const galaxy = createGalaxy(seeded(5));
  assert.deepEqual(knownFor(galaxy, STATION.id), { makes: [], lacks: [] });
  const [there, elsewhere] = [saleWithRush('water', 60, 20, 1000, 1, undefined, feeAt(STATION.id)), saleWithRush('water', 60, 20, 1000, 1)];
  assert.ok(Math.abs(there.tax / elsewhere.tax - (taxOf('water') + STATION.fee) / taxOf('water')) < 0.02);
  const news = createEvents(galaxy, 0, 7 * 24 * 3_600_000, seeded(5));
  assert.ok(news.length > 10 && news.every((item) => !isStation(item.planet)));
});

test('planets come in every size, big and small ones each season', () => {
  const all: number[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const { planets, start } = createGalaxy(seeded(seed));
    const sizes = planets.filter(({ id }) => !isStation(id)).map(({ size }) => size);
    assert.ok(sizes.every((size) => purseOf(1000 * size) >= 10_000 && purseOf(1000 * size) <= 100_000), `${sizes}`);
    assert.ok(sizes.some((size) => sizeName(size) === 'big') && sizes.some((size) => sizeName(size) === 'small'), `${sizes}`);
    assert.notEqual(sizeName(planets.find(({ id }) => id === start)!.size), 'small');
    all.push(...sizes);
  }
  assert.ok(new Set(all).size > 100);
});

test('planets thrive on deliveries and fade without them, within limits', () => {
  assert.equal(wealthAfter(1, 500, 500, 100), 1);
  assert.equal(wealthAfter(1, 0, 0, 100), 1, 'nobody flying is nobody left out');
  assert.ok(wealthAfter(1, 1000, 500, 12) > 1.1 && wealthAfter(1, 100, 500, 12) < 0.9);
  assert.ok(Math.abs(wealthAfter(1, 1e9, 500, 1e4) - WEALTH.most) < 1e-9 && Math.abs(wealthAfter(1, 0, 500, 1e4) - WEALTH.least) < 1e-9);
  assert.ok(Math.abs(wealthAfter(wealthAfter(1, 900, 500, 5), 900, 500, 7) - wealthAfter(1, 900, 500, 12)) < 1e-9, 'however often it is worked out');
  const galaxy = createGalaxy(seeded(5));
  const [planet] = galaxy.planets;
  const before = depthAt(1000, galaxy, planet.id);
  planet.wealth = 1.5;
  assert.ok(Math.abs(depthAt(1000, galaxy, planet.id) - before * 1.5) < 1e-9);
  assert.equal(galaxy.planets.find(({ id }) => isStation(id))!.wealth, undefined);
});

test('every good has two homes, and is wanted somewhere', () => {
  const trades = Object.values(PLANET_TRADE);
  for (const good of GOOD_IDS) {
    assert.equal(trades.filter(({ makes }) => makes.includes(good)).length, 2, good);
    assert.ok(trades.some(({ lacks }) => lacks.includes(good)), good);
  }
  assert.ok(trades.every(({ makes, lacks }) => !makes.some((good) => lacks.includes(good))));
});

test('a battery runs down in flight and charges from landing on, never past full', () => {
  const HOUR = 3_600_000;
  assert.equal(chargeNow(BATTERY.hours, null, 5 * HOUR), BATTERY.hours);
  assert.equal(chargeNow(3, 10 * HOUR, 8 * HOUR), 5, 'two hours of flight to go');
  assert.equal(chargeNow(3, 10 * HOUR, 10 * HOUR), 3, 'landing');
  assert.equal(chargeNow(3, 10 * HOUR, 12 * HOUR), 3 + 2 * BATTERY.perHour);
  assert.equal(chargeNow(3, 0, 100 * HOUR), BATTERY.hours);
  assert.equal(chargeWait(4, 3), 0);
  assert.equal(chargeWait(1, 4), 3 / BATTERY.perHour);
  // Empty to full takes the 8 hours that leave 16 of the day to fly.
  assert.equal(chargeWait(0, BATTERY.hours), 12);
});

test("every planet's output changes once an hour, at a minute of its own", () => {
  const { planets } = createGalaxy(seeded(4));
  const HOUR = 3_600_000;
  const minutes = planets.map(({ id }) => turnOffset(planets, id) / 60_000);
  assert.equal(new Set(minutes).size, planets.length);
  assert.ok(minutes[0] === 0 && minutes.every((minute, i) => Number.isInteger(minute) && minute < 60 && (!i || minute - minutes[i - 1] >= 7)), `${minutes}`);
  for (const { id } of planets) {
    const next = nextTurn(planets, id, 5.4 * HOUR);
    assert.ok(next > 5.4 * HOUR && next <= 6.4 * HOUR && next % HOUR === turnOffset(planets, id));
    assert.equal(nextTurn(planets, id, next), next + HOUR);
  }
});

test('the scarcest good against its standard stock gets the rush order, however cheap it is', () => {
  const at = (good: GoodId, times: number) => ({ good, here: GOODS[good].base * times });
  assert.equal(scarcest([at('relic', 1.5), at('rime', 3), at('sword', 2)]).good, 'rime');
});

test('any rush order fits the smallest ship, and none costs a planet more than a tenth of its purse', () => {
  for (const good of GOOD_IDS) for (const roll of [0, 0.5, 1]) {
    const boxes = rushBoxes(good, GOODS[good].base, 1e6, roll);
    assert.ok(boxes >= 1 && boxes * GOODS[good].size <= LEAST_HOLD, `${good} ${boxes}`);
    const [depth, price] = [1000, GOODS[good].base * 3];
    assert.ok(rushBoxes(good, price, depth, roll) * price <= purseOf(depth) / 10);
  }
  assert.deepEqual((['rime', 'gem', 'armour', 'sword', 'relic'] as const).map((good) => [0, 1].map((roll) => rushBoxes(good, 1, 1e6, roll))), [[10, 20], [5, 10], [3, 6], [2, 4], [1, 2]]);
});

test('an event moves prices at once, and trading by them adds up as at any other time', () => {
  const event = (kind: EventKind) => [{ kind, planet: 'bay', goods: ['gel'], shift: Math.log(THEMES[kind].times), announceAt: 0, startAt: 10, endAt: 20 }] as News[];
  const priceAt = (kind: EventKind, at: number, boxes = 200) => priceOf('gel', boxes / standardStock('gel', 1000) / wantOf(event(kind), 'bay', 'gel', at));
  const times = (kind: EventKind) => priceAt(kind, 15) / priceAt(kind, 5);
  for (const kind of ['war', 'festival', 'plague', 'strike'] as const) assert.ok(Math.abs(times(kind) - 1.5) < 0.01, kind);
  assert.ok(Math.abs(times('truce') - 0.4) < 0.01);
  assert.ok(Math.abs(times('harvest') - 0.65) < 0.01);
  // These move the stock itself.
  for (const kind of ['lode', 'storm'] as const) assert.equal(times(kind), 1);
  assert.equal(priceAt('truce', 20), priceAt('truce', 5), 'and it ends at once');
  assert.equal(wantOf(event('truce'), 'rose', 'gel', 15), 1, 'nowhere else');
  // Selling and buying back at an unwanted price must not pay: the price has to follow the real boxes.
  const want = wantOf(event('truce'), 'bay', 'gel', 15);
  const [low, high] = [priceAt('truce', 15), priceAt('truce', 15, 220)];
  assert.ok(Math.abs(saleOf('gel', low, 20, 1000, 1, 0, want).revenue - costOf('gel', high, 20, 1000, want)) <= 2);
  const most = maxQty('gel', low, 500, 1000, 1000, want);
  assert.ok(costOf('gel', low, most, 1000, want) <= 500 && most <= 100);
});

test('a crate holds as many boxes of one good as fit, and none is made of what does not fill one', () => {
  for (const good of GOOD_IDS) {
    const slots = crateBoxes(good) * GOODS[good].size;
    assert.ok(slots <= CRATE.slots && slots + GOODS[good].size > CRATE.slots, good);
    assert.deepEqual(cratesIn([{ good, boxes: crateBoxes(good) * 2 - 1 }]), [good]);
    // One search of the smallest smuggler, full of one good, is enough for a crate.
    const [taken] = lossOf([{ qty: Math.floor(slotsIn({ craft: 'smuggler', hold: 1 }) / GOODS[good].size) }], CUSTOMS.share);
    assert.ok(cratesIn([{ good, boxes: taken }]).length >= 1, good);
  }
  assert.deepEqual(cratesIn([]), []);
  // Some goods are worth more than the price and some less, or there would be nothing to hope for or to fear.
  const worth = GOOD_IDS.map((good) => crateBoxes(good) * GOODS[good].base);
  assert.ok(Math.min(...worth) < CRATE.price * 0.7 && Math.max(...worth) > CRATE.price * 1.4);
});
test('only what came out of a crate at this stop has to wait', () => {
  const plain = { good: 'rime', qty: 4, cost: 90 } as const;
  assert.equal(sellable([plain])[0], plain);
  assert.deepEqual(sellable([plain, { good: 'relic', qty: 1, cost: 600, fresh: { qty: 1, cost: 600 } }, { good: 'steel', qty: 5, cost: 900, flown: 20, fresh: { qty: 3, cost: 600 } }]), [plain, { good: 'steel', qty: 2, cost: 300, flown: 20 }]);
});
