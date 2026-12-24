import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  afterRot, knownFor, firstTrip, FIRST_TRIP_LEAST, flightCost, fundsAfter, paysAt, purseOf, strengthOf, withFlight, costOf, createGalaxy, createNews, GOODS, HOLDS, maxQty, levelAfter, newsFlow, openingLuck, PLANET_TRADE, priceOf, inputEffect, RECIPES, saleOf, seeded, START_CASH, standardStock, usualMake, stepLuck, STEP_MS, boxesLost, lossOf, dangerOf, pirateRisk, piratesAt, planetOf, travelHours, UPGRADE_COST, type GoodId,
} from '../src/rules.ts';

test('every galaxy fits the rules', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 200; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    assert.ok(galaxy.planets.length >= 8 && galaxy.planets.length <= 10);
    assert.equal(galaxy.goods.length, 12);
    galaxy.goods.forEach((good) => seen.add(good));
    const hours = galaxy.planets.flatMap((a) => galaxy.planets.filter((b) => b !== a).map((b) => travelHours(a, b)));
    assert.ok(Math.min(...hours) >= 1 / 3 - 0.01 && Math.min(...hours) <= 0.42, `shortest ${Math.min(...hours)}`);
    assert.ok(Math.max(...hours) >= 3.5 && Math.max(...hours) <= 4, `longest ${Math.max(...hours)}`);
    // A galaxy drawn before the longest route went from 8 hours to 4 keeps its own.
    const [a, b] = galaxy.planets.map(({ quick, ...planet }) => planet);
    assert.ok(Math.abs((travelHours(a, b) - 1 / 3) / 8 - (travelHours(galaxy.planets[0], galaxy.planets[1]) - 1 / 3) / 3.8) < 0.04);
    for (const good of galaxy.goods) {
      const factors = galaxy.planets.map((planet) => galaxy.coef[planet.id][good]);
      assert.ok(Math.max(...factors) / Math.min(...factors) >= 1.3 && Math.max(...factors) < 2, `${good} ${factors}`);
    }
  }
  assert.equal(seen.size, Object.keys(GOODS).length);
});

test('splitting an order gains nothing', () => {
  const [depth, base] = [1000, GOODS.iron.base];
  const [stock, after] = [(base * depth) / 60, (base * depth) / 60 - 50]; // 60 apiece: a thin stock
  assert.ok(Math.abs(costOf('iron', 60, 100, depth) - costOf('iron', 60, 50, depth) - costOf('iron', (base * depth) / after, 50, depth)) <= 1);
  const parts = [saleOf('iron', 60, 50, depth, 1), saleOf('iron', (base * depth) / (stock + 50), 50, depth, 1)];
  assert.ok(Math.abs(saleOf('iron', 60, 100, depth, 1).revenue - parts[0].revenue - parts[1].revenue) <= 3);
  assert.equal(costOf('iron', 60, Math.ceil(stock), depth), Infinity);
});

test('buying and selling on the spot loses money', () => {
  for (const good of Object.keys(GOODS) as (keyof typeof GOODS)[]) {
    const price = GOODS[good].base;
    assert.ok(saleOf(good, GOODS[good].base / (1 - 10 / standardStock(good, 1000)), 10, 1000, 1).revenue < costOf(good, price, 10, 1000), good);
  }
});

test('a rush can make a good dear but never empty the shelf', () => {
  // Thirty of the biggest ships with all the money in the world, one straight after another.
  let price = GOODS.ice.base;
  let stock = standardStock('ice', 1000);
  const full = stock;
  for (let ship = 0; ship < 30; ship++) {
    const qty = maxQty('ice', price, 1e9, 120, 1000);
    assert.ok(qty <= stock / 2 && Number.isFinite(costOf('ice', price, qty, 1000)));
    stock -= qty;
    price = (GOODS.ice.base * full) / stock;
  }
  assert.ok(stock >= 1 && price > GOODS.ice.base * 100);
});

test('maxQty is affordable and one more is not', () => {
  const qty = maxQty('ice', 21.3, 333, 120, 1000);
  assert.ok(costOf('ice', 21.3, qty, 1000) <= 333 && costOf('ice', 21.3, qty + 1, 1000) > 333);
  assert.equal(maxQty('relic', 800, 1e6, 20, 1000), 2);
});

test('the guide always finds a newcomer a trip that pays, wherever they start', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    const prices = Object.fromEntries(galaxy.planets.map(({ id }) => [id, Object.fromEntries(galaxy.goods.map((good) => [good, GOODS[good].base * galaxy.coef[id][good]]))])) as Record<string, Record<GoodId, number>>;
    const world = { season: { ...galaxy, depth: 1000 }, prices, funds: Object.fromEntries(galaxy.planets.map(({ id }) => [id, 1])), pirates: null };
    for (const { id } of galaxy.planets) {
      const trip = firstTrip(world, { planet: id, hold: 0, engine: 0, weapon: 0 }, START_CASH)!;
      assert.ok(trip.gain >= FIRST_TRIP_LEAST && trip.to !== id, `${seed} ${id}`);
      const cost = costOf(trip.good, prices[id][trip.good], trip.qty, 1000 * planetOf(galaxy, id).size);
      assert.ok(cost + flightCost({ hold: 0, engine: 0 }) <= START_CASH && trip.qty * GOODS[trip.good].size <= HOLDS[0]);
    }
  }
});

test('every sale pays the trade tax on top of the good\'s own', () => {
  for (const [good, rate] of [['ice', 0.03], ['iron', 0.05], ['chip', 0.08], ['relic', 0.12]] as const) {
    const { revenue, tax } = saleOf(good, 1000, 20, 1000, 1);
    assert.ok(Math.abs(tax / (revenue + tax) - rate) < 0.001, good);
  }
});

test('cargo never drops to nothing', () => {
  assert.equal(afterRot('med', 1, 8), 1);
  assert.equal(afterRot('iron', 40, 8), 40);
});

test('a stock goes back to where output and need meet, half the way in 3 hours', () => {
  const hour = 3_600_000;
  assert.ok(Math.abs(levelAfter(2, 1, 1, [], 'bay', 'ice', 0, 3 * hour) - 1.5) < 1e-9);
  assert.ok(Math.abs(priceOf('ice', levelAfter(0.2, 1.3, 1, [], 'bay', 'ice', 0, 99 * hour)) - 26) < 0.01);
  // In one go or in two, with news starting and ending on the way.
  const news = [{ kind: 'demand', planet: 'bay', good: 'ice', shift: 0.4, announceAt: 0, startAt: 2 * hour, endAt: 5 * hour }] as const;
  const whole = levelAfter(1, 1, 1, [...news], 'bay', 'ice', 0, 8 * hour);
  const half = levelAfter(1, 1, 1, [...news], 'bay', 'ice', 0, 3 * hour);
  assert.ok(Math.abs(whole - levelAfter(half, 1, 1, [...news], 'bay', 'ice', 3 * hour, 8 * hour)) < 1e-9);
  assert.ok(half < 1 && Math.abs(levelAfter(1, 1, 1, [...news], 'bay', 'ice', 0, 48 * hour) - 1) < 0.001);
});

test('with nobody trading, prices keep moving but never run away, inputs included', () => {
  const random = seeded(7);
  const { planets, goods, coef } = createGalaxy(random);
  const luck = Object.fromEntries(goods.map((good) => [good, openingLuck(planets, random)]));
  const level = Object.fromEntries(goods.map((good) => [good, planets.map((planet) => 1 / coef[planet.id][good])]));
  const strays: number[] = [];
  for (let step = 0; step < 60 * 144; step++) {
    const before = structuredClone(level);
    for (const good of goods) {
      const input = RECIPES[good];
      luck[good] = stepLuck(luck[good], planets, random);
      planets.forEach((planet, i) => {
        const inputs = input && goods.includes(input) ? inputEffect(before[input][i], coef[planet.id][input]) : 1;
        level[good][i] = levelAfter(level[good][i], coef[planet.id][good], Math.exp(luck[good][i]) * inputs, [], planet.id, good, 0, STEP_MS);
        strays.push(-Math.log(level[good][i] * coef[planet.id][good]));
      });
    }
  }
  const sigma = Math.sqrt(strays.reduce((sum, value) => sum + value * value, 0) / strays.length);
  assert.ok(sigma > 0.32 && sigma < 0.52, `sigma ${sigma}`);
  assert.ok(strays.every((value) => Math.abs(value) < Math.log(8)));
});

test('a planet usually makes what its kind makes', () => {
  let [right, wrong] = [0, 0];
  for (let seed = 1; seed <= 100; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    for (const { id } of galaxy.planets) for (const good of galaxy.goods) {
      const cheap = PLANET_TRADE[id].makes.includes(good) ? 1 : PLANET_TRADE[id].lacks.includes(good) ? -1 : 0;
      if (cheap) -Math.log(galaxy.coef[id][good]) * cheap > -0.05 ? right++ : wrong++;
    }
  }
  assert.ok(wrong / (right + wrong) < 0.25, `${wrong} of ${right + wrong}`);
});

test('one event at a time, a new one every 4 to 5 hours, never twice running on one planet', () => {
  const galaxy = createGalaxy(seeded(5));
  const hour = 3_600_000;
  for (let seed = 1; seed <= 50; seed++) {
    const news = createNews(galaxy, 0, 168 * hour, seeded(seed)).filter((item) => item.kind !== 'pirates');
    assert.ok(news.length >= 34 && news.length <= 42, `${news.length}`);
    assert.equal(news[0].startAt, 0);
    news.forEach((item, i) => {
      if (i) assert.ok(item.announceAt - news[i - 1].announceAt >= 4 * hour - 1 && item.announceAt - news[i - 1].announceAt <= 5 * hour + 1);
      assert.ok(item.startAt === item.announceAt && item.endAt === (news[i + 1]?.startAt ?? 168 * hour));
      assert.notEqual(item.planet, news[i - 1]?.planet);
      if (item.good) {
        assert.ok(galaxy.markets![item.planet].includes(item.good) && !knownFor(galaxy, item.planet)[item.kind === 'demand' ? 'makes' : 'lacks'].includes(item.good), 'about something people can trade there');
        const flow = newsFlow(news, item.planet, item.good, item.startAt);
        assert.equal(item.kind === 'demand' ? flow.need : flow.make, Math.exp(item.shift));
        assert.deepEqual(newsFlow(news, item.planet, item.good, item.endAt), { make: 1, need: 1 });
      }
    });
  }
});

test('losses are spread over a mixed hold and never take the last box of a kind', () => {
  assert.deepEqual(lossOf([{ qty: 20 }], 0.2), [4]);
  assert.deepEqual(lossOf([{ qty: 10 }, { qty: 2 }, { qty: 1 }], 0.5), [6, 1, 0]);
  assert.equal(boxesLost([{ qty: 1 }, { qty: 1 }], 0.5), 0);
});

test('one band of pirates roams, and routes that touch its planet are the dangerous ones', () => {
  const hour = 3_600_000;
  for (let seed = 1; seed <= 100; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    const news = createNews(galaxy, 0, 168 * hour, seeded(seed));
    const stops = news.filter((item) => item.kind === 'pirates');
    assert.ok(stops.length >= 12 && stops.length <= 17, `${stops.length}`);
    stops.forEach((stop, i) => assert.ok(stop.startAt === (stops[i - 1]?.endAt ?? 0) && stop.planet !== stops[i - 1]?.planet));
    assert.equal(stops.at(-1)!.endAt, 168 * hour);
    const { planet } = piratesAt(news, 20 * hour)!;
    const [first, ...others] = galaxy.planets.filter((each) => each.id !== planet);
    const danger = (from: string, to: string) => dangerOf(galaxy, { planet, since: 0, strength: 1, sold: 0 }, planetOf(galaxy, from), planetOf(galaxy, to));
    assert.ok(Math.abs(danger(planet, first.id) - 3) < 1e-9 && Math.abs(danger(first.id, planet) - 3) < 1e-9);
    assert.ok(Math.min(...[first, ...others].flatMap((from) => others.filter((to) => to !== from).map((to) => danger(from.id, to.id)))) < 1);
  }
  assert.equal(pirateRisk(8, 3), 0.35);
});

test('a poor planet pays less, never nothing, and splitting a sale changes nothing', () => {
  assert.deepEqual([paysAt(1), paysAt(0.5), paysAt(0), paysAt(-3)], [1, 1, 0.7, 0.7]);
  const depth = 1000;
  const stock = standardStock('relic', depth);
  for (const funds of [2, 0.6, 0.3, 0.02, -0.5]) {
    const whole = saleOf('relic', 800, 60, depth, funds);
    const first = saleOf('relic', 800, 30, depth, funds);
    const second = saleOf('relic', (800 * stock) / (stock + 30), 30, depth, first.funds);
    assert.ok(Math.abs(whole.revenue - first.revenue - second.revenue) <= 3, `${funds}`);
    assert.ok(Math.abs(whole.funds - second.funds) < 1e-3);
    assert.ok(Math.abs((funds - whole.funds) * purseOf(depth) - whole.revenue) < 1e-6, 'what the seller gets, the planet pays');
  }
  assert.ok(saleOf('relic', 800, 10, 1000, 0.1).revenue < saleOf('relic', 800, 10, 1000, 1).revenue);
  assert.ok(Math.abs(fundsAfter(0, 0, 12 * 3_600_000) - 0.5) < 1e-9);
});

test('every upgrade costs more than the last, and the flight is part of what cargo costs', () => {
  assert.deepEqual([[0, 0], [3, 0], [0, 3], [3, 3]].map(([hold, engine]) => flightCost({ hold, engine })), [20, 120, 30, 180]);
  const loaded = withFlight([{ good: 'ice', qty: 7, cost: 100 }, { good: 'part', qty: 3, cost: 500 }, { good: 'chip', qty: 1, cost: 300 }], 41);
  assert.equal(loaded.reduce((sum, { cost }) => sum + cost, 0), 941);
  for (const costs of Object.values(UPGRADE_COST)) assert.ok(costs.length === HOLDS.length - 1 && costs.every((cost, i) => !i || cost > costs[i - 1]));
  assert.ok(strengthOf(0) === 0.6 && Math.abs(strengthOf(0.8) - 1) < 1e-9 && strengthOf(1e6) <= 1.5);
});

test('planets come in sizes, the start is never small, and a home of a good makes far more of it', () => {
  const ratios: number[] = [];
  for (let seed = 1; seed <= 100; seed++) {
    const { planets, goods, coef, start } = createGalaxy(seeded(seed));
    assert.deepEqual([0.5, 2].map((size) => planets.filter((planet) => planet.size === size).length), [3, 2]);
    assert.ok(planetOf({ planets }, start).size >= 1);
    for (const good of goods) {
      const makes = planets.map(({ id }) => usualMake(coef[id][good]));
      ratios.push(Math.max(...makes) / Math.min(...makes));
    }
  }
  ratios.sort((a, b) => a - b);
  assert.ok(ratios[ratios.length >> 1] > 2.5, `${ratios[ratios.length >> 1]}`);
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
  assert.ok(ends / count > 3 * (neighbours / count), `${ends / count} ${neighbours / count}`);
});

test('every planet trades six goods, two it makes and two it needs among them, and no cargo is without a buyer', () => {
  const gaps: number[] = [];
  for (let seed = 1; seed <= 200; seed++) {
    const galaxy = createGalaxy(seeded(seed));
    const { planets, goods, coef } = galaxy;
    const markets = galaxy.markets!;
    for (const { id } of planets) {
      const byPrice = [...goods].sort((a, b) => coef[id][a] - coef[id][b]);
      assert.equal(new Set(markets[id]).size, 6);
      assert.deepEqual([markets[id].slice(0, 2), markets[id].slice(-2)], [byPrice.slice(0, 2), byPrice.slice(-2)]);
      const { makes, lacks } = knownFor(galaxy, id);
      assert.ok(makes.every((good) => coef[id][good] < 1) && lacks.every((good) => coef[id][good] > 1));
      const reach = planets.filter((other) => other.id !== id && markets[id].some((good) => markets[other.id].includes(good)));
      assert.ok(reach.length >= 4, `${seed} ${id} ${reach.length}`);
      // The best a planet's own goods can do elsewhere.
      gaps.push(Math.max(...makes.flatMap((good) => planets.filter((other) => markets[other.id].includes(good)).map((other) => coef[other.id][good] / coef[id][good]))));
    }
    for (const good of goods) assert.ok(planets.filter(({ id }) => markets[id].includes(good)).length >= 3, `${seed} ${good}`);
  }
  gaps.sort((a, b) => a - b);
  assert.ok(gaps[gaps.length >> 1] > 1.4 && gaps[Math.floor(gaps.length / 10)] > 1.15, `${gaps[gaps.length >> 1]} ${gaps[Math.floor(gaps.length / 10)]}`);
});
