// What the server sends the page. Times are epoch milliseconds by the server's clock (`now`).
import type { Flow, GoodId, Item, News, Pirates, Planet, PlanetId, Markets, Rush } from './rules.ts';

export type AutoSell = 'ask' | 'now';
export type Note =
  | { kind: 'plundered'; qty: number }
  /** Sold to a rush order; or somebody else filled it first. */
  | { kind: 'rush'; good: GoodId; qty: number; price: number }
  | { kind: 'missed'; good: GoodId; who: string }
  | { kind: 'rival'; who: string; as: 'human' | 'bot' | 'pirate'; good: GoodId; qty: number };
export type Cargo = { items: Item[]; estimate: number; /** Set for a delivery: a fixed fee instead of the market. */ pay: number | null };
export type ShipView = {
  id: number;
  /** Upgrade levels, 0 to 3. */
  hold: number;
  engine: number;
  weapon: number;
  /** Where it is, or where it is heading while flying. */
  planet: PlanetId;
  flight: { from: PlanetId; to: PlanetId; departAt: number; arriveAt: number } | null;
  cargo: Cargo | null;
  /** Hours of flight in the battery at `at`, the last landing (or the next, while flying); see chargeNow. */
  battery: { charge: number; at: number | null };
  autoSell: AutoSell;
  /** Pirates waiting for an answer. */
  notes: Note[];
  /** What has been sold at this stop. */
  lastSale: { items: { good: GoodId; qty: number; profit: number }[]; profit: number; auto: boolean; notes: Note[] } | null;
};
export type Traffic = { from: PlanetId; to: PlanetId; departAt: number; arriveAt: number; name: string; look: number; as: 'human' | 'bot' };
export type State = {
  now: number;
  season: { id: number; endsAt: number; planets: Planet[]; goods: GoodId[]; /** Each planet's usual prices against the base price: who makes what, who is short of what. */ coef: Record<PlanetId, Record<GoodId, number>>; markets: Markets; /** Boxes in a standard stock. */ depth: number };
  me: { /** The ship's name and looks: there is nobody else to name. */ name: string; look: number; /** 1 to 3 for the first three of last season. */ medal: number | null; /** Last season's champion, while the station has no name yet. */ mayNameStation: boolean; cash: number; profit: number; tax: number; trips: number; tutorial: 'new' | 'done'; canTakeRelief: boolean };
  /** Always one. */
  ships: ShipView[];
  prices: Record<PlanetId, Record<GoodId, number>>;
  flows: Record<PlanetId, Record<GoodId, Flow>>;
  /** Each planet's purse against its usual size. */
  funds: Record<PlanetId, number>;
  pirates: Pirates | null;
  /** Announced and not over yet, newest first. */
  news: News[];
  /** Open rush orders, the one that ends first on top. */
  rushes: Rush[];
  inbound: Record<PlanetId, number>;
  traffic: Traffic[];
  /** How the season before ended, for whoever flew in it; `ranked` is how many ships did. */
  lastSeason: { season: number; rank: number; ranked: number; profit: number; trips: number; top: { rank: number; name: string; look: number; profit: number; me: boolean }[] } | null;
};
/** One planet's prices over the past day, oldest first; prices[good][i] goes with times[i]. */
export type History = { times: number[]; prices: Record<GoodId, number[]> };
export type Board = { rows: { rank: number; name: string; look: number; as: 'human' | 'bot'; value: number; /** 1 to 3 for the first three of the season before that one. */ medal: number | null; me: boolean }[] };
