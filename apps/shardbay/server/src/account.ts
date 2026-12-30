// Keeping a ship in an account. Playing needs none: each browser gets a token of its own (main.ts), kept
// in `devices`. Signing in with lab115's shared accounts (Logto at auth.lab115.com) ties the player to one,
// and from then on every browser signed in to it plays the same ship. The sign-in is only looked at once,
// to learn whose it is; after that the browser goes on with its own token.
import type pg from 'pg';
import { transaction } from './db.ts';
import { Refused } from './game.ts';

const ACCOUNT_URL = process.env.LOGTO_ACCOUNT_URL ?? 'https://auth.lab115.com/api/my-account';

/** Whose Logto access token this is. Only Logto can tell, so it is asked (as lingo's server does). */
export async function accountOf(token: unknown, url = ACCOUNT_URL): Promise<string> {
  if (typeof token !== 'string' || !/^\S{1,3000}$/.test(token)) throw new Refused('sign_in_failed');
  let response: Response;
  try {
    response = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
  } catch {
    throw new Refused('sign_in_away');
  }
  if (response.status === 401 || response.status === 403) throw new Refused('sign_in_failed');
  const account = response.ok ? (await response.json().catch(() => null)) as { id?: unknown } | null : null;
  if (typeof account?.id !== 'string' || !account.id) throw new Refused('sign_in_away');
  return account.id;
}

/** What signing in came to: this ship was saved, the account's own ship is back, or the player has to choose first. */
export type Linked = { result: 'saved' | 'restored' } | { result: 'choose'; name: string; trips: number };

/**
 * Ties the browser's player to the account. If the account has a ship already the browser moves over to that
 * one, but asks first when that would leave behind a ship that has traded. The two are never added up: money
 * from any number of new ships could be gathered in one account that way.
 */
export function link(pool: pg.Pool, tokenHash: string, account: string, leave: boolean): Promise<Linked> {
  return transaction(pool, async (client) => {
    // Two browsers signing in to a new account at once take turns, or both would save their ship to it.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`account ${account}`]);
    const { rows: [here] } = await client.query<{ id: string; account_id: string | null; traded: boolean }>(
      `SELECT id, account_id, EXISTS (SELECT FROM trades WHERE player_id = players.id) AS traded
       FROM players WHERE id = (SELECT player_id FROM devices WHERE token_hash = $1) FOR UPDATE`, [tokenHash]);
    if (!here) throw new Refused('sign_in_failed');
    const { rows: [saved] } = await client.query<{ id: string; name: string; trips: number }>(
      `SELECT id, name, coalesce((SELECT trips FROM entries WHERE player_id = players.id ORDER BY season_id DESC LIMIT 1), 0) AS trips
       FROM players WHERE account_id = $1`, [account]);
    if (saved?.id === here.id) return { result: 'saved' };
    if (!saved) {
      // Signed in to one account already: a second must not take its ship away.
      if (here.account_id) throw new Refused('other_account');
      await client.query('UPDATE players SET account_id = $2 WHERE id = $1', [here.id, account]);
      return { result: 'saved' };
    }
    if (here.traded && !here.account_id && !leave) return { result: 'choose', name: saved.name, trips: saved.trips };
    await client.query('UPDATE devices SET player_id = $2 WHERE token_hash = $1', [tokenHash, saved.id]);
    // The ship a browser is given on opening the page, never used: nobody can get back to it.
    if (!here.traded && !here.account_id) await client.query('DELETE FROM players WHERE id = $1', [here.id]);
    return { result: 'restored' };
  });
}

/** This browser forgets the ship. Only for one that is in an account, as nobody could get back to it otherwise. */
export async function signOut(pool: pg.Pool, tokenHash: string): Promise<void> {
  const { rowCount } = await pool.query('DELETE FROM devices USING players WHERE token_hash = $1 AND players.id = player_id AND account_id IS NOT NULL', [tokenHash]);
  if (!rowCount) throw new Refused('not_signed_in');
}
