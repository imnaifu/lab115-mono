// Talks to the server. Unless the ship is in an account (account.tsx), the token in this browser is all there
// is to it, so it is only ever replaced when the server says it doesn't know it, or on signing out.
import { CRATE } from '../server/src/rules.ts';
import type { Board, History, Linked, State } from '../server/src/api-types.ts';
import { say } from './lang.ts';

// Empty on the web (same origin); an app build sets the full address.
const BASE: string = import.meta.env.VITE_API_URL ?? '';
const TOKEN_KEY = 'shardbay-token';

export class ApiError extends Error {}

async function request<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<{ status: number; data: T & { error?: string } }> {
  const token = localStorage.getItem(TOKEN_KEY);
  let response: Response;
  try {
    response = await fetch(`${BASE}/api/${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    return { status: response.status, data: await response.json() };
  } catch {
    throw new ApiError('offline');
  }
}

let joining: Promise<void> | null = null;
function join(): Promise<void> {
  // One join at a time, or two first requests would make two accounts.
  joining ??= (async () => {
    const { status, data } = await request<{ token: string }>('POST', 'join');
    if (status !== 200) throw new ApiError(data.error ?? 'server_error');
    localStorage.setItem(TOKEN_KEY, data.token);
  })().finally(() => { joining = null; });
  return joining;
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
  if (!localStorage.getItem(TOKEN_KEY)) await join();
  let { status, data } = await request<T>(method, path, body);
  if (status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    await join();
    ({ status, data } = await request<T>(method, path, body));
  }
  if (status !== 200) throw new ApiError(data.error ?? 'server_error');
  return data;
}

export const getState = () => call<State>('GET', 'state');

// The world moves once a minute, so boards and charts are good for that long. Anything the player does,
// a refresh they ask for and a new season all start afresh.
const KEEP_MS = 60_000;
const kept = new Map<string, { until: number; answer: Promise<unknown> }>();
export const forget = () => kept.clear();
function keep<T>(key: string, ask: () => Promise<T>): Promise<T> {
  const known = kept.get(key);
  if (known && Date.now() < known.until) return known.answer as Promise<T>;
  const answer = ask();
  const entry = { until: Date.now() + KEEP_MS, answer };
  kept.set(key, entry);
  // A failure isn't worth keeping.
  answer.catch(() => { if (kept.get(key) === entry) kept.delete(key); });
  return answer;
}
export const getBoard = (which: 'now' | 'last', season: number) => keep(`board ${which} ${season}`, () => call<Board>('GET', `board?season=${which}`));
/** `reading` counts the ten-minute readings, so that a new one is never hidden by the last. */
export const getHistory = (planet: string, reading: number) => keep(`history ${planet} ${reading}`, () => call<History>('GET', `history?planet=${planet}`));
export const link = (token: string, leave: boolean) => call<Linked>('POST', 'link', { token, leave });
export const signOutHere = () => call<object>('POST', 'signout');
export const forgetToken = () => localStorage.removeItem(TOKEN_KEY);
export const move = (action: string, body: object = {}) => call<State>('POST', action, body);

const MESSAGES: Record<string, [zh: string, en: string]> = {
  offline: ['连不上服务器，请检查网络后再试', "Can't reach the server. Check your connection and try again"],
  price_moved: ['刚才价格变了，看一眼新价格再起飞', 'The price just changed. Have a look, then launch'],
  no_money: ['钱不够了', 'Not enough money'],
  hold_full: ['货舱装不下这么多', "That doesn't fit in the hold"],
  loot_room: ['海盗船买的货最多装半个货舱', 'A pirate ship can fill only half its hold by buying'],
  not_wanted: ['那里不收这批货', 'Nobody there buys this cargo'],
  just_opened: ['刚开出来的货要运到别处卖', 'Goods from a crate have to be sold somewhere else'],
  no_crates: ['盲盒刚卖完，等海关再没收', 'The crates have just sold out. Customs will bring more'],
  no_crates_here: ['停在空间站时才能买盲盒', 'Mystery crates are only sold at the station'],
  crate_room: [`货舱要先空出 ${CRATE.slots} 格`, `Free up ${CRATE.slots} slots in the hold first`],
  short_stock: ['这里没那么多货了，少买点', "There isn't that much in stock. Buy less"],
  season_over: ['这个赛季结束了，新赛季开始了', 'The season is over and a new one has begun'],
  not_entered: ['新赛季开始了', 'A new season has begun'],
  not_broke: ['没本钱而且空船停在港口时才能借钱', 'Loans are only for an empty purse and an empty ship in port'],
  in_debt: ['先还清借的钱，才能升级或退船', 'Repay your loan before upgrading or resetting'],
  other_craft: ['想换方向，先退回普通船', 'To change kinds, go back to the starter ship first'],
  no_craft: ['已经是普通船了', 'This is already the starter ship'],
  max_level: ['已经满级了', 'Already at the top level'],
  bad_craft: ['页面旧了，刷新一下再选船', 'This page is out of date. Reload it, then choose'],
  bad_look: ['换外形失败，再试一次', "Couldn't change the look. Try again"],
  bad_name: ['名字要 1 到 8 个字，只能用文字、数字、空格和 _ -', 'Use 1 to 8 letters, digits, spaces, _ or -'],
  no_charge: ['飞船电量不够飞这么远，停港会自动充电', "The battery won't last that far. It charges in port"],
  too_many: ['这个网络新开的账号太多了，过一小时再试', 'Too many new accounts from this network. Try again in an hour'],
  sign_in_failed: ['登录没成功，请再试一次', "Signing in didn't work. Please try again"],
  sign_in_away: ['登录服务暂时连不上，过一会儿再试', "The sign-in service can't be reached. Try again in a while"],
  other_account: ['这条船已经在另一个账号里了，先退出再登录', 'This ship is in another account. Sign out first'],
  not_signed_in: ['还没登录', 'Not signed in'],
};
export const messageOf = (error: unknown) => say(...((error instanceof ApiError && MESSAGES[error.message]) || ['没成功，请再试一次', "That didn't work. Please try again"]));
