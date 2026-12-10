// lingo's API at lingo.lab115.com/api (Traefik sends that path here; everything else on the domain
// is the static site). Two calls: read all of a learner's progress, and send changes.
//
//   GET  /api/progress   → Progress (src/progress.ts)
//   POST /api/ops        { ops: Op[] } → { ok: true }
//   GET  /api/health     → { ok: true } once the database answers
//
// Every call but health needs `Authorization: Bearer <the learner's Logto access token>`.
// Settings come from the environment: DATABASE_URL (required), PORT (8787), LOGTO_ACCOUNT_URL.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { AuthUnavailable, learnerOf, Unauthorized } from './auth.ts';
import { connect, migrate, transaction } from './db.ts';
import { applyOps, BadRequest, readOps, readProgress } from './progress.ts';

const PORT = Number(process.env.PORT ?? 8787);
const DATABASE_URL = process.env.DATABASE_URL;
// The biggest batch the page sends (500 ops, each with a card's word) stays well under this.
const MAX_BODY_BYTES = 512 * 1024;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const pool = connect(DATABASE_URL);
await migrate(pool);

class TooLarge extends Error {}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BadRequest('not JSON');
  }
}

function reply(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function route(request: IncomingMessage, response: ServerResponse): Promise<number> {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  if (request.method === 'GET' && path === '/api/health') {
    await pool.query('SELECT 1');
    reply(response, 200, { ok: true });
    return 200;
  }
  if (request.method === 'GET' && path === '/api/progress') {
    const learnerId = await learnerOf(request.headers.authorization);
    reply(response, 200, await readProgress(pool, learnerId));
    return 200;
  }
  if (request.method === 'POST' && path === '/api/ops') {
    const learnerId = await learnerOf(request.headers.authorization);
    const ops = readOps(await readJson(request));
    await transaction(pool, (client) => applyOps(client, learnerId, ops));
    reply(response, 200, { ok: true });
    return 200;
  }
  reply(response, 404, { error: 'not found' });
  return 404;
}

const server = createServer((request, response) => {
  const started = Date.now();
  route(request, response)
    .catch((error: unknown) => {
      // 401 only when Logto refused the token: the page then signs in again. Logto being away is
      // a 503, after which the page keeps its changes and tries later.
      const [status, message] =
        error instanceof Unauthorized ? [401, 'sign in again']
        : error instanceof AuthUnavailable ? [503, 'sign-in check unavailable']
        : error instanceof BadRequest ? [400, error.message]
        : error instanceof TooLarge ? [413, 'too large']
        : [500, 'server error'];
      if (status === 500 || status === 503) console.error(`${request.method} ${request.url}:`, error);
      if (!response.headersSent) reply(response, status, { error: message });
      return status;
    })
    .then((status) => {
      // No tokens or bodies in the log: just what was asked and how it went.
      console.log(`${request.method} ${request.url?.split('?')[0]} ${status} ${Date.now() - started}ms`);
    });
});

server.listen(PORT, () => console.log(`lingo-api listening on ${PORT}`));

// Coolify stops the old container with SIGTERM on each deploy: finish what's in flight first.
process.on('SIGTERM', () => {
  server.close(() => void pool.end().then(() => process.exit(0)));
  setTimeout(() => process.exit(0), 10_000).unref();
});
