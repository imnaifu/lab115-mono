// The home page's background: a little country railway station. The learner's character stands
// on the platform; behind them a train waits under the station's nameboard. Built from
// code like the scenes, with the village's sky, clouds, hills and trees, so the station looks like
// part of the same world. Nothing here is tappable: the page's panels do the work.

import * as THREE from 'three';
import { onFrame } from '../world/anim';
import type { Quality } from '../world/renderer';
import { at, blob, box, cylinder, glow, mesh, seededRandom, sphere, textTexture, toon } from '../world/toon';
import { buildClouds, buildSky, HAZE, SUN_DIRECTION } from '../scenes/village/environment';
import { buildRidges } from '../scenes/village/terrain';
import { fluffyTree } from '../scenes/village/trees';

/** Height of the platform's top: where the learner stands. */
export const PLATFORM_TOP = 0.55;
/** The track's centre line (z). The platform runs from its edge (TRACK_EDGE) towards the camera. */
const TRACK_Z = -5.2;
const TRACK_EDGE = -3.4;
/** Platform furniture: painted iron, as on old country stations. */
const IRON = '#3d6b5a';
const LENGTH = 140;
/** On the nameboard. */
const STATION_NAME = 'Lingo';

export interface Station {
  scene: THREE.Scene;
  /** Drawn after the outline pass (nothing yet; the renderer wants one). */
  overlay: THREE.Scene;
  /** Things the learner glances at now and then. */
  sights: THREE.Vector3[];
}

export function buildStation(quality: Quality): Station {
  const scene = new THREE.Scene();
  const overlay = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, 0.0033);
  overlay.fog = scene.fog;
  scene.background = HAZE;

  // Same light as the village: blue sky fill, green bounce, warm low sun from the left.
  scene.add(new THREE.HemisphereLight('#b3cdee', '#8c9a64', 1.12));
  const sun = new THREE.DirectionalLight('#ffe2b8', 2.55);
  sun.castShadow = true;
  const mapSize = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 90 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  sun.position.copy(SUN_DIRECTION).multiplyScalar(40).add(new THREE.Vector3(2, 0, -2));
  sun.target.position.set(2, 0, -2);
  scene.add(sun, sun.target);

  scene.add(buildSky(), buildClouds(), buildRidges());
  const ground = mesh(new THREE.PlaneGeometry(900, 900), toon('#a5bd6f'), { castShadow: false });
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  scene.add(ground);

  scene.add(buildTrack(), buildPlatform(), buildTrain(), buildBuilding(), buildFence(), buildCountryside());
  const board = buildNameBoard();
  const clock = buildClock();
  scene.add(board, clock);
  for (const x of [-4.4, 6.4]) scene.add(at(lamp(), x, PLATFORM_TOP, -2.3));
  scene.add(at(bench(), -3.1, PLATFORM_TOP, -1.6));
  // The learner's luggage, by their feet: they're off somewhere.
  const bag = suitcase();
  bag.rotation.y = -0.35;
  bag.scale.setScalar(0.78);
  scene.add(at(bag, 0.8, PLATFORM_TOP, 0.65));
  scene.add(at(planter(seededRandom(4)), 5.6, PLATFORM_TOP, -1.2));
  scene.add(at(planter(seededRandom(7)), -3.4, PLATFORM_TOP, 1.4));

  return {
    scene,
    overlay,
    sights: [
      new THREE.Vector3(board.position.x, PLATFORM_TOP + 1.95, board.position.z),
      new THREE.Vector3(clock.position.x, PLATFORM_TOP + 3, clock.position.z),
      new THREE.Vector3(-4, 2.2, TRACK_Z),
      new THREE.Vector3(12, 2, TRACK_Z),
    ],
  };
}

// ── Track ─────────────────────────────────────────────────────────────

function buildTrack(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(mesh(new THREE.BoxGeometry(LENGTH, 0.2, 3.6), toon('#a39a8c'), { castShadow: false }), 0, 0.1, TRACK_Z));
  // Sleepers: one instanced mesh, every 0.75 m.
  const spacing = 0.75;
  const count = Math.floor(LENGTH / spacing);
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.08, 2.5), toon('#7b5d45'), count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    matrix.makeTranslation(-LENGTH / 2 + i * spacing, 0.24, TRACK_Z);
    sleepers.setMatrixAt(i, matrix);
  }
  sleepers.receiveShadow = true;
  group.add(sleepers);
  for (const side of [-1, 1]) group.add(at(box(LENGTH, 0.12, 0.09, '#8f979e'), 0, 0.34, TRACK_Z + side * 0.72));
  return group;
}

// ── Platform ──────────────────────────────────────────────────────────

function buildPlatform(): THREE.Group {
  const group = new THREE.Group();
  const depth = 12;
  // Big paving slabs: a faint grid painted on the top.
  const paving = textTexture(
    (ctx, width, height) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#ebe5d9';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, width, height);
    },
    128,
    128,
  );
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
  paving.repeat.set(LENGTH / 1.6, depth / 1.6);
  // Kept mid-toned: the sunlit platform fills much of the picture.
  const slab = mesh(new THREE.BoxGeometry(LENGTH, PLATFORM_TOP, depth), toon('#c9bfac', { map: paving }), { castShadow: false });
  group.add(at(slab, 0, PLATFORM_TOP / 2, TRACK_EDGE + depth / 2));
  // The edge: a pale coping stone and the yellow line to stand behind.
  group.add(at(box(LENGTH, 0.07, 0.5, '#ddd5c4'), 0, PLATFORM_TOP + 0.035, TRACK_EDGE + 0.25));
  group.add(at(box(LENGTH, 0.012, 0.13, '#efc04a'), 0, PLATFORM_TOP + 0.006, TRACK_EDGE + 0.78));
  return group;
}

// ── Train ─────────────────────────────────────────────────────────────

const CREAM = '#f3ead8';
const GLASS = '#34546b';

/** One coach (or the engine's body), centred on x = 0, sides facing ±z. */
function coach(length: number, body: string, stripe: string): THREE.Group {
  const group = new THREE.Group();
  const width = 2.8;
  const front = width / 2;
  group.add(at(box(length - 0.8, 0.35, 2.3, '#3c4148'), 0, 0.62, 0));
  // Two bogies of two wheels on each side.
  for (const bogie of [-1, 1]) {
    for (const wheel of [-0.55, 0.55]) {
      for (const side of [-1, 1]) {
        const tyre = cylinder(0.36, 0.36, 0.14, '#2f3338', 18);
        tyre.rotation.x = Math.PI / 2;
        group.add(at(tyre, bogie * (length / 2 - 1.6) + wheel, 0.42, side * 0.8));
      }
    }
  }
  group.add(at(box(length, 1.0, width, body), 0, 1.3, 0));
  group.add(at(box(length, 1.5, width, CREAM), 0, 2.55, 0));
  group.add(at(box(length + 0.02, 0.13, width + 0.02, stripe), 0, 1.82, 0));
  // Roof: a cylinder along the coach, squashed flat; its lower half is inside the body.
  const roof = mesh(new THREE.CylinderGeometry(1.42, 1.42, length - 0.05, 24), toon('#66717a'));
  roof.rotation.z = Math.PI / 2;
  roof.scale.set(0.26, 1, 1);
  group.add(at(roof, 0, 3.3, 0));
  // Windows down the side the camera sees, and a door at each end.
  const doorX = length / 2 - 0.95;
  const windows = Math.max(1, Math.floor((length - 3.6) / 1.55));
  for (let i = 0; i < windows; i++) {
    const x = -((windows - 1) * 1.55) / 2 + i * 1.55;
    group.add(at(box(1.15, 0.82, 0.06, GLASS), x, 2.6, front));
  }
  for (const end of [-1, 1]) {
    group.add(at(box(0.92, 2.1, 0.05, stripe), end * doorX, 1.9, front + 0.005));
    group.add(at(box(0.5, 0.62, 0.07, GLASS), end * doorX, 2.55, front + 0.01));
  }
  return group;
}

function buildTrain(): THREE.Group {
  const train = new THREE.Group();
  const teal = '#3f7f8c';
  // Standing at the left of the platform with its last coach just behind the learner, so the
  // fields and sky stay open on the right. The engine is at the far (left) end, out of sight.
  const lastCoach = -7.4;
  for (const x of [lastCoach - 9.2, lastCoach]) train.add(at(coach(8.8, teal, '#2f6470'), x, 0, 0));
  // The back of the last coach: a door, and the red tail lamps.
  const tail = lastCoach + 4.4 + 0.01;
  train.add(at(box(0.05, 2.1, 0.92, '#2f6470'), tail, 1.9, 0));
  train.add(at(box(0.06, 0.62, 0.5, GLASS), tail + 0.005, 2.55, 0));
  for (const side of [-1, 1]) train.add(at(mesh(new THREE.SphereGeometry(0.1, 10, 8), glow('#ff6b5a')), tail + 0.04, 1.05, side * 1.05));
  const engineX = lastCoach - 9.2 - 4.4 - 0.2 - 3.8;
  const engineLength = 7.6;
  const engine = at(coach(engineLength, '#cf5a4b', '#a9463b'), engineX, 0, 0);
  const noseX = engineLength / 2;
  const nose = sphere(1.4, '#cf5a4b', 24, 16);
  nose.scale.set(0.95, 0.9, 1);
  engine.add(at(nose, noseX, 1.95, 0));
  const windscreen = box(0.08, 0.7, 2.0, GLASS);
  windscreen.rotation.z = -0.55;
  engine.add(at(windscreen, noseX + 0.78, 2.6, 0));
  for (const side of [-1, 1]) engine.add(at(mesh(new THREE.SphereGeometry(0.13, 12, 8), glow('#fff3c4')), noseX + 1.22, 1.45, side * 0.62));
  // Turned round: its nose leads off to the left.
  engine.rotation.y = Math.PI;
  train.add(engine);
  // Gangways between the coaches.
  for (const x of [lastCoach - 4.6, lastCoach - 13.8]) train.add(at(box(0.5, 2.3, 1.8, '#3c4148'), x, 2.05, 0));
  train.position.z = TRACK_Z;
  return train;
}

// ── Station building ──────────────────────────────────────────────────

function buildBuilding(): THREE.Group {
  const group = new THREE.Group();
  const width = 4.6;
  const depth = 4.2;
  const height = 3.1;
  group.add(at(box(width + 0.12, 0.55, depth + 0.12, '#b97a5e'), 0, 0.275, 0));
  group.add(at(box(width, height, depth, '#f2e6cf'), 0, height / 2, 0));
  // Gable roof, ridge running front to back.
  const shape = new THREE.Shape();
  const overhang = 0.35;
  shape.moveTo(-width / 2 - overhang, 0);
  shape.lineTo(width / 2 + overhang, 0);
  shape.lineTo(0, 1.5);
  shape.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(shape, { depth: depth + overhang * 2, bevelEnabled: false });
  roofGeometry.translate(0, 0, -(depth + overhang * 2) / 2);
  group.add(at(mesh(roofGeometry, toon('#c95c4b')), 0, height, 0));
  group.add(at(box(0.42, 1.0, 0.42, '#a86a52'), -1.0, height + 1.1, -0.8));
  // Front: door, a window, and the ticket office sign.
  const front = depth / 2;
  group.add(at(box(0.95, 2.0, 0.06, '#5c7f6e'), 0.95, 1.0 + 0.3, front + 0.03));
  group.add(at(box(0.5, 0.5, 0.07, GLASS), 0.95, 1.85, front + 0.04));
  group.add(at(box(1.2, 0.95, 0.06, '#ffffff'), -1.05, 1.75, front + 0.03));
  group.add(at(box(1.04, 0.8, 0.07, GLASS), -1.05, 1.75, front + 0.04));
  const sign = textTexture(
    (ctx, w, h) => {
      ctx.fillStyle = IRON;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fbf6ea';
      ctx.font = '700 64px Nunito, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Tickets', w / 2, h / 2 + 3);
    },
    512,
    128,
  );
  group.add(at(mesh(new THREE.BoxGeometry(1.6, 0.4, 0.08), [toon(IRON), toon(IRON), toon(IRON), toon(IRON), toon('#ffffff', { map: sign }), toon(IRON)]), 0.95, 2.75, front + 0.06));
  // Side: two windows towards the platform.
  for (const z of [-0.9, 0.9]) {
    group.add(at(box(0.06, 0.95, 1.1, '#ffffff'), width / 2 + 0.03, 1.75, z));
    group.add(at(box(0.07, 0.8, 0.94, GLASS), width / 2 + 0.04, 1.75, z));
  }
  group.position.set(-7.6, PLATFORM_TOP, -1.2);
  return group;
}

// ── Platform furniture ────────────────────────────────────────────────

/** The station's nameboard on two posts: white enamel, an iron-green border and the name. (The
 *  scenes are on the page's own departures board, so this one doesn't list them again.) */
function buildNameBoard(): THREE.Group {
  const group = new THREE.Group();
  const width = 1.9;
  const height = 0.62;
  const face = textTexture(
    (ctx, w, h) => {
      const scale = w / width;
      ctx.fillStyle = '#fbf8f0';
      ctx.fillRect(0, 0, w, h);
      // The painted border, inset like on an enamel sign.
      ctx.strokeStyle = IRON;
      ctx.lineWidth = 0.045 * scale;
      const inset = 0.07 * scale;
      ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      ctx.fillStyle = IRON;
      ctx.font = `800 ${Math.round(0.3 * scale)}px Nunito, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(STATION_NAME, w / 2, h / 2 + 0.02 * scale);
    },
    1024,
    Math.round((1024 * height) / width),
  );
  const top = PLATFORM_TOP + 2.25;
  for (const side of [-1, 1]) group.add(at(cylinder(0.05, 0.06, top - PLATFORM_TOP, IRON, 10), side * (width / 2 - 0.2), PLATFORM_TOP + (top - PLATFORM_TOP) / 2, 0));
  group.add(at(box(width + 0.1, height + 0.1, 0.08, IRON), 0, top - height / 2, 0));
  group.add(at(mesh(new THREE.PlaneGeometry(width, height), toon('#ffffff', { map: face, rim: false }), { castShadow: false }), 0, top - height / 2, 0.042));
  // Between the character and the departures board hung on the page's right.
  group.position.set(0.9, 0, -2.4);
  return group;
}

/** A station clock on a post, showing the learner's own time. */
function buildClock(): THREE.Group {
  const group = new THREE.Group();
  const height = PLATFORM_TOP + 2.55;
  group.add(at(cylinder(0.06, 0.08, height - PLATFORM_TOP, IRON, 10), 0, PLATFORM_TOP + (height - PLATFORM_TOP) / 2, 0));
  const rim = cylinder(0.42, 0.42, 0.16, IRON, 32);
  rim.rotation.x = Math.PI / 2;
  group.add(at(rim, 0, height, 0));
  const dial = textTexture(
    (ctx, w, h) => {
      ctx.fillStyle = '#fbf6ea';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2f3542';
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const long = i % 3 === 0;
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(angle);
        ctx.fillRect(-(long ? 5 : 3), -h / 2 + 14, long ? 10 : 6, long ? 30 : 18);
        ctx.restore();
      }
    },
    256,
    256,
  );
  group.add(at(mesh(new THREE.CircleGeometry(0.36, 32), toon('#ffffff', { map: dial, rim: false }), { castShadow: false }), 0, height, 0.085));
  const hand = (length: number, thickness: number) => {
    const pivot = at(new THREE.Group(), 0, height, 0.1);
    pivot.add(at(box(thickness, length, 0.02, '#2f3542'), 0, length / 2 - 0.04, 0));
    group.add(pivot);
    return pivot;
  };
  const hours = hand(0.2, 0.04);
  const minutes = hand(0.3, 0.028);
  onFrame(() => {
    const now = new Date();
    const minute = now.getMinutes() + now.getSeconds() / 60;
    minutes.rotation.z = -(minute / 60) * Math.PI * 2;
    hours.rotation.z = -(((now.getHours() % 12) + minute / 60) / 12) * Math.PI * 2;
  });
  group.position.set(-2.2, 0, -2.7);
  return group;
}

function lamp(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.05, 0.08, 3.0, IRON, 10), 0, 1.5, 0));
  group.add(at(box(0.34, 0.06, 0.34, IRON), 0, 3.02, 0));
  group.add(at(mesh(new THREE.BoxGeometry(0.26, 0.36, 0.26), glow('#ffeab0')), 0, 3.23, 0));
  const cap = cylinder(0.01, 0.26, 0.2, IRON, 4);
  cap.rotation.y = Math.PI / 4;
  group.add(at(cap, 0, 3.51, 0));
  return group;
}

function suitcase(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.62, 0.48, 0.24, '#e0874f'), 0, 0.3, 0));
  // Leather straps and corners.
  for (const x of [-0.17, 0.17]) group.add(at(box(0.05, 0.49, 0.25, '#9b5a36'), x, 0.3, 0));
  group.add(at(box(0.2, 0.04, 0.05, '#5c3b29'), 0, 0.58, 0));
  for (const x of [-0.08, 0.08]) group.add(at(box(0.03, 0.06, 0.04, '#5c3b29'), x, 0.55, 0));
  for (const x of [-0.24, 0.24]) group.add(at(sphere(0.035, '#3c4148', 8, 6), x, 0.035, 0.08));
  // A travel sticker on the front.
  group.add(at(mesh(new THREE.CircleGeometry(0.07, 16), toon('#f5c84c')), -0.02, 0.32, 0.122));
  return group;
}

function bench(): THREE.Group {
  const group = new THREE.Group();
  const wood = '#b07a4f';
  group.add(at(box(1.7, 0.07, 0.46, wood), 0, 0.45, 0));
  group.add(at(box(1.7, 0.07, 0.05, wood), 0, 0.68, -0.22));
  group.add(at(box(1.7, 0.07, 0.05, wood), 0, 0.86, -0.22));
  for (const x of [-0.7, 0.7]) {
    group.add(at(box(0.06, 0.45, 0.42, IRON), x, 0.225, 0));
    group.add(at(box(0.06, 0.5, 0.05, IRON), x, 0.7, -0.24));
  }
  return group;
}

function planter(random: () => number): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(1.1, 0.5, 0.5, '#9a6a4c'), 0, 0.25, 0));
  for (let i = 0; i < 4; i++) group.add(at(blob(0.22 + random() * 0.06, i % 2 ? '#6f9845' : '#7da34d', 1, 0.05, random), -0.36 + i * 0.24, 0.6, (random() - 0.5) * 0.12));
  const flowers = ['#f2a7b8', '#f5d06a', '#ffffff', '#e98a6a'];
  for (let i = 0; i < 7; i++) group.add(at(sphere(0.05, flowers[i % flowers.length], 8, 6), -0.45 + random() * 0.9, 0.78 + random() * 0.08, (random() - 0.5) * 0.3));
  return group;
}

// ── Beyond the track ──────────────────────────────────────────────────

function buildFence(): THREE.Group {
  const group = new THREE.Group();
  const z = TRACK_Z - 2.6;
  for (const y of [0.35, 0.7]) group.add(at(box(LENGTH, 0.06, 0.04, '#f4efe4'), 0, y, z));
  const spacing = 0.32;
  const count = Math.floor(LENGTH / spacing);
  const pickets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.9, 0.04), toon('#f4efe4'), count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    matrix.makeTranslation(-LENGTH / 2 + i * spacing, 0.45, z + 0.03);
    pickets.setMatrixAt(i, matrix);
  }
  pickets.castShadow = true;
  group.add(pickets);
  return group;
}

function buildCountryside(): THREE.Group {
  const group = new THREE.Group();
  const random = seededRandom(31);
  // Trees in a loose band across the fields, far enough back to leave sky over them.
  for (let i = 0; i < 30; i++) {
    const x = -50 + random() * 100;
    const z = TRACK_Z - 16 - random() * 30;
    const tree = fluffyTree(random, 0.8 + random() * 0.6);
    tree.rotation.y = random() * Math.PI * 2;
    group.add(at(tree, x, 0, z));
  }
  for (let i = 0; i < 18; i++) {
    const bush = blob(0.5 + random() * 0.5, random() > 0.5 ? '#7da34d' : '#6a9142', 1, 0.08, random);
    bush.scale.y = 0.7;
    group.add(at(bush, -40 + random() * 80, 0.2, TRACK_Z - 3.4 - random() * 8));
  }
  return group;
}
