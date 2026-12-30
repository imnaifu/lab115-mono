// Star Trade's API. The page is static files, or an app shell on another origin, so it signs in
// with a token of its own (no cookies) and may call from the origins in ALLOWED_ORIGINS.
//
//   GET  /api/health
//   POST /api/join              → { token }   a new anonymous player
//   POST /api/link              { token: a Logto access token, leave? } → Linked (api-types.ts): keeps the ship in an account
//   POST /api/signout           → {}   this browser forgets the ship, which stays in its account
//   GET  /api/state             → State (api-types.ts)
//   GET  /api/board?season=now|last → Board
//   GET  /api/history?planet=… → History
//   POST /api/{depart,sell,crate,auto,upgrade,reset,tutorial,summary,loan,name,look}  → State after the move
//
// Environment: DATABASE_URL (required), PORT (8797), ALLOWED_ORIGINS (comma separated), LOGTO_ACCOUNT_URL (for tests).

import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { accountOf, link, signOut } from './account.ts';
import { connect, migrate, transaction } from './db.ts';
import {
  boardFor, borrow, cleanName, historyFor, depart, finishTutorial, openCrate, readSummary, Refused, resetShip, sell, setAutoSell, stateFor, upgrade, type Departure, type Player, type Turn,
} from './game.ts';
import { LOOKS, SHIP_NAME_LENGTH, SHIP_NAMES } from './rules.ts';
import { ensureSeason, tick } from './world.ts';

const PORT = Number(process.env.PORT ?? 8797);
const DATABASE_URL = process.env.DATABASE_URL;
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean));
const MAX_BODY_BYTES = 4096;
const TICK_MS = 60_000;
const JOINS_PER_HOUR = 20;
const LINKS_PER_HOUR = 60;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}
const pool = connect(DATABASE_URL);
// An idle connection dropped by the database is replaced on the next query; it mustn't end the server.
pool.on('error', (error) => console.error('database connection:', error.message));
await migrate(pool);

class HttpError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'too_large');
    chunks.push(chunk as Buffer);
  }
  if (!size) return {};
  try {
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch { /* falls through to the refusal */ }
  throw new HttpError(400, 'bad_json');
}
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

function deviceOf(request: IncomingMessage): string {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.authorization ?? '')?.[1];
  if (!token) throw new HttpError(401, 'join_first');
  return hashOf(token);
}
async function playerOf(request: IncomingMessage): Promise<Player> {
  const { rows } = await pool.query<Player>('UPDATE players SET seen_at = now() WHERE id = (SELECT player_id FROM devices WHERE token_hash = $1) RETURNING id, kind, name, look, tutorial', [deviceOf(request)]);
  if (!rows[0]) throw new HttpError(401, 'join_first');
  return rows[0];
}

// New players and sign-ins per address in the current hour. Kept in memory: enough to stop a loop, not a determined cheat.
let counts = new Map<string, number>();
setInterval(() => { counts = new Map(); }, 3_600_000).unref();
function limit(request: IncomingMessage, what: string, most: number): void {
  // Behind Cloudflare the proxy only sees Cloudflare's address, shared by many people, so its own header
  // comes first. Otherwise the proxy appends the real address last; anything before it is the caller's claim.
  const address = String(request.headers['cf-connecting-ip'] ?? request.headers['x-forwarded-for'] ?? request.socket.remoteAddress).split(',').at(-1)!.trim();
  const count = (counts.get(`${what} ${address}`) ?? 0) + 1;
  counts.set(`${what} ${address}`, count);
  if (count > most) throw new HttpError(429, 'too_many');
}
async function join(request: IncomingMessage): Promise<{ token: string }> {
  limit(request, 'join', JOINS_PER_HOUR);
  const token = randomBytes(32).toString('hex');
  await transaction(pool, async (client) => {
    const { rows } = await client.query<{ id: string }>("INSERT INTO players (kind, name) VALUES ('human', $1) RETURNING id", [`${SHIP_NAMES[Math.floor(Math.random() * SHIP_NAMES.length)]}-${100 + Math.floor(Math.random() * 900)}`]);
    await client.query('INSERT INTO devices (token_hash, player_id) VALUES ($1, $2)', [hashOf(token), rows[0].id]);
  });
  return { token };
}

async function rename(player: Player, value: unknown): Promise<void> {
  await pool.query('UPDATE players SET name = $2 WHERE id = $1', [player.id, cleanName(value, SHIP_NAME_LENGTH)]);
}

async function repaint(player: Player, look: unknown): Promise<void> {
  if (!Number.isInteger(look) || (look as number) < 0 || (look as number) >= LOOKS) throw new Refused('bad_look');
  await pool.query('UPDATE players SET look = $2 WHERE id = $1', [player.id, look]);
}

const MOVES: Record<string, (turn: Turn, player: Player, body: Record<string, unknown>) => Promise<void>> = {
  depart: (turn, player, body) => depart(pool, turn, player, body as Departure),
  sell: (turn, player, body) => sell(pool, turn, player, body.ship, body.good),
  crate: (turn, player, body) => openCrate(pool, turn, player, body.ship),
  auto: (turn, player, body) => setAutoSell(pool, turn, player, body.ship, body.mode),
  upgrade: (turn, player, body) => upgrade(pool, turn, player, body.ship, body.craft),
  reset: (turn, player, body) => resetShip(pool, turn, player, body.ship),
  tutorial: (_turn, player) => finishTutorial(pool, player),
  summary: (turn, player, body) => readSummary(pool, turn, player, body.season),
  loan: (turn, player) => borrow(pool, turn, player),
  name: (_turn, player, body) => rename(player, body.name),
  look: (_turn, player, body) => repaint(player, body.look),
};

async function answer(request: IncomingMessage): Promise<unknown> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const action = url.pathname.replace(/^\/api\//, '');
  if (request.method === 'GET' && action === 'health') {
    await pool.query('SELECT 1');
    return { ok: true };
  }
  if (request.method === 'POST' && action === 'join') return join(request);
  if (request.method === 'POST' && action === 'link') {
    limit(request, 'link', LINKS_PER_HOUR);
    const device = deviceOf(request);
    const { token, leave } = await readBody(request);
    // A browser the server doesn't know joins first, so ask before spending the sign-in on it.
    await playerOf(request);
    return link(pool, device, await accountOf(token), leave === true);
  }
  if (request.method === 'POST' && action === 'signout') { await signOut(pool, deviceOf(request)); return {}; }
  const isMove = request.method === 'POST' && Object.hasOwn(MOVES, action);
  if (!isMove && !(request.method === 'GET' && ['state', 'board', 'history'].includes(action))) throw new HttpError(404, 'not_found');

  const player = await playerOf(request);
  const body = isMove ? await readBody(request) : {};
  const turnNow = async (): Promise<Turn> => {
    const now = new Date();
    return { season: await ensureSeason(pool, now, Math.random), now, random: Math.random };
  };
  const turn = await turnNow();
  if (action === 'board') return boardFor(pool, turn.season, player, url.searchParams.get('season') === 'last' ? 'last' : 'now');
  if (action === 'history') return historyFor(pool, turn, player, url.searchParams.get('planet'));
  if (isMove) await MOVES[action](turn, player, body);
  return stateFor(pool, await turnNow(), player);
}

function reply(request: IncomingMessage, response: ServerResponse, status: number, body?: unknown): void {
  const origin = request.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.setHeader('access-control-allow-origin', origin);
    response.setHeader('access-control-allow-headers', 'authorization, content-type');
    response.setHeader('vary', 'origin');
  }
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

const server = createServer((request, response) => {
  if (request.method === 'OPTIONS') return reply(request, response, 204);
  answer(request).then(
    (body) => reply(request, response, 200, body),
    (error: unknown) => {
      const status = error instanceof HttpError ? error.status : error instanceof Refused ? 409 : 500;
      if (status === 500) console.error(`${request.method} ${request.url?.split('?')[0]}:`, error);
      if (!response.headersSent) reply(request, response, status, { error: status === 500 ? 'server_error' : (error as Error).message });
    });
});

// One tick at a time: a slow one delays the next instead of overlapping it.
let stopping = false;
async function keepTicking(): Promise<void> {
  while (!stopping) {
    const started = Date.now();
    await tick(pool, new Date()).catch((error: unknown) => console.error('tick:', error));
    await new Promise((resolve) => { setTimeout(resolve, Math.max(1000, TICK_MS - (Date.now() - started))).unref(); });
  }
}
server.listen(PORT, () => {
  console.log(`shardbay-api listening on ${PORT}`);
  void keepTicking();
});

process.on('SIGTERM', () => {
  stopping = true;
  server.close(() => void pool.end().then(() => process.exit(0)));
  setTimeout(() => process.exit(0), 10_000).unref();
});
