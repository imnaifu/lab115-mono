// Bots for trying multiplayer locally: each signs in to the local Nakama (docker-compose.yml here,
// which lets "logto_bot-<n>" in without Logto), joins a scene's room the way the site does, and
// walks a slow circle near the spawn, now and then standing still.
//   node tools/multiplayer/bots.mjs [scene=en/village] [count=3]
// Then open http://localhost:5190/en/village?mp=local in the browser. Ctrl-C stops them.

import { Client } from '@heroiclabs/nakama-js';

const scene = process.argv[2] ?? 'en/village';
const count = Number(process.argv[3] ?? 3);
// Where each scene's learners start (scenes/*/index.ts), to circle round.
const CENTRES = { 'en/village': { x: 1.6, z: 5.2, radius: 2.4 }, 'en/hospital': { x: -6, z: 4.5, radius: 1.4 } };
const centre = CENTRES[scene] ?? { x: 0, z: 0, radius: 2 };
const AVATARS = ['woman-a', 'woman-b', 'woman-c', 'man-a', 'man-b', 'man-c'];
const NAMES = ['Amy', 'Ben', 'Chloe', 'Dan', 'Ella', 'Finn', 'Grace', 'Hugo', 'Ivy', 'Jack'];
const OP_MOVE = 1;
const OP_LOOK = 2;

const client = new Client('survivors-lab115', '127.0.0.1', '7350', false);

async function startBot(index) {
  const session = await client.authenticateCustom(`logto_bot-${index}`, true);
  const joined = await client.rpc(session, 'lingo_join', { scene });
  const matchId = joined.payload.match_id;
  if (!matchId) throw new Error(`bot ${index}: ${JSON.stringify(joined.payload)}`);
  const socket = client.createSocket(false, false);
  await socket.connect(session, false);
  socket.ondisconnect = () => console.log(`bot ${index} disconnected`);
  await socket.joinMatch(matchId);
  const look = { name: NAMES[index % NAMES.length], avatar: AVATARS[index % AVATARS.length], outfit: 'traveller' };
  await socket.sendMatchState(matchId, OP_LOOK, JSON.stringify(look));
  console.log(`bot ${index} (${look.name}, ${look.avatar}) in ${matchId}`);

  // Two metres a second round the circle (walking is 2.5), stopping for a few seconds in ten.
  let angle = (index / count) * Math.PI * 2;
  let tick = 0;
  return setInterval(() => {
    tick++;
    const standing = tick % 100 >= 70;
    if (!standing) angle += 2 / centre.radius / 10;
    if (standing && tick % 10 !== 0) return;
    const x = centre.x + Math.cos(angle) * centre.radius;
    const z = centre.z + Math.sin(angle) * centre.radius;
    // Facing along the circle (atan2(dx, dz), as player.ts).
    const facing = Math.atan2(-Math.sin(angle), Math.cos(angle));
    void socket.sendMatchState(matchId, OP_MOVE, JSON.stringify({ x, y: 0, z, f: facing, m: standing ? 0 : 1 }));
  }, 100);
}

for (let i = 0; i < count; i++) await startBot(i);
