// What the server sends the page. Times are epoch milliseconds by the server's clock (`now`).
import type { Flow, GoodId, Item, News, Pirates, Planet, PlanetId } from './rules.ts';

export type AutoSell = 'ask' | 'profit' | 'now';
export type Note =
  | { kind: 'toll' | 'fled' | 'plundered' | 'storm'; qty: number }
  | { kind: 'crate' | 'rot'; good: GoodId; qty: number }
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
  autoSell: AutoSell;
  /** Pirates waiting for an answer. */
  pirates: boolean;
  notes: Note[];
  /** What has been sold at this stop. */
  lastSale: { items: { good: GoodId; qty: number; profit: number }[]; profit: number; auto: boolean; notes: Note[] } | null;
};
export type Traffic = { from: PlanetId; to: PlanetId; departAt: number; arriveAt: number; name: string; look: number; as: 'human' | 'bot' };
export type State = {
  now: number;
  season: { id: number; endsAt: number; planets: Planet[]; /** Where everyone begins. */ start: PlanetId; goods: GoodId[]; /** Each planet's usual prices against the base price: who makes what, who is short of what. */ coef: Record<PlanetId, Record<GoodId, number>>; /** Boxes in a standard stock. */ depth: number };
  me: { /** The ship's name and looks: there is nobody else to name. */ name: string; look: number; cash: number; profit: number; tax: number; trips: number; tutorial: 'new' | 'done'; canTakeRelief: boolean };
  /** Always one. */
  ships: ShipView[];
  prices: Record<PlanetId, Record<GoodId, number>>;
  flows: Record<PlanetId, Record<GoodId, Flow>>;
  /** Each planet's purse against its usual size. */
  funds: Record<PlanetId, number>;
  pirates: Pirates | null;
  /** Announced and not over yet, newest first. */
  news: News[];
  /** Over by now, back to a day ago, newest first. */
  oldNews: News[];
  inbound: Record<PlanetId, number>;
  traffic: Traffic[];
};
export type Board = { rows: { rank: number; name: string; look: number; as: 'human' | 'bot'; value: number; me: boolean }[] };
