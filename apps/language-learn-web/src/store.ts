import { isNativeLang, translationOf, type NativeLang } from './data/native';
import { cardWord, type CardWord, type Word } from './data/words';

// Progress kept in localStorage: which words the learner has discovered, their review deck
// and their character. This is the working copy; sync.ts keeps it in step with the learner's
// account, so it follows them from device to device.

const SEEN_KEY = 'english-village.seen.v1';
const CARDS_KEY = 'english-village.cards.v1';
const AVATAR_KEY = 'english-village.avatar.v1';
const NAME_KEY = 'english-village.name.v1';
const NATIVE_KEY = 'english-village.native.v1';

const DAY_MS = 24 * 60 * 60 * 1000;
// Days until the next review after each successful recall in a row.
const INTERVAL_DAYS = [1, 3, 7, 14, 30, 60];

export interface Card {
  wordId: string;
  addedAt: number;
  due: number;
  /** Consecutive successful recalls; indexes INTERVAL_DAYS. */
  streak: number;
  /** Last added or reviewed. Missing on cards saved before syncing existed (use addedAt). */
  updatedAt?: number;
  /** The word as it was when saved, so the deck shows it on any scene's page. Missing on
   *  cards saved before there were several scenes (all of them village words). */
  word?: CardWord;
}

/** Everything the village remembers about a learner, as one value to sync. */
export interface Progress {
  seen: string[];
  cards: Record<string, Card>;
  avatar: string | null;
  /** The learner's English name, shown above their character. Left out until they set one
   *  (and on progress saved before names existed), so older accounts compare unchanged. */
  name?: string;
  /** The learner's own language, for meanings on word cards. Left out until they pick one. */
  native?: NativeLang;
}

type Listener = () => void;
const listeners = new Set<Listener>();

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / quota: progress just won't persist across visits.
  }
  listeners.forEach((listener) => listener());
}

let seen = new Set<string>(read<string[]>(SEEN_KEY, []));
let cards: Record<string, Card> = read<Record<string, Card>>(CARDS_KEY, {});

export function onStoreChange(listener: Listener): void {
  listeners.add(listener);
}

export function markSeen(wordId: string): boolean {
  if (seen.has(wordId)) return false;
  seen.add(wordId);
  write(SEEN_KEY, [...seen]);
  return true;
}

/** How many of these words (one scene's) the learner has discovered. */
export function seenAmong(wordIds: readonly string[]): number {
  return wordIds.filter((id) => seen.has(id)).length;
}

export function hasCard(wordId: string): boolean {
  return wordId in cards;
}

export function addCard(word: Word): void {
  if (hasCard(word.id)) return;
  // New cards are due right away so they show up in the next review session.
  // The card keeps the word's meaning in the learner's language as it is now, so the deck shows
  // it on any scene's page (each page loads only its own scene's translations).
  const lang = savedNative();
  const translation = translationOf(word.id, lang);
  const native = lang && translation ? { native: { lang, ...translation } } : {};
  cards[word.id] = { wordId: word.id, addedAt: Date.now(), due: Date.now(), streak: 0, updatedAt: Date.now(), word: { ...cardWord(word), ...native } };
  write(CARDS_KEY, cards);
}

export function removeCard(wordId: string): void {
  delete cards[wordId];
  write(CARDS_KEY, cards);
}

export function allCards(): Card[] {
  return Object.values(cards).sort((a, b) => a.addedAt - b.addedAt);
}

export function dueCards(now = Date.now()): Card[] {
  return allCards()
    .filter((card) => card.due <= now)
    .sort((a, b) => a.due - b.due);
}

/** Record a review answer and schedule the card's next appearance. */
export function gradeCard(wordId: string, remembered: boolean): void {
  const card = cards[wordId];
  if (!card) return;
  if (remembered) {
    const days = INTERVAL_DAYS[Math.min(card.streak, INTERVAL_DAYS.length - 1)];
    card.streak += 1;
    card.due = Date.now() + days * DAY_MS;
  } else {
    // Forgotten cards come back in ten minutes, and the streak starts over.
    card.streak = 0;
    card.due = Date.now() + 10 * 60 * 1000;
  }
  card.updatedAt = Date.now();
  write(CARDS_KEY, cards);
}

export function resetProgress(): void {
  seen = new Set();
  cards = {};
  write(SEEN_KEY, []);
  write(CARDS_KEY, {});
}

/** The character picked on the start card; null until the learner has chosen one. */
export function savedAvatar(): string | null {
  return read<string | null>(AVATAR_KEY, null);
}

export function saveAvatar(id: string): void {
  write(AVATAR_KEY, id);
}

/** The learner's English name; null until they type one. */
export function savedName(): string | null {
  return read<string | null>(NAME_KEY, null);
}

/** Save a cleaned name, or null to have none. */
export function saveName(name: string | null): void {
  if (name === savedName()) return;
  if (name) {
    write(NAME_KEY, name);
    return;
  }
  try {
    localStorage.removeItem(NAME_KEY);
  } catch {
    // Private mode: nothing was stored anyway.
  }
  listeners.forEach((listener) => listener());
}

/** The learner's own language; null until they pick one. */
export function savedNative(): NativeLang | null {
  const lang = read<unknown>(NATIVE_KEY, null);
  return isNativeLang(lang) ? lang : null;
}

export function saveNative(lang: NativeLang): void {
  if (lang !== savedNative()) write(NATIVE_KEY, lang);
}

export function exportProgress(): Progress {
  const name = savedName();
  const native = savedNative();
  return { seen: [...seen], cards: structuredClone(cards), avatar: savedAvatar(), ...(name ? { name } : {}), ...(native ? { native } : {}) };
}

/** Replace everything (a learner's progress from their account, or nothing at all). */
export function importProgress(progress: Progress): void {
  seen = new Set(progress.seen);
  cards = structuredClone(progress.cards);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
    localStorage.setItem(CARDS_KEY, JSON.stringify(cards));
    if (progress.avatar) localStorage.setItem(AVATAR_KEY, JSON.stringify(progress.avatar));
    else localStorage.removeItem(AVATAR_KEY);
    if (progress.name) localStorage.setItem(NAME_KEY, JSON.stringify(progress.name));
    else localStorage.removeItem(NAME_KEY);
    if (isNativeLang(progress.native)) localStorage.setItem(NATIVE_KEY, JSON.stringify(progress.native));
    else localStorage.removeItem(NATIVE_KEY);
  } catch {
    // Private mode / quota: the account still has it.
  }
  listeners.forEach((listener) => listener());
}
