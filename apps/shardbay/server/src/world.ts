// The world moving on by itself: new weeks, prices, arrivals and player bots.
// main.ts runs `tick` every minute; after downtime it catches up on what it missed.

import type { Pool, PoolClient } from 'pg';
import { transaction } from './db.ts';
import {
  announced, batteryOf, borrow, currentSeason, depart, depthIn, enterSeason, inboundOf, payPlanet, rushesAt, marketsOf, nameStation, Refused, sell, settle, shipsOf, trafficOf, upgrade,
  type Player, type Season, type Turn,
} from './game.ts';
import {
  CRAFT_IDS, costOf, createGalaxy, createEvents, chargeWait, flightHours, flightCost, inputsFor, isHome, LEVELS, levelAfter, useAt, marketDepth, maxQty, eventAt, openingLuck, planetOf, LOAN, raises, rushBoxes, scarcest, RUSH, BATTERY, GOODS, SHIP_NAMES,
  HOMES, jumpIn, slotsOf, STEP_MS, CHART_MS, stepLuck, turnOffset, travelHours, workOf, type GoodId, type Kind, type PlanetId, type Random, goodsAt, searchChance, slotsIn, buySlots, upgradeTo, type Craft, isStation, WEALTH, wealthAfter, wealthMake,
} from './rules.ts';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
export const BOT_FLOOR = 200;
/** Ships in all when few people are about: every person who came today takes a bot's place. A third of the bots are asleep at any time (BOT_SLEEP_H), which leaves 36 up. */
export const TRADERS = 54;
/** Hours a bot stays in port after landing, where it sells at once; and until it looks again, when nothing was worth flying or the battery is low. The battery alone makes it rest, like everyone. */
export const BOT_PACE = { stop: 1, retry: [0.5, 1] } as const;
/** Hours a bot sleeps each day: whatever lands meanwhile waits aboard, as it does for people. */
export const BOT_SLEEP_H = 8;
/** How many planets a bot compares before it sets off, drawn afresh each time: nobody weighs up the whole galaxy, and one that did beat most people. */
export const BOT_VIEW = 3;
/** Hours until this bot wakes, 0 when it is up. Bedtimes are spread evenly over the day, so that a third of them sleep at any time and the markets never go quiet; the step of 7 spreads out each kind of bot too. */
export function botSleepLeft(place: number, now: Date): number {
  const bedtime = (((place * 7) % TRADERS) * 24) / TRADERS;
  const abed = (((now.getTime() / HOUR_MS - bedtime) % 24) + 24) % 24;
  return Math.max(0, BOT_SLEEP_H - abed);
}
/**
 * How each kind of bot plays: how it decides (Style) and what it sticks to. With the battery full it has waited long enough, and takes what there is. The keenest
 * keep to small ships, so that people can beat them.
 */
export type Plan = {
  label: string; style: Style;
  /** Never gets a bigger hold than this level. At 0 it never upgrades at all: it flies so often that a better ship would put it out of people's reach. */ hold: number;
  /** Deals in nothing else. */ kinds?: Kind[];
  /** Flies no shorter than this many hours. */ far?: number;
  /** Buys only what costs less here than its average of the past day. */ cheapOnly?: boolean;
  /** Goes for the rush orders, first to where the goods are if need be. */ bounties?: boolean;
};
export const PLANS = {
  worker: { label: '劳模', style: 'greedy', hold: 0, kinds: ['raw'] },
  picky: { label: '精明商人', style: 'careful', hold: 1, cheapOnly: true },
  hauler: { label: '长途船', style: 'careful', hold: 3, far: 2 },
  dealer: { label: '军火贩子', style: 'careful', hold: 2, kinds: ['arms', 'luxury'] },
  hunter: { label: '赏金猎手', style: 'greedy', hold: 1, bounties: true },
  novice: { label: '新手', style: 'reckless', hold: 3 },
} satisfies Record<string, Plan>;
/** Who is hired in which order. People take the last ones' places first, so the first few are a mix. */
export const CREW: (keyof typeof PLANS)[] = ['worker', 'picky', 'novice', 'hauler', 'hunter', 'dealer', 'novice', 'worker', 'hauler', 'picky', 'dealer', 'hunter'];
const planAt = (place: number) => CREW[place % CREW.length];
/** The kind of ship each goes for: every way of playing has as many of each kind, so that no kind of ship owes its rank to who flies it. */
export function craftAt(place: number): Craft | undefined {
  const plan = planAt(place);
  if (!PLANS[plan].hold) return undefined;
  const before = Array.from({ length: place }, (_, i) => planAt(i)).filter((each) => each === plan).length;
  return CRAFT_IDS[(before + Object.keys(PLANS).indexOf(plan)) % CRAFT_IDS.length];
}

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

/** Every bot has joined a new season within this many hours. */
export const ALL_IN_H = 1;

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
        JSON.stringify(createEvents(galaxy, now.getTime(), seasonEnd(now).getTime(), random)), marketDepth(0)]);
    for (const good of galaxy.goods) {
      for (const planet of galaxy.planets) {
        const luck = openingLuck(random);
        // As if the week's first luck had already been at work on the stock for a while.
        await client.query('INSERT INTO markets (season_id, planet, good, luck, level, level_at) VALUES ($1, $2, $3, $4, $5, $6)',
          [rows[0].id, planet.id, good, luck, Math.exp(0.75 * luck) / galaxy.coef[planet.id][good], now]);
      }
    }
    for (const planet of galaxy.planets) await client.query('INSERT INTO planets (season_id, planet, funds_at) VALUES ($1, $2, $3)', [rows[0].id, planet.id, now]);
    // Left to last season's timetable, those that were charging would stay away for half a day. One by one, so
    // that they don't all buy the same thing at once; by id, which is as good as shuffled.
    await client.query(
      `UPDATE players SET bot_next_at = $1::timestamptz + turns.share * $2 * interval '1 hour'
       FROM (SELECT id, (row_number() OVER (ORDER BY id))::float8 / count(*) OVER () AS share FROM players WHERE kind = 'bot') turns WHERE turns.id = players.id`, [now, ALL_IN_H]);
    return nameStation(client, rows[0]);
  });
}

/** Moves every planet's wealth on by `hours`, from what ships brought it lately. */
async function runWealth(client: PoolClient, { season, now }: Turn, hours: number): Promise<void> {
  const planets = season.galaxy.planets.filter((planet) => planet.wealth !== undefined);
  if (!planets.length) return;
  const { rows } = await client.query<{ planet: PlanetId; good: GoodId; qty: number }>(
    `SELECT planet, good, sum(qty)::integer AS qty FROM (
       SELECT planet, good, -qty AS qty FROM trades WHERE season_id = $1 AND at > $2 AND qty < 0
       UNION ALL SELECT planet, good, boxes - boxes_left FROM rushes WHERE season_id = $1 AND posted_at > $2
     ) AS brought GROUP BY planet, good`, [season.id, new Date(now.getTime() - WEALTH.window * HOUR_MS)]);
  const brought = (id: PlanetId) => rows.filter((row) => row.planet === id).reduce((sum, { good, qty }) => sum + qty * GOODS[good].base, 0);
  const sum = (list: number[]) => list.reduce((total, each) => total + each, 0);
  const average = sum(planets.map(({ id }) => brought(id))) / sum(planets.map(({ size }) => size));
  for (const planet of planets) planet.wealth = Math.round(1000 * wealthAfter(planet.wealth!, brought(planet.id) / planet.size, average, hours)) / 1000;
  await client.query('UPDATE seasons SET galaxy = $2 WHERE id = $1', [season.id, JSON.stringify(season.galaxy)]);
}

/**
 * Plays the planets' output and use on. Each planet's change at its own minute (turnOffset): to new luck, to
 * what the stock of each input allows, and to whatever event is on there.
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
  const makes = (each: (typeof rows)[number]) => Number(isHome(season.galaxy, each.planet, each.good)) * Math.exp(each.luck) * each.inputs * richly[each.planet];
  const bringTo = (at: number, some: typeof rows) => {
    for (const each of some) {
      if (each.level_at.getTime() >= at) continue;
      each.level = levelAfter(each.level, coef[each.planet][each.good], makes(each), each.level_at.getTime(), at, each.work * useAt(season.galaxy, each.planet, each.good));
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
    }
    const here = rows.filter((each) => each.planet === planet);
    bringTo(at, here);
    // Events start on a planet's own minute, never between two.
    for (const each of here) each.level = Math.max(HOMES.least, each.level * Math.exp(jumpIn(season.news, planet, each.good, at - 1, at)));
    for (const each of here) {
      // `luck` is what the output does now, an event included; `luck_next` is the wandering alone.
      each.luck_next = stepLuck(each.luck_next, random);
      each.luck = each.luck_next + eventAt(season.news, planet, each.good, 'make', at);
      each.inputs = inputsFor(each.good, goods, (input) => row(planet, input).level, coef[planet]);
    }
    // Only now is it known how much is made of every input. Without what an event adds: that would empty the inputs too.
    for (const each of here) each.work = workOf(each.good, goods, (good) => makes({ ...row(planet, good), luck: row(planet, good).luck_next })) * Math.exp(eventAt(season.news, planet, each.good, 'need', at));
  }
  await client.query(
    `UPDATE markets SET level = made.level, level_at = made.level_at, luck = made.luck, inputs = made.inputs, work = made.work, luck_next = made.luck_next
     FROM unnest($2::text[], $3::text[], $4::float8[], $5::timestamptz[], $6::float8[], $7::float8[], $8::float8[], $9::float8[]) AS made (planet, good, level, level_at, luck, inputs, work, luck_next)
     WHERE season_id = $1 AND markets.planet = made.planet AND markets.good = made.good`,
    [season.id, rows.map((each) => each.planet), rows.map((each) => each.good), rows.map((each) => each.level), rows.map((each) => each.level_at), rows.map((each) => each.luck), rows.map((each) => each.inputs), rows.map((each) => each.work), rows.map((each) => each.luck_next)]);
  await client.query('UPDATE seasons SET luck_at = $2 WHERE id = $1', [season.id, new Date(due[due.length - 1].at)]);
}

/** The share of the hold a pirate keeps free when there is somebody to rob. */
const RAID_ROOM = 0.25;
/** A good costs too much to start from when it is this far over its average here in the past day. */
const TOO_DEAR = 1.1;
export type Style = 'careful' | 'greedy' | 'reckless';
type Bot = Player & { place: number };
/** People about in the last day who have ever sold something: an account that only opened the page (a passer-by, a crawler) must not send a bot home. */
export async function humansToday(pool: Pool, now: Date): Promise<number> {
  const { rows } = await pool.query<{ count: number }>("SELECT count(*)::integer AS count FROM players WHERE kind = 'human' AND seen_at > $1 AND EXISTS (SELECT FROM trades WHERE player_id = players.id AND qty < 0)", [new Date(now.getTime() - DAY_MS)]);
  return rows[0].count;
}
async function recruitBots(pool: Pool, turn: Turn, wanted: number): Promise<Bot[]> {
  const { rows } = await pool.query<{ count: number }>("SELECT count(*)::integer AS count FROM players WHERE kind = 'bot'");
  for (let i = rows[0].count; i < wanted; i++) {
    await pool.query("INSERT INTO players (kind, name, tutorial, bot, bot_next_at) VALUES ('bot', $1, 'done', $2, $3)",
      [SHIP_NAMES[i % SHIP_NAMES.length], JSON.stringify({ plan: planAt(i) }), new Date(turn.now.getTime() + turn.random() * ALL_IN_H * HOUR_MS)]);
  }
  // Only the first `wanted` play; those hired when there were more just stay home.
  return (await pool.query<Bot>(
    `SELECT * FROM (SELECT id, kind, name, look, tutorial, bot_next_at, (row_number() OVER (ORDER BY created_at, id))::integer - 1 AS place FROM players WHERE kind = 'bot') bots
     WHERE place < $2 AND bot_next_at <= $1 ORDER BY place`, [turn.now, wanted])).rows;
}

/** The first difference decides, the larger one first. */
const byRank = (one: { rank: number[] }, other: { rank: number[] }) => { const at = one.rank.findIndex((each, i) => each !== other.rank[i]); return at < 0 ? 0 : other.rank[at] - one.rank[at]; };
/** What each good cost on average at a planet over the past day: the chart people see there. */
async function dayAverage(pool: Pool, turn: Turn, planet: PlanetId): Promise<Partial<Record<GoodId, number>>> {
  const { rows } = await pool.query<{ good: GoodId; average: number }>(
    'SELECT good, avg(price::float8) AS average FROM price_history, jsonb_each_text(prices -> $2) AS each (good, price) WHERE season_id = $1 AND at > $3 AND at <= $4 GROUP BY good', [turn.season.id, planet, new Date(turn.now.getTime() - DAY_MS), turn.now]);
  return Object.fromEntries(rows.map(({ good, average }) => [good, average]));
}

/** Sells whatever has landed. */
async function unload(pool: Pool, turn: Turn, bot: Player): Promise<void> {
  await transaction(pool, (client) => enterSeason(client, bot, turn));
  await settle(pool, turn, bot);
  for (const ship of await shipsOf(pool, bot.id, turn.season)) if (!ship.flying && ship.items) await sell(pool, turn, bot, ship.id);
}

/**
 * One visit by a computer trader, through the same moves and the same knowledge a player has. It never works out what a planet elsewhere would pay:
 * it buys what is made here and takes it to where that is needed, by rules (see `wish` and the ranks below).
 * tools/fairness.ts plays pretend people with it too.
 */
export async function visit(pool: Pool, turn: Turn, bot: Player, style: Style, hoursBetweenVisits: number, plan?: Plan, craft?: Craft): Promise<void> {
  const { season, random } = turn;
  await unload(pool, turn, bot);

  const purseNow = async () => (await pool.query<{ cash: number; debt: number }>('SELECT cash, debt FROM entries WHERE player_id = $1 AND season_id = $2', [bot.id, season.id])).rows[0];
  const cashNow = async () => (await purseNow()).cash;
  // Spends on the ship only with twice the price in hand, so there is money left to trade with.
  while (craft && !(await purseNow()).debt) {
    const ship = (await shipsOf(pool, bot.id, season)).find((each) => !each.flying);
    const next = ship && upgradeTo(ship, craft);
    if (!next || next.hold > (plan?.hold ?? LEVELS) || (await cashNow()) < 2 * next.price) break;
    // What is aboard may not fit a smaller ship: some other time, then.
    if (slotsOf(ship.items ?? []) > slotsIn({ craft, hold: next.hold })) break;
    await upgrade(pool, turn, bot, ship.id, craft);
  }
  const idle = (await shipsOf(pool, bot.id, season)).every((ship) => !ship.items);
  // Broke bots get a top-up, so the markets stay lively; people can take a loan.
  if (idle && bot.kind === 'bot') await pool.query('UPDATE entries SET cash = greatest(cash, $3) WHERE player_id = $1 AND season_id = $2', [bot.id, season.id, BOT_FLOOR]);
  else if (idle && (await cashNow()) < LOAN.below && (await shipsOf(pool, bot.id, season)).every((ship) => !ship.flying)) await borrow(pool, turn, bot);

  const { planets } = season.galaxy;
  const now = turn.now.getTime();
  for (const ship of await shipsOf(pool, bot.id, season)) {
    if (ship.flying) continue;
    const [{ prices }, traffic, purse, rushes, average] = await Promise.all([marketsOf(pool, turn), trafficOf(pool, turn, bot.id), cashNow(), rushesAt(pool, turn), dayAverage(pool, turn, ship.planet)]);
    // The only prices it may look at.
    const priceHere = prices[ship.planet];
    const here = planetOf(season.galaxy, ship.planet);
    const battery = batteryOf(ship, turn.now);
    const inbound = inboundOf(planets, traffic);
    const known = announced(turn);
    // Its own habits, unless it has been waiting for as long as it takes to fill the battery.
    const habits = battery < BATTERY.hours ? plan : undefined;
    // The rush order it is after, and whether it has to fetch the goods first.
    const wanted = plan?.bounties ? rushes.find((rush) => rush.endAt > now && rush.planet !== ship.planet) : undefined;
    const sellsHere = wanted && goodsAt(season.galaxy, ship.planet).includes(wanted.good) && priceHere[wanted.good] < wanted.price;
    const fetchAt = wanted && !sellsHere ? planets.filter(({ id }) => id !== ship.planet && id !== wanted.planet && (isStation(id) || isHome(season.galaxy, id, wanted.good))).map(({ id }) => id) : [];
    // Only bots have a plan: the pretend people in tools/fairness.ts still compare every planet.
    const others = planets.filter(({ id }) => id !== ship.planet);
    const seen = plan ? others.map((planet) => ({ planet, roll: random() })).sort((left, right) => left.roll - right.roll).slice(0, BOT_VIEW).map(({ planet }) => planet) : others;
    const makesHere = (good: GoodId) => isStation(ship.planet) || isHome(season.galaxy, ship.planet, good);
    /** Why a good should go there: a bounty before good news, before plain need, before the station, which takes everything. Null when it shouldn't. */
    const wish = (good: GoodId, to: PlanetId, arrival: number): number | null => {
      if (!goodsAt(season.galaxy, to).includes(good)) return null;
      if (style !== 'reckless' && rushes.some((rush) => rush.planet === to && rush.good === good && rush.endAt > arrival && rush.price > priceHere[good])) return 3;
      if (!makesHere(good) || isHome(season.galaxy, to, good)) return null;
      const news = style === 'careful' ? known.filter((item) => item.planet === to && item.goods.includes(good) && item.endAt > arrival) : [];
      if (news.some((item) => !raises(item))) return null;
      return news.length ? 2 : isStation(to) ? 0 : 1;
    };
    const tooDear = (good: GoodId) => style === 'careful' && priceHere[good] > (average[good] ?? Infinity) * (habits?.cheapOnly ? 1 : TOO_DEAR);
    const options: { to: PlanetId; buy: { good: GoodId; qty: number }[]; cost: number; hours: number; rank: number[] }[] = [];
    let isWaiting = false;
    for (const planet of seen) {
      const hours = flightHours(here, planet, ship.craft);
      if (chargeWait(battery, travelHours(here, planet)) > 0) continue;
      // Ships on this lane: prey for a pirate ship, which then keeps some room for what it takes; or pirates to beware of.
      const met = traffic.filter((each) => each.arriveAt > now && ((each.from === ship.planet && each.to === planet.id) || (each.to === ship.planet && each.from === planet.id)));
      const prey = ship.craft === 'pirate' ? met.filter((each) => each.craft !== 'pirate').length : 0;
      const pirates = ship.craft === 'pirate' ? 0 : met.filter((each) => each.craft === 'pirate').length;
      const flying = flightCost(travelHours(here, planet));
      const slots = Math.min(buySlots(ship), Math.floor(slotsIn(ship) * (prey ? 1 - RAID_ROOM : 1))) - slotsOf(ship.items ?? []);
      /** As much as fits and can be paid of each, one after the other. */
      const load = (goods: GoodId[]) => {
        const buy: { good: GoodId; qty: number }[] = [];
        let cost = flying;
        for (const good of goods) {
          const qty = maxQty(good, priceHere[good], purse - cost, slots - slotsOf(buy), depthIn(season, ship.planet));
          if (qty < 1) continue;
          buy.push({ good, qty });
          cost += costOf(good, priceHere[good], qty, depthIn(season, ship.planet));
        }
        return { to: planet.id, buy, cost, hours };
      };
      if (style === 'reckless') {
        for (const good of goodsAt(season.galaxy, ship.planet)) if (goodsAt(season.galaxy, planet.id).includes(good)) options.push({ ...load([good]), rank: [] });
        continue;
      }
      const arrival = now + hours * HOUR_MS;
      const wishes = goodsAt(season.galaxy, ship.planet).flatMap((good) => { const why = wish(good, planet.id, arrival); return why === null ? [] : [{ good, why }]; });
      // Something here could go there, only not the way it likes to trade.
      const fitting = wishes.filter(({ good, why }) => why === 3 || (!tooDear(good) && (habits?.kinds?.includes(GOODS[good].kind) ?? true)));
      if (wishes.length && (!fitting.length || hours < (habits?.far ?? 0))) { isWaiting = true; continue; }
      // The most pressing first, then what is worth most for the room it takes.
      fitting.sort((one, other) => other.why - one.why || priceHere[other.good] / GOODS[other.good].size - priceHere[one.good] / GOODS[one.good].size);
      const trip = load(fitting.map(({ good }) => good));
      if (!trip.buy.length && !prey) continue;
      const why = Math.max(-1, ...fitting.filter(({ good }) => trip.buy.some((each) => each.good === good)).map((each) => each.why));
      // Flights that end before it looks again are all as long to it.
      const near = -Math.max(hours, hoursBetweenVisits);
      options.push({ ...trip, rank: style === 'careful' ? [why, prey, -pirates, -searchChance(planet.id, ship.craft), -inbound[planet.id], near] : [why, prey, near] });
    }
    const loaded = options.filter(({ buy }) => buy.length || style !== 'reckless');
    const errand = style === 'reckless' ? [] : loaded.filter(({ to }) => (sellsHere ? to === wanted!.planet : fetchAt.includes(to)));
    const fitting = errand.length ? errand : loaded;
    if (!fitting.length) {
      // It waits for a better price or a longer flight and charges, or it would run its battery down on empty trips.
      if (isWaiting || ship.items) continue;
      // Nothing worth carrying from here: off with an empty hold to where goods are made, the one its bounty needs if it is after one. Not all to the same place.
      const moves = seen.filter((to) => !isStation(to.id) && !chargeWait(battery, travelHours(here, to))).map((to) => ({ to: to.id, bill: flightCost(travelHours(here, to)), rank: [Number(fetchAt.includes(to.id)), -inbound[to.id], -flightHours(here, to, ship.craft)] })).sort(byRank);
      if (moves.length) await depart(pool, turn, bot, { ship: ship.id, to: moves[0].to, maxCost: Math.ceil(moves[0].bill * 1.02) });
      continue;
    }
    const choice = style === 'reckless' ? fitting[Math.floor(random() * fitting.length)] : [...fitting].sort(byRank)[0];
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
    const { rows: [last] } = await client.query<{ posted_at: Date; filled_at: Date | null; planet: PlanetId; good: GoodId }>('SELECT posted_at, filled_at, planet, good FROM rushes WHERE season_id = $1 ORDER BY posted_at DESC LIMIT 1', [season.id]);
    if (last && now.getTime() < Math.min(last.posted_at.getTime() + RUSH.every * HOUR_MS, last.filled_at ? last.filled_at.getTime() + RUSH.again * HOUR_MS : Infinity)) return;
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
  await runRushes(pool, turn);

  const { rows: due } = await pool.query<Player>(
    `SELECT DISTINCT players.id, kind, name, look, tutorial FROM ships JOIN players ON players.id = player_id
     WHERE season_id = $1 AND kind = 'human' AND items IS NOT NULL AND ((flying AND arrive_at <= $2) OR (NOT flying AND auto_sell <> 'ask'))`, [season.id, now]);
  // One player's trouble must not hold up the rest of the world.
  for (const player of due) await settle(pool, turn, player).catch((error: unknown) => console.error(`settle ${player.id}:`, error));
  for (const bot of await recruitBots(pool, turn, bots)) {
    const plan: Plan = PLANS[planAt(bot.place)];
    const oops = (error: unknown) => { if (!(error instanceof Refused)) console.error(`bot ${bot.name}:`, error); };
    const [ship] = await shipsOf(pool, bot.id, season);
    // No ship yet means a season it hasn't joined: it stays up for that, so that everyone is in within ALL_IN_H.
    const sleepLeft = ship ? botSleepLeft(bot.place, now) : 0;
    if (sleepLeft > 0) {
      await pool.query('UPDATE players SET bot_next_at = $2 WHERE id = $1', [bot.id, new Date(now.getTime() + sleepLeft * HOUR_MS)]);
      continue;
    }
    // Just landed: it sells at once, and sets off again when its stop is over.
    const leavesAt = ship?.arrive_at ? ship.arrive_at.getTime() + BOT_PACE.stop * HOUR_MS : 0;
    let next = leavesAt;
    if (leavesAt > now.getTime()) await unload(pool, turn, bot).catch(oops);
    else {
      await visit(pool, turn, bot, plan.style, BOT_PACE.retry[0], plan, craftAt(bot.place)).catch(oops);
      const flight = (await shipsOf(pool, bot.id, season)).find((each) => each.flying);
      const [from, to] = BOT_PACE.retry;
      next = flight ? flight.arrive_at!.getTime() : now.getTime() + (from + random() * (to - from)) * HOUR_MS;
    }
    await pool.query('UPDATE players SET bot_next_at = $2 WHERE id = $1', [bot.id, new Date(next)]);
  }
  await notePrices(pool, turn);
}
