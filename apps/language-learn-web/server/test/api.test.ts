// The API end to end, against a real Postgres (the local one from docker-compose.dev.yml, in a
// database of its own that each run starts afresh) and a stand-in for Logto that knows two tokens.
//   npm run dev:db && npm test

import { strict as assert } from 'node:assert';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { after, before, test } from 'node:test';
import pg from 'pg';

const ADMIN_URL = process.env.TEST_ADMIN_URL ?? 'postgres://lingo:lingo-dev@127.0.0.1:55432/lingo';
const TEST_DB = 'lingo_test';
const API_PORT = 8799;
const LOGTO_PORT = 8798;
const API = `http://127.0.0.1:${API_PORT}/api`;
const TOKENS: Record<string, string> = { 'token-a': 'user-a', 'token-b': 'user-b' };

let logto: Server;
let api: ChildProcess;

before(async () => {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  await admin.query(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();

  logto = createServer((request, response) => {
    const token = request.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const id = TOKENS[token];
    response.writeHead(id ? 200 : 401, { 'content-type': 'application/json' });
    response.end(JSON.stringify(id ? { id, customData: {} } : { message: 'unauthorized' }));
  });
  await new Promise<void>((resolve) => logto.listen(LOGTO_PORT, '127.0.0.1', resolve));

  api = spawn(process.execPath, ['src/main.ts'], {
    env: {
      ...process.env,
      PORT: String(API_PORT),
      DATABASE_URL: ADMIN_URL.replace(/\/[^/]+$/, `/${TEST_DB}`),
      LOGTO_ACCOUNT_URL: `http://127.0.0.1:${LOGTO_PORT}/api/my-account`,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let tries = 0; ; tries++) {
    const ok = await fetch(`${API}/health`).then((response) => response.ok, () => false);
    if (ok) break;
    if (tries > 50) throw new Error('API did not start');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
});

after(async () => {
  api.kill('SIGTERM');
  await new Promise<void>((resolve) => logto.close(() => resolve()));
});

async function call(method: string, path: string, token: string | null, body?: unknown) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as any };
}

const progressOf = async (token: string) => (await call('GET', '/progress', token)).body;
const send = (token: string, ops: unknown[]) => call('POST', '/ops', token, { ops });

const NOW = Date.now();
// `en` tells the copies of a card apart.
const card = (wordId: string, updatedAt: number, en = wordId) => ({
  kind: 'card',
  card: { wordId, addedAt: NOW - 60_000, updatedAt, word: { en } },
});

test('a token Logto refuses, or none, is turned away', async () => {
  assert.equal((await call('GET', '/progress', null)).status, 401);
  assert.equal((await call('GET', '/progress', 'stolen')).status, 401);
  assert.equal((await call('POST', '/ops', 'stolen', { ops: [] })).status, 401);
});

test('a new learner starts empty and not yet imported', async () => {
  assert.deepEqual(await progressOf('token-a'), {
    imported: false,
    profile: { avatar: null, name: null, native: null },
    found: {},
    cards: [],
    tasks: {},
  });
});

test('changes come back, each scene counting its own finds', async () => {
  const taskId = randomUUID();
  const ops = [
    { kind: 'profile', at: NOW, avatar: 'bear', name: 'Berry', native: 'zh-TW' },
    { kind: 'found', scene: 'en/village', word: 'door', at: NOW },
    { kind: 'found', scene: 'en/village', word: 'apple', at: NOW },
    { kind: 'found', scene: 'en/hospital', word: 'door', at: NOW },
    card('apple', NOW),
    { kind: 'task', id: taskId, scene: 'en/village', task: 'buy-apples', at: NOW, detail: { fruit: 'apple', count: 4 } },
    { kind: 'imported' },
  ];
  assert.equal((await send('token-a', ops)).status, 200);
  // Sent again (the page wasn't sure the first one arrived): nothing changes.
  assert.equal((await send('token-a', ops)).status, 200);
  const progress = await progressOf('token-a');
  assert.equal(progress.imported, true);
  assert.deepEqual(progress.profile, { avatar: 'bear', name: 'Berry', native: 'zh-TW' });
  assert.deepEqual(
    Object.fromEntries(Object.entries(progress.found).map(([scene, words]) => [scene, [...(words as string[])].sort()])),
    { 'en/village': ['apple', 'door'], 'en/hospital': ['door'] },
  );
  assert.equal(progress.cards.length, 1);
  assert.equal(progress.cards[0].wordId, 'apple');
  assert.deepEqual(progress.tasks, { 'en/village': { 'buy-apples': 1 } });
});

test('the newest change to a card wins, and a removed card stays removed', async () => {
  await send('token-a', [card('pear', NOW, 'newer')]);
  // An older copy from another device arrives late.
  await send('token-a', [card('pear', NOW - 5000, 'older')]);
  let pear = (await progressOf('token-a')).cards.find((one: any) => one.wordId === 'pear');
  assert.equal(pear.word.en, 'newer');

  await send('token-a', [{ kind: 'uncard', word: 'pear', at: NOW + 1000 }]);
  await send('token-a', [card('pear', NOW + 500, 'stale')]);
  pear = (await progressOf('token-a')).cards.find((one: any) => one.wordId === 'pear');
  assert.equal(pear, undefined);

  // Saved again later: back in the word book.
  await send('token-a', [card('pear', NOW + 2000, 'again')]);
  pear = (await progressOf('token-a')).cards.find((one: any) => one.wordId === 'pear');
  assert.equal(pear.word.en, 'again');
});

test('an older profile change does not undo a newer one', async () => {
  await send('token-a', [{ kind: 'profile', at: NOW - 10_000, avatar: 'fox', name: null, native: 'zh-CN' }]);
  assert.deepEqual((await progressOf('token-a')).profile, { avatar: 'bear', name: 'Berry', native: 'zh-TW' });
});

test('a batch with anything malformed is refused whole', async () => {
  const before = await progressOf('token-a');
  const bad = [
    { kind: 'found', scene: 'en/village', word: 'cart', at: NOW },
    { kind: 'found', scene: 'village', word: 'cart', at: NOW },
  ];
  assert.equal((await send('token-a', bad)).status, 400);
  assert.equal((await send('token-a', [{ kind: 'found', scene: 'en/village', word: 'cart', at: NOW + 30 * 86_400_000 }])).status, 400);
  assert.equal((await send('token-a', [{ kind: 'profile', at: NOW, avatar: 'bear', name: '<script>', native: null }])).status, 400);
  assert.equal((await send('token-a', [{ kind: 'drop-tables' }])).status, 400);
  assert.equal((await call('POST', '/ops', 'token-a', { ops: new Array(501).fill({ kind: 'imported' }) })).status, 400);
  assert.deepEqual(await progressOf('token-a'), before);
});

test('one learner never sees another one’s progress', async () => {
  const progress = await progressOf('token-b');
  assert.deepEqual(progress.found, {});
  assert.deepEqual(progress.cards, []);
  assert.equal(progress.imported, false);
});
