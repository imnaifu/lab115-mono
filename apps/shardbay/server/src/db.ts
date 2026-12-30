// The game's Postgres database. The server brings its tables up to date as it starts, so a deploy
// that needs a new table carries it here, as one more entry in MIGRATIONS.

import pg from 'pg';

// Each entry runs once, in order, in one transaction with the version bump. Never edit one that has
// shipped; add the next.
const MIGRATIONS: string[] = [
  /* sql */ `
  -- One season, one galaxy. Everything a player owns belongs to a season and stays behind with it.
  CREATE TABLE seasons (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    galaxy jsonb NOT NULL,
    -- The whole season's events, written in advance; the page only gets what has been announced.
    news jsonb NOT NULL,
    depth integer NOT NULL,
    -- How far the planets' output has been played out.
    luck_at timestamptz NOT NULL,
    -- The station goes by the ship that won the season before.
    station_name text,
    station_by text
  );

  -- What a planet holds of a good, in standard stocks (seasons.depth boxes), as of level_at; rules.ts
  -- levelAfter() carries it on from there. Price = base / level.
  CREATE TABLE markets (
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    planet text NOT NULL,
    good text NOT NULL,
    level double precision NOT NULL CHECK (level > 0),
    level_at timestamptz NOT NULL,
    -- This moment's output against the usual: e^luck, times what the stock of the input allows.
    luck double precision NOT NULL,
    -- The luck drawn on the last full hour, which each planet takes on at its own minute; null until the first draw.
    luck_next double precision,
    inputs double precision NOT NULL DEFAULT 1,
    -- How much of it the planet's factories and residents use, against the usual (workOf).
    work double precision NOT NULL DEFAULT 1,
    PRIMARY KEY (season_id, planet, good)
  );

  -- A planet's purse against its usual size, as of funds_at; rules.ts fundsAfter() carries it on.
  CREATE TABLE planets (
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    planet text NOT NULL,
    funds double precision NOT NULL DEFAULT 1,
    funds_at timestamptz NOT NULL,
    PRIMARY KEY (season_id, planet)
  );

  -- Every price in the galaxy, noted every ten minutes for the charts: { planet: { good: price } }.
  CREATE TABLE price_history (
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    at timestamptz NOT NULL,
    prices jsonb NOT NULL,
    PRIMARY KEY (season_id, at)
  );

  CREATE TABLE players (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL CHECK (kind IN ('human', 'bot')),
    -- The ship's name and looks (src/ship.tsx draws the number): there are no captains, only ships.
    name text NOT NULL,
    look integer NOT NULL DEFAULT floor(random() * 2147483647)::integer,
    -- SHA-256 of the token on the player's device; bots have none.
    token_hash text UNIQUE,
    tutorial text NOT NULL DEFAULT 'new' CHECK (tutorial IN ('new', 'done')),
    -- The last season whose summary the player has closed, so that each is shown once, on any device.
    summary_read integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    seen_at timestamptz NOT NULL DEFAULT now(),
    bot jsonb,
    bot_next_at timestamptz
  );

  -- A player's season: money is whole credits. Locked first by everything that changes their things.
  CREATE TABLE entries (
    player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    cash integer NOT NULL CHECK (cash >= 0),
    -- Still owed on loans.
    debt integer NOT NULL DEFAULT 0 CHECK (debt >= 0),
    profit integer NOT NULL DEFAULT 0,
    trips integer NOT NULL DEFAULT 0,
    PRIMARY KEY (player_id, season_id)
  );
  CREATE INDEX entries_by_profit ON entries (season_id, profit DESC);

  CREATE TABLE ships (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_id uuid NOT NULL,
    season_id integer NOT NULL,
    -- Null until the first upgrade; hold is its level.
    craft text CHECK (craft IN ('freighter', 'smuggler', 'pirate')),
    hold integer NOT NULL DEFAULT 0,
    -- Where it is; while flying, where it is heading.
    planet text NOT NULL,
    from_planet text,
    depart_at timestamptz,
    arrive_at timestamptz,
    flying boolean NOT NULL DEFAULT false,
    -- Robbed on this trip already: once is the most.
    robbed boolean NOT NULL DEFAULT false,
    -- [{ good, qty, cost, flown }], or null when empty.
    items jsonb,
    estimate integer,
    auto_sell text NOT NULL DEFAULT 'ask' CHECK (auto_sell IN ('ask', 'now')),
    notes jsonb NOT NULL DEFAULT '[]',
    last_sale jsonb,
    -- Hours of flight in the battery at charge_at (the last landing); see BATTERY in rules.ts.
    charge double precision NOT NULL DEFAULT 16,
    charge_at timestamptz,
    FOREIGN KEY (player_id, season_id) REFERENCES entries (player_id, season_id) ON DELETE CASCADE
  );
  -- One ship each.
  CREATE UNIQUE INDEX ships_by_owner ON ships (player_id, season_id);
  CREATE INDEX ships_flying ON ships (season_id, arrive_at) WHERE flying;

  -- Every purchase (qty > 0) and sale (qty < 0) of cargo.
  CREATE TABLE trades (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    player_id uuid REFERENCES players (id) ON DELETE SET NULL,
    actor text NOT NULL CHECK (actor IN ('human', 'bot')),
    name text NOT NULL,
    planet text NOT NULL,
    good text NOT NULL,
    qty integer NOT NULL,
    total integer NOT NULL,
    at timestamptz NOT NULL
  );
  CREATE INDEX trades_by_market ON trades (season_id, planet, good, at);

  -- Bounties. What is still to pay for them, price * boxes_left, is already out of the planet's purse.
  CREATE TABLE rushes (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    planet text NOT NULL,
    good text NOT NULL,
    price integer NOT NULL CHECK (price > 0),
    boxes integer NOT NULL CHECK (boxes > 0),
    boxes_left integer NOT NULL CHECK (boxes_left >= 0),
    posted_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    refunded boolean NOT NULL DEFAULT false,
    filled_at timestamptz,
    filled_by uuid REFERENCES players (id) ON DELETE SET NULL,
    filled_name text
  );
  CREATE INDEX rushes_by_time ON rushes (season_id, ends_at);
  `,
  /* sql */ `
  -- The chance that every meeting with a pirate ship (or, for one, with its prey) on this trip came to nothing.
  -- Null for a trip that began before this was counted.
  ALTER TABLE ships ADD COLUMN spared double precision;
  `,
  /* sql */ `
  -- The lab115 account (its Logto user id) the ship is kept in; null while it lives in one browser only.
  ALTER TABLE players ADD COLUMN account_id text UNIQUE;
  -- The browsers that play a ship, by the SHA-256 of each one's token: several once it is in an account.
  CREATE TABLE devices (
    token_hash text PRIMARY KEY,
    player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX devices_player ON devices (player_id);
  INSERT INTO devices (token_hash, player_id) SELECT token_hash, id FROM players WHERE token_hash IS NOT NULL;
  ALTER TABLE players DROP COLUMN token_hash;
  `,
  /* sql */ `
  -- What customs has taken and not yet sold in crates; see CRATE in rules.ts.
  CREATE TABLE seized (
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    good text NOT NULL,
    boxes integer NOT NULL CHECK (boxes >= 0),
    PRIMARY KEY (season_id, good)
  );
  `,
];

export function connect(databaseUrl: string): pg.Pool {
  return new pg.Pool({ connectionString: databaseUrl, max: 10, idleTimeoutMillis: 30_000 });
}

export async function migrate(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    // Two copies starting at once (a deploy overlapping the old container) take turns.
    await client.query('SELECT pg_advisory_lock(hashtext($1))', ['shardbay-migrate']);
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
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', ['shardbay-migrate']).catch(() => undefined);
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
