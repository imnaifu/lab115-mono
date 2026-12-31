// What players (and bots, by the same functions) can do, and what the page sees.
//
// Locking: every change locks the player's entry first, then the market rows it
// needs at one planet, all in one statement in order of good, then that planet's purse. What customs
// holds has one lock for all of it, taken in between, before any market. runPlanets
// (world.ts) takes the markets in the same order, so two changes can wait for each other but never in
// a ring.
//
// Money and goods don't vanish: what a player pays a planet gets, and the other way round. What does come
// from or go to nowhere is meant to: output and use, residents and starting money.

import type { Pool, PoolClient } from 'pg';
import type { AutoSell, Board, Haul, History, Note, ShipView, State, Traffic } from './api-types.ts';
import { transaction } from './db.ts';
import {
  chargeNow, chargeWait, costOf, depthAt, flightHours, fundsAfter, isHome, levelAfter, useAt, lossOf, MOST_OF_STOCK, planetOf, STATION_SUFFIX,
  priceOf, stockOf, wantOf, purseOf, firstTrip, LOAN, repaymentOf, saleWithRush, slotsOf, standardStock, START_CASH, travelHours, withFlight,
  eventAt, type Galaxy, type GoodId, type Flow, type Item, type News, type PlanetId, type Random, type Rush, flightBill, goodsAt, feeFor, GOODS, isCraft, isPrey, CUSTOMS, searchChance, ROBBED, robberyChance, slotsIn, buySlots, CRATE, crateBoxes, cratesIn, sellable, refundOf, upgradeTo, type Craft, isStation, wealthMake,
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
type Entry = { cash: number; debt: number; profit: number; trips: number };
export type Ship = {
  id: number; player_id: string; craft: Craft | null; hold: number; planet: PlanetId; from_planet: PlanetId | null; depart_at: Date | null; arrive_at: Date | null; flying: boolean; charge: number; charge_at: Date | null;
  items: Item[] | null; auto_sell: AutoSell;
  robbed: boolean; spared: number | null; notes: Note[]; last_sale: ShipView['lastSale'];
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
 * planets with the fewest ships, drawn at random.
 */
export async function enterSeason(client: PoolClient, player: Player, { season, now, random }: Turn, planet?: PlanetId): Promise<void> {
  const { rowCount } = await client.query('INSERT INTO entries (player_id, season_id, cash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [player.id, season.id, START_CASH]);
  if (!rowCount) return;
  const { rows } = await client.query<{ planet: PlanetId; ships: number }>('SELECT planet, count(*)::integer AS ships FROM ships WHERE season_id = $1 GROUP BY planet', [season.id]);
  const shipsAt = (id: PlanetId) => rows.find((row) => row.planet === id)?.ships ?? 0;
  const safe = season.galaxy.planets.map(({ id }) => id).filter((id) => !isStation(id));
  const fewest = Math.min(...safe.map(shipsAt));
  const quiet = safe.filter((id) => shipsAt(id) === fewest);
  await client.query('INSERT INTO ships (player_id, season_id, planet) VALUES ($1, $2, $3)', [player.id, season.id, planet ?? quiet[Math.floor(random() * quiet.length)]]);
}

async function lockEntry(client: PoolClient, playerId: string, season: Season): Promise<Entry> {
  const { rows } = await client.query<Entry>('SELECT cash, debt, profit, trips FROM entries WHERE player_id = $1 AND season_id = $2 FOR UPDATE', [playerId, season.id]);
  if (!rows[0]) throw new Refused('not_entered');
  return rows[0];
}
export async function shipsOf(db: Db, playerId: string, season: Season, lock = false): Promise<Ship[]> {
  return (await db.query<Ship>(`SELECT * FROM ships WHERE player_id = $1 AND season_id = $2 ORDER BY id ${lock ? 'FOR UPDATE' : ''}`, [playerId, season.id])).rows;
}

type MarketRow = { planet: PlanetId; good: GoodId; level: number; level_at: Date; luck: number; inputs: number; work: number };
type Market = { price: number; level: number; /** See wantOf. */ want: number };
/** How deep the markets of one planet are. */
export const depthIn = (season: Season, planet: PlanetId) => depthAt(season.depth, season.galaxy, planet);
const wantNow = ({ season, now }: Turn, planet: PlanetId, good: GoodId) => wantOf(season.news, planet, good, now.getTime());
/** The stock right now: the row only says what it was after the last trade or step. */
const levelNow = ({ season, now }: Turn, row: MarketRow) =>
  levelAfter(row.level, season.galaxy.coef[row.planet][row.good], Number(isHome(season.galaxy, row.planet, row.good)) * Math.exp(row.luck) * row.inputs * wealthMake(planetOf(season.galaxy, row.planet)), row.level_at.getTime(), now.getTime(), row.work * useAt(season.galaxy, row.planet, row.good));
export async function marketsAt(db: Db, turn: Turn, planet: PlanetId, goods: GoodId[], lock: boolean): Promise<Map<GoodId, Market>> {
  const { rows } = await db.query<MarketRow>(`SELECT * FROM markets WHERE season_id = $1 AND planet = $2 AND good = ANY($3) ORDER BY good ${lock ? 'FOR UPDATE' : ''}`, [turn.season.id, planet, goods]);
  return new Map(rows.map((row) => { const [level, want] = [levelNow(turn, row), wantNow(turn, planet, row.good)]; return [row.good, { price: priceOf(row.good, level / want), level, want }]; }));
}
/** Takes `qty` out of a planet's stock (or puts -qty in) and writes the trade down. The row must be locked. */
export async function moveMarket(
  client: PoolClient, turn: Turn, planet: PlanetId, good: GoodId, before: Market, qty: number, total: number,
  who: { id: string | null; actor: 'human' | 'bot'; name: string },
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
/** Pirate ships at each planet or heading there. */
export async function piratesOf(db: Db, { season }: Turn, exceptPlayer?: string): Promise<Record<PlanetId, number>> {
  const { rows } = await db.query<{ planet: PlanetId; ships: number }>("SELECT planet, count(*)::integer AS ships FROM ships WHERE season_id = $1 AND craft = 'pirate' AND player_id IS DISTINCT FROM $2 GROUP BY planet", [season.id, exceptPlayer ?? null]);
  return Object.fromEntries(season.galaxy.planets.map(({ id }) => [id, rows.find((row) => row.planet === id)?.ships ?? 0]));
}

/**
 * Whoever takes off meets every ship already on that lane, whichever way it flies, so each two ships
 * meet once. A pirate ship may take some of the other's cargo, as much as fits in its hold, and can
 * rob one after another; nobody is robbed twice on one trip, and pirates leave each other and starter ships alone.
 * Whoever took off first comes first, whatever the ship, which matters once the hold is nearly full.
 */
async function raid(client: PoolClient, turn: Turn, id: number): Promise<void> {
  // A ship whose owner is making a move this instant is passed by, so that two moves never wait for each other.
  const { rows } = await client.query<Pick<Ship, 'id' | 'craft' | 'hold' | 'items' | 'robbed' | 'spared' | 'notes' | 'planet' | 'from_planet'> & { name: string }>(
    `SELECT ships.id, craft, hold, items, robbed, spared, notes, planet, from_planet, players.name FROM ships JOIN players ON players.id = player_id
     WHERE season_id = $1 AND flying AND arrive_at > $2 AND EXISTS (SELECT FROM ships me WHERE me.id = $3
       AND ((ships.planet = me.planet AND ships.from_planet = me.from_planet) OR (ships.planet = me.from_planet AND ships.from_planet = me.planet)))
     ORDER BY depart_at, ships.id FOR UPDATE OF ships SKIP LOCKED`, [turn.season.id, turn.now, id]);
  const self = rows.find((row) => row.id === id)!;
  const changed = new Set<(typeof rows)[number]>();
  for (const other of rows) {
    if (other === self) continue;
    const [robber, victim] = self.craft === 'pirate' ? [self, other] : [other, self];
    if (robber.craft !== 'pirate' || !isPrey(victim.craft) || !victim.items) continue;
    const aboard = [...(robber.items ?? [])];
    let room = slotsIn(robber) - slotsOf(aboard);
    const losses = lossOf(victim.items, ROBBED);
    const left = victim.items.map((item) => ({ ...item }));
    const goods: Haul = [];
    // What is worth most for its room goes first.
    const worth = ({ good }: Item) => GOODS[good].base / GOODS[good].size;
    for (const item of [...left].sort((a, b) => worth(b) - worth(a))) {
      const take = Math.min(losses[left.indexOf(item)], Math.floor(room / GOODS[item.good].size));
      if (take < 1) continue;
      item.qty -= take;
      goods.push({ good: item.good, qty: take });
      room -= take * GOODS[item.good].size;
      const same = aboard.findIndex(({ good }) => good === item.good);
      if (same < 0) aboard.push({ good: item.good, qty: take, cost: 0 });
      else aboard[same] = { ...aboard[same], qty: aboard[same].qty + take };
    }
    // One box of each kind, or no room for what it carries: this meeting can't cost it anything.
    if (!goods.length && !victim.robbed) continue;
    const chance = robberyChance(victim.from_planet!, victim.planet, victim.craft);
    // Counted for one robbed already too: odds that stopped rising would give the robbery away before landing.
    for (const ship of victim.robbed ? [victim] : [victim, robber]) if (ship.spared !== null) { ship.spared *= 1 - chance; changed.add(ship); }
    if (victim.robbed || turn.random() >= chance) continue;
    Object.assign(victim, { items: left, robbed: true, notes: [...victim.notes, { kind: 'plundered', goods, who: robber.name }] });
    Object.assign(robber, { items: aboard, notes: [...robber.notes, { kind: 'raided', goods, who: victim.name }] });
    changed.add(victim).add(robber);
  }
  for (const ship of changed) await client.query('UPDATE ships SET items = $2, robbed = $3, notes = $4, spared = $5 WHERE id = $1', [ship.id, ship.items && JSON.stringify(ship.items), ship.robbed, JSON.stringify(ship.notes), ship.spared]);
}
/** One at a time: goods are added and taken out in any order, so locking them row by row could go round in a ring. */
const lockSeized = (client: PoolClient, { season }: Turn) => client.query("SELECT pg_advisory_xact_lock(hashtext('shardbay-seized'), $1)", [season.id]);
const seizedIn = async (db: Db, { season }: Turn) => (await db.query<{ good: GoodId; boxes: number }>('SELECT good, boxes FROM seized WHERE season_id = $1 ORDER BY good', [season.id])).rows;
/** Settles what happened on the way once the ship is due. Call with the entry locked. */
async function land(client: PoolClient, turn: Turn, ship: Ship): Promise<void> {
  if (!ship.flying || ship.arrive_at!.getTime() > turn.now.getTime()) return;
  const notes = [...ship.notes];
  let items = ship.items;
  if (items) {
    if (turn.random() < searchChance(ship.planet, ship.craft)) {
      const losses = lossOf(items, CUSTOMS.share);
      const goods = items.map(({ good }, i) => ({ good, qty: losses[i] })).filter(({ qty }) => qty);
      items = items.map((item, i) => ({ ...item, qty: item.qty - losses[i] }));
      if (goods.length) {
        notes.push({ kind: 'seized', goods });
        await lockSeized(client, turn);
        await client.query(`INSERT INTO seized (season_id, good, boxes) SELECT $1, * FROM unnest($2::text[], $3::integer[])
          ON CONFLICT (season_id, good) DO UPDATE SET boxes = seized.boxes + excluded.boxes`, [turn.season.id, goods.map(({ good }) => good), goods.map(({ qty }) => qty)]);
      }
    }
    const { rows } = await client.query<{ name: string; actor: 'human' | 'bot'; good: GoodId; qty: number }>(
      `SELECT name, actor, good, (-sum(qty))::integer AS qty FROM trades
       WHERE season_id = $1 AND planet = $2 AND good = ANY($3) AND qty < 0 AND at > $4 AND at <= $5 AND player_id IS DISTINCT FROM $6
       GROUP BY name, actor, good ORDER BY 4 DESC LIMIT 2`,
      [turn.season.id, ship.planet, items.map((item) => item.good), ship.depart_at, ship.arrive_at, ship.player_id]);
    const { rows: missed } = await client.query<{ good: GoodId; who: string }>(
      `SELECT DISTINCT ON (good) good, filled_name AS who FROM rushes WHERE season_id = $1 AND planet = $2 AND good = ANY($3)
       AND posted_at <= $4 AND filled_at > $4 AND filled_at <= $5 AND filled_by IS DISTINCT FROM $6 ORDER BY good, filled_at DESC`,
      [turn.season.id, ship.planet, items.map((item) => item.good), ship.depart_at, ship.arrive_at, ship.player_id]);
    for (const each of missed) notes.push({ kind: 'missed', ...each });
    for (const rival of rows) notes.push({ kind: 'rival', who: rival.name, good: rival.good, qty: rival.qty });
  }
  Object.assign(ship, { flying: false, items, notes });
  await client.query('UPDATE ships SET flying = false, items = $2, notes = $3 WHERE id = $1', [ship.id, items && JSON.stringify(items), JSON.stringify(notes)]);
}
/** Opens a player's things for a change: locked, and with every ship that is due already landed. */
async function open(client: PoolClient, turn: Turn, player: Player): Promise<{ entry: Entry; ships: Ship[] }> {
  if (turn.now >= turn.season.ends_at) throw new Refused('season_over');
  const entry = await lockEntry(client, player.id, turn.season);
  // Locked too: a pirate ship may be robbing it this moment.
  const ships = await shipsOf(client, player.id, turn.season, true);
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
  const takes = goodsAt(turn.season.galaxy, ship.planet);
  const markets = await marketsAt(client, turn, ship.planet, ship.items!.map((item) => item.good), true);
  const rushes = await rushesAt(client, turn, ship.planet, true);
  let funds = await fundsAt(client, turn, ship.planet, true);
  const selling = sellable(ship.items!).filter((item) => wanted(item) && takes.includes(item.good));
  if (!selling.length) return;
  const rushNotes: Note[] = [];
  const sold: { good: GoodId; qty: number; profit: number }[] = [];
  let income = 0;
  for (const { good, qty, cost } of selling) {
    const before = markets.get(good)!;
    const rush = rushes.find((each) => each.good === good);
    const { revenue, funds: left, rushed, rest } = saleWithRush(good, before.price, qty, depthIn(turn.season, ship.planet), funds, rush, feeFor(ship.planet, ship.craft), before.want);
    funds = left;
    if (rushed) {
      await client.query('UPDATE rushes SET boxes_left = boxes_left - $2, filled_at = CASE WHEN boxes_left = $2 THEN $3::timestamptz END, filled_by = CASE WHEN boxes_left = $2 THEN $4::uuid END, filled_name = CASE WHEN boxes_left = $2 THEN $5 END WHERE id = $1',
        [rush!.id, rushed, turn.now, player.id, player.name]);
      rushNotes.push({ kind: 'rush', good, qty: rushed, price: rush!.price });
    }
    if (qty > rushed) await moveMarket(client, turn, ship.planet, good, before, rushed - qty, rest.revenue, { id: player.id, actor: player.kind, name: player.name });
    sold.push({ good, qty, profit: revenue - cost });
    income += revenue;
  }
  await setFunds(client, turn, ship.planet, funds);
  const profit = sold.reduce((sum, item) => sum + item.profit, 0);
  const { rows: [{ debt }] } = await client.query<{ debt: number }>('SELECT debt FROM entries WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id]);
  const repaid = repaymentOf(debt, income);
  await client.query('UPDATE entries SET cash = cash + $3, profit = profit + $4, debt = debt - $5 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, income - repaid, profit, repaid]);
  if (player.tutorial === 'new') await client.query("UPDATE players SET tutorial = 'done' WHERE id = $1", [player.id]);
  const left = ship.items!.flatMap((item): Item[] => {
    if (!selling.some(({ good }) => good === item.good)) return [item];
    return item.fresh ? [{ good: item.good, ...item.fresh, fresh: item.fresh }] : [];
  });
  const earlier = ship.last_sale;
  ship.last_sale = { items: [...(earlier?.items ?? []), ...sold], profit: (earlier?.profit ?? 0) + profit, auto, notes: [...(earlier?.notes.filter((note) => note.kind === 'rush') ?? []), ...ship.notes, ...rushNotes] };
  ship.items = left.length ? left : null;
  await client.query("UPDATE ships SET items = $2, last_sale = $3, auto_sell = CASE WHEN $4 AND NOT $5 THEN auto_sell ELSE 'ask' END, notes = CASE WHEN $4 THEN notes ELSE '[]' END WHERE id = $1",
    [ship.id, ship.items && JSON.stringify(left), JSON.stringify(ship.last_sale), left.length > 0, auto]);
}

export const batteryOf = (ship: Ship, now: Date) => chargeNow(ship.charge, ship.charge_at && ship.charge_at.getTime(), now.getTime());
async function takeOff(client: PoolClient, turn: Turn, ship: Ship, to: PlanetId, items: Item[]): Promise<void> {
  const { galaxy } = turn.season;
  const [here, there] = [planetOf(galaxy, ship.planet), planetOf(galaxy, to)];
  const duration = flightHours(here, there, ship.craft) * HOUR_MS;
  // The battery goes by the way, not the time: a faster ship gets no farther on it.
  const way = travelHours(here, there);
  const charge = batteryOf(ship, turn.now);
  if (chargeWait(charge, way) > 0) throw new Refused('no_charge');
  // Whatever came out of a crate here is cargo like any other from now on.
  const cargo = items.map(({ fresh: _, ...item }) => item);
  await client.query(
    `UPDATE ships SET planet = $2, from_planet = $3, depart_at = $4, arrive_at = $5, flying = true, items = $6,
       auto_sell = 'ask', robbed = false, spared = 1, notes = '[]', last_sale = NULL, charge = $7, charge_at = $5 WHERE id = $1`,
    [ship.id, to, ship.planet, turn.now, new Date(turn.now.getTime() + duration), cargo.length ? JSON.stringify(cargo) : null, charge - way]);
  await client.query('UPDATE entries SET trips = trips + 1 WHERE player_id = $1 AND season_id = $2', [ship.player_id, turn.season.id]);
  await raid(client, turn, ship.id);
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

    const items = [...(ship.items ?? [])];
    const wanted = readOrder(move.buy, goodsAt(galaxy, ship.planet));
    const takes = goodsAt(galaxy, to);
    const load = slotsOf(items) + slotsOf(wanted);
    if (load > slotsIn(ship)) throw new Refused('hold_full');
    // Only for buying: with more than that in loot aboard it may still fly.
    if (wanted.length && load > buySlots(ship)) throw new Refused('loot_room');
    // Any ship may set out with nothing: to rob, or to buy where things are cheap.
    const empty = !items.length && !wanted.length;
    if (!empty && ![...items, ...wanted].some(({ good }) => takes.includes(good))) throw new Refused('not_wanted');
    const markets = await marketsAt(client, turn, ship.planet, wanted.map((order) => order.good), true);
    const bill = wanted.map(({ good, qty }) => {
      const { price, level, want } = markets.get(good)!;
      if (qty > level * standardStock(good, depth) * MOST_OF_STOCK) throw new Refused('short_stock');
      return costOf(good, price, qty, depth, want);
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
    await client.query('UPDATE entries SET cash = cash - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, total]);
    // With no cargo to put it on, the flight comes off the profit right away.
    if (empty) await client.query('UPDATE entries SET profit = profit - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, flying]);
    await takeOff(client, turn, ship, to, empty ? [] : withFlight(items, flying));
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
    const wanted = ship.items.filter((item) => (good === undefined || item.good === good) && takes.includes(item.good));
    if (!wanted.length) throw new Refused('not_wanted');
    if (!sellable(wanted).length) throw new Refused('just_opened');
    await sellItems(client, turn, player, ship, (item) => good === undefined || item.good === good, false);
  });
}

/** Buys one of the crates at the station and opens it: what is inside goes straight into the hold. */
export async function openCrate(pool: Pool, turn: Turn, player: Player, shipId: unknown): Promise<void> {
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    const ship = pick(ships, shipId);
    if (ship.flying) throw new Refused('flying');
    if (!isStation(ship.planet)) throw new Refused('no_crates_here');
    const items = [...(ship.items ?? [])];
    // Room for the biggest crate, or being turned away would tell what is inside. For a pirate ship it is buying like any other.
    const load = slotsOf(items) + CRATE.slots;
    if (load > slotsIn(ship)) throw new Refused('crate_room');
    if (load > buySlots(ship)) throw new Refused('loot_room');
    if (entry.cash < CRATE.price) throw new Refused('no_money');
    await lockSeized(client, turn);
    const crates = cratesIn(await seizedIn(client, turn));
    if (!crates.length) throw new Refused('no_crates');
    const good = crates[Math.floor(turn.random() * crates.length)];
    const qty = crateBoxes(good);
    await client.query('UPDATE seized SET boxes = boxes - $3 WHERE season_id = $1 AND good = $2', [turn.season.id, good, qty]);
    await payPlanet(client, turn, ship.planet, CRATE.price);
    await client.query('UPDATE entries SET cash = cash - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, CRATE.price]);
    const aboard = items.findIndex((item) => item.good === good);
    const had: Item = items[aboard] ?? { good, qty: 0, cost: 0 };
    const next: Item = { ...had, qty: had.qty + qty, cost: had.cost + CRATE.price, fresh: { qty: (had.fresh?.qty ?? 0) + qty, cost: (had.fresh?.cost ?? 0) + CRATE.price } };
    if (aboard < 0) items.push(next);
    else items[aboard] = next;
    await client.query('UPDATE ships SET items = $2 WHERE id = $1', [ship.id, JSON.stringify(items)]);
  });
}

export async function setAutoSell(pool: Pool, turn: Turn, player: Player, shipId: unknown, mode: unknown): Promise<void> {
  if (mode !== 'ask' && mode !== 'now') throw new Refused('bad_mode');
  await transaction(pool, async (client) => {
    const ship = pick((await open(client, turn, player)).ships, shipId);
    // A pirate ship may leave empty and still come back with something to sell.
    if (!ship.items && !ship.flying) throw new Refused('empty');
    await client.query('UPDATE ships SET auto_sell = $2 WHERE id = $1', [ship.id, mode]);
  });
}

export async function upgrade(pool: Pool, turn: Turn, player: Player, shipId: unknown, wanted: unknown): Promise<void> {
  if (!isCraft(wanted)) throw new Refused('bad_craft');
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    const ship = pick(ships, shipId);
    if (ship.flying) throw new Refused('flying');
    const next = upgradeTo(ship, wanted);
    if (!next) throw new Refused(ship.craft && ship.craft !== wanted ? 'other_craft' : 'max_level');
    // Borrowed money is for trading with.
    if (entry.debt) throw new Refused('in_debt');
    if (entry.cash < next.price) throw new Refused('no_money');
    if (slotsOf(ship.items ?? []) > slotsIn({ craft: wanted, hold: next.hold })) throw new Refused('hold_full');
    await payPlanet(client, turn, ship.planet, next.price);
    await client.query('UPDATE entries SET cash = cash - $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, next.price]);
    await client.query('UPDATE ships SET craft = $2, hold = $3 WHERE id = $1', [ship.id, wanted, next.hold]);
  });
}

/** Back to the ship everyone starts with, for part of what the old one cost. */
export async function resetShip(pool: Pool, turn: Turn, player: Player, shipId: unknown): Promise<void> {
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    const ship = pick(ships, shipId);
    if (ship.flying) throw new Refused('flying');
    if (!ship.craft) throw new Refused('no_craft');
    if (entry.debt) throw new Refused('in_debt');
    if (slotsOf(ship.items ?? []) > slotsIn({ craft: null, hold: 0 })) throw new Refused('hold_full');
    const refund = refundOf(ship.hold);
    await payPlanet(client, turn, ship.planet, -refund);
    await client.query('UPDATE entries SET cash = cash + $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, refund]);
    await client.query('UPDATE ships SET craft = NULL, hold = 0 WHERE id = $1', [ship.id]);
  });
}

/** The guide is over, skipped or not. A newcomer's first sale ends it too. */
export async function finishTutorial(pool: Pool, player: Player): Promise<void> {
  await pool.query("UPDATE players SET tutorial = 'done' WHERE id = $1 AND tutorial = 'new'", [player.id]);
}
const canBorrow = (entry: Entry, ships: Ship[]) => entry.cash < LOAN.below && ships.every((ship) => !ship.flying && !ship.items);
export async function borrow(pool: Pool, turn: Turn, player: Player): Promise<void> {
  await transaction(pool, async (client) => {
    const { entry, ships } = await open(client, turn, player);
    if (!canBorrow(entry, ships)) throw new Refused('not_broke');
    await client.query('UPDATE entries SET cash = cash + $3, debt = debt + $3 WHERE player_id = $1 AND season_id = $2', [player.id, turn.season.id, LOAN.amount]);
  });
}

/** The minute job's part for one player: land what is due and carry out "sell on arrival". */
export async function settle(pool: Pool, turn: Turn, player: Player): Promise<void> {
  const landed = await transaction(pool, async (client) => (await open(client, turn, player)).ships);
  // One ship per transaction, so no transaction ever holds markets on two planets.
  for (const { id } of landed.filter((ship) => !ship.flying && ship.items && ship.auto_sell !== 'ask')) {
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

/** Every planet's prices, output and purse at this moment. Not for players: stateFor shows them only the planet they are docked at, and old prices of the others. */
export async function marketsOf(db: Db, turn: Turn): Promise<{ prices: State['prices']; flows: State['flows']; funds: State['funds'] }> {
  const purses = await db.query<{ planet: PlanetId; funds: number; funds_at: Date }>('SELECT planet, funds, funds_at FROM planets WHERE season_id = $1', [turn.season.id]);
  const funds = Object.fromEntries(purses.rows.map((row) => [row.planet, Math.round(fundsAfter(row.funds, row.funds_at.getTime(), turn.now.getTime()) * 1000) / 1000]));
  const { rows } = await db.query<MarketRow>('SELECT * FROM markets WHERE season_id = $1', [turn.season.id]);
  const prices: State['prices'] = {};
  const flows: Record<PlanetId, Record<GoodId, Flow>> = {};
  for (const row of rows) {
    (prices[row.planet] ??= {} as Record<GoodId, number>)[row.good] = Math.round(priceOf(row.good, levelNow(turn, row) / wantNow(turn, row.planet, row.good)) * 100) / 100;
    (flows[row.planet] ??= {} as Record<GoodId, Flow>)[row.good] = { make: Math.round(Number(isHome(turn.season.galaxy, row.planet, row.good)) * Math.exp(row.luck) * row.inputs * wealthMake(planetOf(turn.season.galaxy, row.planet)) * 1000) / 1000, inputs: Math.round(row.inputs * 1000) / 1000, work: Math.round(row.work * useAt(turn.season.galaxy, row.planet, row.good) * 1000) / 1000, wants: Math.exp(eventAt(turn.season.news, row.planet, row.good, 'need', turn.now.getTime())) };
  }
  return { prices, flows, funds };
}

/** Ships under way: who and where to, but not what they carry. */
export async function trafficOf(db: Db, turn: Turn, exceptPlayer?: string): Promise<Traffic[]> {
  const { rows } = await db.query<{ from_planet: string; planet: string; depart_at: Date; arrive_at: Date; name: string; look: number; craft: Craft | null }>(
    `SELECT from_planet, planet, depart_at, arrive_at, name, look, craft FROM ships JOIN players ON players.id = player_id
     WHERE season_id = $1 AND flying AND arrive_at > $2 AND player_id IS DISTINCT FROM $3`, [turn.season.id, turn.now, exceptPlayer ?? null]);
  return rows.map((row) => ({ from: row.from_planet, to: row.planet, departAt: row.depart_at.getTime(), arriveAt: row.arrive_at.getTime(), name: row.name, look: row.look, craft: row.craft }));
}
export function inboundOf(planets: { id: PlanetId }[], traffic: Traffic[]): Record<PlanetId, number> {
  const inbound = Object.fromEntries(planets.map((planet) => [planet.id, 0]));
  for (const flight of traffic) inbound[flight.to]++;
  return inbound;
}

/**
 * What the owner may know is aboard. Robberies are settled when two ships meet, but come out on landing:
 * until then the hold looks as it did at take-off, and the notes are kept back.
 */
function knownOf(ship: Ship): { items: Item[] | null; notes: Note[] } {
  if (!ship.flying) return ship;
  const items = (ship.items ?? []).map((item) => ({ ...item }));
  for (const note of ship.notes) {
    if (note.kind !== 'plundered' && note.kind !== 'raided') continue;
    for (const { good, qty } of note.goods) items.find((item) => item.good === good)!.qty += note.kind === 'plundered' ? qty : -qty;
  }
  const known = items.filter(({ qty }) => qty > 0);
  return { items: known.length ? known : null, notes: [] };
}

/** How long ago the prices a ship hears from `planet` were read: the time it would take to fly there. */
export function newsDelay({ season: { galaxy }, now }: Turn, ship: Ship, planet: PlanetId): number {
  // Even the shortest flight takes a while, so a planet's own distance has to be said to be none.
  const away = (from: PlanetId) => (from === planet ? 0 : flightHours(planetOf(galaxy, from), planetOf(galaxy, planet), ship.craft) * HOUR_MS);
  if (!ship.flying) return away(ship.planet);
  // On the way, from whichever end is nearer by now, so that what is heard never gets older than it was at take-off.
  return Math.min(now.getTime() - ship.depart_at!.getTime() + away(ship.from_planet!), Math.max(0, ship.arrive_at!.getTime() - now.getTime()) + away(ship.planet));
}
/** Every planet's prices as this ship hears them, but the one it is docked at. */
async function heardBy(pool: Pool, turn: Turn, ship: Ship): Promise<State['heard']> {
  const far = turn.season.galaxy.planets.map(({ id }) => id).filter((id) => ship.flying || id !== ship.planet);
  const { rows } = await pool.query<{ planet: PlanetId; at: Date; prices: Record<GoodId, number> }>(
    `SELECT planet, at, prices -> planet AS prices FROM unnest($2::text[], $3::timestamptz[]) AS far (planet, by),
     LATERAL (SELECT at, prices FROM price_history WHERE season_id = $1 AND at <= by ORDER BY at DESC LIMIT 1) reading WHERE prices ? planet`,
    [turn.season.id, far, far.map((id) => new Date(turn.now.getTime() - newsDelay(turn, ship, id)))]);
  return Object.fromEntries(rows.map(({ planet, at, prices }) => [planet, { at: at.getTime(), prices }]));
}

export async function stateFor(pool: Pool, turn: Turn, player: Player): Promise<State> {
  const { entry, ships } = await transaction(pool, async (client) => {
    await enterSeason(client, player, turn);
    return open(client, turn, player);
  });
  // `player` was read before the move, which may have changed the name or ended the guide.
  const { rows } = await pool.query<Player & { signedIn: boolean }>('SELECT id, kind, name, look, tutorial, account_id IS NOT NULL AS "signedIn" FROM players WHERE id = $1', [player.id]);
  const [{ prices, flows, funds }, traffic, pirates, rushes, seized, lastSeason, medal] = await Promise.all([marketsOf(pool, turn), trafficOf(pool, turn, player.id), piratesOf(pool, turn, player.id), rushesAt(pool, turn), seizedIn(pool, turn), lastSeasonOf(pool, turn.season, player), medalOf(pool, turn.season, player)]);
  const { galaxy, depth, id, ends_at } = turn.season;
  // Left out here rather than hidden by the page, or anyone could read other planets' current prices off the answer.
  const [ship] = ships;
  const onlyHere = <T>(all: Record<PlanetId, T>): Record<PlanetId, T> => (ship.flying ? {} : { [ship.planet]: all[ship.planet] });
  const trip = rows[0].tutorial === 'new' && !ship.flying && !ship.items ? firstTrip({ season: { ...galaxy, depth }, prices, funds }, ship, entry.cash, (planet, good) => wantNow(turn, planet, good)) : null;
  const heard = await heardBy(pool, turn, ship);
  return {
    now: turn.now.getTime(),
    season: { id, endsAt: ends_at.getTime(), planets: galaxy.planets, goods: galaxy.goods, coef: onlyHere(galaxy.coef), markets: galaxy.markets, homes: galaxy.homes, depth },
    me: { name: rows[0].name, look: rows[0].look, medal, ...entry, tutorial: rows[0].tutorial, canBorrow: canBorrow(entry, ships), signedIn: rows[0].signedIn },
    ships: ships.map((ship) => ({
      id: ship.id, craft: ship.craft, hold: ship.hold, planet: ship.planet,
      flight: ship.flying ? { from: ship.from_planet!, to: ship.planet, departAt: ship.depart_at!.getTime(), arriveAt: ship.arrive_at!.getTime(), odds: ship.spared === null ? null : 1 - ship.spared } : null,
      cargo: knownOf(ship).items && { items: knownOf(ship).items! },
      battery: { charge: ship.charge, at: ship.charge_at && ship.charge_at.getTime() },
      autoSell: ship.auto_sell,
      notes: knownOf(ship).notes, lastSale: ship.last_sale,
    })),
    news: announced(turn),
    prices: onlyHere(prices), heard, flows: onlyHere(flows), funds: onlyHere(funds),
    firstTrip: trip && { to: trip.to, good: trip.good, hours: trip.hours }, pirates, rushes, crates: cratesIn(seized).length, inbound: inboundOf(galaxy.planets, traffic), traffic, lastSeason,
  };
}

/** Up to now for the planet the player is docked at, for any other only up to what the ship has heard, like its prices. */
export async function historyFor(pool: Pool, turn: Turn, player: Player, planet: unknown): Promise<History> {
  const { goods, planets } = turn.season.galaxy;
  if (!planets.some((each) => each.id === planet)) throw new Refused('bad_planet');
  const [ship] = await shipsOf(pool, player.id, turn.season);
  const docked = !!ship && !ship.flying && ship.planet === planet;
  const until = docked ? turn.now : new Date(ship ? turn.now.getTime() - newsDelay(turn, ship, planet as PlanetId) : 0);
  const { rows } = await pool.query<{ at: Date; prices: Record<GoodId, number> }>(
    'SELECT at, prices -> $2 AS prices FROM price_history WHERE season_id = $1 AND at > $3 AND at <= $4 AND prices ? $2 ORDER BY at', [turn.season.id, planet, new Date(turn.now.getTime() - 24 * HOUR_MS), until]);
  const series = (value: (good: GoodId, price: number, at: number) => number) => Object.fromEntries(goods.map((good) => [good, rows.map((row) => value(good, row.prices[good], row.at.getTime()))])) as Record<GoodId, number[]>;
  // The stock is worked out from the price, knowing the events of the time, as if the market had always been the size it is now.
  const depth = depthIn(turn.season, planet as PlanetId);
  return { times: rows.map((row) => row.at.getTime()), prices: series((_, price) => price), stocks: series((good, price, at) => Math.round(stockOf(good, price, depth * wantOf(turn.season.news, planet as PlanetId, good, at)))) };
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
/** A new season's station goes by the ship that won the last one. */
export async function nameStation(client: PoolClient, season: Season): Promise<Season> {
  const { rows } = await client.query<{ name: string }>(`SELECT name FROM ${HONOURS} JOIN players ON players.id = player_id WHERE medal = 1 ORDER BY kind DESC, name`, [season.id]);
  if (!rows[0]) return season;
  const { rows: [named] } = await client.query<Season>('UPDATE seasons SET station_name = $2, station_by = $3 WHERE id = $1 RETURNING *', [season.id, rows[0].name + STATION_SUFFIX, rows[0].name]);
  return withStation(named);
}
/** Who earned most, this season or in the one before. Bots rank too. Whoever hasn't sold anything yet doesn't. */
export async function boardFor(pool: Pool, season: Season, player: Player, which: 'now' | 'last'): Promise<Board> {
  const id = which === 'last' ? await seasonBefore(pool, season) : season.id;
  const { rows } = await pool.query<Board['rows'][number]>(
    `SELECT rank, name, look, craft, value, medal, me FROM (
       SELECT rank() OVER (ORDER BY profit DESC)::integer AS rank, name, look, craft, profit AS value, medal, player_id = $2 AS me
       FROM entries JOIN players ON players.id = player_id LEFT JOIN ships USING (player_id, season_id) LEFT JOIN ${HONOURS} USING (player_id) WHERE season_id = $1 AND tutorial = 'done' AND trips > 0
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
  const { rows } = await pool.query<{ rank: number; ranked: number; name: string; look: number; craft: Craft | null; profit: number; trips: number; me: boolean }>(
    `SELECT * FROM (
       SELECT rank() OVER (ORDER BY profit DESC)::integer AS rank, count(*) OVER ()::integer AS ranked, name, look, craft, profit, trips, player_id = $2 AS me
       FROM entries JOIN players ON players.id = player_id LEFT JOIN ships USING (player_id, season_id) WHERE season_id = $1 AND tutorial = 'done' AND trips > 0
     ) ranked WHERE rank <= 3 OR me ORDER BY rank, name`, [id, player.id]);
  const mine = rows.find((row) => row.me);
  if (!mine) return null;
  return { season: id, rank: mine.rank, ranked: mine.ranked, profit: mine.profit, trips: mine.trips, top: rows.slice(0, 3).map(({ rank, name, look, craft, profit, me }) => ({ rank, name, look, craft, profit, me })) };
}
