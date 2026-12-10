// Keeps the learner's progress (store.ts) with lingo's API (api.ts, server/).
//
// Each visit starts from the server: whatever this browser still had to send goes first, then the
// learner's progress comes down and replaces this browser's copy. Every change after that is an op,
// queued in this browser and sent a moment later (and once more as the page is hidden). An op can
// be sent twice without harm, so one is dropped from the queue only once the server has said yes;
// offline, they wait and go with the next change or the next visit.
//
// Before the API, progress was kept in the "lingo" section of the learner's Logto custom data
// (and in this browser). The first visit after that copies both over to the server, once.

import { ApiError, fetchProgress, OPS_PER_CALL, sendOps, sendOpsNow, type Op, type ServerProgress } from './api';
import { readSection, SessionExpiredError, type Identity } from './auth';
import { isNativeLang } from './data/native';
import { SCENES } from './scenes/catalog';
import {
  dropLegacyProgress,
  EMPTY_PROGRESS,
  importProgress,
  legacyProgress,
  onOp,
  replayOps,
  type LegacyCard,
  type LegacyProgress,
  type Progress,
} from './store';

/** Whose progress this browser holds; missing until the first sign-in here. */
const SYNCED_USER_KEY = 'english-village.synced-user.v1';
/** Ops the server hasn't confirmed yet. */
const QUEUE_KEY = 'english-village.pending-ops.v1';
/** Before the API: set while this browser had changes its Logto account hadn't taken. */
const LEGACY_UNSYNCED_KEY = 'english-village.unsynced.v1';
const PUSH_DELAY_MS = 1500;
const RETRY_DELAY_MS = 30_000;

let listening = false;
/** True once this visit has lined up with the server; only then do ops go up. */
let ready = false;
let pushTimer = 0;
let pushing: Promise<void> | null = null;
let onExpired: (() => void) | null = null;
let queue: Op[] = loadQueue();

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode: what's queued is lost with the page, the rest is on the server.
  }
}

function loadQueue(): Op[] {
  try {
    const ops = JSON.parse(readKey(QUEUE_KEY) ?? '[]') as unknown;
    return Array.isArray(ops) ? (ops as Op[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(): void {
  writeKey(QUEUE_KEY, queue.length ? JSON.stringify(queue) : null);
}

function schedule(delay: number): void {
  window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => void push().catch(() => undefined), delay);
}

/** Send a batch; one the server finds malformed is sent op by op, and only the bad ops are dropped. */
async function sendBatch(batch: Op[]): Promise<void> {
  try {
    await sendOps(batch);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 400)) throw error;
    for (const op of batch) {
      try {
        await sendOps([op]);
      } catch (opError) {
        if (!(opError instanceof ApiError && opError.status === 400)) throw opError;
        console.warn('lingo: the server refused a change, dropped', op);
      }
    }
  }
}

async function drain(): Promise<void> {
  try {
    while (ready && queue.length) {
      const batch = queue.slice(0, OPS_PER_CALL);
      await sendBatch(batch);
      // Ops queued meanwhile went on the end; the batch is still the front.
      queue.splice(0, batch.length);
      saveQueue();
    }
  } catch (error) {
    if (error instanceof SessionExpiredError) {
      ready = false;
      onExpired?.();
    } else if (queue.length) {
      schedule(RETRY_DELAY_MS);
    }
    throw error;
  }
}

/** Everything queued goes up, a batch at a time (one send at a time). Throws if it can't (offline, signed out). */
function push(): Promise<void> {
  // Cleared in a callback, after the assignment: with nothing queued, drain() is over before it
  // returns, and clearing inside it would leave this pointing at a finished send for good.
  pushing ??= drain().finally(() => {
    pushing = null;
  });
  return pushing;
}

function listen(): void {
  if (listening) return;
  listening = true;
  onOp((op) => {
    queue.push(op);
    saveQueue();
    if (ready) schedule(PUSH_DELAY_MS);
  });
  // Closing the tab or switching away: send what's queued without waiting for the timer. The ops
  // stay queued until a send is confirmed; if this one is lost, the next visit sends them.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !ready || !queue.length) return;
    window.clearTimeout(pushTimer);
    sendOpsNow(queue);
  });
}

function fromServer(server: ServerProgress): Progress {
  return {
    found: server.found,
    cards: Object.fromEntries(server.cards.map((card) => [card.wordId, card])),
    tasks: server.tasks,
    avatar: server.profile.avatar,
    name: server.profile.name,
    native: isNativeLang(server.profile.native) ? server.profile.native : null,
  };
}

// ── Copying over the progress from before the API ──

function isLegacy(value: unknown): value is LegacyProgress {
  const candidate = value as LegacyProgress | null;
  return !!candidate && Array.isArray(candidate.seen) && typeof candidate.cards === 'object' && candidate.cards !== null;
}

function cardTime(card: LegacyCard): number {
  return card.updatedAt ?? card.addedAt;
}

/** Both copies' words; for a card in both, the copy changed last; the account's picks first. */
function mergeLegacy(local: LegacyProgress | null, remote: LegacyProgress | null): LegacyProgress | null {
  if (!local || !remote) return local ?? remote;
  const cards = { ...local.cards };
  for (const [wordId, card] of Object.entries(remote.cards)) {
    if (!cards[wordId] || cardTime(card) >= cardTime(cards[wordId])) cards[wordId] = card;
  }
  const name = remote.name ?? local.name;
  const native = remote.native ?? local.native;
  return {
    seen: [...new Set([...local.seen, ...remote.seen])],
    cards,
    avatar: remote.avatar ?? local.avatar,
    ...(name ? { name } : {}),
    ...(native ? { native } : {}),
  };
}

/**
 * The old progress as ops. Found words were one list then: each goes to every scene that has the
 * word (a word in two scenes counts in both); words of no scene (tapped in a conversation) have no
 * scene to count in and are left out.
 */
async function legacyOps(legacy: LegacyProgress, withProfile: boolean): Promise<Op[]> {
  const now = Date.now();
  const ops: Op[] = [];
  if (withProfile && (legacy.avatar || legacy.name || legacy.native)) {
    ops.push({ kind: 'profile', at: now, avatar: legacy.avatar ?? null, name: legacy.name ?? null, native: isNativeLang(legacy.native) ? legacy.native : null });
  }
  const seen = new Set(legacy.seen);
  for (const entry of SCENES) {
    const content = await entry.content();
    const scene = `${entry.lang}/${entry.id}`;
    for (const word of content.words) if (seen.has(word.id)) ops.push({ kind: 'found', scene, word: word.id, at: now });
  }
  // Just the word and when it was saved: the old review schedule has no place in the word book.
  for (const card of Object.values(legacy.cards)) {
    ops.push({ kind: 'card', card: { wordId: card.wordId, addedAt: card.addedAt, updatedAt: cardTime(card), ...(card.word ? { word: card.word } : {}) } });
  }
  return ops;
}

async function sendAll(ops: Op[]): Promise<void> {
  for (let start = 0; start < ops.length; start += OPS_PER_CALL) await sendBatch(ops.slice(start, start + OPS_PER_CALL));
}

/**
 * Bring this browser in line with the signed-in learner's progress on the server, then keep
 * sending changes. Throws SessionExpiredError if the sign-in has run out, or another error if the
 * server can't be reached: the page then works on this device, and its changes wait in the queue.
 */
export async function startSync(identity: Identity, whenExpired: () => void): Promise<void> {
  onExpired = whenExpired;
  // Changes are queued from the start, so none are lost if the server can't be reached.
  listen();
  const syncedUser = readKey(SYNCED_USER_KEY);
  if (syncedUser !== null && syncedUser !== identity.id) {
    // Someone else's progress (and unsent changes) are in this browser: never mix them in.
    queue = [];
    saveQueue();
    dropLegacyProgress();
    importProgress(EMPTY_PROGRESS);
    writeKey(LEGACY_UNSYNCED_KEY, null);
  }
  writeKey(SYNCED_USER_KEY, identity.id);
  ready = true;
  await push();

  let server = await fetchProgress();
  const local = legacyProgress();
  const moving: Op[] = [];
  if (!server.imported) {
    // The first visit since the API: the account's old copy and this browser's, together.
    const remote = await readSection('lingo').catch((error: unknown) => {
      if (error instanceof SessionExpiredError) throw error;
      return undefined;
    });
    const merged = mergeLegacy(local, isLegacy(remote) ? remote : null);
    if (merged) moving.push(...(await legacyOps(merged, true)));
    moving.push({ kind: 'imported' });
  } else if (local) {
    // Moved over from another device already; this browser's old copy may hold more.
    moving.push(...(await legacyOps(local, false)));
  }
  if (moving.length) {
    await sendAll(moving);
    server = await fetchProgress();
  }
  dropLegacyProgress();
  writeKey(LEGACY_UNSYNCED_KEY, null);

  importProgress(fromServer(server));
  // Changes made while this was loading are still queued: keep them in view, and send them.
  if (queue.length) {
    replayOps(queue);
    schedule(PUSH_DELAY_MS);
  }
}

/**
 * Before signing out: send anything queued, then leave nothing of this learner behind. If it
 * can't be sent, this browser keeps it (and whose it is) for their next sign-in here.
 */
export async function endSync(): Promise<void> {
  if (queue.length) {
    ready = true;
    await push().catch(() => undefined);
    if (queue.length) return;
  }
  ready = false;
  importProgress(EMPTY_PROGRESS);
  writeKey(SYNCED_USER_KEY, null);
}
