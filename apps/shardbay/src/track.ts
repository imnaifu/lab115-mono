// Anonymous visit stats, on the self-hosted Umami that the other sites use (no cookies). Never sent: the
// ship's name, the account or its token. Without it, or with a blocker, the game plays on just the same.
import type { State } from '../server/src/api-types.ts';

const HOME = 'startrade.lab115.com';
export const STATS = {
  src: 'https://stats.lab115.com/s.js',
  // Nothing after a # is recorded.
  attributes: { 'data-website-id': '90555a2f-4bf2-48a4-bab3-2fa9c1ac14a0', 'data-domains': HOME, 'data-exclude-hash': 'true' },
};
type Event = { name: string; data: Record<string, string | number | boolean> };
type Umami = { track: (name: string, data: Event['data']) => void };

/** What happened before the script was there; null once it is, or when it never will be. */
let waiting: Event[] | null = [];
const umami = () => (window as { umami?: Umami }).umami;

/** Only on the real site, so that trying things out locally doesn't count. */
export function startStats(): void {
  if (location.hostname !== HOME) { waiting = null; return; }
  // Added from here rather than in index.html, where a slow stats server would hold up the game.
  const script = document.createElement('script');
  script.async = true;
  script.src = STATS.src;
  for (const [name, value] of Object.entries(STATS.attributes)) script.setAttribute(name, value);
  script.onload = () => { const early = waiting ?? []; waiting = null; early.forEach(send); };
  script.onerror = () => { waiting = null; };
  document.head.append(script);
}
function send({ name, data }: Event): void {
  try { umami()?.track(name, data); } catch { /* Stats must never get in the way. */ }
}
export function track(name: string, data: Event['data'] = {}): void {
  if (waiting) waiting.push({ name, data });
  else send({ name, data });
}

/** What a move that worked is counted as, going by the state after it; null for those that aren't. */
export function eventOf(action: string, before: State | null, after: State): Event | null {
  const { me, ships: [ship] } = after;
  const craft = ship.craft ?? 'starter';
  if (action === 'depart') return { name: 'depart', data: { trip: me.trips, craft, empty: !ship.cargo } };
  if (action === 'sell') return { name: 'sell', data: { trip: me.trips, result: me.profit >= (before?.me.profit ?? 0) ? 'gain' : 'loss' } };
  if (action === 'upgrade') return { name: 'upgrade', data: { craft, level: ship.hold } };
  if (action === 'crate') return { name: 'crate', data: { trip: me.trips, left: after.crates } };
  if (action === 'loan') return { name: 'loan', data: { trip: me.trips } };
  return null;
}
