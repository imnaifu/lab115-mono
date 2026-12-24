// What players (and bots, by the same functions) can do, and what the page sees.
//
// Locking: every change locks the player's entry (pirates: their den) first, then the market rows it
// needs at one planet, all in one statement in order of good, then that planet's purse. runPlanets
// (world.ts) takes the markets in the same order, so two changes can wait for each other but never in
// a ring.
//
// Money and goods don't vanish: what a player pays a planet gets, and the other way round. What does come
// from or go to nowhere is meant to: output and use, residents, rot, storms, crates and starting money.

import type { Pool, PoolClient } from 'pg';
import type { AutoSell, Board, History, Note, ShipView, State, Traffic } from './api-types.ts';
import { transaction } from './db.ts';
import {
  afterRot, boxesLost, BUILD, costOf, crateChance, dangerOf, depthAt, flightHours, flightCost, fundsAfter, HOLDS, LEVELS, levelAfter, lossOf, MOST_OF_STOCK, PARTS, pirateRisk, piratesAt, planetOf,
  priceOf, purseOf, RELIEF, robbedShare, saleOf, sellAll, slotsOf, standardStock, START_CASH, stormRisk, strengthOf, suppliesAfter, travelHours, TROUBLE, withFlight,
  type Galaxy, type GoodId, type Flow, type Item, type News, type Part, type Pirates, type PlanetId, type Random,
} from './rules.ts';

const HOUR_MS = 3_600_000;

/** A move the rules don't allow; `code` is what the page turns into words. */
export class Refused extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export type Season = { id: number; starts_at: Date; ends_at: Date; galaxy: Galaxy; news: News[]; depth: number; luck_at: Date };
export type Player = { id: string; kind: 'human' | 'bot'; name: string; look: number; tutorial: 'new' | 'done' };
type Entry = { cash: number; profit: number; tax: number; trips: number };
type Encounter = { kind: 'pirates' | 'storm' | 'crate'; at: number; done?: boolean };
export type Ship = {
  id: number; player_id: string; hold: number; engine: number; weapon: number; planet: PlanetId; from_planet: PlanetId | null; depart_at: Date | null; arrive_at: Date | null; flying: boolean;
  items: Item[] | null; estimate: number | null; pay: number | null; auto_sell: AutoSell;
  encounter: Encounter | null; notes: Note[]; last_sale: ShipView['lastSale'];
};
type Db = Pool | PoolClient;
export type Turn = { season: Season; now: Date; random: Random };

export async function currentSeason(db: Db, now: Date): Promise<Season | undefined> {
  const { rows } = await db.query<Season>('SELECT * FROM seasons WHERE starts_at <= $1 AND ends_at > $1 ORDER BY id DESC LIMIT 1', [now]);
  return rows[0];
}

/**
 * Gives the player this week's starting money and ship, once. Ships begin spread out: on one of the
 * planets with the fewest ships, drawn at random, and not where the pirates are.
 */
export async function enterSeason(client: PoolClient, player: Player, { season, now, random }: Turn, planet?: PlanetId): Promise<void> {
  // A newcomer gets the starting money at the end of the practice trip instead.
  const cash = player.tutorial === 'done' ? START_CASH : 0;
  const { rowCount } = await client.query('INSERT INTO entries (player_id, season_id, cash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [player.id, season.id, cash]);
  if (!rowCount) return;
  const { rows } = await client.query<{ planet: PlanetId; ships: number }>('SELECT planet, count(*)::integer AS ships FROM ships WHERE season_id = $1 GROUP BY planet', [season.id]);
  const shipsAt = (id: PlanetId) => rows.find((row) => row.planet === id)?.ships ?? 0;
  const pirates = piratesAt(season.news, now.getTime())?.planet;
  const safe = season.galaxy.planets.map(({ id }) => id).filter((id) => id !== pirates);
  const fewest = Math.min(...safe.map(shipsAt));
  const quiet = safe.filter((id) => shipsAt(id) === fewest);
  await client.query('INSERT INTO ships (player_id, season_id, planet) VALUES ($1, $2, $3)', [player.id, season.id, planet ?? quiet[Math.floor(random() * quiet.length)]]);
}

async function lockEntry(client: PoolClient, playerId: string, season: Season): Promise<Entry> {
  const { rows } = await client.query<Entry>('SELECT cash, profit, tax, trips FROM entries WHERE player_id = $1 AND season_id = $2 FOR UPDATE', [playerId, season.id]);
  if (!rows[0]) throw new Refused('not_entered');
  return rows[0];
}
export async function shipsOf(db: Db, playerId: string, season: Season): Promise<Ship[]> {
  return (await db.query<Ship>('SELECT * FROM ships WHERE player_id = $1 AND season_id = $2 ORDER BY id', [playerId, season.id])).rows;
}

type MarketRow = { planet: PlanetId; good: GoodId; level: number; level_at: Date; luck: number; inputs: number };
type Market = { price: number; level: number };
/** How deep the markets of one planet are. */
export const depthIn = (season: Season, planet: PlanetId) => depthAt(season.depth, season.galaxy, planet);
/** The stock right now: the row only says what it was after the last trade or step. */
const levelNow = ({ season, now }: Turn, row: MarketRow) =>
  levelAfter(row.level, season.galaxy.coef[row.planet][row.good], Math.exp(row.luck) * row.inputs, season.news, row.planet, row.good, row.level_at.getTime(), now.getTime());
export async function marketsAt(db: Db, turn: Turn, planet: PlanetId, goods: GoodId[], lock: boolean): Promise<Map<GoodId, Market>> {
  const { rows } = await db.query<MarketRow>(`SELECT * FROM markets WHERE season_id = $1 AND planet = $2 AND good = ANY($3) ORDER BY good ${lock ? 'FOR UPDATE' : ''}`, [turn.season.id, planet, goods]);
  return new Map(rows.map((row) => { const level = levelNow(turn, row); return [row.good, { price: priceOf(row.good, level), level }]; }));
}
/** Takes `qty` out of a planet's stock (or puts -qty in) and writes the trade down. The row must be locked. */
export async function moveMarket(
  client: PoolClient, turn: Turn, planet: PlanetId, good: GoodId, before: Market, qty: number, total: number,
  who: { id: string | null; actor: 'human' | 'bot' | 'pirate'; name: string },
): Promise<void> {
  await moveStock(client, turn, planet, good, before.level, qty);
  await client.query('INSERT INTO trades (season_id, player_id, actor, name, planet, good, qty, total, at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [turn.season.id, who.id, who.actor, who.name, planet, good, qty, total, turn.now]);
}

/** The same without a trade: building material, an errand's cargo. */
async function moveStock(client: PoolClient, turn: Turn, planet: PlanetId, good: GoodId, level: number, qty: number): Promise<void> {
  await client.query('UPDATE markets SET level = $4, level_at = greatest(level_at, $5) WHERE season_id = $1 AND planet = $2 AND good = $3',
    [turn.season.id, planet, good, level - qty / standardStock(good, depthIn(turn.season, planet)), turn.now]);
}
export async function fundsAt(db: Db, { season, now }: Turn, planet: PlanetId, lock: boolean): Promise<number> {
  const { rows: [row] } = await db.query<{ funds: number; funds_at: Date }>(`SELECT funds, funds_at FROM planets WHERE season_id = $1 AND planet = $2 ${lock ? 'FOR UPDATE' : ''}`, [season.id, planet]);
  return fundsAfter(row.funds, row.funds_at.getTime(), now.getTime());
}
export async function setFunds(client: PoolClient, { season, now }: Turn, planet: PlanetId, funds: number): Promise<void> {
  await client.query('UPDATE planets SET funds = $3, funds_at = greatest(funds_at, $4) WHERE season_id = $1 AND planet = $2', [season.id, planet, funds, now]);
}
/** Puts credits in a planet's purse, or takes them out. After the markets are locked. */
export async function payPlanet(client: PoolClient, turn: Turn, planet: PlanetId, credits: number): Promise<void> {
  await setFunds(client, turn, planet, (await fundsAt(client, turn, planet, true)) + credits / purseOf(depthIn(turn.season, planet)));
}
/** The band of pirates: where it is and how strong by now. */
export async function piratesOf(db: Db, { season, now }: Turn): Promise<Pirates | null> {
  const stop = piratesAt(season.news, now.getTime());
  if (!stop) return null;
  const { rows: [row] } = await db.query<{ supplies: number; supplies_at: Date; sold: number }>(
    `SELECT supplies, supplies_at, (SELECT coalesce(-sum(qty), 0)::integer FROM trades WHERE season_id = $1 AND planet = $2 AND at >= $3 AND actor = 'pirate' AND qty < 0) AS sold
     FROM pirates WHERE season_id = $1`, [season.id, stop.planet, new Date(stop.startAt)]);
  return { planet: stop.planet, since: stop.startAt, sold: row.sold, strength: Math.round(strengthOf(suppliesAfter(row.supplies, row.supplies_at.getTime(), now.getTime())) * 1000) / 1000 };
}
/** What the pirates took waits for their next sale (world.ts). */
async function rob(client: PoolClient, { season }: Turn, ship: Ship, left: Item[]): Promise<void> {
  for (const [i, { good, qty }] of ship.items!.entries()) {
    if (qty > left[i].qty) await client.query('INSERT INTO loot (season_id, good, qty) VALUES ($1, $2, $3)', [season.id, good, qty - left[i].qty]);
  }
}

/** Settles what happened on the way once the ship is due. Call with the entry locked. */
async function land(client: PoolClient, turn: Turn, ship: Ship): Promise<void> {
  if (!ship.flying || ship.arrive_at!.getTime() > turn.now.getTime()) return;
  const notes = [...ship.notes];
  let items = ship.items!;
  if (ship.encounter && !ship.encounter.done) {
    // Nobody answered the pirates: the toll, which costs the same on average as running.
    const { kind } = ship.encounter;
    if (kind === 'crate') {
      const most = items.reduce((best, item) => (item.qty > best.qty ? item : best));
      const found = Math.max(1, Math.round(most.qty * TROUBLE.crate));
      items = items.map((item) => (item === most ? { ...item, qty: item.qty + found } : item));
      notes.push({ kind, good: most.good, qty: found });
    } else {
      const share = kind === 'pirates' ? robbedShare('toll', ship.weapon) : TROUBLE.storm;
      const lost = boxesLost(items, share);
      if (lost) notes.push({ kind: kind === 'pirates' ? 'toll' : kind, qty: lost });
      const left = without(items, share);
      if (kind === 'pirates') await rob(client, turn, ship, left);
      items = left;
    }
  }
  if (ship.pay === null) {
    const hours = (ship.arrive_at!.getTime() - ship.depart_at!.getTime()) / HOUR_MS;
    items = items.map((item) => {
      const kept = afterRot(item.good, item.qty, hours);
      if (kept < item.qty) notes.push({ kind: 'rot', good: item.good, qty: item.qty - kept });
      return { ...item, qty: kept };
    });
    const { rows } = await client.query<{ name: string; actor: 'human' | 'bot' | 'pirate'; good: GoodId; qty: number }>(
      `SELECT name, actor, good, (-sum(qty))::integer AS qty FROM trades
       WHERE season_id = $1 AND planet = $2 AND good = ANY($3) AND qty < 0 AND at > $4 AND at <= $5 AND player_id IS DISTINCT FROM $6
       GROUP BY name, actor, good ORDER BY 4 DESC LIMIT 2`,
      [turn.season.id, ship.planet, items.map((item) => item.good), ship.depart_at, ship.arrive_at, ship.player_id]);
    for (const rival of rows) notes.push({ kind: 'rival', who: rival.name, as: rival.actor, good: rival.good, qty: rival.qty });
  }
  Object.assign(ship, { flying: false, items, notes, encounter: null });
  await client.query('UPDATE ships SET flying = false, items = $2, notes = $3, encounter = NULL WHERE id = $1', [ship.id, JSON.stringify(items), JSON.stringify(notes)]);
}
function without(items: Item[], share: number): Item[] {
  const losses = lossOf(items, share);
  return items.map((item, i) => ({ ...item, qty: item.qty - losses[i] }));
}

/** Opens a player's things for a change: locked, and with every ship that is due already landed. */
async function open(client: PoolClient, turn: Turn, player: Player): Promise<{ entry: Entry; ships: Ship[] }> {
  if (turn.now >= turn.season.ends_at) throw new Refused('season_over');
  const entry = await lockEntry(client, player.id, turn.season);
  const ships = await shipsOf(client, player.id, turn.season);
  for (const ship of ships) await land(client, turn, ship);
  return { entry, ships };
}
function pick(ships: Ship[], shipId: unknown): Ship {
  const ship = ships.find((candidate) => candidate.id === shipId);
  if (!ship) throw new Refused('no_ship');
  return ship;
}

/** Sells the goods named that are on board, at the planet's price; the rest stays in the hold. */
async function sellItems(client: PoolClient, turn: Turn, player: Player, ship: Ship, wanted: (item: Item) => boolean, auto: boolean): Promise<void> {
  if (ship.pay !== null) {
    // A delivery pays its fee and stays out of the rankings. The planet gets the ice, and pays.
    const [{ good, qty }] = ship.items!;
    const market = (await marketsAt(client, turn, ship.planet, [good], true)).get(good);
    if (market) await moveStock(client, turn, ship.planet, good, market.level, -qty);
    await payPlanet(client, turn, ship.planet, -ship.pay);
    await client.query('UPDATE entries SET cash = cash + $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, ship.pay]);
    await client.query("UPDATE ships SET items = NULL, estimate = NULL, pay = NULL, auto_sell = 'ask', notes = '[]', last_sale = NULL WHERE id = $1", [ship.id]);
    return;
  }
  const markets = await marketsAt(client, turn, ship.planet, ship.items!.map((item) => item.good), true);
  let funds = await fundsAt(client, turn, ship.planet, true);
  const selling = ship.items!.filter(wanted);
  if (!selling.length) return;
  const sold: { good: GoodId; qty: number; profit: number }[] = [];
  let [income, taxes] = [0, 0];
  for (const { good, qty, cost } of selling) {
    const before = markets.get(good)!;
    const { revenue, tax, funds: left } = saleOf(good, before.price, qty, depthIn(turn.season, ship.planet), funds);
    funds = left;
    await moveMarket(client, turn, ship.planet, good, before, -qty, revenue, { id: player.id, actor: player.kind, name: player.name });
    sold.push({ good, qty, profit: revenue - cost });
    income += revenue;
    taxes += tax;
  }
  await setFunds(client, turn, ship.planet, funds);
  const profit = sold.reduce((sum, item) => sum + item.profit, 0);
  await client.query('UPDATE entries SET cash = cash + $3, profit = profit + $4, tax = tax + $5 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, income, profit, taxes]);
  const left = ship.items!.filter((item) => !selling.includes(item));
  const earlier = ship.last_sale;
  ship.last_sale = { items: [...(earlier?.items ?? []), ...sold], profit: (earlier?.profit ?? 0) + profit, auto, notes: ship.notes };
  ship.items = left.length ? left : null;
  await client.query("UPDATE ships SET items = $2, last_sale = $3, estimate = CASE WHEN $4 THEN estimate END, auto_sell = CASE WHEN $4 THEN auto_sell ELSE 'ask' END, notes = CASE WHEN $4 THEN notes ELSE '[]' END WHERE id = $1",
    [ship.id, ship.items && JSON.stringify(left), JSON.stringify(ship.last_sale), left.length > 0]);
}

async function takeOff(client: PoolClient, turn: Turn, ship: Ship, to: PlanetId, cargo: { items: Item[]; estimate: number; pay: number | null }): Promise<void> {
  const { galaxy } = turn.season;
  const hours = flightHours(planetOf(galaxy, ship.planet), planetOf(galaxy, to), ship.engine);
  const duration = hours * HOUR_MS;
  let encounter: Encounter | null = null;
  if (cargo.pay === null && cargo.items.some((item) => item.qty > 1)) {
    const danger = dangerOf(galaxy, await piratesOf(client, turn), planetOf(galaxy, ship.planet), planetOf(galaxy, to));
    const pirates = pirateRisk(hours, danger);
    const storm = pirates + stormRisk(hours);
    const dice = turn.random();
    if (dice < storm + crateChance(hours)) encounter = { kind: dice < pirates ? 'pirates' : dice < storm ? 'storm' : 'crate', at: Math.round(turn.now.getTime() + duration * (0.3 + 0.4 * turn.random())) };
  }
  await client.query(
    `UPDATE ships SET planet = $2, from_planet = $3, depart_at = $4, arrive_at = $5, flying = true, items = $6, estimate = $7, pay = $8,
       auto_sell = 'ask', encounter = $9, notes = '[]', last_sale = NULL WHERE id = $1`,
    [ship.id, to, ship.planet, turn.now, new Date(turn.now.getTime() + duration), JSON.stringify(cargo.items), cargo.estimate, cargo.pay, encounter && JSON.stringify(encounter)]);
  await client.query('UPDATE entries SET trips = trips + 1 WHERE player_id = $1 AND season_id = $2', [ship.player_id, turn.season.id]);
}

// ---- Moves ----

export type Departure = { ship: unknown; to: unknown; /** [{ good, qty }]: what to buy on top of what is on board. */ buy?: unknown; maxCost?: unknown };
/** Buys and jumps, as one move: there is no turning back after. */
export async function depart(pool: Pool, turn: Turn, player: Player, move: Departure): Promise<void> {
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    const ship = pick(ships, move.ship);
    if (ship.flying) throw new Refused('flying');
    const { galaxy } = turn.season;
    const depth = depthIn(turn.season, ship.planet);
    const to = galaxy.planets.find((planet) => planet.id === move.to)?.id;
    if (!to || to === ship.planet) throw new Refused('bad_destination');
    if (ship.pay !== null) throw new Refused('deliver_first');

    const items = [...(ship.items ?? [])];
    const wanted = readOrder(move.buy, galaxy.goods);
    if (slotsOf(items) + slotsOf(wanted) > HOLDS[ship.hold]) throw new Refused('hold_full');
    if (!items.length && !wanted.length) throw new Refused('bad_cargo');
    const [from, target] = [planetOf(galaxy, ship.planet), planetOf(galaxy, to)];
    const markets = await marketsAt(client, turn, ship.planet, wanted.map((order) => order.good), true);
    const bill = wanted.map(({ good, qty }) => {
      const { price, level } = markets.get(good)!;
      if (qty > level * standardStock(good, depth) * MOST_OF_STOCK) throw new Refused('short_stock');
      return costOf(good, price, qty, depth);
    });
    const flying = flightCost(ship);
    const total = bill.reduce((sum, cost) => sum + cost, flying);
    // The page showed a price a few seconds old; don't spend more than the player agreed to.
    if (typeof move.maxCost === 'number' && total > move.maxCost) throw new Refused('price_moved');
    if (total > entry.cash) throw new Refused('no_money');
    for (const [i, { good, qty }] of wanted.entries()) {
      await moveMarket(client, turn, ship.planet, good, markets.get(good)!, qty, bill[i], { id: player.id, actor: player.kind, name: player.name });
      const aboard = items.findIndex((item) => item.good === good);
      if (aboard < 0) items.push({ good, qty, cost: bill[i] });
      else items[aboard] = { good, qty: items[aboard].qty + qty, cost: items[aboard].cost + bill[i] };
    }
    await payPlanet(client, turn, ship.planet, total);
    await client.query('UPDATE entries SET cash = cash - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, total]);
    const loaded = withFlight(items, flying);
    const hours = flightHours(from, target, ship.engine);
    const there = await marketsAt(client, turn, to, loaded.map((item) => item.good), false);
    const landing = loaded.map(({ good, qty }) => ({ good, qty: afterRot(good, qty, hours) }));
    const { revenue } = sellAll(landing, (good) => there.get(good)!.price, depthIn(turn.season, to), await fundsAt(client, turn, to, false));
    await takeOff(client, turn, ship, to, { items: loaded, estimate: revenue - loaded.reduce((sum, { cost }) => sum + cost, 0), pay: null });
  });
}
/** The caller's shopping list, checked: this week's goods, each once, in whole boxes. */
function readOrder(value: unknown, goods: GoodId[]): { good: GoodId; qty: number }[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > goods.length) throw new Refused('bad_cargo');
  const order = value.map((each: { good?: unknown; qty?: unknown } | null) => {
    const good = goods.find((candidate) => candidate === each?.good);
    if (!good || !Number.isInteger(each!.qty) || (each!.qty as number) < 1) throw new Refused('bad_cargo');
    return { good, qty: each!.qty as number };
  });
  if (new Set(order.map((each) => each.good)).size < order.length) throw new Refused('bad_cargo');
  return order;
}

/** Sells one good, or everything on board. */
export async function sell(pool: Pool, turn: Turn, player: Player, shipId: unknown, good?: unknown): Promise<void> {
  await transaction(pool, async (client) => {
    const { ships } = await open(client, turn, player);
    const ship = pick(ships, shipId);
    if (ship.flying) throw new Refused('flying');
    if (!ship.items || (good !== undefined && !ship.items.some((item) => item.good === good))) throw new Refused('empty');
    await sellItems(client, turn, player, ship, (item) => good === undefined || item.good === good, false);
  });
}

export async function setAutoSell(pool: Pool, turn: Turn, player: Player, shipId: unknown, mode: unknown): Promise<void> {
  if (mode !== 'ask' && mode !== 'now') throw new Refused('bad_mode');
  await transaction(pool, async (client) => {
    const ship = pick((await open(client, turn, player)).ships, shipId);
    if (!ship.items || ship.pay !== null) throw new Refused('empty');
    await client.query('UPDATE ships SET auto_sell = $2 WHERE id = $1', [ship.id, mode]);
  });
}

export async function answerPirates(pool: Pool, turn: Turn, player: Player, shipId: unknown, choice: unknown): Promise<void> {
  if (choice !== 'pay' && choice !== 'flee') throw new Refused('bad_choice');
  await transaction(pool, async (client) => {
    const ship = pick((await open(client, turn, player)).ships, shipId);
    if (!ship.flying || ship.encounter?.kind !== 'pirates' || ship.encounter.done || ship.encounter.at > turn.now.getTime()) throw new Refused('no_pirates');
    const share = choice === 'pay' ? robbedShare('toll', ship.weapon) : turn.random() < TROUBLE.fleeSuccess ? 0 : robbedShare('plunder', ship.weapon);
    const lost = boxesLost(ship.items!, share);
    const note: Note = { kind: choice === 'pay' ? 'toll' : lost ? 'plundered' : 'fled', qty: lost };
    const left = without(ship.items!, share);
    await rob(client, turn, ship, left);
    await client.query('UPDATE ships SET items = $2, encounter = $3, notes = $4 WHERE id = $1',
      [ship.id, JSON.stringify(left), JSON.stringify({ ...ship.encounter, done: true }), JSON.stringify([...ship.notes, note])]);
  });
}

/** Pays a shipyard: material out of the planet's stock, and the work. */
async function build(client: PoolClient, turn: Turn, player: Player, entry: Entry, planet: PlanetId, what: Part, level: number, maxCost: unknown): Promise<void> {
  const depth = depthIn(turn.season, planet);
  const { good, qty, labour } = BUILD[what];
  const market = (await marketsAt(client, turn, planet, [good], true)).get(good)!;
  if (qty[level] > market.level * standardStock(good, depth) * MOST_OF_STOCK) throw new Refused('short_stock');
  const price = costOf(good, market.price, qty[level], depth) + labour[level];
  if (typeof maxCost === 'number' && price > maxCost) throw new Refused('price_moved');
  if (entry.cash < price) throw new Refused('no_money');
  await moveStock(client, turn, planet, good, market.level, qty[level]);
  await payPlanet(client, turn, planet, price);
  await client.query('UPDATE entries SET cash = cash - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, price]);
}
export async function upgrade(pool: Pool, turn: Turn, player: Player, shipId: unknown, wanted: unknown, maxCost?: unknown): Promise<void> {
  const part = PARTS.find((candidate: Part) => candidate === wanted);
  if (!part) throw new Refused('bad_part');
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    const ship = pick(ships, shipId);
    if (ship.flying) throw new Refused('flying');
    if (ship[part] >= LEVELS) throw new Refused('max_level');
    await build(client, turn, player, entry, ship.planet, part, ship[part], maxCost);
    await client.query(`UPDATE ships SET ${part} = ${part} + 1 WHERE id = $1`, [ship.id]);
  });
}

function nearest(galaxy: Galaxy, from: PlanetId): PlanetId {
  const here = planetOf(galaxy, from);
  return galaxy.planets.filter((planet) => planet !== here).reduce((best, planet) => (travelHours(here, planet) < travelHours(here, best) ? planet : best)).id;
}
/** The practice trip is over: the first 500, once per player, whatever the page says happened on it. */
export async function finishTutorial(pool: Pool, turn: Turn, player: Player): Promise<void> {
  await transaction(pool, async (client) => {
    await open(client, turn, player);
    const { rowCount } = await client.query("UPDATE players SET tutorial = 'done' WHERE id = $1 AND tutorial = 'new'", [player.id]);
    if (!rowCount) throw new Refused('tutorial_done');
    await client.query('UPDATE entries SET cash = cash + $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, START_CASH]);
  });
}
const canTakeRelief = (player: Player, entry: Entry, ships: Ship[]) => player.tutorial === 'done' && entry.cash < RELIEF.below && ships.every((ship) => !ship.items);
export async function takeRelief(pool: Pool, turn: Turn, player: Player): Promise<void> {
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    if (!canTakeRelief(player, entry, ships)) throw new Refused('not_broke');
    // Old Joe pays for the flight, and for the ice, which comes out of the stock here.
    const { planet } = ships[0];
    const market = (await marketsAt(client, turn, planet, [RELIEF.good], true)).get(RELIEF.good);
    if (market) await moveStock(client, turn, planet, RELIEF.good, market.level, RELIEF.qty);
    await takeOff(client, turn, ships[0], nearest(turn.season.galaxy, ships[0].planet), { items: [{ good: RELIEF.good, qty: RELIEF.qty, cost: 0 }], estimate: RELIEF.pay, pay: RELIEF.pay });
  });
}

/** The minute job's part for one player: land what is due and carry out "sell on arrival". */
export async function settle(pool: Pool, turn: Turn, player: Player): Promise<void> {
  const landed = await transaction(pool, async (client) => (await open(client, turn, player)).ships);
  // One ship per transaction, so no transaction ever holds markets on two planets.
  for (const { id } of landed.filter((ship) => !ship.flying && ship.items && ship.pay === null && ship.auto_sell !== 'ask')) {
    await transaction(pool, async (client) => {
      const ship = pick((await open(client, turn, player)).ships, id);
      if (ship.flying || !ship.items || ship.auto_sell === 'ask') return;
      await sellItems(client, turn, player, ship, () => true, true);
    });
  }
}

// ---- What the page sees ----

/** What everyone can read by now. News still to come must never leave the server. */
export const announced = ({ season, now }: Turn): News[] =>
  season.news.filter((item) => item.announceAt <= now.getTime() && item.endAt > now.getTime()).reverse();

/** What was in the news and is over, back to a day ago, newest first. */
const oldNews = ({ season, now }: Turn): News[] =>
  season.news.filter((item) => item.endAt <= now.getTime() && item.endAt > now.getTime() - 24 * HOUR_MS).sort((a, b) => b.endAt - a.endAt);

/** Every planet's prices, output and purse at this moment, open to everyone. */
export async function marketsOf(db: Db, turn: Turn): Promise<{ prices: State['prices']; flows: State['flows']; funds: State['funds'] }> {
  const purses = await db.query<{ planet: PlanetId; funds: number; funds_at: Date }>('SELECT planet, funds, funds_at FROM planets WHERE season_id = $1', [turn.season.id]);
  const funds = Object.fromEntries(purses.rows.map((row) => [row.planet, Math.round(fundsAfter(row.funds, row.funds_at.getTime(), turn.now.getTime()) * 1000) / 1000]));
  const { rows } = await db.query<MarketRow>('SELECT * FROM markets WHERE season_id = $1', [turn.season.id]);
  const prices: State['prices'] = {};
  const flows: Record<PlanetId, Record<GoodId, Flow>> = {};
  for (const row of rows) {
    (prices[row.planet] ??= {} as Record<GoodId, number>)[row.good] = Math.round(priceOf(row.good, levelNow(turn, row)) * 100) / 100;
    (flows[row.planet] ??= {} as Record<GoodId, Flow>)[row.good] = { make: Math.round(Math.exp(row.luck) * row.inputs * 1000) / 1000, inputs: Math.round(row.inputs * 1000) / 1000 };
  }
  return { prices, flows, funds };
}

/** Ships under way: who and where to, but not what they carry. */
export async function trafficOf(db: Db, turn: Turn, exceptPlayer?: string): Promise<Traffic[]> {
  const { rows } = await db.query<{ from_planet: string; planet: string; depart_at: Date; arrive_at: Date; name: string; look: number; kind: 'human' | 'bot' }>(
    `SELECT from_planet, planet, depart_at, arrive_at, name, look, kind FROM ships JOIN players ON players.id = player_id
     WHERE season_id = $1 AND flying AND arrive_at > $2 AND player_id IS DISTINCT FROM $3`, [turn.season.id, turn.now, exceptPlayer ?? null]);
  return rows.map((row) => ({ from: row.from_planet, to: row.planet, departAt: row.depart_at.getTime(), arriveAt: row.arrive_at.getTime(), name: row.name, look: row.look, as: row.kind }));
}
export function inboundOf(planets: { id: PlanetId }[], traffic: Traffic[]): Record<PlanetId, number> {
  const inbound = Object.fromEntries(planets.map((planet) => [planet.id, 0]));
  for (const flight of traffic) inbound[flight.to]++;
  return inbound;
}

export async function stateFor(pool: Pool, turn: Turn, player: Player): Promise<State> {
  const { entry, ships } = await transaction(pool, async (client) => {
    await enterSeason(client, player, turn);
    return open(client, turn, player);
  });
  // `player` was read before the move, which may have changed the name or ended the practice trip.
  const { rows } = await pool.query<Player>('SELECT id, kind, name, look, tutorial FROM players WHERE id = $1', [player.id]);
  const [{ prices, flows, funds }, traffic, pirates] = await Promise.all([marketsOf(pool, turn), trafficOf(pool, turn, player.id), piratesOf(pool, turn)]);
  const { galaxy, depth, id, ends_at } = turn.season;
  return {
    now: turn.now.getTime(),
    season: { id, endsAt: ends_at.getTime(), planets: galaxy.planets, goods: galaxy.goods, coef: galaxy.coef, depth },
    me: { name: rows[0].name, look: rows[0].look, ...entry, tutorial: rows[0].tutorial, canTakeRelief: canTakeRelief(rows[0], entry, ships) },
    ships: ships.map((ship) => ({
      id: ship.id, hold: ship.hold, engine: ship.engine, weapon: ship.weapon, planet: ship.planet,
      flight: ship.flying ? { from: ship.from_planet!, to: ship.planet, departAt: ship.depart_at!.getTime(), arriveAt: ship.arrive_at!.getTime() } : null,
      cargo: ship.items ? { items: ship.items, estimate: ship.estimate!, pay: ship.pay } : null,
      autoSell: ship.auto_sell,
      pirates: ship.flying && ship.encounter?.kind === 'pirates' && !ship.encounter.done && ship.encounter.at <= turn.now.getTime(),
      notes: ship.notes, lastSale: ship.last_sale,
    })),
    // How long the pirates will stay is for nobody to know.
    news: announced(turn).map((item) => (item.kind === 'pirates' ? { ...item, endAt: ends_at.getTime() } : item)),
    oldNews: oldNews(turn),
    prices, flows, funds, pirates, inbound: inboundOf(galaxy.planets, traffic), traffic,
  };
}

export async function historyFor(pool: Pool, turn: Turn, planet: unknown): Promise<History> {
  const { goods, planets } = turn.season.galaxy;
  if (!planets.some((each) => each.id === planet)) throw new Refused('bad_planet');
  const { rows } = await pool.query<{ at: Date; prices: Record<GoodId, number> }>(
    'SELECT at, prices -> $2 AS prices FROM price_history WHERE season_id = $1 AND at > $3 AND at <= $4 ORDER BY at', [turn.season.id, planet, new Date(turn.now.getTime() - 24 * HOUR_MS), turn.now]);
  return { times: rows.map((row) => row.at.getTime()), prices: Object.fromEntries(goods.map((good) => [good, rows.map((row) => row.prices[good])])) as History['prices'] };
}

export async function boardFor(pool: Pool, season: Season, player: Player, by: 'profit' | 'tax'): Promise<Board> {
  // `by` is one of two fixed words, never the caller's text. Bots rank too, marked as such.
  // Whoever is still on the practice trip doesn't.
  const { rows } = await pool.query<Board['rows'][number]>(
    `SELECT rank, name, look, kind AS "as", value, me FROM (
       SELECT rank() OVER (ORDER BY ${by} DESC)::integer AS rank, name, look, kind, ${by} AS value, player_id = $2 AS me
       FROM entries JOIN players ON players.id = player_id WHERE season_id = $1 AND tutorial = 'done'
     ) ranked WHERE rank <= 30 OR me ORDER BY rank, name LIMIT 60`, [season.id, player.id]);
  return { rows };
}
