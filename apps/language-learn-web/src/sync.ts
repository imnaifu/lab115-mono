// Keeps the village's progress (store.ts) with the learner's account, in the "lingo" section of
// their Logto custom data (auth.ts).
//
// The first sign-in on a device merges what this browser already had into the account, so
// progress from before accounts existed is kept. After that the account is the truth: each visit
// starts from it, and every change goes back up a moment later (and once more as the page is
// hidden), so a card removed on one device does not come back from another.

import { readSection, writeSection, writeSectionNow, type Identity } from './auth';
import { exportProgress, importProgress, onStoreChange, type Card, type Progress } from './store';

const SECTION = 'lingo';
/** Whose account this browser's progress belongs to; missing until the first sign-in here. */
const SYNCED_USER_KEY = 'english-village.synced-user.v1';
const PUSH_DELAY_MS = 2000;

let syncing = false;
let applying = false;
let pushTimer = 0;
let dirty = false;

function isProgress(value: unknown): value is Progress {
  const candidate = value as Progress | null;
  return !!candidate && Array.isArray(candidate.seen) && typeof candidate.cards === 'object' && candidate.cards !== null;
}

function cardTime(card: Card): number {
  return card.updatedAt ?? card.addedAt;
}

/** Both sides' words; for a card on both, the copy changed last; the account's character first. */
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
  };
}

function readSyncedUser(): string | null {
  try {
    return localStorage.getItem(SYNCED_USER_KEY);
  } catch {
    return null;
  }
}

function writeSyncedUser(id: string | null): void {
  try {
    if (id) localStorage.setItem(SYNCED_USER_KEY, id);
    else localStorage.removeItem(SYNCED_USER_KEY);
  } catch {
    // Private mode: the next visit merges again, which loses nothing.
  }
}

async function push(): Promise<void> {
  window.clearTimeout(pushTimer);
  if (!dirty) return;
  dirty = false;
  try {
    await writeSection(SECTION, exportProgress());
  } catch {
    // Offline or the account service is down: try again with the next change.
    dirty = true;
  }
}

/**
 * Bring this browser's progress in line with the signed-in learner's account, then keep pushing
 * changes. Throws if the account can't be read; the village then still works on this device.
 */
export async function startSync(identity: Identity): Promise<void> {
  const remote = await readSection(SECTION);
  const local = exportProgress();
  const syncedUser = readSyncedUser();
  let progress: Progress;
  if (syncedUser === identity.id) {
    // A returning device: the account has the latest.
    progress = isProgress(remote) ? remote : local;
  } else if (syncedUser === null) {
    // This browser's first sign-in: keep what it had played so far.
    progress = isProgress(remote) ? mergeProgress(local, remote) : local;
  } else {
    // Someone else's progress is in this browser: start from this learner's own, never mix.
    progress = isProgress(remote) ? remote : { seen: [], cards: {}, avatar: null };
  }
  applying = true;
  importProgress(progress);
  applying = false;
  writeSyncedUser(identity.id);
  if (!isProgress(remote) || JSON.stringify(remote) !== JSON.stringify(progress)) {
    dirty = true;
    await push();
  }

  if (syncing) return;
  syncing = true;
  onStoreChange(() => {
    if (applying) return;
    dirty = true;
    window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => void push(), PUSH_DELAY_MS);
  });
  // Closing the tab or switching away: send what's pending without waiting for the timer.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !dirty) return;
    window.clearTimeout(pushTimer);
    dirty = false;
    writeSectionNow(SECTION, exportProgress());
  });
}

/** Before signing out: send anything pending, then leave nothing of this learner behind. */
export async function endSync(): Promise<void> {
  await push();
  applying = true;
  importProgress({ seen: [], cards: {}, avatar: null });
  applying = false;
  writeSyncedUser(null);
}
