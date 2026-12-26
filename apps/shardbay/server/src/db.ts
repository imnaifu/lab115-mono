// The game's Postgres database. The server brings its tables up to date as it starts, so a deploy
// that needs a new table carries it here, as one more entry in MIGRATIONS.

import pg from 'pg';

// Each entry runs once, in order, in one transaction with the version bump. Never edit one that has
// shipped; add the next.
const MIGRATIONS: string[] = [
  /* sql */ `
  -- One week, one galaxy. Everything a player owns belongs to a season and stays behind with it.
  CREATE TABLE seasons (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    galaxy jsonb NOT NULL,
    -- The whole week's news, written in advance; the page only gets what has been announced.
    news jsonb NOT NULL,
    depth integer NOT NULL,
    -- How far the planets' output has been played out.
    luck_at timestamptz NOT NULL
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
    inputs double precision NOT NULL DEFAULT 1,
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

  -- The band of pirates; where it is goes by seasons.news.
  CREATE TABLE pirates (
    season_id integer PRIMARY KEY REFERENCES seasons (id) ON DELETE CASCADE,
    cash integer NOT NULL DEFAULT 0,
    supplies double precision NOT NULL,
    supplies_at timestamptz NOT NULL
  );
  -- Taken from ships and not sold yet. Only ever added to and emptied, so robbing takes no lock.
  CREATE TABLE loot (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    good text NOT NULL,
    qty integer NOT NULL
  );
  CREATE INDEX loot_by_season ON loot (season_id);

  CREATE TABLE players (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL CHECK (kind IN ('human', 'bot')),
    name text NOT NULL,
    -- SHA-256 of the token on the player's device; bots have none.
    token_hash text UNIQUE,
    tutorial text NOT NULL DEFAULT 'new' CHECK (tutorial IN ('new', 'done')),
    created_at timestamptz NOT NULL DEFAULT now(),
    seen_at timestamptz NOT NULL DEFAULT now(),
    bot jsonb,
    bot_next_at timestamptz
  );

  -- A player's week: money is whole credits. Locked first by everything that changes their things.
  CREATE TABLE entries (
    player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    cash integer NOT NULL CHECK (cash >= 0),
    profit integer NOT NULL DEFAULT 0,
    tax integer NOT NULL DEFAULT 0,
    trips integer NOT NULL DEFAULT 0,
    PRIMARY KEY (player_id, season_id)
  );
  CREATE INDEX entries_by_profit ON entries (season_id, profit DESC);
  CREATE INDEX entries_by_tax ON entries (season_id, tax DESC);

  CREATE TABLE ships (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_id uuid NOT NULL,
    season_id integer NOT NULL,
    -- Upgrade levels.
    hold integer NOT NULL DEFAULT 0,
    engine integer NOT NULL DEFAULT 0,
    weapon integer NOT NULL DEFAULT 0,
    -- Where it is; while flying, where it is heading.
    planet text NOT NULL,
    from_planet text,
    depart_at timestamptz,
    arrive_at timestamptz,
    flying boolean NOT NULL DEFAULT false,
    -- [{ good, qty, cost }], or null when empty.
    items jsonb,
    estimate integer,
    pay integer,
    auto_sell text NOT NULL DEFAULT 'ask' CHECK (auto_sell IN ('ask', 'profit', 'now')),
    encounter jsonb,
    notes jsonb NOT NULL DEFAULT '[]',
    last_sale jsonb,
    FOREIGN KEY (player_id, season_id) REFERENCES entries (player_id, season_id) ON DELETE CASCADE
  );
  -- One ship each.
  CREATE UNIQUE INDEX ships_by_owner ON ships (player_id, season_id);
  CREATE INDEX ships_flying ON ships (season_id, arrive_at) WHERE flying;

  -- Every purchase (qty > 0) and sale (qty < 0) of cargo; not material built in.
  CREATE TABLE trades (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    player_id uuid REFERENCES players (id) ON DELETE SET NULL,
    actor text NOT NULL CHECK (actor IN ('human', 'bot', 'pirate')),
    name text NOT NULL,
    planet text NOT NULL,
    good text NOT NULL,
    qty integer NOT NULL,
    total integer NOT NULL,
    at timestamptz NOT NULL
  );
  CREATE INDEX trades_by_market ON trades (season_id, planet, good, at);
  `,
  /* sql */ `
  -- There are no captains, only ships: each has looks (src/ship.tsx draws the number) and a ship's name.
  ALTER TABLE players ADD COLUMN look integer NOT NULL DEFAULT floor(random() * 2147483647)::integer;
  -- Only names nobody chose are replaced: the bots' and the ones people were given on joining.
  UPDATE players SET name = names.list[1 + (numbered.n - 1) % 40]
    FROM (SELECT id, row_number() OVER (ORDER BY created_at, id)::integer AS n FROM players WHERE kind = 'bot') numbered,
      (SELECT ARRAY['流星','夜莺','北极星','萤火虫','信天翁','海妖','雷鸟','银狐','游隼','蜂鸟','独角鲸','曙光','回声','长尾鲨','火花','漫游者','白矮星','彗尾','黑曜石','极光','旅鸫','灯塔','逆风','水母','猎户','天鹅座','铁砧','月影','渡鸦','蓝鲸','指南针','金雀','风暴眼','碎冰','孤星','红矮星','飞鱼','彼岸','光子','远航'] AS list) names
    WHERE players.id = numbered.id;
  UPDATE players SET name = '流星-' || right(name, 4) WHERE kind = 'human' AND name ~ '^船长[0-9]{4}$';
  `,
  /* sql */ `
  -- Every price in the galaxy, noted every ten minutes for the charts: { planet: { good: price } }.
  CREATE TABLE price_history (
    season_id integer NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    at timestamptz NOT NULL,
    prices jsonb NOT NULL,
    PRIMARY KEY (season_id, at)
  );
  -- On landing a ship either waits or sells. Selling only at a profit is gone; those ships wait.
  UPDATE ships SET auto_sell = 'ask' WHERE auto_sell = 'profit';
  ALTER TABLE ships DROP CONSTRAINT ships_auto_sell_check, ADD CONSTRAINT ships_auto_sell_check CHECK (auto_sell IN ('ask', 'now'));
  `,
  // Events used to be foretold and to overlap. Now each strikes the moment it is news and lasts until
  // the next one, in the week under way too.
  `
  UPDATE seasons SET news = (
    SELECT jsonb_agg(item || CASE WHEN item->>'kind' = 'pirates' THEN '{}'::jsonb
      ELSE jsonb_build_object('startAt', item->'announceAt', 'endAt', coalesce(next, (extract(epoch FROM ends_at) * 1000)::bigint::text::jsonb)) END
      ORDER BY (item->>'announceAt')::bigint)
    FROM (SELECT item, lead(item->'announceAt') OVER (PARTITION BY item->>'kind' = 'pirates' ORDER BY (item->>'announceAt')::bigint) AS next FROM jsonb_array_elements(news) item) items
  ) WHERE jsonb_array_length(news) > 0;
  `,
  // Newcomers used to get their starting money after a practice trip; now they have it from the start.
  `
  UPDATE entries SET cash = cash + 500 FROM players WHERE players.id = player_id AND tutorial = 'new' AND trips = 0;
  `,
  // Rush orders. What is still to pay for them, price * boxes_left, is already out of the planet's purse.
  `
  CREATE TABLE rushes (
    id serial PRIMARY KEY,
    season_id integer NOT NULL REFERENCES seasons ON DELETE CASCADE,
    planet text NOT NULL,
    good text NOT NULL,
    price integer NOT NULL CHECK (price > 0),
    boxes integer NOT NULL CHECK (boxes > 0),
    boxes_left integer NOT NULL CHECK (boxes_left >= 0),
    posted_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    refunded boolean NOT NULL DEFAULT false,
    filled_at timestamptz,
    filled_by uuid REFERENCES players ON DELETE SET NULL,
    filled_name text
  );
  CREATE INDEX rushes_by_time ON rushes (season_id, ends_at);
  `,
  // How much of a good the planet's factories and residents use, against the usual (workOf).
  `
  ALTER TABLE markets ADD COLUMN work double precision NOT NULL DEFAULT 1;
  `,
  // The last season whose summary the player has closed, so that each is shown once, on any device.
  `
  ALTER TABLE players ADD COLUMN summary_read integer NOT NULL DEFAULT 0;
  `,
  // Pirates are no longer stronger or weaker by what they have robbed.
  `
  ALTER TABLE pirates DROP COLUMN supplies, DROP COLUMN supplies_at;
  `,
  // What the champion of the season before called the station, and the champion's ship.
  `
  ALTER TABLE seasons ADD COLUMN station_name text, ADD COLUMN station_by text;
  `,
  // Hours of flight in the battery at charge_at (the last landing); see BATTERY in rules.ts.
  `
  ALTER TABLE ships ADD COLUMN charge double precision NOT NULL DEFAULT 16, ADD COLUMN charge_at timestamptz;
  `,
  // The luck drawn on the last full hour, which each planet takes on at its own minute; null until the first draw.
  `
  ALTER TABLE markets ADD COLUMN luck_next double precision;
  `,
  // News is events and pirates now: reports of single goods go, and every item lists its goods.
  `UPDATE seasons SET news = coalesce((SELECT jsonb_agg((item - 'good') || '{"goods": []}' ORDER BY n) FROM jsonb_array_elements(news) WITH ORDINALITY AS each (item, n) WHERE item->>'kind' = 'pirates'), '[]')`,
  // Storms and strikes come unannounced now, other events an hour ahead. What a player may have read already stays announced.
  `UPDATE seasons SET news = coalesce((SELECT jsonb_agg(CASE
      WHEN item->>'kind' = 'pirates' OR (item->>'startAt')::bigint <= extract(epoch FROM now()) * 1000 THEN item
      WHEN item->>'kind' IN ('storm', 'strike') THEN item || jsonb_build_object('announceAt', item->'startAt')
      WHEN (item->>'announceAt')::bigint <= extract(epoch FROM now()) * 1000 THEN item
      ELSE item || jsonb_build_object('announceAt', (item->>'startAt')::bigint - 3600000) END ORDER BY n)
    FROM jsonb_array_elements(news) WITH ORDINALITY AS each (item, n)), '[]') WHERE ends_at > now()`,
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
