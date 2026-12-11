import type { Op } from './api';
import { getAvatar } from './data/avatars';
import { isNativeLang, translationOf, type NativeLang } from './data/native';
import { cardWord, type CardWord, type Word } from './data/words';

// The learner's progress as this browser holds it: which words they found in each scene, their
// word cards (a word book: no review schedule), the tasks they finished, and their character. The server (api.ts) has the truth;
// sync.ts loads it at the start of a visit and sends each change up as it happens. Every change
// here is announced as an op for that (onOp).

const FOUND_KEY = 'english-village.found.v2';
const CARDS_KEY = 'english-village.cards.v1';
const TASKS_KEY = 'english-village.tasks.v1';
const AVATAR_KEY = 'english-village.avatar.v1';
const NAME_KEY = 'english-village.name.v1';
const NATIVE_KEY = 'english-village.native.v1';
/** Before the API: found words were one list for every scene (sync.ts moves them over). */
const LEGACY_SEEN_KEY = 'english-village.seen.v1';

export interface Card {
  wordId: string;
  addedAt: number;
  /** Last saved: of two copies of a card, the later one wins. */
  updatedAt: number;
  /** The word as it was when saved, so the word book shows it on any scene's page. */
  word?: CardWord;
}

/** Everything this browser holds about a learner. */
export interface Progress {
  /** Scene ('en/village') → the words found there. Each scene counts only its own. */
  found: Record<string, string[]>;
  cards: Record<string, Card>;
  /** Scene → task → times finished. */
  tasks: Record<string, Record<string, number>>;
  avatar: string | null;
  /** The learner's English name, shown above their character. */
  name: string | null;
  /** The learner's own language, for meanings on word cards. */
  native: NativeLang | null;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let opSink: ((op: Op) => void) | null = null;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / quota: the server still has it.
  }
}

function changed(op?: Op): void {
  if (op) opSink?.(op);
  listeners.forEach((listener) => listener());
}

const found = new Map<string, Set<string>>(
  Object.entries(read<Record<string, string[]>>(FOUND_KEY, {})).map(([scene, words]) => [scene, new Set(words)]),
);
let cards: Record<string, Card> = read<Record<string, Card>>(CARDS_KEY, {});
let tasks: Record<string, Record<string, number>> = read<Record<string, Record<string, number>>>(TASKS_KEY, {});

function foundRecord(): Record<string, string[]> {
  return Object.fromEntries([...found].map(([scene, words]) => [scene, [...words]]));
}

export function onStoreChange(listener: Listener): void {
  listeners.add(listener);
}

/** Where each change goes as an op (sync.ts, which queues it for the server). */
export function onOp(sink: (op: Op) => void): void {
  opSink = sink;
}

/** The learner found a word in a scene; false if they already had it there. */
export function markSeen(scene: string, wordId: string): boolean {
  const words = found.get(scene) ?? new Set<string>();
  if (words.has(wordId)) return false;
  words.add(wordId);
  found.set(scene, words);
  store(FOUND_KEY, foundRecord());
  changed({ kind: 'found', scene, word: wordId, at: Date.now() });
  return true;
}

/** How many of a scene's words the learner has found there. */
export function seenAmong(scene: string, wordIds: readonly string[]): number {
  const words = found.get(scene);
  return words ? wordIds.filter((id) => words.has(id)).length : 0;
}

export function hasCard(wordId: string): boolean {
  return wordId in cards;
}

export function addCard(word: Word): void {
  if (hasCard(word.id)) return;
  // The card keeps the word's meaning in the learner's language as it is now, so the word book
  // shows it on any scene's page (each page loads only its own scene's translations).
  const lang = savedNative();
  const translation = translationOf(word.id, lang);
  const native = lang && translation ? { native: { lang, ...translation } } : {};
  const now = Date.now();
  const card: Card = { wordId: word.id, addedAt: now, updatedAt: now, word: { ...cardWord(word), ...native } };
  cards[word.id] = card;
  store(CARDS_KEY, cards);
  changed({ kind: 'card', card: structuredClone(card) });
}

export function removeCard(wordId: string): void {
  if (!hasCard(wordId)) return;
  delete cards[wordId];
  store(CARDS_KEY, cards);
  changed({ kind: 'uncard', word: wordId, at: Date.now() });
}

/** The word book, newest first. */
export function allCards(): Card[] {
  return Object.values(cards).sort((a, b) => b.addedAt - a.addedAt);
}

/** How many times the learner has finished a scene's task. */
export function taskCount(scene: string, taskId: string): number {
  return tasks[scene]?.[taskId] ?? 0;
}

/** A task done from start to finish (one given up halfway is never recorded). */
export function completeTask(scene: string, taskId: string, detail?: unknown): void {
  const sceneTasks = (tasks[scene] ??= {});
  sceneTasks[taskId] = (sceneTasks[taskId] ?? 0) + 1;
  store(TASKS_KEY, tasks);
  changed({ kind: 'task', id: crypto.randomUUID(), scene, task: taskId, at: Date.now(), ...(detail === undefined ? {} : { detail }) });
}

/** The whole start-card pick as it is now: the server keeps the newest one. */
function profileOp(): Op {
  return { kind: 'profile', at: Date.now(), avatar: savedAvatar(), name: savedName(), native: savedNative() };
}

/** The character picked on the start card; null until the learner has chosen one. */
export function savedAvatar(): string | null {
  return read<string | null>(AVATAR_KEY, null);
}

export function saveAvatar(id: string): void {
  if (id === savedAvatar()) return;
  store(AVATAR_KEY, id);
  changed(profileOp());
}

/** The learner's English name; null until they type one. */
export function savedName(): string | null {
  return read<string | null>(NAME_KEY, null);
}

/** Save a cleaned name, or null to have none. */
export function saveName(name: string | null): void {
  if (name === savedName()) return;
  store(NAME_KEY, name);
  changed(profileOp());
}

/** The learner's own language; null until they pick one. */
export function savedNative(): NativeLang | null {
  const lang = read<unknown>(NATIVE_KEY, null);
  return isNativeLang(lang) ? lang : null;
}

export function saveNative(lang: NativeLang): void {
  if (lang === savedNative()) return;
  store(NATIVE_KEY, lang);
  changed(profileOp());
}

/** Language, character and English name all picked: the home page's first-visit setup is done. */
export function hasSetUp(): boolean {
  return savedNative() !== null && getAvatar(savedAvatar()) !== undefined && savedName() !== null;
}

export const EMPTY_PROGRESS: Progress = { found: {}, cards: {}, tasks: {}, avatar: null, name: null, native: null };

/** Replace everything (the learner's progress from the server, or nothing at all). Sends no ops. */
export function importProgress(progress: Progress): void {
  found.clear();
  for (const [scene, words] of Object.entries(progress.found)) found.set(scene, new Set(words));
  cards = structuredClone(progress.cards);
  tasks = structuredClone(progress.tasks);
  store(FOUND_KEY, foundRecord());
  store(CARDS_KEY, cards);
  store(TASKS_KEY, tasks);
  store(AVATAR_KEY, progress.avatar);
  store(NAME_KEY, progress.name);
  store(NATIVE_KEY, isNativeLang(progress.native) ? progress.native : null);
  changed();
}

/**
 * Apply changes the server hasn't confirmed yet on top of what it sent, so a change made while
 * the page was loading (or offline) isn't lost from view. Sends no ops: they are queued already.
 */
export function replayOps(ops: readonly Op[]): void {
  for (const op of ops) {
    switch (op.kind) {
      case 'found':
        found.set(op.scene, (found.get(op.scene) ?? new Set<string>()).add(op.word));
        break;
      case 'card': {
        const mine = cards[op.card.wordId];
        if (!mine || mine.updatedAt <= op.card.updatedAt) cards[op.card.wordId] = structuredClone(op.card);
        break;
      }
      case 'uncard':
        if (cards[op.word] && cards[op.word].updatedAt <= op.at) delete cards[op.word];
        break;
      case 'task':
        (tasks[op.scene] ??= {})[op.task] = (tasks[op.scene]?.[op.task] ?? 0) + 1;
        break;
      case 'profile':
        store(AVATAR_KEY, op.avatar);
        store(NAME_KEY, op.name);
        store(NATIVE_KEY, op.native);
        break;
      case 'imported':
        break;
    }
  }
  store(FOUND_KEY, foundRecord());
  store(CARDS_KEY, cards);
  store(TASKS_KEY, tasks);
  changed();
}

// ── Progress from before the API (sync.ts copies it to the server, once) ──

/** A card as lingo kept it before the API (with a review schedule, dropped when moved over). */
export interface LegacyCard {
  wordId: string;
  addedAt: number;
  updatedAt?: number;
  word?: CardWord;
}

/** What lingo kept before the API: one list of found words for every scene. */
export interface LegacyProgress {
  seen: string[];
  cards: Record<string, LegacyCard>;
  avatar: string | null;
  name?: string;
  native?: NativeLang;
}

/** This browser's progress from before the API, or null if it has none (or it was moved over). */
export function legacyProgress(): LegacyProgress | null {
  const seen = read<unknown>(LEGACY_SEEN_KEY, null);
  if (!Array.isArray(seen)) return null;
  const name = savedName();
  const native = savedNative();
  return { seen: seen.filter((id): id is string => typeof id === 'string'), cards: structuredClone(cards), avatar: savedAvatar(), ...(name ? { name } : {}), ...(native ? { native } : {}) };
}

/** Once it's on the server, this browser's old list goes. */
export function dropLegacyProgress(): void {
  store(LEGACY_SEEN_KEY, null);
}
