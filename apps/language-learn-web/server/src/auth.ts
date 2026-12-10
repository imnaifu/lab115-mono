// Who is asking: the page sends the learner's Logto access token (the same one it gives the game
// server), and Logto's Account API says whose it is, the way apps/survivors/nakama/modules/lingo.lua
// checks it. An answer is kept for a few minutes, so a busy page doesn't ask Logto every time.

import { createHash } from 'node:crypto';

const ACCOUNT_URL = process.env.LOGTO_ACCOUNT_URL ?? 'https://auth.lab115.com/api/my-account';
const REMEMBER_MS = 5 * 60 * 1000;
const MAX_REMEMBERED = 2000;

/** The token was refused: the page has to sign in again. */
export class Unauthorized extends Error {}

/** Logto couldn't be asked (down, slow, unreachable): try again later, the sign-in still stands. */
export class AuthUnavailable extends Error {}

/** Token hash → the learner it belongs to, and until when that answer is trusted. */
const remembered = new Map<string, { learnerId: string; until: number }>();

function tokenFrom(header: string | undefined): string {
  const match = /^Bearer (\S{1,4096})$/.exec(header ?? '');
  if (!match) throw new Unauthorized('no token');
  return match[1];
}

/** The Logto user id the request's token belongs to. */
export async function learnerOf(authorization: string | undefined): Promise<string> {
  const token = tokenFrom(authorization);
  // Only a hash is kept, never the token itself.
  const key = createHash('sha256').update(token).digest('base64url');
  const now = Date.now();
  const known = remembered.get(key);
  if (known && known.until > now) return known.learnerId;

  let response: Response;
  try {
    response = await fetch(ACCOUNT_URL, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new AuthUnavailable('Logto unreachable');
  }
  if (response.status === 401 || response.status === 403) throw new Unauthorized('refused by Logto');
  if (!response.ok) throw new AuthUnavailable(`Logto answered ${response.status}`);
  const account = (await response.json().catch(() => null)) as { id?: unknown } | null;
  if (!account || typeof account.id !== 'string' || account.id === '') throw new AuthUnavailable('Logto answered without an id');

  if (remembered.size >= MAX_REMEMBERED) {
    for (const [oldKey, entry] of remembered) if (entry.until <= now) remembered.delete(oldKey);
    // Still full of live entries: start over rather than grow without bound.
    if (remembered.size >= MAX_REMEMBERED) remembered.clear();
  }
  remembered.set(key, { learnerId: account.id, until: now + REMEMBER_MS });
  return account.id;
}
