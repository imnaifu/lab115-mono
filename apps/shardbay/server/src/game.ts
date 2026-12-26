// What players (and bots, by the same functions) can do, and what the page sees.
//
// Locking: every change locks the player's entry (pirates: their den) first, then the market rows it
// needs at one planet, all in one statement in order of good, then that planet's purse. runPlanets
// (world.ts) takes the markets in the same order, so two changes can wait for each other but never in
// a ring.
//
// Money and goods don't vanish: what a player pays a planet gets, and the other way round. What does come
// from or go to nowhere is meant to: output and use, residents and starting money.

import type { Pool, PoolClient } from 'pg';
import type { AutoSell, Board, History, Note, ShipView, State, Traffic } from './api-types.ts';
import { transaction } from './db.ts';
import {
  boxesLost, chargeNow, chargeWait, costOf, depthAt, flightHours, fundsAfter, HOLDS, LEVELS, levelAfter, lossOf, MOST_OF_STOCK, PARTS, pirateRisk, piratesAt, PLANET_NAMES, planetOf, STATION_NAME_LENGTH,
  priceOf, purseOf, RELIEF, robbedShare, saleWithRush, sellAll, slotsOf, standardStock, START_CASH, travelHours, UPGRADE_COST, withFlight,
  type Galaxy, type GoodId, type Flow, type Item, type News, type Part, type Pirates, type PlanetId, type Random, type Rush, flightBill, goodsAt, feeAt, isStation, wealthMake,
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

export type Season = { id: number; starts_at: Date; ends_at: Date; galaxy: Galaxy; news: News[]; depth: number; luck_at: Date; station_name: string | null; station_by: string | null };
export type Player = { id: string; kind: 'human' | 'bot'; name: string; look: number; tutorial: 'new' | 'done' };
type Entry = { cash: number; profit: number; tax: number; trips: number };
type Encounter = { kind: 'pirates'; at: number; done?: boolean };
export type Ship = {
  id: number; player_id: string; hold: number; engine: number; weapon: number; planet: PlanetId; from_planet: PlanetId | null; depart_at: Date | null; arrive_at: Date | null; flying: boolean; charge: number; charge_at: Date | null;
  items: Item[] | null; estimate: number | null; pay: number | null; auto_sell: AutoSell;
  encounter: Encounter | null; notes: Note[]; last_sale: ShipView['lastSale'];
};
type Db = Pool | PoolClient;
export type Turn = { season: Season; now: Date; random: Random };

export async function currentSeason(db: Db, now: Date): Promise<Season | undefined> {
  const { rows } = await db.query<Season>('SELECT * FROM seasons WHERE starts_at <= $1 AND ends_at > $1 ORDER BY id DESC LIMIT 1', [now]);
  return rows[0] && withStation(rows[0]);
}
/** The station under the name the champion gave it, if any. Kept apart from the galaxy, which every hour's update writes back whole. */
export function withStation(season: Season): Season {
  const { station_name: name, station_by: namedBy } = season;
  if (!name || !namedBy) return season;
  return { ...season, galaxy: { ...season.galaxy, planets: season.galaxy.planets.map((planet) => (isStation(planet.id) ? { ...planet, name, namedBy } : planet)) } };
}

/**
 * Gives the player this week's starting money and ship, once. Ships begin spread out: on one of the
 * planets with the fewest ships, drawn at random, and not where the pirates are.
 */
export async function enterSeason(client: PoolClient, player: Player, { season, now, random }: Turn, planet?: PlanetId): Promise<void> {
  const { rowCount } = await client.query('INSERT INTO entries (player_id, season_id, cash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [player.id, season.id, START_CASH]);
  if (!rowCount) return;
  const { rows } = await client.query<{ planet: PlanetId; ships: number }>('SELECT planet, count(*)::integer AS ships FROM ships WHERE season_id = $1 GROUP BY planet', [season.id]);
  const shipsAt = (id: PlanetId) => rows.find((row) => row.planet === id)?.ships ?? 0;
  const pirates = piratesAt(season.news, now.getTime())?.planet;
  const safe = season.galaxy.planets.map(({ id }) => id).filter((id) => id !== pirates && !isStation(id));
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

type MarketRow = { planet: PlanetId; good: GoodId; level: number; level_at: Date; luck: number; inputs: number; work: number };
type Market = { price: number; level: number };
/** How deep the markets of one planet are. */
export const depthIn = (season: Season, planet: PlanetId) => depthAt(season.depth, season.galaxy, planet);
/** The stock right now: the row only says what it was after the last trade or step. */
const levelNow = ({ season, now }: Turn, row: MarketRow) =>
  levelAfter(row.level, season.galaxy.coef[row.planet][row.good], Math.exp(row.luck) * row.inputs * wealthMake(planetOf(season.galaxy, row.planet)), row.level_at.getTime(), now.getTime(), row.work);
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
type RushRow = { id: number; planet: PlanetId; good: GoodId; price: number; boxes_left: number; ends_at: Date };
/** Rush orders still open, at one planet or everywhere. Lock them after the markets and before the purse. */
export async function rushesAt(db: Db, { season, now }: Turn, planet: PlanetId | null = null, lock = false): Promise<Rush[]> {
  const { rows } = await db.query<RushRow>(
    `SELECT id, planet, good, price, boxes_left, ends_at FROM rushes WHERE season_id = $1 AND boxes_left > 0 AND ends_at > $2 AND ($3::text IS NULL OR planet = $3) ORDER BY ends_at, id ${lock ? 'FOR UPDATE' : ''}`, [season.id, now, planet]);
  return rows.map((row) => ({ id: row.id, planet: row.planet, good: row.good, price: row.price, left: row.boxes_left, endAt: row.ends_at.getTime() }));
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
/** The band of pirates: where it is, and what it has sold there. */
export async function piratesOf(db: Db, { season, now }: Turn): Promise<Pirates | null> {
  const stop = piratesAt(season.news, now.getTime());
  if (!stop) return null;
  const { rows: [row] } = await db.query<{ sold: number }>(
    `SELECT coalesce(-sum(qty), 0)::integer AS sold FROM trades WHERE season_id = $1 AND planet = $2 AND at >= $3 AND actor = 'pirate' AND qty < 0`, [season.id, stop.planet, new Date(stop.startAt)]);
  return { planet: stop.planet, since: stop.startAt, sold: row.sold };
}
/** What the pirates took waits for their next sale (world.ts). */
async function rob(client: PoolClient, { season }: Turn, ship: Ship, left: Item[]): Promise<void> {
  for (const [i, { good, qty }] of ship.items!.entries()) {
    if (qty > left[i].qty) await client.query('INSERT INTO loot (season_id, good, qty) VALUES ($1, $2, $3)', [season.id, good, qty - left[i].qty]);
  }
}

/** Settles what happened on the way once the ship is due. Call with the entry locked. */
/** Pirates take their share the moment they meet the ship; nobody has to answer. */
async function meetPirates(client: PoolClient, turn: Turn, ship: Ship): Promise<void> {
  if (!ship.flying || ship.encounter?.kind !== 'pirates' || ship.encounter.done || ship.encounter.at > turn.now.getTime()) return;
  const share = robbedShare(ship.weapon);
  const lost = boxesLost(ship.items!, share);
  const left = without(ship.items!, share);
  await rob(client, turn, ship, left);
  Object.assign(ship, { items: left, encounter: { ...ship.encounter, done: true }, notes: lost ? [...ship.notes, { kind: 'plundered', qty: lost }] : ship.notes });
  await client.query('UPDATE ships SET items = $2, encounter = $3, notes = $4 WHERE id = $1', [ship.id, JSON.stringify(left), JSON.stringify(ship.encounter), JSON.stringify(ship.notes)]);
}
async function land(client: PoolClient, turn: Turn, ship: Ship): Promise<void> {
  if (!ship.flying || ship.arrive_at!.getTime() > turn.now.getTime()) return;
  const notes = [...ship.notes];
  const items = ship.items;
  if (items && ship.pay === null) {
    const { rows } = await client.query<{ name: string; actor: 'human' | 'bot' | 'pirate'; good: GoodId; qty: number }>(
      `SELECT name, actor, good, (-sum(qty))::integer AS qty FROM trades
       WHERE season_id = $1 AND planet = $2 AND good = ANY($3) AND qty < 0 AND at > $4 AND at <= $5 AND player_id IS DISTINCT FROM $6
       GROUP BY name, actor, good ORDER BY 4 DESC LIMIT 2`,
      [turn.season.id, ship.planet, items.map((item) => item.good), ship.depart_at, ship.arrive_at, ship.player_id]);
    const { rows: missed } = await client.query<{ good: GoodId; who: string }>(
      `SELECT DISTINCT ON (good) good, filled_name AS who FROM rushes WHERE season_id = $1 AND planet = $2 AND good = ANY($3)
       AND posted_at <= $4 AND filled_at > $4 AND filled_at <= $5 AND filled_by IS DISTINCT FROM $6 ORDER BY good, filled_at DESC`,
      [turn.season.id, ship.planet, items.map((item) => item.good), ship.depart_at, ship.arrive_at, ship.player_id]);
    for (const each of missed) notes.push({ kind: 'missed', ...each });
    for (const rival of rows) notes.push({ kind: 'rival', who: rival.name, as: rival.actor, good: rival.good, qty: rival.qty });
  }
  Object.assign(ship, { flying: false, items, notes, encounter: null });
  await client.query('UPDATE ships SET flying = false, items = $2, notes = $3, encounter = NULL WHERE id = $1', [ship.id, items && JSON.stringify(items), JSON.stringify(notes)]);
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
  for (const ship of ships) {
    await meetPirates(client, turn, ship);
    await land(client, turn, ship);
  }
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
  const takes = goodsAt(turn.season.galaxy, ship.planet);
  const markets = await marketsAt(client, turn, ship.planet, ship.items!.map((item) => item.good), true);
  const rushes = await rushesAt(client, turn, ship.planet, true);
  let funds = await fundsAt(client, turn, ship.planet, true);
  const selling = ship.items!.filter((item) => wanted(item) && takes.includes(item.good));
  if (!selling.length) return;
  const rushNotes: Note[] = [];
  const sold: { good: GoodId; qty: number; profit: number }[] = [];
  let [income, taxes] = [0, 0];
  for (const { good, qty, cost } of selling) {
    const before = markets.get(good)!;
    const rush = rushes.find((each) => each.good === good);
    const { revenue, tax, funds: left, rushed, rest } = saleWithRush(good, before.price, qty, depthIn(turn.season, ship.planet), funds, rush, feeAt(ship.planet));
    funds = left;
    if (rushed) {
      await client.query('UPDATE rushes SET boxes_left = boxes_left - $2, filled_at = CASE WHEN boxes_left = $2 THEN $3::timestamptz END, filled_by = CASE WHEN boxes_left = $2 THEN $4::uuid END, filled_name = CASE WHEN boxes_left = $2 THEN $5 END WHERE id = $1',
        [rush!.id, rushed, turn.now, player.id, player.name]);
      rushNotes.push({ kind: 'rush', good, qty: rushed, price: rush!.price });
    }
    if (qty > rushed) await moveMarket(client, turn, ship.planet, good, before, rushed - qty, rest.revenue, { id: player.id, actor: player.kind, name: player.name });
    sold.push({ good, qty, profit: revenue - cost });
    income += revenue;
    taxes += tax;
  }
  await setFunds(client, turn, ship.planet, funds);
  const profit = sold.reduce((sum, item) => sum + item.profit, 0);
  await client.query('UPDATE entries SET cash = cash + $3, profit = profit + $4, tax = tax + $5 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, income, profit, taxes]);
  if (player.tutorial === 'new') await client.query("UPDATE players SET tutorial = 'done' WHERE id = $1", [player.id]);
  const left = ship.items!.filter((item) => !selling.includes(item));
  const earlier = ship.last_sale;
  ship.last_sale = { items: [...(earlier?.items ?? []), ...sold], profit: (earlier?.profit ?? 0) + profit, auto, notes: [...(earlier?.notes.filter((note) => note.kind === 'rush') ?? []), ...ship.notes, ...rushNotes] };
  ship.items = left.length ? left : null;
  await client.query("UPDATE ships SET items = $2, last_sale = $3, estimate = CASE WHEN $4 THEN estimate END, auto_sell = CASE WHEN $4 AND NOT $5 THEN auto_sell ELSE 'ask' END, notes = CASE WHEN $4 THEN notes ELSE '[]' END WHERE id = $1",
    [ship.id, ship.items && JSON.stringify(left), JSON.stringify(ship.last_sale), left.length > 0, auto]);
}

export const batteryOf = (ship: Ship, now: Date) => chargeNow(ship.charge, ship.charge_at && ship.charge_at.getTime(), now.getTime());
async function takeOff(client: PoolClient, turn: Turn, ship: Ship, to: PlanetId, cargo: { items: Item[]; estimate: number | null; pay: number | null }): Promise<void> {
  const { galaxy } = turn.season;
  const hours = flightHours(planetOf(galaxy, ship.planet), planetOf(galaxy, to), ship.engine);
  const duration = hours * HOUR_MS;
  const charge = batteryOf(ship, turn.now);
  if (chargeWait(charge, hours) > 0) throw new Refused('no_charge');
  let encounter: Encounter | null = null;
  if (cargo.pay === null && cargo.items.some((item) => item.qty > 1)) {
    const risk = pirateRisk(ship.planet, to, await piratesOf(client, turn));
    if (turn.random() < risk) encounter = { kind: 'pirates', at: Math.round(turn.now.getTime() + duration * (0.3 + 0.4 * turn.random())) };
  }
  await client.query(
    `UPDATE ships SET planet = $2, from_planet = $3, depart_at = $4, arrive_at = $5, flying = true, items = $6, estimate = $7, pay = $8,
       auto_sell = 'ask', encounter = $9, notes = '[]', last_sale = NULL, charge = $10, charge_at = $5 WHERE id = $1`,
    [ship.id, to, ship.planet, turn.now, new Date(turn.now.getTime() + duration), cargo.items.length ? JSON.stringify(cargo.items) : null, cargo.estimate, cargo.pay, encounter && JSON.stringify(encounter), charge - hours]);
  await client.query('UPDATE entries SET trips = trips + 1 WHERE player_id = $1 AND season_id = $2', [ship.player_id, turn.season.id]);
}

// ---- Moves ----

export type Departure = { ship: unknown; to: unknown; /** [{ good, qty }]: what to buy on top of what is on board. */ buy?: unknown; maxCost?: unknown };
/** Buys and takes off, as one move: there is no turning back after. */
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
    const wanted = readOrder(move.buy, goodsAt(galaxy, ship.planet));
    const takes = goodsAt(galaxy, to);
    if (slotsOf(items) + slotsOf(wanted) > HOLDS[ship.hold]) throw new Refused('hold_full');
    // An empty ship may go anywhere; a loaded one only where some of it sells.
    const empty = !items.length && !wanted.length;
    if (!empty && ![...items, ...wanted].some(({ good }) => takes.includes(good))) throw new Refused('not_wanted');
    const markets = await marketsAt(client, turn, ship.planet, wanted.map((order) => order.good), true);
    const bill = wanted.map(({ good, qty }) => {
      const { price, level } = markets.get(good)!;
      if (qty > level * standardStock(good, depth) * MOST_OF_STOCK) throw new Refused('short_stock');
      return costOf(good, price, qty, depth);
    });
    const flying = flightBill(travelHours(planetOf(galaxy, ship.planet), planetOf(galaxy, to)), entry.cash, wanted.length > 0);
    const total = bill.reduce((sum, cost) => sum + cost, flying);
    // The page showed a price a few seconds old; don't spend more than the player agreed to.
    if (typeof move.maxCost === 'number' && total > move.maxCost) throw new Refused('price_moved');
    if (total > entry.cash) throw new Refused('no_money');
    for (const [i, { good, qty }] of wanted.entries()) {
      await moveMarket(client, turn, ship.planet, good, markets.get(good)!, qty, bill[i], { id: player.id, actor: player.kind, name: player.name });
      const aboard = items.findIndex((item) => item.good === good);
      if (aboard < 0) items.push({ good, qty, cost: bill[i] });
      else items[aboard] = { ...items[aboard], qty: items[aboard].qty + qty, cost: items[aboard].cost + bill[i] };
    }
    await payPlanet(client, turn, ship.planet, total);
    await client.query('UPDATE entries SET cash = cash - $3, profit = profit - $4 WHERE player_id = $1 AND season_id = $2',
      // Cargo carries the flight's cost to its sale; with none, it is a loss right away.
      [player.id, turn.season.id, total, empty ? flying : 0]);
    const loaded = withFlight(items, flying);
    // What isn't bought there stays aboard, and out of the estimate.
    if (empty) return takeOff(client, turn, ship, to, { items: [], estimate: null, pay: null });
    const forSale = loaded.filter(({ good }) => takes.includes(good));
    const there = await marketsAt(client, turn, to, forSale.map((item) => item.good), false);
    const { revenue } = sellAll(forSale, (good) => there.get(good)!.price, depthIn(turn.season, to), await fundsAt(client, turn, to, false), [], feeAt(to));
    await takeOff(client, turn, ship, to, { items: loaded, estimate: revenue - forSale.reduce((sum, { cost }) => sum + cost, 0), pay: null });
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
    const takes = goodsAt(turn.season.galaxy, ship.planet);
    if (ship.pay === null && !ship.items.some((item) => (good === undefined || item.good === good) && takes.includes(item.good))) throw new Refused('not_wanted');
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

export async function upgrade(pool: Pool, turn: Turn, player: Player, shipId: unknown, wanted: unknown): Promise<void> {
  const part = PARTS.find((candidate: Part) => candidate === wanted);
  if (!part) throw new Refused('bad_part');
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    const ship = pick(ships, shipId);
    if (ship.flying) throw new Refused('flying');
    if (ship[part] >= LEVELS) throw new Refused('max_level');
    const price = UPGRADE_COST[part][ship[part]];
    if (entry.cash < price) throw new Refused('no_money');
    await payPlanet(client, turn, ship.planet, price);
    await client.query('UPDATE entries SET cash = cash - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, price]);
    await client.query(`UPDATE ships SET ${part} = ${part} + 1 WHERE id = $1`, [ship.id]);
  });
}

function nearest(galaxy: Galaxy, from: PlanetId): PlanetId {
  const here = planetOf(galaxy, from);
  return galaxy.planets.filter((planet) => planet !== here).reduce((best, planet) => (travelHours(here, planet) < travelHours(here, best) ? planet : best)).id;
}
/** The guide is over, skipped or not. A newcomer's first sale ends it too. */
export async function finishTutorial(pool: Pool, player: Player): Promise<void> {
  await pool.query("UPDATE players SET tutorial = 'done' WHERE id = $1 AND tutorial = 'new'", [player.id]);
}
const canTakeRelief = (entry: Entry, ships: Ship[]) => entry.cash < RELIEF.below && ships.every((ship) => !ship.items && !ship.flying);
export async function takeRelief(pool: Pool, turn: Turn, player: Player): Promise<void> {
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    if (!canTakeRelief(entry, ships)) throw new Refused('not_broke');
    // Old Joe pays for the flight, and for the water, which comes out of the stock here.
    const { planet } = ships[0];
    const { good } = RELIEF;
    const market = (await marketsAt(client, turn, planet, [good], true)).get(good);
    if (market) await moveStock(client, turn, planet, good, market.level, RELIEF.qty);
    await takeOff(client, turn, ships[0], nearest(turn.season.galaxy, ships[0].planet), { items: [{ good, qty: RELIEF.qty, cost: 0 }], estimate: RELIEF.pay, pay: RELIEF.pay });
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

/** Every planet's prices, output and purse at this moment, open to everyone. */
export async function marketsOf(db: Db, turn: Turn): Promise<{ prices: State['prices']; flows: State['flows']; funds: State['funds'] }> {
  const purses = await db.query<{ planet: PlanetId; funds: number; funds_at: Date }>('SELECT planet, funds, funds_at FROM planets WHERE season_id = $1', [turn.season.id]);
  const funds = Object.fromEntries(purses.rows.map((row) => [row.planet, Math.round(fundsAfter(row.funds, row.funds_at.getTime(), turn.now.getTime()) * 1000) / 1000]));
  const { rows } = await db.query<MarketRow>('SELECT * FROM markets WHERE season_id = $1', [turn.season.id]);
  const prices: State['prices'] = {};
  const flows: Record<PlanetId, Record<GoodId, Flow>> = {};
  for (const row of rows) {
    (prices[row.planet] ??= {} as Record<GoodId, number>)[row.good] = Math.round(priceOf(row.good, levelNow(turn, row)) * 100) / 100;
    (flows[row.planet] ??= {} as Record<GoodId, Flow>)[row.good] = { make: Math.round(Math.exp(row.luck) * row.inputs * wealthMake(planetOf(turn.season.galaxy, row.planet)) * 1000) / 1000, inputs: Math.round(row.inputs * 1000) / 1000, work: Math.round(row.work * 1000) / 1000 };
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
  // `player` was read before the move, which may have changed the name or ended the guide.
  const { rows } = await pool.query<Player>('SELECT id, kind, name, look, tutorial FROM players WHERE id = $1', [player.id]);
  const [{ prices, flows, funds }, traffic, pirates, rushes, lastSeason, medal] = await Promise.all([marketsOf(pool, turn), trafficOf(pool, turn, player.id), piratesOf(pool, turn), rushesAt(pool, turn), lastSeasonOf(pool, turn.season, player), medalOf(pool, turn.season, player)]);
  const { galaxy, depth, id, ends_at } = turn.season;
  return {
    now: turn.now.getTime(),
    season: { id, endsAt: ends_at.getTime(), planets: galaxy.planets, goods: galaxy.goods, coef: galaxy.coef, markets: galaxy.markets, depth },
    me: { name: rows[0].name, look: rows[0].look, medal, mayNameStation: medal === 1 && !turn.season.station_name, ...entry, tutorial: rows[0].tutorial, canTakeRelief: canTakeRelief(entry, ships) },
    ships: ships.map((ship) => ({
      id: ship.id, hold: ship.hold, engine: ship.engine, weapon: ship.weapon, planet: ship.planet,
      flight: ship.flying ? { from: ship.from_planet!, to: ship.planet, departAt: ship.depart_at!.getTime(), arriveAt: ship.arrive_at!.getTime() } : null,
      cargo: ship.items ? { items: ship.items, estimate: ship.estimate!, pay: ship.pay } : null,
      battery: { charge: ship.charge, at: ship.charge_at && ship.charge_at.getTime() },
      autoSell: ship.auto_sell,
      notes: ship.notes, lastSale: ship.last_sale,
    })),
    // How long the pirates will stay is for nobody to know.
    news: announced(turn).map((item) => (item.kind === 'pirates' ? { ...item, endAt: ends_at.getTime() } : item)),
    prices, flows, funds, pirates, rushes, inbound: inboundOf(galaxy.planets, traffic), traffic, lastSeason,
  };
}

export async function historyFor(pool: Pool, turn: Turn, planet: unknown): Promise<History> {
  const { goods, planets } = turn.season.galaxy;
  if (!planets.some((each) => each.id === planet)) throw new Refused('bad_planet');
  const { rows } = await pool.query<{ at: Date; prices: Record<GoodId, number> }>(
    'SELECT at, prices -> $2 AS prices FROM price_history WHERE season_id = $1 AND at > $3 AND at <= $4 AND prices ? $2 ORDER BY at', [turn.season.id, planet, new Date(turn.now.getTime() - 24 * HOUR_MS), turn.now]);
  return { times: rows.map((row) => row.at.getTime()), prices: Object.fromEntries(goods.map((good) => [good, rows.map((row) => row.prices[good])])) as History['prices'] };
}

/** The season before this one; undefined in the very first. */
async function seasonBefore(pool: Pool, season: Season): Promise<number | undefined> {
  return (await pool.query<{ id: number | null }>('SELECT max(id) AS id FROM seasons WHERE id < $1', [season.id])).rows[0].id ?? undefined;
}
/** The first three of the season before `season`: their ships shine through this one. */
const HONOURS = `(SELECT player_id, rank AS medal FROM (
    SELECT player_id, rank() OVER (ORDER BY profit DESC)::integer AS rank FROM entries JOIN players ON players.id = player_id
    WHERE season_id = (SELECT max(id) FROM seasons WHERE id < $1) AND tutorial = 'done' AND trips > 0
  ) placed WHERE rank <= 3) honours`;
export async function medalOf(db: Db, season: Season, player: Player): Promise<number | null> {
  return (await db.query<{ medal: number }>(`SELECT medal FROM ${HONOURS} WHERE player_id = $2`, [season.id, player.id])).rows[0]?.medal ?? null;
}
/** Letters, digits and a little punctuation: no invisible or direction-changing characters. */
export function cleanName(value: unknown, longest: number): string {
  const name = typeof value === 'string' ? value.normalize('NFKC').trim() : '';
  if ([...name].length > longest || !/^[\p{L}\p{N}_ ·-]+$/u.test(name)) throw new Refused('bad_name');
  return name;
}
/** Last season's champion names the station, once. */
export async function nameStation(pool: Pool, { season }: Turn, player: Player, value: unknown): Promise<void> {
  const name = cleanName(value, STATION_NAME_LENGTH);
  if (Object.values(PLANET_NAMES).includes(name)) throw new Refused('name_taken');
  if ((await medalOf(pool, season, player)) !== 1) throw new Refused('not_champion');
  const { rowCount } = await pool.query('UPDATE seasons SET station_name = $2, station_by = (SELECT name FROM players WHERE id = $3) WHERE id = $1 AND station_name IS NULL', [season.id, name, player.id]);
  if (!rowCount) throw new Refused('named_already');
}
/** A new season's station when a computer trader won the last one: it goes by the winner's ship. A person gets to choose (nameStation). */
export async function nameForBot(client: PoolClient, season: Season): Promise<Season> {
  const { rows } = await client.query<{ name: string; kind: string }>(`SELECT name, kind FROM ${HONOURS} JOIN players ON players.id = player_id WHERE medal = 1 ORDER BY kind DESC, name`, [season.id]);
  if (rows[0]?.kind !== 'bot') return season;
  const { rows: [named] } = await client.query<Season>('UPDATE seasons SET station_name = $2, station_by = $3 WHERE id = $1 RETURNING *', [season.id, `${rows[0].name}站`, rows[0].name]);
  return withStation(named);
}
/** Who earned most, this season or in the one before. Bots rank too. Whoever hasn't sold anything yet doesn't. */
export async function boardFor(pool: Pool, season: Season, player: Player, which: 'now' | 'last'): Promise<Board> {
  const id = which === 'last' ? await seasonBefore(pool, season) : season.id;
  const { rows } = await pool.query<Board['rows'][number]>(
    `SELECT rank, name, look, kind AS "as", value, medal, me FROM (
       SELECT rank() OVER (ORDER BY profit DESC)::integer AS rank, name, look, kind, profit AS value, medal, player_id = $2 AS me
       FROM entries JOIN players ON players.id = player_id LEFT JOIN ${HONOURS} USING (player_id) WHERE season_id = $1 AND tutorial = 'done' AND trips > 0
     ) ranked WHERE rank <= 30 OR me ORDER BY rank, name LIMIT 60`, [id ?? null, player.id]);
  return { rows };
}
/** The player has closed a season's summary. Never further than the season before this one: later ones are still to be seen. */
export async function readSummary(pool: Pool, turn: Turn, player: Player, season: unknown): Promise<void> {
  if (!Number.isInteger(season)) throw new Refused('bad_season');
  const last = await seasonBefore(pool, turn.season);
  await pool.query('UPDATE players SET summary_read = greatest(summary_read, $2) WHERE id = $1', [player.id, Math.min(season as number, last ?? 0)]);
}
/** How last season ended, for this player: null for whoever didn't fly in it or has read it already. */
async function lastSeasonOf(pool: Pool, season: Season, player: Player): Promise<State['lastSeason']> {
  const id = await seasonBefore(pool, season);
  if (id === undefined || (await pool.query('SELECT FROM players WHERE id = $1 AND summary_read >= $2', [player.id, id])).rowCount) return null;
  const { rows } = await pool.query<{ rank: number; ranked: number; name: string; look: number; profit: number; trips: number; me: boolean }>(
    `SELECT * FROM (
       SELECT rank() OVER (ORDER BY profit DESC)::integer AS rank, count(*) OVER ()::integer AS ranked, name, look, profit, trips, player_id = $2 AS me
       FROM entries JOIN players ON players.id = player_id WHERE season_id = $1 AND tutorial = 'done' AND trips > 0
     ) ranked WHERE rank <= 3 OR me ORDER BY rank, name`, [id, player.id]);
  const mine = rows.find((row) => row.me);
  if (!mine) return null;
  return { season: id, rank: mine.rank, ranked: mine.ranked, profit: mine.profit, trips: mine.trips, top: rows.slice(0, 3).map(({ rank, name, look, profit, me }) => ({ rank, name, look, profit, me })) };
}
