// The lingo database: one Postgres database, `lingo`, owned by the role `lingo`, in the shared
// lab115 Postgres (docker-compose.data.yml). The server brings its tables up to date as it starts,
// so a deploy that needs a new table carries it here, as one more entry in MIGRATIONS.

import pg from 'pg';

// Each entry runs once, in order, inside one transaction with the version bump: a migration that
// fails leaves nothing behind and the server doesn't start. Never edit one that has shipped; add
// the next.
const MIGRATIONS: string[] = [
  /* sql */ `
  -- One row per learner: their Logto user id, and what they picked on the start card.
  CREATE TABLE learners (
    id text PRIMARY KEY,
    avatar text,
    name text,
    native text,
    -- When the learner last changed the three above, on their device: the newest change wins.
    profile_updated_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- When the progress kept in their Logto account before this server existed was copied in.
    imported_at timestamptz
  );

  -- A word the learner found in a scene ('en/village'): each scene counts only its own finds.
  CREATE TABLE found_words (
    learner_id text NOT NULL REFERENCES learners (id) ON DELETE CASCADE,
    scene text NOT NULL,
    word_id text NOT NULL,
    found_at timestamptz NOT NULL,
    PRIMARY KEY (learner_id, scene, word_id)
  );

  -- The word cards: a word book, one card per word, whichever scene it was saved in (no review
  -- schedule). A removed card stays as a row (removed), so an older copy from another device
  -- can't bring it back.
  CREATE TABLE cards (
    learner_id text NOT NULL REFERENCES learners (id) ON DELETE CASCADE,
    word_id text NOT NULL,
    added_at timestamptz NOT NULL,
    -- The word as it was when saved (English, meaning, example, the learner's translation).
    word jsonb,
    removed boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (learner_id, word_id)
  );

  -- A task done from start to finish (a task given up halfway is never sent). The id comes from
  -- the device, so a resend counts once.
  CREATE TABLE task_completions (
    id uuid PRIMARY KEY,
    learner_id text NOT NULL REFERENCES learners (id) ON DELETE CASCADE,
    scene text NOT NULL,
    task_id text NOT NULL,
    completed_at timestamptz NOT NULL,
    -- What this run asked for (e.g. which fruit and how many), when the task varies.
    detail jsonb
  );
  CREATE INDEX task_completions_by_learner ON task_completions (learner_id, scene, task_id);
  `,
];

export function connect(databaseUrl: string): pg.Pool {
  // A handful is plenty: every request is a few short queries.
  return new pg.Pool({ connectionString: databaseUrl, max: 5, idleTimeoutMillis: 30_000 });
}

export async function migrate(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    // Two copies starting at once (a deploy overlapping the old container) take turns.
    await client.query('SELECT pg_advisory_lock(hashtext($1))', ['lingo-migrate']);
    await client.query('CREATE TABLE IF NOT EXISTS schema_version (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const { rows } = await client.query<{ version: number | null }>('SELECT max(version) AS version FROM schema_version');
    for (let version = (rows[0].version ?? 0) + 1; version <= MIGRATIONS.length; version++) {
      await client.query('BEGIN');
      try {
        await client.query(MIGRATIONS[version - 1]);
        await client.query('INSERT INTO schema_version (version) VALUES ($1)', [version]);
        await client.query('COMMIT');
        console.log(`database: migrated to version ${version}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', ['lingo-migrate']).catch(() => undefined);
    client.release();
  }
}

/** Runs `work` in one transaction on one connection. */
export async function transaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
