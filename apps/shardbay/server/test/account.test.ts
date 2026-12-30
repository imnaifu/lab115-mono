// Keeping a ship in an account, against a real Postgres (npm run dev:db), in a database of its own.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { accountOf, link, signOut } from '../src/account.ts';
import { connect, migrate } from '../src/db.ts';
import { Refused } from '../src/game.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://shardbay:shardbay-dev@127.0.0.1:55442/shardbay';
const DATABASE = `shardbay_account_test_${process.pid}`;
let admin: pg.Client;
let pool: pg.Pool;
let season: number;
const refuses = (code: string, act: Promise<unknown>) => assert.rejects(act, (error: unknown) => error instanceof Refused && error.code === code);

/** A browser with a ship of its own; `traded` if it has bought or sold anything. */
async function browser(device: string, traded = false): Promise<string> {
  const { rows: [{ id }] } = await pool.query<{ id: string }>("INSERT INTO players (kind, name) VALUES ('human', $1) RETURNING id", [`船-${device}`]);
  await pool.query('INSERT INTO devices (token_hash, player_id) VALUES ($1, $2)', [device, id]);
  if (traded) await pool.query("INSERT INTO trades (season_id, player_id, actor, name, at, planet, good, qty, total) VALUES ($1, $2, 'human', '船', now(), 'dune', 'spice', 1, 100)", [season, id]);
  return id;
}
const shipOf = async (device: string) => (await pool.query<{ player_id: string }>('SELECT player_id FROM devices WHERE token_hash = $1', [device])).rows[0]?.player_id;
const exists = async (id: string) => (await pool.query('SELECT FROM players WHERE id = $1', [id])).rowCount === 1;

before(async () => {
  admin = new pg.Client(ADMIN_URL);
  await admin.connect();
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${DATABASE}`;
  pool = connect(url.href);
  await migrate(pool);
  season = (await pool.query<{ id: number }>("INSERT INTO seasons (starts_at, ends_at, galaxy, news, depth, luck_at) VALUES (now(), now(), '{}', '[]', 1, now()) RETURNING id")).rows[0].id;
});
after(async () => {
  await pool.end();
  await admin.query(`DROP DATABASE ${DATABASE}`);
  await admin.end();
});

test('the first sign-in keeps the ship, and a new browser gets it back', async () => {
  const mine = await browser('phone', true);
  assert.deepEqual(await link(pool, 'phone', 'ann', false), { result: 'saved' });
  assert.deepEqual(await link(pool, 'phone', 'ann', false), { result: 'saved' }, 'again changes nothing');
  const unused = await browser('laptop');
  assert.deepEqual(await link(pool, 'laptop', 'ann', false), { result: 'restored' });
  assert.equal(await shipOf('laptop'), mine);
  assert.equal(await shipOf('phone'), mine, 'both play it');
  assert.equal(await exists(unused), false, 'the ship nobody used is gone');
});

test('a ship that has traded is only left behind when the player says so', async () => {
  const mine = await browser('home', true);
  await link(pool, 'home', 'bob', false);
  const other = await browser('work', true);
  assert.deepEqual(await link(pool, 'work', 'bob', false), { result: 'choose', name: '船-home', trips: 0 });
  assert.equal(await shipOf('work'), other, 'nothing has moved yet');
  assert.deepEqual(await link(pool, 'work', 'bob', true), { result: 'restored' });
  assert.equal(await shipOf('work'), mine);
  assert.equal(await exists(other), true, 'its trades stay in the season');
});

test("an account's ship can't be pulled into another account", async () => {
  await browser('tablet', true);
  await link(pool, 'tablet', 'cat', false);
  await refuses('other_account', link(pool, 'tablet', 'dan', true));
  assert.deepEqual(await link(pool, 'tablet', 'bob', false), { result: 'restored' }, 'but moving over to one that has a ship loses nothing');
  await refuses('sign_in_failed', link(pool, 'nobody', 'ann', false));
});

test('two browsers signing in to a new account at once end up on one ship', async () => {
  await Promise.all([browser('left'), browser('right')]);
  const results = await Promise.all([link(pool, 'left', 'eve', false), link(pool, 'right', 'eve', false)]);
  assert.deepEqual(results.map(({ result }) => result).sort(), ['restored', 'saved']);
  assert.equal(await shipOf('left'), await shipOf('right'));
});

test('signing out leaves the ship in the account, and is refused where that would lose it', async () => {
  const mine = await browser('one', true);
  await refuses('not_signed_in', signOut(pool, 'one'));
  await link(pool, 'one', 'fay', false);
  await signOut(pool, 'one');
  assert.equal(await shipOf('one'), undefined);
  await browser('one');
  assert.deepEqual(await link(pool, 'one', 'fay', false), { result: 'restored' });
  assert.equal(await shipOf('one'), mine);
});

test('only Logto says whose a sign-in is', async () => {
  const logto = createServer((request, response) => {
    const token = request.headers.authorization;
    response.writeHead(token === 'Bearer good' ? 200 : token === 'Bearer odd' ? 200 : token === 'Bearer down' ? 500 : 401);
    response.end(JSON.stringify(token === 'Bearer good' ? { id: 'ann' } : {}));
  });
  await new Promise<void>((resolve) => { logto.listen(0, '127.0.0.1', resolve); });
  const url = `http://127.0.0.1:${(logto.address() as AddressInfo).port}`;
  assert.equal(await accountOf('good', url), 'ann');
  await refuses('sign_in_failed', accountOf('forged', url));
  await refuses('sign_in_failed', accountOf({ id: 'ann' }, url));
  await refuses('sign_in_failed', accountOf('two words', url));
  await refuses('sign_in_away', accountOf('odd', url));
  await refuses('sign_in_away', accountOf('down', url));
  await new Promise((resolve) => { logto.close(resolve); });
  await refuses('sign_in_away', accountOf('good', url));
});
