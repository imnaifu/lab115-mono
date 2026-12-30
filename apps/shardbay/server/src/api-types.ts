// What the server sends the page. Times are epoch milliseconds by the server's clock (`now`).
import type { Craft, Flow, GoodId, Homes, Item, News, Planet, PlanetId, Markets, Rush } from './rules.ts';

export type AutoSell = 'ask' | 'now';
export type Haul = { good: GoodId; qty: number }[];
export type Note =
  /** Robbed by a pirate ship; or the other way round. */
  | { kind: 'plundered'; goods: Haul; who: string }
  /** Taken by customs, from a smuggler. */
  | { kind: 'seized'; goods: Haul }
  | { kind: 'raided'; goods: Haul; who: string }
  /** Sold to a rush order; or somebody else filled it first. */
  | { kind: 'rush'; good: GoodId; qty: number; price: number }
  | { kind: 'missed'; good: GoodId; who: string }
  | { kind: 'rival'; who: string; good: GoodId; qty: number };
export type Cargo = { items: Item[] };
export type ShipView = {
  id: number;
  /** Null until the first upgrade. */
  craft: Craft | null;
  /** Its level, 0 to 3. */
  hold: number;
  /** Where it is, or where it is heading while flying. */
  planet: PlanetId;
  /** `odds`: the chance that a pirate ship met so far robbed it, or, for a pirate ship, that it robbed somebody. Whether it happened comes out on landing. */
  flight: { from: PlanetId; to: PlanetId; departAt: number; arriveAt: number; odds: number | null } | null;
  cargo: Cargo | null;
  /** Hours of flight in the battery at `at`, the last landing (or the next, while flying); see chargeNow. */
  battery: { charge: number; at: number | null };
  autoSell: AutoSell;
  notes: Note[];
  /** What has been sold at this stop. */
  lastSale: { items: { good: GoodId; qty: number; profit: number }[]; profit: number; auto: boolean; notes: Note[] } | null;
};
export type Traffic = { from: PlanetId; to: PlanetId; departAt: number; arriveAt: number; name: string; look: number; craft: Craft | null };
export type State = {
  now: number;
  season: { id: number; endsAt: number; planets: Planet[]; goods: GoodId[]; /** Usual prices against the base price, only for the planet the ship is docked at. */ coef: Record<PlanetId, Record<GoodId, number>>; markets: Markets; homes: Homes; /** Boxes in a standard stock. */ depth: number };
  me: { /** The ship's name and looks: there is nobody else to name. */ name: string; look: number; /** 1 to 3 for the first three of last season. */ medal: number | null; cash: number; /** Still owed on loans; half of every sale goes to it. */ debt: number; profit: number; trips: number; tutorial: 'new' | 'done'; canBorrow: boolean; /** Kept in a lab115 account, so it can be had on any device. */ signedIn: boolean };
  /** Always one. */
  ships: ShipView[];
  /** Prices, output and purse only of the planet the ship is docked at, and of none in flight. */
  prices: Record<PlanetId, Record<GoodId, number>>;
  flows: Record<PlanetId, Record<GoodId, Flow>>;
  /** Every other planet's prices as they were a flight ago: news travels no faster than the ship. Missing where the season is too young for any to have come. */
  heard: Record<PlanetId, { at: number; prices: Record<GoodId, number> }>;
  /** Each planet's purse against its usual size. */
  funds: Record<PlanetId, number>;
  /** A trip that should pay, for a newcomer in port with an empty hold. */
  firstTrip: { to: PlanetId; good: GoodId; hours: number } | null;
  /** Other people's pirate ships at each planet or on their way there. */
  pirates: Record<PlanetId, number>;
  /** Announced and not over yet, newest first. */
  news: News[];
  /** Open rush orders, the one that ends first on top. */
  rushes: Rush[];
  /** Crates for sale at the station; how many, and never what is in them. */
  crates: number;
  inbound: Record<PlanetId, number>;
  traffic: Traffic[];
  /** How the season before ended, for whoever flew in it; `ranked` is how many ships did. */
  lastSeason: { season: number; rank: number; ranked: number; profit: number; trips: number; top: { rank: number; name: string; look: number; craft: Craft | null; profit: number; me: boolean }[] } | null;
};
/** One planet's prices and stocks over the past day, oldest first; prices[good][i] and stocks[good][i] go with times[i]. */
export type History = { times: number[]; prices: Record<GoodId, number[]>; stocks: Record<GoodId, number[]> };
export type Board = { rows: { rank: number; name: string; look: number; craft: Craft | null; value: number; /** 1 to 3 for the first three of the season before that one. */ medal: number | null; me: boolean }[] };

/** What signing in came to: this ship was saved, the account's own ship is back, or the player has to choose first. */
export type Linked = { result: 'saved' | 'restored' } | { result: 'choose'; name: string; trips: number };
