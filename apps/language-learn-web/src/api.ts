// lingo's own API (server/, at /api on this site): the learner's progress lives there. Each call
// carries the learner's Logto access token, which the server checks with Logto. The shapes here
// mirror server/src/progress.ts; the server checks everything it is sent.

import { forgetSignIn, serverToken } from './auth';
import type { Card } from './store';

export type Op =
  | { kind: 'profile'; at: number; avatar: string | null; name: string | null; native: string | null }
  | { kind: 'found'; scene: string; word: string; at: number }
  | { kind: 'card'; card: Card }
  | { kind: 'uncard'; word: string; at: number }
  | { kind: 'task'; id: string; scene: string; task: string; at: number; detail?: unknown }
  | { kind: 'imported' };

export interface ServerProgress {
  /** False until this site has copied in what the learner's Logto account used to hold. */
  imported: boolean;
  profile: { avatar: string | null; name: string | null; native: string | null };
  /** Scene ('en/village') → the words found there. */
  found: Record<string, string[]>;
  cards: Card[];
  /** Scene → task → times done. */
  tasks: Record<string, Record<string, number>>;
}

/** The most ops one call carries (the server takes up to 500). */
export const OPS_PER_CALL = 200;

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API ${status}`);
    this.name = 'ApiError';
  }
}

/** The last token used, for the final send as the page goes away, when there's no time to ask. */
let lastToken: string | null = null;

async function send<T>(token: string, method: 'GET' | 'POST', path: string, body: unknown, keepalive: boolean): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    keepalive,
  });
  // Logto refused the token (the sign-in was ended elsewhere): sign in again. A 503 is Logto
  // being away, not a refusal, and stays an ordinary error to retry.
  if (response.status === 401) await forgetSignIn();
  if (!response.ok) throw new ApiError(response.status);
  return (await response.json()) as T;
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  lastToken = await serverToken();
  return send<T>(lastToken, method, path, body, false);
}

export function fetchProgress(): Promise<ServerProgress> {
  return call<ServerProgress>('GET', '/progress');
}

export async function sendOps(ops: Op[]): Promise<void> {
  await call('POST', '/ops', { ops });
}

/**
 * Last-moment send while the page is hidden or closed: no round trip first, so it reuses the last
 * token, and `keepalive` lets it finish after the page. Whether it arrived is never known, so the
 * ops stay queued and go again next time (sending one twice changes nothing).
 */
export function sendOpsNow(ops: Op[]): void {
  if (!lastToken || ops.length === 0) return;
  // keepalive bodies are capped at 64 kB: send what fits.
  const batch: Op[] = [];
  let size = 20;
  for (const op of ops.slice(0, OPS_PER_CALL)) {
    size += JSON.stringify(op).length + 1;
    if (size > 60_000) break;
    batch.push(op);
  }
  void send(lastToken, 'POST', '/ops', { ops: batch }, true).catch(() => undefined);
}
