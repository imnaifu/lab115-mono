// A learner's progress: what the page sends (changes, "ops", one at a time as they happen, sent in
// batches) and what it reads back (everything, at the start of a visit). Every op can be sent
// again without changing the result, so a page that isn't sure a batch arrived simply resends it.
// Times are milliseconds since 1970, as the page's Date.now() gives them.

import type pg from 'pg';

export type Op =
  /** The start card: character, English name, own language. The newest change wins. */
  | { kind: 'profile'; at: number; avatar: string | null; name: string | null; native: string | null }
  /** A word found (tapped) in a scene. */
  | { kind: 'found'; scene: string; word: string; at: number }
  /** A word card saved (or saved again). The newest change wins. */
  | { kind: 'card'; card: CardState }
  /** A card taken out of the word book. */
  | { kind: 'uncard'; word: string; at: number }
  /** A task done from start to finish. */
  | { kind: 'task'; id: string; scene: string; task: string; at: number; detail?: unknown }
  /** The progress kept in the learner's Logto account has been copied in (by the page). */
  | { kind: 'imported' };

export interface CardState {
  wordId: string;
  addedAt: number;
  updatedAt: number;
  word?: unknown;
}

export interface Progress {
  /** False until the page has copied in what the learner's Logto account held. */
  imported: boolean;
  profile: { avatar: string | null; name: string | null; native: string | null };
  /** Scene → the words found there. */
  found: Record<string, string[]>;
  cards: CardState[];
  /** Scene → task → how many times it was done. */
  tasks: Record<string, Record<string, number>>;
}

export const MAX_OPS = 500;

// ── Checking what the page sent ──

export class BadRequest extends Error {}

const SCENE = /^[a-z]{2}\/[a-z0-9-]{1,40}$/;
const WORD = /^[a-z0-9][a-z0-9-]{0,60}$/;
const TASK = /^[a-z0-9][a-z0-9-]{0,60}$/;
const AVATAR = /^[a-z0-9-]{1,30}$/;
const NATIVE = /^[a-z]{2}(-[A-Za-z]{2,4})?$/;
// The page cleans names to letters, spaces, hyphens and apostrophes (ui/nameField.ts).
const NAME = /^[A-Za-z][A-Za-z' -]{0,39}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EARLIEST = Date.UTC(2024, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_JSON = 4096;

function fail(message: string): never {
  throw new BadRequest(message);
}

function text(value: unknown, pattern: RegExp, what: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) fail(`bad ${what}`);
  return value;
}

function optionalText(value: unknown, pattern: RegExp, what: string): string | null {
  return value === null || value === undefined ? null : text(value, pattern, what);
}

/** A moment from the page's clock: not before lingo existed, nor more than a day or two ahead. */
function moment(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < EARLIEST || value > Date.now() + 2 * DAY_MS) fail(`bad ${what}`);
  return Math.round(value);
}

function smallJson(value: unknown, what: string): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || JSON.stringify(value).length > MAX_JSON) fail(`bad ${what}`);
  return value;
}

function readOp(raw: unknown): Op {
  if (!raw || typeof raw !== 'object') fail('bad op');
  const op = raw as Record<string, unknown>;
  switch (op.kind) {
    case 'profile':
      return {
        kind: 'profile',
        at: moment(op.at, 'at'),
        avatar: optionalText(op.avatar, AVATAR, 'avatar'),
        name: optionalText(op.name, NAME, 'name'),
        native: optionalText(op.native, NATIVE, 'native'),
      };
    case 'found':
      return { kind: 'found', scene: text(op.scene, SCENE, 'scene'), word: text(op.word, WORD, 'word'), at: moment(op.at, 'at') };
    case 'card': {
      const card = op.card as Record<string, unknown> | null;
      if (!card || typeof card !== 'object') fail('bad card');
      return {
        kind: 'card',
        card: {
          wordId: text(card.wordId, WORD, 'word'),
          addedAt: moment(card.addedAt, 'addedAt'),
          updatedAt: moment(card.updatedAt, 'updatedAt'),
          word: smallJson(card.word, 'card word') ?? undefined,
        },
      };
    }
    case 'uncard':
      return { kind: 'uncard', word: text(op.word, WORD, 'word'), at: moment(op.at, 'at') };
    case 'task':
      return {
        kind: 'task',
        id: text(op.id, UUID, 'id'),
        scene: text(op.scene, SCENE, 'scene'),
        task: text(op.task, TASK, 'task'),
        at: moment(op.at, 'at'),
        detail: smallJson(op.detail, 'detail') ?? undefined,
      };
    case 'imported':
      return { kind: 'imported' };
    default:
      fail('unknown op');
  }
}

export function readOps(body: unknown): Op[] {
  const ops = (body as { ops?: unknown } | null)?.ops;
  if (!Array.isArray(ops) || ops.length > MAX_OPS) fail('bad ops');
  return ops.map(readOp);
}

// ── Reading and writing ──

/** Milliseconds as Postgres takes them. */
const toTime = (ms: number) => new Date(ms);

export async function ensureLearner(client: pg.PoolClient | pg.Pool, learnerId: string): Promise<void> {
  await client.query('INSERT INTO learners (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [learnerId]);
}

export async function applyOps(client: pg.PoolClient, learnerId: string, ops: Op[]): Promise<void> {
  await ensureLearner(client, learnerId);
  for (const op of ops) {
    switch (op.kind) {
      case 'profile':
        await client.query(
          `UPDATE learners SET avatar = $2, name = $3, native = $4, profile_updated_at = $5
           WHERE id = $1 AND (profile_updated_at IS NULL OR profile_updated_at <= $5)`,
          [learnerId, op.avatar, op.name, op.native, toTime(op.at)],
        );
        break;
      case 'found':
        await client.query(
          `INSERT INTO found_words (learner_id, scene, word_id, found_at) VALUES ($1, $2, $3, $4)
           ON CONFLICT DO NOTHING`,
          [learnerId, op.scene, op.word, toTime(op.at)],
        );
        break;
      case 'card': {
        const { card } = op;
        await client.query(
          `INSERT INTO cards (learner_id, word_id, added_at, word, removed, updated_at)
           VALUES ($1, $2, $3, $4, false, $5)
           ON CONFLICT (learner_id, word_id) DO UPDATE SET
             added_at = excluded.added_at, word = coalesce(excluded.word, cards.word), removed = false,
             updated_at = excluded.updated_at
           WHERE cards.updated_at <= excluded.updated_at`,
          [learnerId, card.wordId, toTime(card.addedAt), card.word === undefined ? null : JSON.stringify(card.word), toTime(card.updatedAt)],
        );
        break;
      }
      case 'uncard':
        await client.query(
          `INSERT INTO cards (learner_id, word_id, added_at, word, removed, updated_at)
           VALUES ($1, $2, $3, NULL, true, $3)
           ON CONFLICT (learner_id, word_id) DO UPDATE SET removed = true, updated_at = excluded.updated_at
           WHERE cards.updated_at <= excluded.updated_at`,
          [learnerId, op.word, toTime(op.at)],
        );
        break;
      case 'task':
        await client.query(
          `INSERT INTO task_completions (id, learner_id, scene, task_id, completed_at, detail) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [op.id, learnerId, op.scene, op.task, toTime(op.at), op.detail === undefined ? null : JSON.stringify(op.detail)],
        );
        break;
      case 'imported':
        await client.query('UPDATE learners SET imported_at = now() WHERE id = $1 AND imported_at IS NULL', [learnerId]);
        break;
    }
  }
}

export async function readProgress(pool: pg.Pool, learnerId: string): Promise<Progress> {
  await ensureLearner(pool, learnerId);
  const [learner, found, cards, tasks] = await Promise.all([
    pool.query<{ avatar: string | null; name: string | null; native: string | null; imported: boolean }>(
      'SELECT avatar, name, native, imported_at IS NOT NULL AS imported FROM learners WHERE id = $1',
      [learnerId],
    ),
    pool.query<{ scene: string; word_id: string }>('SELECT scene, word_id FROM found_words WHERE learner_id = $1 ORDER BY found_at', [learnerId]),
    pool.query<{ word_id: string; added_at: Date; updated_at: Date; word: unknown }>(
      'SELECT word_id, added_at, updated_at, word FROM cards WHERE learner_id = $1 AND NOT removed ORDER BY added_at',
      [learnerId],
    ),
    pool.query<{ scene: string; task_id: string; times: string }>(
      'SELECT scene, task_id, count(*) AS times FROM task_completions WHERE learner_id = $1 GROUP BY scene, task_id',
      [learnerId],
    ),
  ]);
  const { avatar, name, native, imported } = learner.rows[0];
  const foundByScene: Record<string, string[]> = {};
  for (const row of found.rows) (foundByScene[row.scene] ??= []).push(row.word_id);
  const tasksByScene: Record<string, Record<string, number>> = {};
  for (const row of tasks.rows) (tasksByScene[row.scene] ??= {})[row.task_id] = Number(row.times);
  return {
    imported,
    profile: { avatar, name, native },
    found: foundByScene,
    cards: cards.rows.map((row) => ({
      wordId: row.word_id,
      addedAt: row.added_at.getTime(),
      updatedAt: row.updated_at.getTime(),
      ...(row.word === null ? {} : { word: row.word }),
    })),
    tasks: tasksByScene,
  };
}
