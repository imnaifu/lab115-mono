// The game's rules and numbers, with no database and no clock: the server decides with them and
// the page shows estimates with the same formulas, so the two can't drift apart.
// After changing a number run `npm run numbers`: the lists in ../../design are written from here.

export type GoodId =
  | 'rime' | 'algae' | 'steel' | 'gem' | 'scrap'
  | 'water' | 'ration' | 'gel'
  | 'armour' | 'sword' | 'blaster' | 'droid'
  | 'spice' | 'relic';
export type Kind = 'raw' | 'need' | 'arms' | 'luxury';
export type Good = { name: string; kind: Kind; base: number; tax: number; size: number; /** How much of it goes round, against iron: plenty of the cheap, little of the dear. */ volume: number };

// Dearer goods take more room, so cheap ones stay worth carrying after a hold upgrade.
export const GOODS: Record<GoodId, Good> = {
  rime: { name: '冰矿', kind: 'raw', base: 25, tax: 0.01, size: 1, volume: 1.8 },
  algae: { name: '蓝藻', kind: 'raw', base: 30, tax: 0.01, size: 1, volume: 1.5 },
  scrap: { name: '废船零件', kind: 'raw', base: 40, tax: 0.01, size: 1, volume: 1.3 },
  steel: { name: '装甲钢', kind: 'raw', base: 50, tax: 0.01, size: 1, volume: 1.2 },
  gem: { name: '能量水晶', kind: 'raw', base: 100, tax: 0.01, size: 2, volume: 0.7 },
  water: { name: '净水', kind: 'need', base: 60, tax: 0.03, size: 1, volume: 1 },
  ration: { name: '口粮', kind: 'need', base: 70, tax: 0.03, size: 1, volume: 0.9 },
  gel: { name: '再生凝胶', kind: 'need', base: 150, tax: 0.03, size: 2, volume: 0.5 },
  armour: { name: '护甲', kind: 'arms', base: 210, tax: 0.06, size: 3, volume: 0.4 },
  blaster: { name: '爆能枪', kind: 'arms', base: 280, tax: 0.06, size: 3, volume: 0.32 },
  sword: { name: '能量剑', kind: 'arms', base: 420, tax: 0.06, size: 5, volume: 0.22 },
  droid: { name: '战斗机器人', kind: 'arms', base: 460, tax: 0.06, size: 5, volume: 0.2 },
  spice: { name: '走私香料', kind: 'luxury', base: 190, tax: 0.1, size: 2, volume: 0.4 },
  relic: { name: '古老遗物', kind: 'luxury', base: 800, tax: 0.1, size: 7, volume: 0.15 },
};
/** What every new week trades: always all of them, so that what is made of what is learnt once. */
export const GOOD_IDS: GoodId[] = ['rime', 'algae', 'scrap', 'steel', 'gem', 'water', 'ration', 'gel', 'armour', 'blaster', 'sword', 'droid', 'spice', 'relic'];

export const START_CASH = 500;
/**
 * Everyone starts with the same plain ship. The first upgrade makes it one of three kinds, and more
 * upgrades only make its hold bigger. `time` is the flight against a plain ship's, `robbed` how likely
 * a pirate ship it meets gets some of its cargo, on a lane of middling safety.
 */
export type Craft = 'freighter' | 'smuggler' | 'pirate';
/** The same for whoever carries cargo: what a smuggler gains is paying no tax, not slipping past pirates. */
const PREY = 0.2;
export const CRAFTS: Record<Craft, { time: number; holds: number[]; robbed: number }> = {
  freighter: { time: 1, holds: [20, 35, 55, 80], robbed: PREY },
  smuggler: { time: 0.85, holds: [20, 26, 36, 48], robbed: PREY }, // pays no tax and no fee
  pirate: { time: 0.7, holds: [20, 28, 38, 50], robbed: 0 }, // takes what others carry
};
export const CRAFT_IDS = Object.keys(CRAFTS) as Craft[];
/** Whom pirate ships go for: not each other, and not the starter ship, so that nobody loses cargo before the first upgrade. */
export const isPrey = (craft: Craft | null): craft is Craft => craft !== null && CRAFTS[craft].robbed > 0;
export const isCraft = (value: unknown): value is Craft => CRAFT_IDS.includes(value as Craft);
/** `craft` is null until the first upgrade; `hold` is the level, 0 to LEVELS. */
export type Hull = { craft: Craft | null; hold: number };
const craftOf = ({ craft }: { craft: Craft | null }) => CRAFTS[craft ?? 'freighter'];
export const slotsIn = (hull: Hull) => craftOf(hull).holds[hull.hold];
/** A pirate ship may fill only this much of its hold by buying: it is as good as a freighter at trading otherwise, being fast and never robbed. */
export const PIRATE_BUYS = 0.5;
/** How full a ship may get by buying, whatever is aboard already included. Only robbing fills the rest. */
export const buySlots = (hull: Hull) => Math.floor(slotsIn(hull) * (hull.craft === 'pirate' ? PIRATE_BUYS : 1));
export const LEAST_HOLD = CRAFTS.freighter.holds[0];
/** What each level costs, whatever the kind of ship: the same on every planet, all week. */
export const UPGRADE_COST = [1000, 3500, 12000];
export const LEVELS = UPGRADE_COST.length;
/** Going back to the ship everyone starts with gives back this much of what the old one cost. */
export const TRADE_IN = 0.5;
/** The next step for a ship: its level after it, and what it costs. Null at the top, and for another kind. */
export function upgradeTo({ craft, hold }: Hull, wanted: Craft): { hold: number; price: number } | null {
  return hold < LEVELS && (!craft || craft === wanted) ? { hold: hold + 1, price: UPGRADE_COST[hold] } : null;
}
/** What turning back into the ship everyone starts with pays; only from there can another kind be chosen. */
export const refundOf = (hold: number) => Math.round(UPGRADE_COST.slice(0, hold).reduce((sum, cost) => sum + cost, 0) * TRADE_IN);
/** The newcomer's guide suggests the shortest trip that should earn at least this much, on the real market. */
export const FIRST_TRIP_LEAST = 30;
/**
 * A loan for whoever has gone broke: no interest, and `share` of what each sale brings in goes to pay it
 * back. It can be taken again while in debt, so nobody is ever stuck. Neither side of it counts as profit.
 */
export const LOAN = { amount: 300, below: 150, share: 0.5 };
/** What a sale that brings in `income` pays back. */
export const repaymentOf = (debt: number, income: number) => Math.min(debt, Math.floor(income * LOAN.share));

/**
 * Every planet keeps a stock of every good, makes some each minute and uses some each minute. A full
 * stock is used faster and a thin one is eked out, so half of any surplus or gap is gone in 3 hours.
 */
export const STOCK_HALF_LIFE_H = 3;
/** How far outputs wander on an ordinary day, as a power of e, each planet's on its own. What really moves a market is an event (THEMES). */
export const YIELD_SIGMA = 0.15;
/** How fast an output comes back to its usual. */
export const YIELD_HALF_LIFE_H = 4;
/** Each planet's outputs change once in this long and hold still in between, so there is time to act on what they are. */
export const STEP_MS = 60 * 60_000;
/** How long after the full hour each planet's change comes: spread evenly, in the order the season drew them. */
export const turnOffset = (planets: { id: PlanetId }[], id: PlanetId) => Math.floor((planets.findIndex((planet) => planet.id === id) * (STEP_MS / 60_000)) / planets.length) * 60_000;
/** When a planet's outputs change next. */
export function nextTurn(planets: { id: PlanetId }[], id: PlanetId, now: number): number {
  const offset = turnOffset(planets, id);
  return (Math.floor((now - offset) / STEP_MS) + 1) * STEP_MS + offset;
}
/** How often the charts take a reading of every price. */
export const CHART_MS = 10 * 60_000;
/**
 * What it takes to make a good: one thing or two, and never something that is itself made. A planet
 * short of any of them makes less, one with plenty of all makes more.
 */
export const RECIPES: Partial<Record<GoodId, GoodId[]>> = {
  water: ['rime'], ration: ['algae'], gel: ['algae', 'rime'],
  armour: ['steel'], sword: ['gem', 'steel'], blaster: ['gem', 'scrap'], droid: ['scrap', 'steel'],
};
/** What goes into a box of a made good is worth this share of it, half and half when it takes two. */
export const INPUT_WORTH = 0.25;
/** The most that a factory's use of its inputs counts, against its usual: one lucky hour shouldn't strip a planet. */
export const MOST_WORK = 3;
export const INPUT_EFFECT = { power: 0.5, least: 0.5, most: 1.5 };
/** At most this share of a planet's stock can leave in one purchase. */
export const MOST_OF_STOCK = 0.5;
/**
 * Where goods come from. `spread` is how much dearer, as a power of e, a good is `full` hours or more
 * from where it's made; `taste` is what a planet's own
 * nature adds on top, and `noise` keeps weeks from being all alike.
 */
export const REGIONS = { spread: 1.43, full: 3, taste: 0.066, noise: 0.044, /** On top for a planet whose factories eat the good. */ factory: 0.264 };
const HOUR_MS = 3_600_000;

export type Random = () => number;
export function seeded(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (random: Random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

// ---- Prices ----

// `depth` is always one planet's: the galaxy's times the planet's size (depthAt). A planet's standard
// stock of a good is that times the good's volume. A `level` is a stock measured in standard stocks.
// Price = base / level ** PRICE_POWER: half the stock, half as much again. `coef` is how short of a good a
// planet usually is, need over make: its usual level is 1 / coef.
/** How hard a price follows the stock. At 1 half the stock would double it, and prices would swing, and pay, too much. */
export const PRICE_POWER = Math.log2(1.5);
/** How much of a price gap comes from the output. At 1.45 a home of a good makes about eight times what the places short of it do. */
export const MAKE_POWER = 1.45;
export const usualMake = (coef: number) => coef ** -MAKE_POWER;
export const usualNeed = (coef: number) => coef ** (1 - MAKE_POWER);
export const depthAt = (depth: number, galaxy: { planets: Planet[] }, planet: PlanetId) => depth * sizeNow(planetOf(galaxy, planet));
export const standardStock = (good: GoodId, depth: number) => depth * GOODS[good].volume;
/** Boxes a minute that a make or need of 1 stands for. */
export const perMinute = (good: GoodId, depth: number) => (standardStock(good, depth) * Math.LN2) / (STOCK_HALF_LIFE_H * 60);
export const priceOf = (good: GoodId, level: number) => GOODS[good].base * level ** -PRICE_POWER;
export const levelOf = (good: GoodId, price: number) => (GOODS[good].base / price) ** (1 / PRICE_POWER);
export const stockOf = (good: GoodId, price: number, depth: number) => levelOf(good, price) * standardStock(good, depth);
/** How much more or less of a good is made, given the stock of what it's made from. */
export const inputEffect = (inputLevel: number, inputCoef: number) =>
  Math.min(INPUT_EFFECT.most, Math.max(INPUT_EFFECT.least, inputLevel * inputCoef)) ** INPUT_EFFECT.power;
/** The same for a good that may take two: the scarcer one decides. An input nobody trades this week is taken as given. */
export function inputsFor(good: GoodId, goods: GoodId[], level: (input: GoodId) => number, coef: Record<GoodId, number>): number {
  const effects = (RECIPES[good] ?? []).filter((input) => goods.includes(input)).map((input) => inputEffect(level(input), coef[input]));
  return effects.length ? Math.min(...effects) : 1;
}
/** What is made of a good. */
export const usedFor = (input: GoodId, goods: GoodId[]) => goods.filter((good) => RECIPES[good]?.includes(input));
/** The part of a planet's usual use of `input` that goes into making `good`; the residents use the rest. */
export const workShare = (input: GoodId, good: GoodId) => (INPUT_WORTH * GOODS[good].base * GOODS[good].volume) / (RECIPES[good]!.length * GOODS[input].base * GOODS[input].volume);
/**
 * How much of a good a planet uses, against its usual: more while the factories that take it are busy.
 * Where nothing is made of it, or at the usual pace, it is 1, so what is made of what never moves the usual prices. `make` is a good's output against its usual.
 */
export const workOf = (input: GoodId, goods: GoodId[], make: (good: GoodId) => number) =>
  1 + usedFor(input, goods).filter((good) => make(good) > 0).reduce((sum, good) => sum + workShare(input, good) * (Math.min(MOST_WORK, make(good)) - 1), 0);

/**
 * Every planet makes `each` goods, and nobody else makes any. What a planet doesn't make lasts it a good
 * while: a stock halves in about `lastsH` hours, which is about what the ships can bring. No shelf runs dry altogether: `least` of the standard stock always stays.
 */
export const HOMES = { each: 3, lastsH: 30, least: 0.2 };
/** Where prices stop, against the base price. */
export const DEAREST = HOMES.least ** -PRICE_POWER;
export type Homes = Record<GoodId, PlanetId[]>;
export const isHome = ({ homes }: { homes: Homes }, planet: PlanetId, good: GoodId) => homes[good].includes(planet);
/** How fast a planet goes through a good, against the planets that make it, where it comes and goes quickly. */
export const useAt = (season: { homes: Homes }, planet: PlanetId, good: GoodId) => (isHome(season, planet, good) ? 1 : STOCK_HALF_LIFE_H / HOMES.lastsH);
/** Hands out the homes: at least one to every good, by what suits each planet, and beside its own inputs only if there is no other way. Null when it doesn't work out. */
function shareHomes(planets: Planet[], goods: GoodId[], random: Random): Homes | null {
  const homes = Object.fromEntries(goods.map((good) => [good, [] as PlanetId[]])) as Homes;
  const madeAt = (id: PlanetId) => goods.filter((good) => homes[good].includes(id));
  const related = (good: GoodId) => [...(RECIPES[good] ?? []), ...usedFor(good, goods)];
  const fit = (id: PlanetId, good: GoodId) => tasteFor(id, good) + 0.6 * random() - (related(good).some((other) => homes[other].includes(id)) ? 0.7 : 0);
  for (const good of shuffled(goods, random)) {
    const free = planets.filter(({ id }) => madeAt(id).length < HOMES.each).map(({ id }) => ({ id, fit: fit(id, good) }));
    if (!free.length) return null;
    homes[good].push(free.reduce((best, each) => (each.fit > best.fit ? each : best)).id);
  }
  // The places left over give some goods a second home.
  for (const { id } of planets) while (madeAt(id).length < HOMES.each) {
    const open = goods.filter((good) => homes[good].length === 1 && !homes[good].includes(id)).map((good) => ({ good, fit: fit(id, good) }));
    if (!open.length) return null;
    homes[open.reduce((best, each) => (each.fit > best.fit ? each : best)).good].push(id);
  }
  return homes;
}

/** The stock later on, if nobody trades. `make` is the output against the planet's usual; `work` is the same for its use (workOf). */
export function levelAfter(level: number, coef: number, make: number, from: number, to: number, work = 1): number {
  const need = usualNeed(coef) * work;
  const settled = (usualMake(coef) * make) / need;
  return Math.max(HOMES.least, settled + (level - settled) * 0.5 ** ((Math.max(0, to - from) / HOUR_MS / STOCK_HALF_LIFE_H) * need));
}

/** The boxes between a stock of `low` and one of `high`, each at the price it has at that stock. */
function worthBetween(good: GoodId, low: number, high: number, depth: number): number {
  const power = 1 - PRICE_POWER;
  return (GOODS[good].base * standardStock(good, depth) ** PRICE_POWER * (high ** power - low ** power)) / power;
}
// A purchase empties the stock as it goes, so one big order costs the same as many small ones. `want` is wantOf, here and below.
export function costOf(good: GoodId, price: number, qty: number, depth: number, want = 1): number {
  const stock = stockOf(good, price, depth * want);
  return qty < stock ? Math.ceil(worthBetween(good, stock - qty, stock, depth * want)) : Infinity;
}
/**
 * Taken from every sale on top of the good's own tax. A trip pays it once however far it goes, so
 * many short hops with thin margins lose the most to it.
 */
export const TRADE_TAX = 0.02;
export const taxOf = (good: GoodId, planet?: PlanetId) => GOODS[good].tax + TRADE_TAX + feeAt(planet);
/**
 * Planets pay for goods out of a purse of their own. `funds` is that purse against its usual size.
 * Purchases, tax, flight costs and shipyard fees fill it, sales empty it, and what the residents earn and
 * spend brings it back towards the usual. Below `ample` a planet pays less and less, down to
 * `least` of the market price, so it never turns a seller away; it can run up a debt.
 */
export const FUNDS = { perDepth: 40, halfLifeH: 12, ample: 0.5, least: 0.3 };
export const purseOf = (depth: number) => FUNDS.perDepth * depth;
export const fundsAfter = (funds: number, from: number, to: number) => 1 + (funds - 1) * 0.5 ** (Math.max(0, to - from) / HOUR_MS / FUNDS.halfLifeH);
export const paysAt = (funds: number) => Math.min(1, FUNDS.least + ((1 - FUNDS.least) * Math.max(0, funds)) / FUNDS.ample);
/** What a planet pays for goods worth `worth` when its purse shrinks as it pays; the tax stays in the purse. */
function paidFor(worth: number, funds: number, tax: number, depth: number): number {
  const purse = purseOf(depth);
  const drain = (1 - tax) / purse;
  let paid = 0;
  if (funds > FUNDS.ample) {
    const full = Math.min(worth, (funds - FUNDS.ample) / drain);
    paid += full;
    worth -= full;
    funds -= full * drain;
  }
  if (worth > 0 && funds > 0) {
    // Here d(funds) = -drain * paysAt(funds) * d(worth), which decays towards -least / slope.
    const slope = (1 - FUNDS.least) / FUNDS.ample;
    const bottom = FUNDS.least / slope;
    const untilEmpty = Math.log((funds + bottom) / bottom) / (slope * drain);
    const part = Math.min(worth, untilEmpty);
    const after = (funds + bottom) * Math.exp(-slope * drain * part) - bottom;
    paid += (funds - after) / drain;
    worth -= part;
  }
  return paid + worth * FUNDS.least;
}
export type Sale = { revenue: number; tax: number; /** The planet's purse afterwards. */ funds: number };
export function saleOf(good: GoodId, price: number, qty: number, depth: number, funds: number, taxRate = taxOf(good), want = 1): Sale {
  const stock = stockOf(good, price, depth * want);
  const paid = paidFor(worthBetween(good, stock, stock + qty, depth * want), funds, taxRate, depth);
  const tax = Math.round(paid * taxRate);
  const revenue = Math.floor(paid) - tax;
  return { revenue, tax, funds: funds - revenue / purseOf(depth) };
}
/**
 * A planet's rush order: it wants `left` more boxes of a good and pays `price` for each, first come,
 * first served. The money was set aside when it was posted, so a low purse doesn't matter. The boxes are
 * used at once and never reach the stock, so they don't push the market price down.
 */
export type Rush = { id: number; planet: PlanetId; good: GoodId; price: number; left: number; endAt: number };
/** One at a time, around the clock: the next comes `every` hours after the last, which was open for `lasts`, or `again` hours after that was filled if this is sooner. `premium` is on top of the planet's price when posted. It asks for `slots` of cargo, so that the ship everyone starts with can carry any of them, but never for more than `purse` of what the planet usually has. */
export const RUSH = { every: 4, lasts: 4, again: 1, premium: 0.4, slots: [10, 20], purse: 0.1 };
/** Boxes to ask for at `price` each; 0 when the planet can't afford even one. `roll` is from 0 to 1. */
export function rushBoxes(good: GoodId, price: number, depth: number, roll: number): number {
  const [least, most] = RUSH.slots;
  const boxes = Math.max(1, Math.floor(Math.round(least + (most - least) * roll) / GOODS[good].size));
  return Math.min(boxes, Math.floor((RUSH.purse * purseOf(depth)) / price));
}
/** The one there is least stock of, against the standard: the highest price against the base price. */
export const scarcest = <T extends { good: GoodId; here: number }>(items: T[]): T => items.reduce((best, each) => (each.here / GOODS[each.good].base > best.here / GOODS[best.good].base ? each : best));
/** Boxes that go to the rush order, at its price; the rest goes to the market. */
export function saleWithRush(good: GoodId, price: number, qty: number, depth: number, funds: number, rush?: Rush, fee: number | null = 0, want = 1): Sale & { rushed: number; rest: Sale } {
  const rate = fee === null ? 0 : taxOf(good) + fee;
  const rushed = rush && rush.price > price ? Math.min(qty, rush.left) : 0;
  const tax = rushed ? Math.round(rushed * rush!.price * rate) : 0;
  const rest = qty > rushed ? saleOf(good, price, qty - rushed, depth, funds + tax / purseOf(depth), rate, want) : { revenue: 0, tax: 0, funds: funds + tax / purseOf(depth) };
  return { rushed, rest, revenue: (rushed ? rushed * rush!.price - tax : 0) + rest.revenue, tax: tax + rest.tax, funds: rest.funds };
}
/** Several goods sold at one planet, one after the other, out of the same purse. `rushes` and `fee` are that planet's; see feeFor. */
export function sellAll(items: { good: GoodId; qty: number }[], price: (good: GoodId) => number, depth: number, funds: number, rushes: Rush[] = [], fee: number | null = 0, want: (good: GoodId) => number = () => 1): Sale {
  const total: Sale = { revenue: 0, tax: 0, funds };
  for (const { good, qty } of items) {
    const sale = saleWithRush(good, price(good), qty, depth, total.funds, rushes.find((rush) => rush.good === good), fee, want(good));
    total.revenue += sale.revenue;
    total.tax += sale.tax;
    total.funds = sale.funds;
  }
  return total;
}
export function maxQty(good: GoodId, price: number, cash: number, hold: number, depth: number, want = 1): number {
  const stock = stockOf(good, price, depth * want);
  // What `cash` leaves in stock: worthBetween turned round.
  const power = 1 - PRICE_POWER;
  const left = Math.max(0, stock ** power - (cash * power) / (GOODS[good].base * standardStock(good, depth * want) ** PRICE_POWER)) ** (1 / power);
  let qty = Math.floor(Math.min(hold / GOODS[good].size, stock * MOST_OF_STOCK, stock - left));
  while (qty > 0 && costOf(good, price, qty, depth, want) > cash) qty--;
  return Math.max(0, qty);
}
export const DEPTH = { least: 1000, perTrader: 20 };
export const marketDepth = (activeTraders: number) => Math.max(DEPTH.least, DEPTH.perTrader * activeTraders);

// ---- Flights ----

/** What is left of `qty` after `hours` on the way. */
/** Credits for a flight: by how far it is and nothing else, so no upgrade changes it. A base that short hops feel most, and a little for every hour. */
export const FLIGHT = { base: 20, perHour: 2 };
/** `way`: hours before any engine upgrade (travelHours). */
export const flightCost = (way: number) => Math.round(FLIGHT.base + FLIGHT.perHour * way);
/** The flight cost becomes part of what the cargo cost, by room taken, so that profit counts it. */
export function withFlight(items: Item[], bill: number): Item[] {
  const slots = slotsOf(items);
  let left = bill;
  return items.map((item, i) => {
    const share = i === items.length - 1 ? left : Math.round((bill * item.qty * GOODS[item.good].size) / slots);
    left -= share;
    return { ...item, cost: item.cost + share, flown: (item.flown ?? 0) + share };
  });
}

export type Item = { good: GoodId; qty: number; /** Paid for all of it, whatever has been lost since, its flights included. */ cost: number; /** How much of the cost went on flights. */ flown?: number; /** The part of it that came out of crates at this stop, and what was paid for that; see CRATE. */ fresh?: { qty: number; cost: number } };
export const slotsOf = (items: { good: GoodId; qty: number }[]) => items.reduce((sum, { good, qty }) => sum + qty * GOODS[good].size, 0);

/** What a pirate ship takes from a ship it robs. Nobody is robbed twice on one trip. */
export const ROBBED = 0.3;
/** How lawless the space around each planet is. The two ends of a lane added up are its danger, from `calm` to `wild`. */
export const LAWLESS: Record<PlanetId, number> = {
  moon: 0.01, ring: 0.01, station: 0.01, // garrison, capital, and a station that guards its trade
  dusk: 0.02, frost: 0.02, bay: 0.03, vine: 0.03, forge: 0.03,
  rose: 0.04, dune: 0.05, rust: 0.06, // gamblers, smugglers, and wrecks to hide in
};
const LANES = { calm: 0.02, wild: 0.11 };
/** The same as people see it: out of 100, higher is safer. */
export const safetyOf = (planet: PlanetId) => Math.round(105 - 1000 * LAWLESS[planet]);
/** From the calmest lane to the wildest. */
export const ROBBERY_ODDS = { least: PREY * 0.5, most: PREY * 1.5 };
/** The chance that a pirate ship on the same lane gets the better of this one: half as likely as usual on the calmest lane, half as likely again on the wildest. */
export const robberyChance = (from: PlanetId, to: PlanetId, victim: Craft | null) =>
  (isPrey(victim) ? CRAFTS[victim].robbed : 0) * (0.5 + Math.min(1, Math.max(0, (LAWLESS[from] + LAWLESS[to] - LANES.calm) / (LANES.wild - LANES.calm))));
/**
 * A smuggler may be searched on landing, and loses `share` of the cargo when caught. The safer the
 * planet the stricter its customs, the other way round from pirates.
 */
export const CUSTOMS = { least: 0.05, most: 0.2, share: 0.3 };
export const searchChance = (planet: PlanetId, craft: Craft | null) =>
  craft === 'smuggler' ? CUSTOMS.most - ((CUSTOMS.most - CUSTOMS.least) * (LAWLESS[planet] - LANES.calm / 2)) / (0.06 - LANES.calm / 2) : 0;
/**
 * What customs takes is packed into crates and sold at the station: as many boxes of one good as fit `slots`, and
 * nobody knows which good before paying. Only what was really taken, so there may be none. `slots` is what a
 * search takes from the full hold of the smallest smuggler, so that each of those fills a crate.
 */
export const CRATE = { price: 350, slots: 8 };
export const crateBoxes = (good: GoodId) => Math.floor(CRATE.slots / GOODS[good].size);
/** Every full crate in what customs holds, by the good inside. */
export const cratesIn = (seized: { good: GoodId; boxes: number }[]): GoodId[] => seized.flatMap(({ good, boxes }) => Array.from({ length: Math.floor(boxes / crateBoxes(good)) }, () => good));
/**
 * The cargo that can be sold at this stop. What came out of a crate has to be flown somewhere else first, like
 * anything bought: the station takes every good, so it would buy its own crates back.
 */
export const sellable = (items: Item[]): Item[] => items.flatMap((item) => {
  const { fresh, ...rest } = item;
  if (!fresh) return [item];
  return item.qty > fresh.qty ? [{ ...rest, qty: item.qty - fresh.qty, cost: item.cost - fresh.cost }] : [];
});
/** Boxes lost of each item when `share` of the load goes: spread evenly, but never the last box of a kind. */
export function lossOf(items: { qty: number }[], share: number): number[] {
  const losses = items.map(({ qty }) => Math.min(qty - 1, Math.floor(qty * share)));
  let left = Math.ceil(items.reduce((sum, { qty }) => sum + qty, 0) * share - 1e-9) - losses.reduce((sum, loss) => sum + loss, 0);
  for (const i of items.map((_, index) => index).sort((a, b) => items[b].qty - items[a].qty)) {
    if (left > 0 && losses[i] < items[i].qty - 1) {
      losses[i]++;
      left--;
    }
  }
  return losses;
}

// ---- Galaxy news ----

/**
 * What there is to read about one planet: an event, which moves the stock of `goods` at once, or their output
 * or use for as long as it lasts. e^shift is that against the usual. Times are epoch milliseconds.
 */
export type EventKind = 'war' | 'truce' | 'festival' | 'plague' | 'storm' | 'strike' | 'lode' | 'harvest';
export type News = { kind: EventKind; planet: string; goods: GoodId[]; shift: number; announceAt: number; startAt: number; endAt: number };

/**
 * The same few events every season: a sudden jump, up or down, in the stock, the output or the use of
 * a few goods. `times` is what becomes of it. A made good's stock comes back by itself in hours, so what makes goods
 * cheap happens at `home`, where they are made; what makes them dear mostly happens where only ships bring them.
 */
export const THEMES: Record<EventKind, { what: 'stock' | 'make' | 'need'; times: number; home: boolean; /** Known ahead. */ known?: boolean; /** Only so many of the goods there, drawn at random. */ pick?: number; hits: (good: GoodId) => boolean }> = {
  // A big delivery, like a truce, comes where the goods are needed, so that bringing them there can lose money.
  lode: { what: 'stock', times: 5, home: false, pick: 2, hits: () => true },
  storm: { what: 'stock', times: 0.5, home: false, pick: 2, hits: () => true }, // a warehouse fire
  harvest: { what: 'make', times: 3, home: true, pick: 1, hits: () => true },
  strike: { what: 'make', times: 0.1, home: true, hits: (good) => !!RECIPES[good] },
  war: { what: 'need', times: 10, home: false, known: true, hits: (good) => GOODS[good].kind === 'arms' },
  festival: { what: 'need', times: 10, home: false, known: true, hits: (good) => GOODS[good].kind === 'luxury' || good === 'ration' },
  plague: { what: 'need', times: 10, home: false, hits: (good) => good === 'water' || good === 'gel' },
  truce: { what: 'need', times: 0.1, home: false, hits: (good) => GOODS[good].kind === 'arms' },
};
/** At most `atOnce` events at any time. Hours: how long each lasts, how far ahead some are known, how long until the next. */
export const EVENTS = { atOnce: 4, lasts: 4, ahead: 1, pause: [2, 5] as [number, number], opening: [1, 6] as [number, number] };
/** Whether an event makes its goods dearer. */
export const raises = ({ kind, shift }: News) => (THEMES[kind].what === 'need') === shift > 0;
/** What the events that start in (from, to] make of a stock, as a power of e. */
export const jumpIn = (news: News[], planet: PlanetId, good: GoodId, from: number, to: number): number =>
  news.reduce((sum, item) => (THEMES[item.kind].what === 'stock' && item.planet === planet && item.goods.includes(good) && item.startAt > from && item.startAt <= to ? sum + item.shift : sum), 0);
/** What events do to a planet's output or use of a good, as a power of e. */
export const eventAt = (news: News[], planet: PlanetId, good: GoodId, side: 'make' | 'need', at: number): number =>
  news.reduce((sum, item) => (THEMES[item.kind].what === side && item.planet === planet && item.goods.includes(good) && item.startAt <= at && at < item.endAt ? sum + item.shift : sum), 0);

/** How hard an event pulls on prices at once, before any stock has moved, as a power of what it does to use or output: harder down than up, or prices would run away. */
export const PULL = { up: 0.3, down: 0.68 };
/**
 * What a planet wants of a good right now, against the usual 1. A price goes by the stock against this, so
 * by how long the stock would last: unwanted, the same boxes are suddenly plenty.
 */
export const wantOf = (news: News[], planet: PlanetId, good: GoodId, at: number): number => {
  const pull = eventAt(news, planet, good, 'need', at) - eventAt(news, planet, good, 'make', at);
  return Math.exp(pull * (pull > 0 ? PULL.up : PULL.down));
};

type NewsGalaxy = { planets: Planet[]; markets: Markets; homes: Homes };
const between = (random: Random, [low, high]: [number, number]) => low + random() * (high - low);
/** The season's events, written in advance: never two on one planet, nor two of a kind, at a time, and never the same twice running on one planet, where the second would pile onto the first. Bigger planets, which can pay for more, see more of them. */
export function createEvents(galaxy: NewsGalaxy, start: number, end: number, random: Random): News[] {
  const events: News[] = [];
  const planets = galaxy.planets.filter(({ id }) => !isStation(id));
  // Each of these is one string of events, one after another. The season opens quietly, with the first of them announced.
  const free = Array.from({ length: EVENTS.atOnce }, () => start + between(random, EVENTS.opening) * HOUR_MS);
  for (;;) {
    const string = free.indexOf(Math.min(...free));
    const at = free[string];
    if (at >= end) return events;
    const open = events.filter((item) => item.endAt > at);
    const options: { planet: Planet; kind: EventKind; goods: GoodId[] }[] = planets.filter(({ id }) => !open.some((item) => item.planet === id)).flatMap((planet) => (Object.keys(THEMES) as EventKind[])
      .filter((kind) => !open.some((item) => item.kind === kind) && events.filter((item) => item.planet === planet.id).at(-1)?.kind !== kind)
      .map((kind) => ({ planet, kind, goods: goodsAt(galaxy, planet.id).filter((good) => THEMES[kind].hits(good) && THEMES[kind].home === isHome(galaxy, planet.id, good)) })))
      .filter(({ goods }) => goods.length);
    if (!options.length) {
      free[string] = at + HOUR_MS;
      continue;
    }
    let roll = random() * options.reduce((sum, { planet }) => sum + planet.size, 0);
    const { planet, kind, goods: fitting } = options.find((option) => (roll -= option.planet.size) < 0) ?? options[options.length - 1];
    // It starts and ends when the planet's outputs change anyway.
    const startAt = nextTurn(galaxy.planets, planet.id, at);
    if (startAt >= end) return events;
    const endAt = startAt + EVENTS.lasts * HOUR_MS;
    const { times, known, pick = Infinity } = THEMES[kind];
    const goods = [...fitting];
    while (goods.length > pick) goods.splice(Math.floor(random() * goods.length), 1);
    events.push({ kind, planet: planet.id, goods, shift: Math.log(times), announceAt: known ? Math.max(start, startAt - EVENTS.ahead * HOUR_MS) : startAt, startAt, endAt: Math.min(end, endAt) });
    free[string] = endAt + between(random, EVENTS.pause) * HOUR_MS;
  }
}
// ---- The week's galaxy ----

export type PlanetId = string;
export type Planet = { id: PlanetId; name: string; x: number; y: number; /** How big its market is against an ordinary one: stocks, output, needs and purse alike. */ size: number; /** How it is doing, 1 as it began; not set at the station. */ wealth?: number; /** The ship whose captain named it: the station only. */ namedBy?: string };
/**
 * How well a planet does: one that is brought more than the average planet, for its size, over the last
 * `window` hours grows, and one passed by shrinks. Its whole market and purse go with it, and its
 * output a little more than its needs, so that a poor planet is dearer and draws people back. Always
 * against the average, so it means the same with twenty ships about as with two hundred. `prior` is what
 * every planet counts as having been brought anyway, as a share of the average.
 */
export const WEALTH = { least: 0.6, most: 1.5, window: 24, halfLifeH: 12, prior: 0.25, bend: 0.5, output: 0.3, rich: 1.15, poor: 0.85 };
export const sizeNow = ({ size, wealth = 1 }: Planet) => size * wealth;
/** What wealth does to a planet's output, on top of its size. */
export const wealthMake = ({ wealth = 1 }: Planet) => wealth ** WEALTH.output;
/** `brought` and `average` are worth at base prices, for a planet of size 1. */
export function wealthAfter(wealth: number, brought: number, average: number, hours: number): number {
  const ratio = average > 0 ? (brought / average + WEALTH.prior) / (1 + WEALTH.prior) : 1;
  const heading = Math.min(WEALTH.most, Math.max(WEALTH.least, ratio ** WEALTH.bend));
  return heading + (wealth - heading) * 0.5 ** (hours / WEALTH.halfLifeH);
}
export const wealthName = (wealth: number) => (wealth >= WEALTH.rich ? 'rich' : wealth <= WEALTH.poor ? 'poor' : 'steady');
export type Spot = { x: number; y: number };
export type Galaxy = { planets: Planet[]; /** This week's goods; the rest don't trade. */ goods: GoodId[]; /** One end of the shortest route; never small. */ start: PlanetId; /** How short of a good each planet usually is; see the markets above. */ coef: Record<PlanetId, Record<GoodId, number>>; markets: Markets; /** The only planets that make each good. */ homes: Homes };
/** The goods each planet trades, both ways, cheapest for it first. It keeps the rest to itself. */
export type Markets = Record<PlanetId, GoodId[]>;
/** Its own, and four that ships bring: with three, most goods had a single planet to go to. */
export const MARKET = { goods: HOMES.each + 4, /** Every planet has a good, affordable from the first day, that usually fetches this many times its price somewhere. */ worthwhile: 1.35 };
export const goodsAt = ({ markets }: { markets: Markets }, planet: PlanetId) => markets[planet];

/**
 * Every planet sells the goods it makes and buys others, which only ships bring: those it is
 * usually shortest of and those its factories take, shared out so that each good has a planet to go to
 * beside the station. Null when one hasn't, or when some planet has nothing a beginner could make money on.
 */
export function shareMarkets(planets: { id: PlanetId }[], goods: GoodId[], coef: Galaxy['coef'], homes: Homes): Markets | null {
  const byPrice = (id: PlanetId, list: GoodId[]) => [...list].sort((a, b) => coef[id][a] - coef[id][b]);
  const made = (id: PlanetId) => goods.filter((good) => homes[good].includes(id));
  const markets: Markets = Object.fromEntries(planets.map(({ id }) => [id, made(id)]));
  const planetsWith = (good: GoodId) => planets.filter(({ id }) => markets[id].includes(good)).length;
  const buyers = (good: GoodId) => planetsWith(good) - homes[good].length;
  // What it is usually short of, and what its own factories take.
  const wish = (id: PlanetId, good: GoodId) => Math.log(coef[id][good]) + (made(id).some((each) => RECIPES[each]?.includes(good)) ? 0.4 : 0);
  for (let places = planets.length * (MARKET.goods - HOMES.each); places > 0; places--) {
    const options = planets.filter(({ id }) => markets[id].length < MARKET.goods)
      .flatMap(({ id }) => goods.filter((good) => !markets[id].includes(good)).map((good) => ({ id, good, score: wish(id, good) - (buyers(good) ? 0.35 * buyers(good) : -3) })));
    const { id, good } = options.reduce((best, each) => (each.score > best.score ? each : best));
    markets[id].push(good);
  }
  if (goods.some((good) => !buyers(good))) return null;
  const sorted = Object.fromEntries(planets.map(({ id }) => [id, byPrice(id, markets[id])]));
  const pays = (id: PlanetId) => sorted[id].some((good) => priceOf(good, 1 / coef[id][good]) <= START_CASH / 4 && planets.some((other) => sorted[other.id].includes(good) && priceOf(good, 1 / coef[other.id][good]) >= MARKET.worthwhile * priceOf(good, 1 / coef[id][good])));
  return planets.every(({ id }) => pays(id)) ? sorted : null;
}

/**
 * Ten places, always under the same name, so that people learn what each is short of; a season opens five or
 * six of them, and the station. Plain space-opera words, English in src/names.ts. No names from existing films, shows and games.
 */
export const PLANET_NAMES: Record<PlanetId, string> = {
  bay: '暴雨海港', forge: '熔岩矿星', ring: '银河都会', frost: '冰封基地', vine: '巨树森林',
  dune: '双日沙漠', rose: '云上赌城', moon: '帝国要塞', rust: '飞船坟场', dusk: '古老圣殿',
};
/**
 * Where each one always is, so that the map can be learned too: spread evenly, none more than ROUTES.longest
 * apart, and placed so that what each makes and lacks doesn't send everyone up and down the same lane.
 * The middle is the station's.
 */
export const PLANET_SPOTS: Record<PlanetId, { x: number; y: number }> = {
  bay: { x: 260, y: 107 }, forge: { x: 98, y: 301 }, ring: { x: 223, y: 298 }, frost: { x: 34, y: 128 }, vine: { x: 34, y: 227 },
  dune: { x: 160, y: 253 }, rose: { x: 260, y: 206 }, moon: { x: 91, y: 47 }, rust: { x: 195, y: 34 }, dusk: { x: 151, y: 98 },
};
export const PLANET_COUNT = 6;
/**
 * The station in the middle, there every season. It makes and lacks nothing, so its usual prices are the
 * galaxy's middle ones, and it trades every good: a safe place to sell anything and change plans, at half
 * the profit. Its small stock and the fee on every sale keep it from beating a straight haul.
 */
export const STATION = { id: 'station', name: '中转空间站', x: 147, y: 176, size: 0.5, fee: 0.05 };
/** It goes by the ship that won the last season, with this after it: 火花-125 makes 火花-125空间站. */
export const STATION_SUFFIX = '空间站';
export const isStation = (planet: PlanetId) => planet === STATION.id;
/** On top of the tax. */
export const feeAt = (planet?: PlanetId) => (planet === STATION.id ? STATION.fee : 0);
/** The same for a ship; null for a smuggler, who pays no tax at all. */
export const feeFor = (planet: PlanetId, craft: Craft | null) => (craft === 'smuggler' ? null : feeAt(planet));
/**
 * How big a planet's market is, drawn anew each season: stocks, output, needs and purse alike, so with
 * the least depth a purse is 10,000 to 100,000. Below `small` a single cargo moves the price, from `big` on hardly any does.
 */
export const PLANET_SIZES = { least: 0.25, most: 2.5, small: 0.7, big: 1.4 };
export const sizeName = (size: number) => (size >= PLANET_SIZES.big ? 'big' : size < PLANET_SIZES.small ? 'small' : 'medium');
/** Hours before any engine upgrade: no route is shorter or longer than this. */
export const ROUTES = { shortest: 20 / 60, longest: 4 };
/** What each kind of planet is good at making, and what it's short of. Every good has two homes, so that one planet closed for a season leaves the other. */
export const PLANET_TRADE: Record<PlanetId, { makes: GoodId[]; lacks: GoodId[] }> = {
  bay: { makes: ['algae', 'water', 'droid'], lacks: ['steel', 'blaster', 'rime'] },
  forge: { makes: ['steel', 'gem'], lacks: ['water', 'ration', 'droid'] },
  ring: { makes: ['droid', 'blaster', 'gel'], lacks: ['scrap', 'spice', 'relic'] },
  frost: { makes: ['rime', 'gem'], lacks: ['ration', 'gel', 'armour'] },
  vine: { makes: ['algae', 'spice', 'relic'], lacks: ['droid', 'armour', 'blaster'] },
  dune: { makes: ['spice', 'scrap', 'armour'], lacks: ['water', 'rime', 'gel'] },
  rose: { makes: ['ration', 'water', 'gel'], lacks: ['algae', 'spice', 'sword'] },
  moon: { makes: ['sword', 'armour', 'blaster'], lacks: ['gem', 'steel', 'relic'] },
  rust: { makes: ['scrap', 'steel', 'rime'], lacks: ['ration', 'water', 'sword'] },
  dusk: { makes: ['relic', 'sword', 'ration'], lacks: ['algae', 'gem', 'droid'] },
};
const tasteFor = (planet: PlanetId, good: GoodId) => (PLANET_TRADE[planet].makes.includes(good) ? 1 : PLANET_TRADE[planet].lacks.includes(good) ? -1 : 0);
/** On the map, 294 by 350: planets this close are the shortest hop apart. */
const MAP = { minGap: 58 };

/** Hours between two planets from their distance on the map: 20 minutes at the least, 4 hours at most. */
export function travelHours(a: Spot, b: Spot): number {
  const hours = ROUTES.shortest + Math.max(0, (Math.hypot(a.x - b.x, a.y - b.y) - MAP.minGap) / 232) ** 1.6 * 3.8;
  return hours < 1 ? Math.round(hours * 60) / 60 : Math.round(hours * 6) / 6;
}
/** Ships fly a slight curve, so the way there and the way back pass different places. `done` is 0 to 1. */
export function routePoint(from: Spot, to: Spot, done: number): Spot & { angle: number } {
  const mid = { x: (from.x + to.x) / 2 - (to.y - from.y) * 0.16, y: (from.y + to.y) / 2 + (to.x - from.x) * 0.16 };
  const rest = 1 - done;
  return {
    x: rest * rest * from.x + 2 * rest * done * mid.x + done * done * to.x,
    y: rest * rest * from.y + 2 * rest * done * mid.y + done * done * to.y,
    angle: (Math.atan2(2 * rest * (mid.y - from.y) + 2 * done * (to.y - mid.y), 2 * rest * (mid.x - from.x) + 2 * done * (to.x - mid.x)) * 180) / Math.PI,
  };
}
/**
 * A ship can't fly around the clock: a full battery lasts `hours` of flight and charges while docked, by
 * `perHour` hours of flight in each. So at most 12 hours in 24, for people and bots alike.
 */
export const BATTERY = { hours: 12, perHour: 1 };
/** Hours of flight in it now. `at`: when it holds `charge`, the last landing or the next. It runs down until then, an hour an hour, and charges after. */
export const chargeNow = (charge: number, at: number | null, now: number) => Math.min(BATTERY.hours, charge + (at === null ? 0 : now < at ? (at - now) / 3_600_000 : ((now - at) / 3_600_000) * BATTERY.perHour));
/** Hours in port until it is good for a flight of `hours`. */
export const chargeWait = (charge: number, hours: number) => Math.max(0, hours - charge) / BATTERY.perHour;
export const flightHours = (a: Planet, b: Planet, craft: Craft | null) => travelHours(a, b) * craftOf({ craft }).time;
export function planetOf(galaxy: { planets: Planet[] }, id: PlanetId): Planet {
  const planet = galaxy.planets.find((candidate) => candidate.id === id);
  if (!planet) throw new Error(`no planet ${id}`);
  return planet;
}

/** Outputs stop wandering at this many sigmas. */
export const MOST_LUCK = 2.5;
const withinLuck = (value: number) => Math.max(-MOST_LUCK, Math.min(MOST_LUCK, value));
export const openingLuck = (random: Random): number => withinLuck(gauss(random)) * YIELD_SIGMA;
/** One step, an hour: drift back towards zero, plus a new nudge, so the spread stays the same forever. */
export function stepLuck(luck: number, random: Random): number {
  const keep = 0.5 ** (STEP_MS / HOUR_MS / YIELD_HALF_LIFE_H);
  return withinLuck((luck / YIELD_SIGMA) * keep + gauss(random) * Math.sqrt(1 - keep * keep)) * YIELD_SIGMA;
}

function shuffled<T>(items: T[], random: Random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createGalaxy(random: Random): Galaxy {
  for (;;) {
    const planets = shuffled(Object.keys(PLANET_NAMES), random).slice(0, PLANET_COUNT)
      .map((id) => ({ id, name: PLANET_NAMES[id], size: 1, wealth: 1, ...PLANET_SPOTS[id] }));

    const routes = planets.flatMap((from) => planets.filter((to) => to !== from).map((to) => ({ from: from.id, to: to.id, hours: travelHours(from, to) })));
    const shortest = routes.reduce((best, route) => (route.hours < best.hours ? route : best));

    // One size from each equal step between least and most, so that every season has big and small ones.
    const { least, most } = PLANET_SIZES;
    const sizes = shuffled(planets.map((_, i) => Math.round(100 * least * (most / least) ** ((i + random()) / planets.length)) / 100), random);
    planets.forEach((planet, i) => { planet.size = sizes[i]; });
    // The shortest route starts from a planet that isn't small.
    const [first, biggest] = [planetOf({ planets }, shortest.from), planets.reduce((best, planet) => (planet.size > best.size ? planet : best))];
    if (sizeName(first.size) === 'small') [first.size, biggest.size] = [biggest.size, first.size];

    const coef: Galaxy['coef'] = Object.fromEntries(planets.map((planet) => [planet.id, {} as Record<GoodId, number>]));
    const goods = GOOD_IDS;
    const homes = shareHomes(planets, goods, random);
    if (!homes) continue;
    for (const good of goods) {
      // The farther from its homes, the scarcer: evenly by the hour, so that a longer haul has a wider gap to earn.
      const factories = new Set(usedFor(good, goods).flatMap((made) => homes[made]).filter((id) => !homes[good].includes(id)));
      const taste = (planet: Planet) => (factories.has(planet.id) ? -1 : tasteFor(planet.id, good));
      const hoursAway = planets.map((planet) => Math.min(...homes[good].map((id) => (id === planet.id ? 0 : travelHours(planetOf({ planets }, id), planet)))));
      const farthest = Math.max(...hoursAway);
      const logs = hoursAway.map((hours, i) => REGIONS.spread * Math.min(1, farthest / REGIONS.full) * (hours / farthest) - (taste(planets[i]) * REGIONS.taste) + (factories.has(planets[i].id) ? REGIONS.factory : 0) + gauss(random) * REGIONS.noise);
      const mean = logs.reduce((sum, value) => sum + value, 0) / logs.length;
      const values = logs.map((value) => Math.exp(value - mean));
      planets.forEach((planet, i) => { coef[planet.id][good] = values[i]; });
    }
    // Nowhere is a good usually cheaper than where it is made.
    if (goods.some((good) => !homes[good].includes(planets.reduce((best, each) => (coef[each.id][good] < coef[best.id][good] ? each : best)).id))) continue;
    const markets = shareMarkets(planets, goods, coef, homes);
    // Whatever a planet makes, it must sell.
    if (!markets || goods.some((good) => homes[good].some((id) => !markets[id].includes(good)))) continue;
    const { id, name, x, y, size } = STATION;
    return {
      homes, planets: [...planets, { id, name, x, y, size }], goods, start: shortest.from,
      coef: { ...coef, [id]: Object.fromEntries(goods.map((good) => [good, 1])) as Record<GoodId, number> }, markets: { ...markets, [id]: [...goods] },
    };
  }
}

export type Trip = { to: PlanetId; good: GoodId; qty: number; hours: number; gain: number };
/**
 * A first trip for a newcomer: one good, bought where the ship is, and the shortest flight on which it
 * should earn FIRST_TRIP_LEAST after tax and flight cost. Failing that, whatever earns most; null when nothing does. Checked on 7,000 starting
 * points at the usual prices: all pay that much; 34 minutes in the middle, an hour or more for the longest tenth.
 */
export function firstTrip(
  { season, prices, funds }: { season: { markets: Markets; planets: Planet[]; depth: number }; prices: Record<PlanetId, Record<GoodId, number>>; funds: Record<PlanetId, number>},
  { planet, ...hull }: Hull & { planet: PlanetId }, cash: number, want: (planet: PlanetId, good: GoodId) => number = () => 1,
): Trip | null {
  const here = planetOf(season, planet);
  const trips = season.planets.filter((there) => there !== here).flatMap((there) => {
    const hours = flightHours(here, there, hull.craft);
    const bill = flightCost(travelHours(here, there));
    return goodsAt(season, planet).filter((good) => goodsAt(season, there.id).includes(good)).flatMap((good): Trip[] => {
      const from = depthAt(season.depth, season, planet);
      const qty = maxQty(good, prices[planet][good], cash - bill, buySlots(hull), from, want(planet, good));
      if (qty < 1) return [];
      const { revenue } = saleOf(good, prices[there.id][good], qty, depthAt(season.depth, season, there.id), funds[there.id], hull.craft === 'smuggler' ? 0 : taxOf(good, there.id), want(there.id, good));
      return [{ to: there.id, good, qty, hours, gain: revenue - costOf(good, prices[planet][good], qty, from, want(planet, good)) - bill }];
    });
  });
  const byGain = (a: Trip, b: Trip) => b.gain - a.gain;
  const worthIt = trips.filter((trip) => trip.gain >= FIRST_TRIP_LEAST).sort((a, b) => a.hours - b.hours || byGain(a, b));
  return worthIt[0] ?? trips.filter((trip) => trip.gain > 0).sort(byGain)[0] ?? null;
}

export type Flow = { /** Against the planet's usual. */ make: number; /** The part of that owed to the inputs. */ inputs: number; /** What it uses, against its usual, given how busy the factories that take it are. */ work: number; /** The part of that owed to an event. */ wants: number };
/** The goods a planet makes, and those it needs. In no telling order: which is dearest there is for the player to find out. The station has neither. */
export function knownFor(season: { markets: Markets; homes: Homes }, planet: PlanetId): { makes: GoodId[]; lacks: GoodId[] } {
  const goods = goodsAt(season, planet);
  return { makes: goods.filter((good) => isHome(season, planet, good)), lacks: isStation(planet) ? [] : goods.filter((good) => !isHome(season, planet, good)) };
}
/** What a flight costs right now. With nothing to buy, a ship short of money pays what it has: its cargo may have no buyer where it is. */
export const flightBill = (way: number, cash: number, buying: boolean) => (buying ? flightCost(way) : Math.min(flightCost(way), cash));

/** What ships are called before anyone renames them; each has an English name in src/names.ts. */
/** Room for the names given at the start, 北极星-123, and short enough to fit the map with 空间站 after it. */
export const SHIP_NAME_LENGTH = 8;
export const SHIP_NAMES = [
  '流星', '夜莺', '北极星', '萤火虫', '信天翁', '海妖', '雷鸟', '银狐', '游隼', '蜂鸟',
  '独角鲸', '曙光', '回声', '长尾鲨', '火花', '漫游者', '白矮星', '彗尾', '黑曜石', '极光',
  '旅鸫', '灯塔', '逆风', '水母', '猎户', '天鹅座', '铁砧', '月影', '渡鸦', '蓝鲸',
  '指南针', '金雀', '风暴眼', '碎冰', '孤星', '红矮星', '飞鱼', '彼岸', '光子', '远航',
  '白鲸', '沙狐', '流沙', '月光', '海风', '红月', '北风', '白夜', '雷光', '黑星',
  '日出', '飞火', '银鱼', '天火', '海星', '星云', '飞鸟', '火鸟', '云雀', '双子星',
];
/** A ship's looks are one number below this; src/ship.tsx draws it. */
export const LOOKS = 2 ** 31 - 1;
