// Keeps the village's progress (store.ts) with the learner's account, in the "lingo" section of
// their Logto custom data (auth.ts).
//
// The first sign-in on a device merges what this browser already had into the account, so
// progress from before accounts existed is kept. After that the account is the truth: each visit
// starts from it, and every change goes back up a moment later (and once more as the page is
// hidden), so a card removed on one device does not come back from another.
//
// Changes that could not go up (offline, or the sign-in expired) are flagged in this browser, and
// the next sign-in here merges them in instead of letting the account's copy win.

import { readSection, SessionExpiredError, writeSection, writeSectionNow, type Identity } from './auth';
import type { NativeLang } from './data/native';
import { exportProgress, importProgress, onStoreChange, type Card, type Progress } from './store';

const SECTION = 'lingo';
/** Whose account this browser's progress belongs to; missing until the first sign-in here. */
const SYNCED_USER_KEY = 'english-village.synced-user.v1';
/** Set while this browser holds changes the account hasn't confirmed. */
const UNSYNCED_KEY = 'english-village.unsynced.v1';
const PUSH_DELAY_MS = 2000;

let listening = false;
/** True once this visit has lined up with the account; only then may a write replace it. */
let ready = false;
let applying = false;
let pushTimer = 0;
let dirty = false;
let onExpired: (() => void) | null = null;

function isProgress(value: unknown): value is Progress {
  const candidate = value as Progress | null;
  return !!candidate && Array.isArray(candidate.seen) && typeof candidate.cards === 'object' && candidate.cards !== null;
}

/** The name field only when there is a name, so progress without one keeps its old shape. */
function withName(name: string | undefined): { name?: string } {
  return name ? { name } : {};
}

/** Likewise the learner's language, only once they have picked one. */
function withNative(native: NativeLang | undefined): { native?: NativeLang } {
  return native ? { native } : {};
}

function cardTime(card: Card): number {
  return card.updatedAt ?? card.addedAt;
}

/** Both sides' words; for a card on both, the copy changed last; the account's character, name and language first. */
export function mergeProgress(local: Progress, remote: Progress): Progress {
  const cards: Record<string, Card> = { ...local.cards };
  for (const [wordId, card] of Object.entries(remote.cards)) {
    const mine = cards[wordId];
    if (!mine || cardTime(card) >= cardTime(mine)) cards[wordId] = card;
  }
  return {
    seen: [...new Set([...local.seen, ...remote.seen])],
    cards,
    avatar: remote.avatar ?? local.avatar,
    ...withName(remote.name ?? local.name),
    ...withNative(remote.native ?? local.native),
  };
}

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
    // Private mode: the next visit merges again, which loses nothing.
  }
}

function markDirty(): void {
  dirty = true;
  writeKey(UNSYNCED_KEY, '1');
}

async function push(): Promise<void> {
  window.clearTimeout(pushTimer);
  if (!dirty || !ready) return;
  dirty = false;
  try {
    await writeSection(SECTION, exportProgress());
    // A change made while that write was out keeps the flag (and goes up next).
    if (!dirty) writeKey(UNSYNCED_KEY, null);
  } catch (error) {
    // Offline or the account service is down: try again with the next change. Expired: stop
    // writing; the flag makes the next sign-in here merge these changes in.
    dirty = true;
    if (error instanceof SessionExpiredError) {
      ready = false;
      onExpired?.();
    }
  }
}

function listen(): void {
  if (listening) return;
  listening = true;
  onStoreChange(() => {
    if (applying) return;
    markDirty();
    if (!ready) return;
    window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => void push(), PUSH_DELAY_MS);
  });
  // Closing the tab or switching away: send what's pending without waiting for the timer. The
  // flag stays until a write is confirmed; if this one is lost, the next visit merges.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !dirty || !ready) return;
    window.clearTimeout(pushTimer);
    dirty = false;
    writeSectionNow(SECTION, exportProgress());
  });
}

/**
 * Bring this browser's progress in line with the signed-in learner's account, then keep pushing
 * changes. Throws SessionExpiredError if the sign-in has run out, or another error if the account
 * can't be read: the village then works on this device, and the next visit merges.
 */
export async function startSync(identity: Identity, whenExpired: () => void): Promise<void> {
  onExpired = whenExpired;
  // Changes are tracked from the start, so none are lost if the account can't be reached.
  listen();
  const remote = await readSection(SECTION);
  const local = exportProgress();
  const syncedUser = readKey(SYNCED_USER_KEY);
  const unsynced = readKey(UNSYNCED_KEY) !== null;
  let progress: Progress;
  if (syncedUser === identity.id && !unsynced) {
    // A returning device with nothing pending: the account has the latest.
    progress = isProgress(remote) ? remote : local;
  } else if (syncedUser === null) {
    // This browser's first sign-in: keep both.
    progress = isProgress(remote) ? mergeProgress(local, remote) : local;
  } else if (syncedUser === identity.id) {
    // Changes here never went up: keep both, and this browser's character and name are the newer
    // pick. The name is taken as it is here even when empty: clearing it is a change too.
    if (isProgress(remote)) {
      const { name: _remoteName, ...merged } = mergeProgress(local, remote);
      progress = { ...merged, avatar: local.avatar ?? remote.avatar, ...withName(local.name), ...withNative(local.native ?? remote.native) };
    } else {
      progress = local;
    }
  } else {
    // Someone else's progress is in this browser: start from this learner's own, never mix.
    progress = isProgress(remote) ? remote : { seen: [], cards: {}, avatar: null };
  }
  applying = true;
  importProgress(progress);
  applying = false;
  writeKey(SYNCED_USER_KEY, identity.id);
  ready = true;
  dirty = !isProgress(remote) || JSON.stringify(remote) !== JSON.stringify(progress);
  if (dirty) await push();
  else writeKey(UNSYNCED_KEY, null);
}

/**
 * Before signing out: send anything pending, then leave nothing of this learner behind. If it
 * can't be sent, this browser keeps it (and whose it is) for their next sign-in here to merge.
 */
export async function endSync(): Promise<void> {
  // Changes the account hasn't confirmed (the page-hide write, or from a visit whose sign-in
  // ran out) go up now; if that can't be done, they stay.
  if (readKey(UNSYNCED_KEY) !== null) dirty = true;
  await push();
  if (dirty) return;
  applying = true;
  importProgress({ seen: [], cards: {}, avatar: null });
  applying = false;
  writeKey(SYNCED_USER_KEY, null);
  writeKey(UNSYNCED_KEY, null);
}
