// The world moving on by itself: new weeks, prices, arrivals and player bots.
// main.ts runs `tick` every minute; after downtime it catches up on what it missed.

import type { Pool, PoolClient } from 'pg';
import { transaction } from './db.ts';
import {
  batteryOf, currentSeason, depart, depthIn, enterSeason, fundsAt, inboundOf, marketsAt, payPlanet, rushesAt, marketsOf, moveMarket, nameForBot, piratesOf, Refused, setFunds, sell, settle, shipsOf, takeRelief, trafficOf, upgrade,
  type Player, type Season, type Turn,
} from './game.ts';
import {
  costOf, createGalaxy, createNews, chargeWait, flightHours, flightCost, HOLDS, inputsFor, LEVELS, levelAfter, marketDepth, maxQty, openingLuck, PARTS, PIRATES, piratesAt, pirateRisk, planetOf, priceOf, purseOf, RELIEF, robbedShare, rushBoxes, scarcest, RUSH, GOODS, saleWithRush, SHIP_NAMES,
  saleOf, sigmaOf, slotsOf, STEP_MS, CHART_MS, standardStock, stepLuck, turnOffset, stockOf, travelHours, UPGRADE_COST, workOf, type GoodId, type Part, type PlanetId, type Random, goodsAt, feeAt, isStation, WEALTH, wealthAfter, outputNews, wealthMake,
} from './rules.ts';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
export const BOT_FLOOR = 200;
/** Ships in all when few people are about: every person who came today takes a bot's place. */
export const TRADERS = 20;
/**
 * One bot in ten reads the market properly; the rest take what looks good, or anything. They fly two or three
 * times a day, a little less than somebody who drops by three times, so that people can beat them.
 */
export const BOT_VISITS: [number, number] = [7, 11];
const botAt = (place: number): { style: Style; every: [number, number] } => ({ style: place % 10 === 3 ? 'careful' : place % 2 ? 'greedy' : 'reckless', every: BOT_VISITS });

/**
 * Weeks end everywhere at once, on Sunday 14:00 UTC: 22:00 in China, 14:00 in London, 9:00 in New
 * York, 6:00 in Los Angeles (an hour later there in summer). A first week shorter than two days runs on to the
 * next Sunday.
 */
export function seasonEnd(now: Date): Date {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ((7 - now.getUTCDay()) % 7), 14));
  while (end.getTime() - now.getTime() < 2 * DAY_MS) end.setTime(end.getTime() + 7 * DAY_MS);
  return end;
}

export async function ensureSeason(pool: Pool, now: Date, random: Random): Promise<Season> {
  const running = await currentSeason(pool, now);
  if (running) return running;
  return transaction(pool, async (client) => {
    // Two requests can both find the old week over; the second one waits, then finds the new week.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['shardbay-season']);
    const made = await currentSeason(client, now);
    if (made) return made;
    const galaxy = createGalaxy(random);
    const { rows } = await client.query<Season>(
      'INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) VALUES ($1, $2, $3, $4, $5, $1) RETURNING *',
      [now, seasonEnd(now), JSON.stringify(galaxy),
        JSON.stringify(createNews(galaxy, now.getTime(), seasonEnd(now).getTime(), random)), marketDepth(0)]);
    for (const good of galaxy.goods) {
      const luck = openingLuck(galaxy.planets, random, sigmaOf(good));
      for (const [i, planet] of galaxy.planets.entries()) {
        // As if the week's first luck had already been at work on the stock for a while.
        await client.query('INSERT INTO markets (season_id, planet, good, luck, level, level_at) VALUES ($1, $2, $3, $4, $5, $6)',
          [rows[0].id, planet.id, good, luck[i], Math.exp(0.75 * luck[i]) / galaxy.coef[planet.id][good], now]);
      }
    }
    for (const planet of galaxy.planets) await client.query('INSERT INTO planets (season_id, planet, funds_at) VALUES ($1, $2, $3)', [rows[0].id, planet.id, now]);
    await client.query('INSERT INTO pirates (season_id) VALUES ($1)', [rows[0].id]);
    return nameForBot(client, rows[0]);
  });
}

/** The pirates' own trade: what they took since the last tick is sold where they are, and the money buys supplies there. */
async function runPirates(pool: Pool, turn: Turn): Promise<void> {
  const { season, now } = turn;
  const stop = piratesAt(season.news, now.getTime());
  if (!stop) return;
  await transaction(pool, async (client) => {
    const { rows: [band] } = await client.query<{ cash: number }>('SELECT cash FROM pirates WHERE season_id = $1 FOR UPDATE', [season.id]);
    // Emptied and counted in one go: a robbery meanwhile waits for the next tick.
    const { rows: items } = await client.query<{ good: GoodId; qty: number }>(
      'WITH taken AS (DELETE FROM loot WHERE season_id = $1 RETURNING good, qty) SELECT good, sum(qty)::integer AS qty FROM taken GROUP BY good ORDER BY good', [season.id]);
    if (!items.length) return;
    const to = stop.planet;
    const depth = depthIn(season, to);
    const who = { id: null, actor: 'pirate' as const, name: '海盗' };
    const buys = PIRATES.buys;
    const markets = await marketsAt(client, turn, to, [...new Set([...items.map((item) => item.good), ...buys])], true);
    let funds = await fundsAt(client, turn, to, true);
    let { cash } = band;
    let spent = 0;
    const move = async (good: GoodId, qty: number, total: number) => {
      const market = markets.get(good)!;
      await moveMarket(client, turn, to, good, market, qty, total, who);
      const level = market.level - qty / standardStock(good, depth);
      markets.set(good, { level, price: priceOf(good, level) });
    };
    for (const { good, qty } of items) {
      const sale = saleOf(good, markets.get(good)!.price, qty, depth, funds, 0); // pirates pay no tax
      await move(good, -qty, sale.revenue);
      funds = sale.funds;
      cash += sale.revenue;
    }
    const share = Math.floor(cash / buys.length);
    for (const good of buys) {
      const { price } = markets.get(good)!;
      const qty = maxQty(good, price, share, Infinity, depth);
      if (!qty) continue;
      const cost = costOf(good, price, qty, depth);
      await move(good, qty, cost);
      spent += cost;
    }
    await setFunds(client, turn, to, funds + spent / purseOf(depth));
    await client.query('UPDATE pirates SET cash = $2 WHERE season_id = $1', [season.id, cash - spent]);
  });
}

/** Moves every planet's wealth on by `hours`, from what ships brought it lately. Pirates' loot doesn't count. */
async function runWealth(client: PoolClient, { season, now }: Turn, hours: number): Promise<void> {
  const planets = season.galaxy.planets.filter((planet) => planet.wealth !== undefined);
  if (!planets.length) return;
  const { rows } = await client.query<{ planet: PlanetId; good: GoodId; qty: number }>(
    `SELECT planet, good, sum(qty)::integer AS qty FROM (
       SELECT planet, good, -qty AS qty FROM trades WHERE season_id = $1 AND at > $2 AND qty < 0 AND actor <> 'pirate'
       UNION ALL SELECT planet, good, boxes - boxes_left FROM rushes WHERE season_id = $1 AND posted_at > $2
     ) AS brought GROUP BY planet, good`, [season.id, new Date(now.getTime() - WEALTH.window * HOUR_MS)]);
  const brought = (id: PlanetId) => rows.filter((row) => row.planet === id).reduce((sum, { good, qty }) => sum + qty * GOODS[good].base, 0);
  const sum = (list: number[]) => list.reduce((total, each) => total + each, 0);
  const average = sum(planets.map(({ id }) => brought(id))) / sum(planets.map(({ size }) => size));
  for (const planet of planets) planet.wealth = Math.round(1000 * wealthAfter(planet.wealth!, brought(planet.id) / planet.size, average, hours)) / 1000;
  await client.query('UPDATE seasons SET galaxy = $2 WHERE id = $1', [season.id, JSON.stringify(season.galaxy)]);
}

/**
 * Plays the planets' output on. Luck is drawn for all of them on the full hour, so that neighbours stay alike;
 * each planet takes its own on at its own minute (turnOffset), along with what the stock of each input allows.
 */
export async function runPlanets(client: PoolClient, { season, now, random }: Turn): Promise<void> {
  // NO KEY: a plain FOR UPDATE would block every trade's foreign key check, and could deadlock with one.
  const { rows: [{ luck_at }] } = await client.query<{ luck_at: Date }>('SELECT luck_at FROM seasons WHERE id = $1 FOR NO KEY UPDATE', [season.id]);
  const { planets, goods, coef } = season.galaxy;
  // Everything due since the last time. The first planet's change is on the full hour, right after the draw.
  const due: { at: number; planet: PlanetId }[] = [];
  for (let hour = Math.floor(luck_at.getTime() / STEP_MS) * STEP_MS; hour <= now.getTime(); hour += STEP_MS) {
    for (const { id } of planets) {
      const at = hour + turnOffset(planets, id);
      if (at > luck_at.getTime() && at <= now.getTime()) due.push({ at, planet: id });
    }
  }
  if (!due.length) return;
  const draws = due.filter(({ planet }) => planet === planets[0].id).length;
  let richly = Object.fromEntries(planets.map((planet) => [planet.id, wealthMake(planet)]));
  // Holds every market for a moment, so no sale can slip in between reading a stock and writing it.
  // Trades lock theirs in this same order.
  const { rows } = await client.query<{ planet: PlanetId; good: GoodId; level: number; level_at: Date; luck: number; luck_next: number; inputs: number; work: number }>(
    'SELECT planet, good, level, level_at, luck, coalesce(luck_next, luck) AS luck_next, inputs, work FROM markets WHERE season_id = $1 ORDER BY planet, good FOR UPDATE', [season.id]);
  const find = new Map(rows.map((row) => [`${row.planet} ${row.good}`, row]));
  const row = (planet: PlanetId, good: GoodId) => find.get(`${planet} ${good}`)!;
  const makes = (each: (typeof rows)[number]) => Math.exp(each.luck) * each.inputs * richly[each.planet];
  const bringTo = (at: number, some: typeof rows) => {
    for (const each of some) {
      if (each.level_at.getTime() >= at) continue;
      each.level = levelAfter(each.level, coef[each.planet][each.good], makes(each), each.level_at.getTime(), at, each.work);
      each.level_at = new Date(at);
    }
  };
  let wealthDue = draws > 0;
  for (const { at, planet } of due) {
    if (planet === planets[0].id) {
      if (wealthDue) {
        // Up to now every stock moved by the wealth there was.
        bringTo(at, rows);
        await runWealth(client, { season, now, random }, (draws * STEP_MS) / HOUR_MS);
        richly = Object.fromEntries(planets.map((each) => [each.id, wealthMake(each)]));
        wealthDue = false;
      }
      for (const good of goods) {
        const luck = stepLuck(planets.map(({ id }) => row(id, good).luck_next), planets, random, sigmaOf(good));
        planets.forEach(({ id }, i) => { row(id, good).luck_next = luck[i]; });
      }
    }
    const here = rows.filter((each) => each.planet === planet);
    bringTo(at, here);
    for (const each of here) {
      each.luck = each.luck_next;
      each.inputs = inputsFor(each.good, goods, (input) => row(planet, input).level, coef[planet]);
    }
    // Only now is it known how busy every factory is, and so how much it takes.
    for (const each of here) each.work = workOf(each.good, goods, (good) => makes(row(planet, good)));
    const outputs = rows.filter((each) => !isStation(each.planet) && goodsAt(season.galaxy, each.planet).includes(each.good))
      .map((each) => ({ planet: each.planet, good: each.good, shift: Math.log(makes(each)), sigma: sigmaOf(each.good) }));
    season.news = outputNews(season.news, outputs, at, season.ends_at.getTime());
  }
  await client.query(
    `UPDATE markets SET level = made.level, level_at = made.level_at, luck = made.luck, inputs = made.inputs, work = made.work, luck_next = made.luck_next
     FROM unnest($2::text[], $3::text[], $4::float8[], $5::timestamptz[], $6::float8[], $7::float8[], $8::float8[], $9::float8[]) AS made (planet, good, level, level_at, luck, inputs, work, luck_next)
     WHERE season_id = $1 AND markets.planet = made.planet AND markets.good = made.good`,
    [season.id, rows.map((each) => each.planet), rows.map((each) => each.good), rows.map((each) => each.level), rows.map((each) => each.level_at), rows.map((each) => each.luck), rows.map((each) => each.inputs), rows.map((each) => each.work), rows.map((each) => each.luck_next)]);
  await client.query('UPDATE seasons SET luck_at = $2, news = $3 WHERE id = $1', [season.id, new Date(due[due.length - 1].at), JSON.stringify(season.news)]);
}

/** How eagerly a computer trader buys each part: a price counts as this many times cheaper. */
const WORTH: Record<Part, number> = { hold: 1, engine: 1, weapon: 0.5 };
export type Style = 'careful' | 'greedy' | 'reckless';
type Bot = Player & { place: number };
async function humansToday(pool: Pool, now: Date): Promise<number> {
  const { rows } = await pool.query<{ count: number }>("SELECT count(*)::integer AS count FROM players WHERE kind = 'human' AND seen_at > $1", [new Date(now.getTime() - DAY_MS)]);
  return rows[0].count;
}
async function recruitBots(pool: Pool, turn: Turn, wanted: number): Promise<Bot[]> {
  const { rows } = await pool.query<{ count: number }>("SELECT count(*)::integer AS count FROM players WHERE kind = 'bot'");
  for (let i = rows[0].count; i < wanted; i++) {
    await pool.query("INSERT INTO players (kind, name, tutorial, bot, bot_next_at) VALUES ('bot', $1, 'done', $2, $3)",
      [SHIP_NAMES[i % SHIP_NAMES.length], JSON.stringify(botAt(i)), new Date(turn.now.getTime() + turn.random() * 2 * HOUR_MS)]);
  }
  // Only the first `wanted` play; those hired when there were more just stay home.
  return (await pool.query<Bot>(
    `SELECT * FROM (SELECT id, kind, name, look, tutorial, bot_next_at, (row_number() OVER (ORDER BY created_at, id))::integer - 1 AS place FROM players WHERE kind = 'bot') bots
     WHERE place < $2 AND bot_next_at <= $1 ORDER BY place`, [turn.now, wanted])).rows;
}

/**
 * One visit by a computer trader, through the same moves and the same knowledge a player has.
 * tools/fairness.ts plays pretend people with it too.
 */
export async function visit(pool: Pool, turn: Turn, bot: Player, style: Style, hoursBetweenVisits: number): Promise<void> {
  const { season, random } = turn;
  await transaction(pool, (client) => enterSeason(client, bot, turn));
  await settle(pool, turn, bot);
  for (const ship of await shipsOf(pool, bot.id, season)) if (!ship.flying && ship.items) await sell(pool, turn, bot, ship.id);

  const cashNow = async () => (await pool.query<{ cash: number }>('SELECT cash FROM entries WHERE player_id = $1 AND season_id = $2', [bot.id, season.id])).rows[0].cash;
  // Spends on the ship only with twice the price in hand, so there is money left to trade with.
  for (;;) {
    const ships = await shipsOf(pool, bot.id, season);
    const offers = ships.filter((ship) => !ship.flying).flatMap((ship) => PARTS.filter((part) => ship[part] < LEVELS)
      .map((part) => ({ price: UPGRADE_COST[part][ship[part]], worth: WORTH[part], buy: () => upgrade(pool, turn, bot, ship.id, part) })));
    const best = offers.sort((a, b) => a.price / a.worth - b.price / b.worth)[0];
    if (!best || (await cashNow()) < 2 * best.price) break;
    await best.buy();
  }
  const idle = (await shipsOf(pool, bot.id, season)).every((ship) => !ship.items);
  // Broke bots get a top-up, so the markets stay lively; people get a delivery job instead.
  if (idle && bot.kind === 'bot') await pool.query('UPDATE entries SET cash = greatest(cash, $3) WHERE player_id = $1 AND season_id = $2', [bot.id, season.id, BOT_FLOOR]);
  else if (idle && (await cashNow()) < RELIEF.below) return takeRelief(pool, turn, bot);

  const { planets } = season.galaxy;
  const now = turn.now.getTime();
  for (const ship of await shipsOf(pool, bot.id, season)) {
    if (ship.flying) continue;
    const [{ prices, flows, funds }, traffic, purse, pirates, rushes] = await Promise.all([marketsOf(pool, turn), trafficOf(pool, turn, bot.id), cashNow(), piratesOf(pool, turn), rushesAt(pool, turn)]);
    const here = planetOf(season.galaxy, ship.planet);
    const battery = batteryOf(ship, turn.now);
    const inbound = inboundOf(planets, traffic);
    const options: { to: PlanetId; buy: { good: GoodId; qty: number }[]; cost: number; score: number }[] = [];
    for (const planet of planets) {
      if (planet.id === ship.planet) continue;
      const hours = flightHours(here, planet, ship.engine);
      if (chargeWait(battery, hours) > 0) continue;
      const flying = flightCost(travelHours(here, planet));
      const cash = purse - flying;
      const priceThere = (good: GoodId) => {
        const there = prices[planet.id][good];
        if (style !== 'careful') return there;
        // Reads the planet's stock, output and need on to the hour it would arrive.
        // Luck fades meanwhile, so it counts on part of it; and crowds push prices down.
        const level = levelAfter(stockOf(good, there, 1) / standardStock(good, 1), season.galaxy.coef[planet.id][good], flows[planet.id][good].make ** 0.6, now, now + hours * HOUR_MS, flows[planet.id][good].work ** 0.6);
        return priceOf(good, level) * (1 - 0.01 * Math.min(10, inbound[planet.id]));
      };
      const load = (good: GoodId, room: number, money: number) => {
        const price = prices[ship.planet][good];
        const qty = maxQty(good, price, money, room, depthIn(season, ship.planet));
        const cost = qty && costOf(good, price, qty, depthIn(season, ship.planet));
        if (!qty) return { good, qty, cost, gain: 0 };
        const rush = rushes.find((each) => each.planet === planet.id && each.good === good && each.endAt > now + hours * HOUR_MS);
        const sells = (order?: typeof rush) => saleWithRush(good, priceThere(good), qty, depthIn(season, planet.id), funds[planet.id], order, feeAt(planet.id)).revenue - cost;
        // Others may get to a rush order first: the careful count on it less the more ships are on their way there.
        const hope = style === 'careful' ? 1 / (1 + inbound[planet.id]) : style === 'greedy' ? 1 : 0;
        return { good, qty, cost, gain: rush ? sells() + hope * (sells(rush) - sells()) : sells() };
      };
      const risk = style === 'careful' ? robbedShare(ship.weapon) * pirateRisk(ship.planet, planet.id, pirates) : 0;
      const score = (gain: number, cost: number) => (gain - risk * (cost + gain)) / Math.max(hours, hoursBetweenVisits);
      const full = cash < 1 ? [] : goodsAt(season.galaxy, ship.planet).filter((good) => goodsAt(season.galaxy, planet.id).includes(good)).map((good) => load(good, HOLDS[ship.hold], cash)).filter((each) => each.qty);
      if (style === 'reckless') {
        for (const { good, qty, cost, gain } of full) options.push({ to: planet.id, buy: [{ good, qty }], cost: cost + flying, score: gain });
        continue;
      }
      // The good that earns most on this route first, then others in whatever room is left.
      const buy: { good: GoodId; qty: number }[] = [];
      let [cost, gain] = [0, 0];
      for (const { good } of full.filter((each) => each.gain > 0).sort((a, b) => b.gain - a.gain)) {
        const next = load(good, HOLDS[ship.hold] - slotsOf(buy), cash - cost);
        if (!next.qty || next.gain <= 0) continue;
        buy.push({ good, qty: next.qty });
        cost += next.cost;
        gain += next.gain;
      }
      if (buy.length) options.push({ to: planet.id, buy, cost: cost + flying, score: score(gain - flying, cost) });
    }
    if (!options.length) continue;
    const choice = style === 'reckless' ? options[Math.floor(random() * options.length)] : options.reduce((best, option) => (option.score > best.score ? option : best));
    if (choice.score <= 0 && style !== 'reckless') continue;
    await depart(pool, turn, bot, { ship: ship.id, to: choice.to, buy: choice.buy, maxCost: Math.ceil(choice.cost * 1.02) });
  }
}

/** Ends the rush orders whose time is up, giving planets back what they had set aside, and posts the next one. */
async function runRushes(pool: Pool, turn: Turn): Promise<void> {
  const { season, now, random } = turn;
  await transaction(pool, async (client) => {
    const { rows: over } = await client.query<{ planet: PlanetId; back: number }>(
      'UPDATE rushes SET refunded = true WHERE season_id = $1 AND ends_at <= $2 AND NOT refunded AND boxes_left > 0 RETURNING planet, price * boxes_left AS back', [season.id, now]);
    for (const { planet, back } of over) await payPlanet(client, turn, planet, back);
    const { rows: [last] } = await client.query<{ posted_at: Date; planet: PlanetId; good: GoodId }>('SELECT posted_at, planet, good FROM rushes WHERE season_id = $1 ORDER BY posted_at DESC LIMIT 1', [season.id]);
    if (last && now.getTime() - last.posted_at.getTime() < RUSH.every * HOUR_MS) return;
    const [{ prices }, open] = [await marketsOf(client, turn), await rushesAt(client, turn)];
    const { galaxy } = season;
    const roll = random();
    // Something others have cheaper, that a ship can fetch in time, and not the same again as last time:
    // the boxes never reach the stock, so it would stay the scarcest.
    const options = galaxy.planets.filter(({ id }) => !isStation(id) && !open.some((rush) => rush.planet === id)).flatMap((planet) => goodsAt(galaxy, planet.id).flatMap((good) => {
      const others = galaxy.planets.filter((other) => other !== planet && goodsAt(galaxy, other.id).includes(good));
      const here = prices[planet.id][good];
      const price = Math.round(here * (1 + RUSH.premium));
      const boxes = rushBoxes(good, price, depthIn(season, planet.id), roll);
      const inReach = others.some((other) => prices[other.id][good] < here && travelHours(other, planet) <= RUSH.lasts / 2);
      const again = last?.planet === planet.id && last.good === good;
      return inReach && boxes > 0 && !again ? [{ planet: planet.id, good, here, price, boxes }] : [];
    }));
    if (!options.length) return;
    const { planet, good, price, boxes } = scarcest(options);
    await client.query('INSERT INTO rushes (season_id, planet, good, price, boxes, boxes_left, posted_at, ends_at) VALUES ($1, $2, $3, $4, $5, $5, $6, $7)',
      [season.id, planet, good, price, boxes, now, new Date(now.getTime() + RUSH.lasts * HOUR_MS)]);
    await payPlanet(client, turn, planet, -price * boxes);
  });
}

/** For the charts: one reading of every price in each CHART_MS. */
async function notePrices(pool: Pool, turn: Turn): Promise<void> {
  const at = new Date(Math.floor(turn.now.getTime() / CHART_MS) * CHART_MS);
  if ((await pool.query('SELECT FROM price_history WHERE season_id = $1 AND at = $2', [turn.season.id, at])).rowCount) return;
  const { prices } = await marketsOf(pool, turn);
  await pool.query('INSERT INTO price_history (season_id, at, prices) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [turn.season.id, at, JSON.stringify(prices)]);
}

export async function tick(pool: Pool, now: Date, random: Random = Math.random): Promise<void> {
  const season = await ensureSeason(pool, now, random);
  const humans = await humansToday(pool, now);
  // With few people about, bots keep the markets moving; they bow out as people come.
  const bots = Math.max(0, TRADERS - humans);
  season.depth = marketDepth(humans + bots);
  await pool.query('UPDATE seasons SET depth = $2 WHERE id = $1 AND depth <> $2', [season.id, season.depth]);
  const turn: Turn = { season, now, random };
  await transaction(pool, (client) => runPlanets(client, turn));
  await runPirates(pool, turn);
  await runRushes(pool, turn);

  const { rows: due } = await pool.query<Player>(
    `SELECT DISTINCT players.id, kind, name, look, tutorial FROM ships JOIN players ON players.id = player_id
     WHERE season_id = $1 AND kind = 'human' AND items IS NOT NULL AND ((flying AND arrive_at <= $2) OR (NOT flying AND auto_sell <> 'ask'))`, [season.id, now]);
  // One player's trouble must not hold up the rest of the world.
  for (const player of due) await settle(pool, turn, player).catch((error: unknown) => console.error(`settle ${player.id}:`, error));
  for (const bot of await recruitBots(pool, turn, bots)) {
    const { style, every: [from, to] } = botAt(bot.place);
    await visit(pool, turn, bot, style, from).catch((error: unknown) => { if (!(error instanceof Refused)) console.error(`bot ${bot.name}:`, error); });
    await pool.query('UPDATE players SET bot_next_at = $2 WHERE id = $1', [bot.id, new Date(now.getTime() + (from + random() * (to - from)) * HOUR_MS)]);
  }
  await notePrices(pool, turn);
}
