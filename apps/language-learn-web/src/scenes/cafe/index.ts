// The café: one room on a street corner and the sidewalk in front of it. The counter runs
// across the back: Sam takes orders at the register, the pastry case is next to it, and Jo
// hands drinks over at the pickup counter at its east end; lids, sleeves, straws and napkins
// are on a counter under the east window, and the tables, a sofa and a row of stools fill the
// front. Only the back and side walls stand full height: the front is a low wall the camera
// looks over. Five tasks (dialogue.ts), done in any order; nothing says who the learner is.

import * as THREE from 'three';
import type { ConversationScript, EffectContext } from '../../engine/conversation';
import type { TaskInfo } from '../../engine/content';
import type { BuildContext, BuiltScene, Npc, SceneDefinition } from '../../engine/scene';
import { h } from '../../ui/dom';
import { arc, bounce, tween } from '../../world/anim';
import { buildFloor, buildWalls, chair, clock, floorLamp, picture, plant, sofa, table, trashCan, tree, type WallSpec } from '../../world/indoor';
import { buildNpc, type NpcBody } from '../../world/npc';
import type { BoxCollider, CircleCollider, Ground } from '../../world/player';
import { at, box, cylinder, mesh, tag, toon } from '../../world/toon';
import { content } from './content';
import {
  createRun,
  isTask,
  MILK_DRINKS,
  PASTRIES,
  PEOPLE,
  pickDistractors,
  taskDone,
  taskSteps,
  type Drink,
  type Extra,
  type Pastry,
  type Run,
  type TaskId,
} from './dialogue';
import { icon, type IconId } from './icons';
import * as props from './props';

// ── Layout (metres; north is −z) ─────────────────────────────────────────
const WEST = -6;
const EAST = 6;
const NORTH = -4;
const SOUTH = 4;
/** The far edge of the sidewalk; the street is beyond it. */
const CURB = 7.6;
/** The sidewalk runs past the shop on both sides. */
const SIDEWALK_HALF = 10;
const ENTRANCE_X = -3;
const ENTRANCE_HALF = 0.6;
const LOW_WALL = 0.5;
/** The service counter: its middle line, and its customer and staff sides. */
const COUNTER_Z = -1.7;
const COUNTER_FRONT = COUNTER_Z + 0.35;

function roomAt(_x: number, z: number): string {
  return z > SOUTH ? 'sidewalk' : 'cafe';
}

const ground: Ground = {
  heightAt: () => 0,
  isWalkable: (x, z) =>
    z > SOUTH ? Math.abs(x) < SIDEWALK_HALF - 0.2 && z < CURB - 0.2 : x > WEST + 0.2 && x < EAST - 0.2 && z > NORTH + 0.2,
  wordAt: (point) => roomAt(point.x, point.z),
  confine(position) {
    position.z = THREE.MathUtils.clamp(position.z, NORTH + 0.3, CURB - 0.3);
    const half = position.z > SOUTH ? SIDEWALK_HALF - 0.3 : EAST - 0.3;
    position.x = THREE.MathUtils.clamp(position.x, -half, half);
  },
};

const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z);

/** Where a cup sits relative to the right hand that holds it (yours, and other learners'):
 *  out to the side and below the fist, so the blocky arm doesn't hide it from the front or back. */
const HELD_CUP = { x: -0.12, y: -0.2, z: 0.04 };

// Where people are, and where the learner stands to talk to them.
const SPOTS = {
  sam: { at: v(-3.7, -2.45), talk: v(-3.7, -0.75) },
  jo: { at: v(1.7, -2.45), talk: v(1.7, -0.75) },
  // Alex sits facing the street at the table by the wide east window (south of the counter,
  // so not in the shot while talking to Jo); the free chair faces Alex.
  alex: { at: v(3.4, 2.13, props.CHAIR_SEAT), talk: v(2.5, 3.05) },
};
const ALEX_TABLE = v(3.4, 2.7);
const FREE_CHAIR = v(3.4, 3.27);
const STOOLS = [v(5.25, 1.25), v(5.25, 2.1), v(5.25, 2.95)];

const SPAWN = { x: ENTRANCE_X, z: 6.4, facing: Math.PI };

const WALLS: WallSpec[] = [
  // 0: north, behind the back counter, a small window at the east end.
  { from: [WEST, NORTH], to: [EAST, NORTH], openings: [{ at: 10.4, width: 1.4, kind: 'window', sill: 1.1 }] },
  // 1: west: the restroom door, and a window over the sofa.
  { from: [WEST, NORTH], to: [WEST, SOUTH], openings: [{ at: 3.4, width: 0.95, kind: 'door', top: 2.15 }, { at: 6.7, width: 1.8, kind: 'window' }] },
  // 2: east: a window over the counter with the lids and straws, a wide one over the stools.
  { from: [EAST, NORTH], to: [EAST, SOUTH], openings: [{ at: 2.0, width: 1.6, kind: 'window', sill: 1.15 }, { at: 6.15, width: 2.3, kind: 'window', sill: 1.15 }] },
  // No south wall: a low one (built below) leaves the room open to the camera.
];

function build(context: BuildContext): BuiltScene {
  const { scene, overlay, player, camera, quality } = context;
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];

  // ── Light, sky and the street ──
  scene.background = new THREE.Color('#dbe8ef');
  scene.fog = new THREE.Fog('#dbe8ef', 40, 100);
  overlay.fog = scene.fog;
  scene.add(new THREE.HemisphereLight('#eef2f8', '#d2c2a6', 1.35));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.1);
  sun.position.set(9, 22, 13);
  sun.castShadow = true;
  const mapSize = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  sun.target.position.set(0, 0, 1);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#eef3ff', 0.75);
  fill.position.set(-12, 14, -8);
  scene.add(fill);

  const grass = mesh(new THREE.PlaneGeometry(140, 140), toon('#a9c98f', { rim: false, brushScale: 0.3, brushStrength: 0.15 }), { castShadow: false });
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  scene.add(grass);
  const road = mesh(new THREE.PlaneGeometry(60, 4.2), toon('#7f848c', { rim: false }), { castShadow: false });
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.01, CURB + 2.1);
  scene.add(road);
  for (let x = -28; x < 30; x += 4) {
    const dash = mesh(new THREE.PlaneGeometry(2, 0.14), toon('#f2eee2', { rim: false }), { castShadow: false });
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, -0.005, CURB + 2.1);
    scene.add(dash);
  }

  // ── Floors: the café is the word for its floor ──
  scene.add(buildFloor(WEST, EAST, NORTH, SOUTH, { color: '#d6b088', line: '#bd946a', tile: [1.0, 0.16], stagger: true }));
  scene.add(buildFloor(-SIDEWALK_HALF, SIDEWALK_HALF, SOUTH, CURB, { color: '#ddd6c8', line: '#c8bfad', tile: [0.8, 0.8] }));

  // ── Walls ──
  const walls = buildWalls(WALLS, { color: '#f1e6d4', trim: '#8a5d40', glass: '#cfe5f3' });
  scene.add(walls.group);
  boxes.push(...walls.colliders);
  WALLS.forEach((spec, index) => {
    const cutaway = walls.cutaways[index];
    for (const part of [...cutaway.full.children, ...cutaway.stub.children]) if (part instanceof THREE.Mesh) tag(part, 'wall', 0.4);
    const framed = (spec.openings ?? []).slice().sort((a, b) => a.at - b.at).filter((opening) => opening.kind !== 'gap');
    framed.forEach((opening, frameIndex) => tag(walls.frames[index][frameIndex], opening.kind === 'door' ? 'restroom' : 'window', 2.2));
  });
  // The restroom's door, shut in its frame, with a sign over it.
  const restroomDoor = box(0.06, 2.08, 0.84, '#a77b58');
  restroomDoor.add(at(box(0.03, 0.03, 0.12, '#d8c7a8'), 0.05, -0.05, 0.3));
  scene.add(tag(at(restroomDoor, WEST + 0.02, 1.07, -0.6), 'restroom', 1.2));
  const hang = (index: number, object: THREE.Object3D, x: number, y: number, z: number, facing: number) => {
    object.position.set(x, y, z);
    object.rotation.y = facing;
    walls.mount(index, object);
    return object;
  };
  hang(1, tag(props.signPlate('Restroom', 0.6), 'sign', 0.3), WEST + 0.1, 2.42, -0.6, Math.PI / 2);

  // The front: a low wall either side of the doorway, a door frame, and the door open outward.
  const wallTop = '#8a5d40';
  for (const [from, to] of [[WEST, ENTRANCE_X - ENTRANCE_HALF], [ENTRANCE_X + ENTRANCE_HALF, EAST]]) {
    const length = to - from;
    const low = new THREE.Group();
    low.add(at(box(length, LOW_WALL, 0.22, '#f1e6d4'), 0, LOW_WALL / 2, 0));
    low.add(at(box(length + 0.04, 0.05, 0.3, wallTop), 0, LOW_WALL + 0.025, 0));
    scene.add(tag(at(low, (from + to) / 2, 0, SOUTH), 'wall', 0.7));
    boxes.push({ minX: from, maxX: to, minZ: SOUTH - 0.14, maxZ: SOUTH + 0.14 });
  }
  const doorway = new THREE.Group();
  for (const side of [-1, 1]) doorway.add(at(box(0.08, 2.3, 0.24, wallTop), side * (ENTRANCE_HALF + 0.04), 1.15, 0));
  doorway.add(at(box(ENTRANCE_HALF * 2 + 0.16, 0.08, 0.24, wallTop), 0, 2.3, 0));
  // The door, swung open onto the sidewalk against the wall to the west.
  const leaf = new THREE.Group();
  leaf.add(at(box(0.05, 2.1, 1.1, wallTop), 0, 1.05, 0));
  leaf.add(at(mesh(new THREE.PlaneGeometry(0.8, 1.5), new THREE.MeshBasicMaterial({ color: '#cfe5f3', side: THREE.DoubleSide }), { castShadow: false }), 0, 1.2, 0).rotateY(Math.PI / 2));
  leaf.children[1].position.x = 0.03;
  doorway.add(at(leaf, -ENTRANCE_HALF - 0.05, 0, 0.6));
  scene.add(tag(at(doorway, ENTRANCE_X, 0, SOUTH), 'door', 2.5));
  boxes.push({ minX: ENTRANCE_X - ENTRANCE_HALF - 0.12, maxX: ENTRANCE_X - ENTRANCE_HALF + 0.02, minZ: SOUTH, maxZ: SOUTH + 1.2 });

  /** Put something in the scene, turned, and (optionally) make it solid. */
  const place = <T extends THREE.Object3D>(object: T, x: number, z: number, facing = 0, solid?: [halfWidth: number, halfDepth: number] | number): T => {
    object.position.set(x, object.position.y, z);
    object.rotation.y = facing;
    scene.add(object);
    if (typeof solid === 'number') circles.push({ x, z, radius: solid });
    else if (solid) {
      const turned = Math.abs(Math.sin(facing)) > 0.7;
      const [halfX, halfZ] = turned ? [solid[1], solid[0]] : solid;
      boxes.push({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
    }
    return object;
  };
  /** Stand something on a surface `y` high. */
  const onTop = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number, facing = 0): T => {
    object.position.set(x, y, z);
    object.rotation.y = facing;
    scene.add(object);
    return object;
  };
  const world = (object: THREE.Object3D, local: THREE.Vector3) => {
    object.updateWorldMatrix(true, true);
    return object.localToWorld(local.clone());
  };

  // ── Outside ──
  place(tag(props.cafeSign(), 'sign', 2.4), -4.45, 4.75, 0, 0.12);
  place(tag(props.chalkboard(), 'chalkboard', 1.1), -1.4, 5.15, -0.3, [0.32, 0.22]);
  place(props.planter(2.6), -4.9 + 0.2, SOUTH + 0.35, 0, [1.3, 0.16]);
  place(props.planter(3.6), 1.4, SOUTH + 0.35, 0, [1.8, 0.16]);
  place(props.planter(3.0), 4.4, SOUTH + 0.35, 0, [1.5, 0.16]);
  for (const [x, z, height] of [[-8.6, 6.1, 3.4], [8.4, 6.2, 3.0], [-9.4, -1.5, 3.6], [9.2, 0.5, 3.3], [-3.5, -7.2, 3.2], [4.2, -7.4, 3.6]] as const) {
    scene.add(at(tree(height), x, 0, z));
  }
  for (const [x, z] of [[-7.6, 2.2], [7.5, -2.0], [7.4, 2.8]] as const) {
    const bush = mesh(new THREE.SphereGeometry(0.5, 12, 10), toon('#86b06a'));
    bush.scale.y = 0.7;
    scene.add(at(bush, x, 0.3, z));
  }

  // ── The back counter and the wall above it ──
  const BACK_Z = NORTH + 0.32;
  const backTop = 0.95;
  place(props.backBar(8.6), WEST + 4.3, BACK_Z, 0, [4.3, 0.32]);
  const machine = onTop(tag(props.espressoMachine(), 'espresso-machine', 0.7), -1.6, backTop, BACK_Z);
  onTop(tag(props.coffeeGrinder(), 'coffee-grinder', 0.75), -2.65, backTop, BACK_Z);
  onTop(tag(props.coffeeBeans(), 'coffee-beans', 0.45), -3.5, backTop, BACK_Z);
  onTop(tag(props.milkPitcher(), 'milk-pitcher', 0.25), -0.75, backTop, BACK_Z + 0.1);
  onTop(tag(props.mug('#f4efe6', '#6a4430'), 'mug', 0.25), 0.1, backTop, BACK_Z + 0.1);
  hang(0, tag(props.wallShelf(1.6), 'mug', 0.3), -4.2, 1.6, NORTH + 0.08, 0);
  hang(0, tag(props.menuBoard(), 'menu', 0.8), -1.0, 2.05, NORTH + 0.08, 0);
  hang(0, tag(clock(8, 40), 'clock', 0.35), 1.7, 2.05, NORTH + 0.1, 0);

  // ── The service counter: register, pastry case, pickup ──
  place(tag(props.counter(3.4, 1.0), 'counter', 1.15), -4.3, COUNTER_Z, 0, [1.7, 0.36]);
  place(tag(props.counter(1.6, 0.9), 'counter', 1.15), -1.8, COUNTER_Z, 0, [0.8, 0.36]);
  place(tag(props.counter(1.8, 1.0), 'counter', 1.15), -0.1, COUNTER_Z, 0, [0.9, 0.36]);
  place(tag(props.counter(1.8, 1.05), 'pickup-counter', 1.2), 1.7, COUNTER_Z, 0, [0.9, 0.36]);
  // The end of the counter, back to the wall, so the staff side stays the staff's.
  place(tag(props.counter(2.3, 1.0, 0.6), 'counter', 1.15), 2.9, NORTH + 1.15, Math.PI / 2, [1.15, 0.3]);
  const register = onTop(tag(props.cashRegister(), 'cash-register', 0.5), -3.85, 1.0, COUNTER_Z - 0.05);
  const reader = props.cardReader();
  onTop(tag(reader.group, 'card-reader', 0.3), -3.25, 1.0, COUNTER_FRONT - 0.13);
  onTop(tag(props.tipJar(), 'tip-jar', 0.3), -4.5, 1.0, COUNTER_FRONT - 0.13);
  const pastryCase = props.pastryCase(1.4);
  onTop(tag(pastryCase.group, 'pastry-case', 0.7), -1.8, 0.9, COUNTER_Z);
  for (const [id, items] of pastryCase.pastries) for (const item of items) tag(item, id, 0.15);
  // Where Sam puts what was ordered, and where Jo puts the drinks.
  const ORDER_SPOT = v(-2.95, COUNTER_FRONT - 0.2, 1.0);
  const PASTRY_SPOT = v(-2.9, COUNTER_FRONT - 0.2, 1.0);
  const PICKUP_SPOTS = [v(1.25, COUNTER_FRONT - 0.2, 1.05), v(1.7, COUNTER_FRONT - 0.2, 1.05), v(2.15, COUNTER_FRONT - 0.2, 1.05)];
  const pickupPost = new THREE.Group();
  pickupPost.add(at(cylinder(0.02, 0.02, 0.55, '#3a3533', 8), 0, 0.275, 0));
  pickupPost.add(at(props.signPlate('Pickup', 0.55), 0, 0.62, 0));
  onTop(tag(pickupPost, 'sign', 0.8), 2.45, 1.05, COUNTER_FRONT - 0.12);
  // Napkins by the register too, and a stack of cups by the espresso machine.
  onTop(tag(props.napkinDispenser(), 'napkin', 0.2), -5.4, 1.0, COUNTER_FRONT - 0.15);
  for (let i = 0; i < 3; i++) onTop(tag(props.paperCup('hot').group, 'cup', 0.2), -0.35 + i * 0.002, backTop + i * 0.054, BACK_Z + 0.12);

  // ── Lids, sleeves, straws, napkins…: on a counter carrying on east from the pickup counter
  // to the window, so they are in view while Jo asks you to go and get one. ──
  const SIDE_Z = COUNTER_Z;
  place(tag(props.counter(2.5, 0.95, 0.6), 'counter', 1.1), 4.7, SIDE_Z, 0, [1.25, 0.3]);
  const sideTop = 0.95;
  const extras = new Map<Extra, THREE.Object3D>();
  const sideItems: [string, THREE.Object3D, number][] = [
    ['lid', props.lidStack(), 3.8],
    ['sleeve', props.sleeveStack(), 4.1],
    ['straw', props.strawHolder(), 4.4],
    ['napkin', props.napkinDispenser(), 4.72],
    ['sugar', props.sugarJar(), 5.05],
    ['stirrer', props.stickCup('stirrer'), 5.3],
    ['spoon', props.stickCup('spoon'), 5.55],
  ];
  for (const [id, object, x] of sideItems) {
    onTop(tag(object, id, 0.3), x, sideTop, SIDE_Z + 0.05);
    if (id === 'lid' || id === 'sleeve' || id === 'straw' || id === 'napkin') extras.set(id, object);
  }
  place(tag(trashCan('#6b6f76'), 'trash-can', 0.6), EAST - 0.3, -0.6, 0, 0.22);
  place(tag(props.recyclingBin(), 'recycling-bin', 0.85), EAST - 0.3, -0.05, -Math.PI / 2, 0.24);

  // ── Seats ──
  const seatColour = '#c8553d';
  const frame = '#4a3a30';
  const twoSeats = (x: number, z: number, alongX: boolean) => {
    place(tag(table(0.75, 0.75, 0.75, '#e9dcc6', frame), 'table', 0.85), x, z, 0, [0.38, 0.38]);
    const offsets: [number, number, number][] = alongX ? [[-0.55, 0, Math.PI / 2], [0.55, 0, -Math.PI / 2]] : [[0, -0.55, 0], [0, 0.55, Math.PI]];
    return offsets.map(([dx, dz, facing]) => place(tag(chair(seatColour, frame), 'chair', 1.0), x + dx, z + dz, facing, [0.26, 0.26]));
  };
  twoSeats(-1.9, 0.8, false);
  twoSeats(-0.4, 2.6, true);
  twoSeats(1.1, 0.8, false);
  onTop(tag(props.mug('#c8553d', '#c99f72'), 'mug', 0.2), -1.75, 0.75, 0.7);
  onTop(tag(props.book('#8e6bb0'), 'book', 0.15), 1.0, 0.75, 0.95, 0.4);
  // Alex's table by the window: Alex on the north side, the free chair facing Alex.
  place(tag(table(0.75, 0.75, 0.75, '#e9dcc6', frame), 'table', 0.85), ALEX_TABLE.x, ALEX_TABLE.z, 0, [0.38, 0.38]);
  place(tag(chair(seatColour, frame), 'chair', 1.0), SPOTS.alex.at.x, SPOTS.alex.at.z - 0.02, 0, [0.26, 0.26]);
  const freeChair = place(tag(chair(seatColour, frame), 'chair', 1.0), FREE_CHAIR.x, FREE_CHAIR.z, Math.PI, [0.26, 0.26]);
  const jacket = props.jacketOnChair();
  freeChair.add(jacket);
  onTop(tag(props.laptop(), 'laptop', 0.25), ALEX_TABLE.x - 0.08, 0.75, ALEX_TABLE.z - 0.05);
  onTop(tag(props.mug('#f4efe6', '#6a4430'), 'mug', 0.2), ALEX_TABLE.x + 0.25, 0.75, ALEX_TABLE.z + 0.05);
  // The stools along the narrow counter under the wide east window.
  place(tag(table(2.6, 0.42, 1.05, '#e9dcc6', frame), 'counter', 1.15), EAST - 0.24, 2.1, Math.PI / 2, [1.3, 0.21]);
  const stools = STOOLS.map((spot) => place(tag(props.barStool(), 'stool', 0.95), spot.x, spot.z, Math.PI / 2, 0.2));
  // The sofa corner by the west window, the bookshelf, a lamp and plants.
  place(tag(sofa('#6f9cae', 1.8), 'sofa', 0.9), WEST + 0.48, 2.7, Math.PI / 2, [0.92, 0.42]);
  place(table(0.6, 0.45, 0.42, '#e9dcc6', frame), WEST + 1.45, 2.7, 0, [0.3, 0.23]);
  onTop(tag(props.book('#c8553d'), 'book', 0.15), WEST + 1.4, 0.42, 2.75, 0.3);
  place(tag(props.bookshelf(), 'bookshelf', 1.9), WEST + 0.2, 0.75, Math.PI / 2, [0.5, 0.18]);
  place(tag(floorLamp('#f2e3b0'), 'lamp', 1.7), WEST + 0.35, 3.7, 0, 0.2);
  place(tag(plant('#b3663f'), 'plant', 1.0), EAST - 0.45, SOUTH - 0.4, 0, 0.3);
  place(tag(plant('#6f8fb0'), 'plant', 1.0), -1.95, SOUTH - 0.4, 0, 0.3);
  hang(1, picture(0.9, 0.6, (ctx, w, hgt) => {
    ctx.fillStyle = '#f6efe2';
    ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = '#b3663f';
    ctx.beginPath();
    ctx.ellipse(w / 2, hgt * 0.55, w * 0.22, hgt * 0.3, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f6efe2';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w * 0.4, hgt * 0.35);
    ctx.quadraticCurveTo(w * 0.52, hgt * 0.55, w * 0.6, hgt * 0.75);
    ctx.stroke();
  }), WEST + 0.1, 1.75, 1.6, Math.PI / 2);

  // ── The people ──
  const playerHead = new THREE.Vector3();
  const lookTarget = (spot: THREE.Vector3) => () => {
    playerHead.copy(player.position).setY(player.position.y + player.eyeHeight);
    return context.isTalking() || playerHead.distanceTo(spot) < 6 ? playerHead : camera.position;
  };
  const sam = buildNpc({ who: 'sam', height: 1.62, pose: 'counter', lookTarget: lookTarget(SPOTS.sam.at) });
  const jo = buildNpc({ who: 'jo', height: 1.72, pose: 'counter', lookTarget: lookTarget(SPOTS.jo.at) });
  const alex = buildNpc({ who: 'alex', height: 1.7, pose: 'counter', seated: true, lookTarget: lookTarget(SPOTS.alex.at) });
  const bodies: [NpcBody, THREE.Vector3][] = [[sam, SPOTS.sam.at], [jo, SPOTS.jo.at], [alex, SPOTS.alex.at]];
  for (const [body, spot] of bodies) {
    body.group.position.copy(spot);
    scene.add(body.group);
  }
  circles.push({ x: SPOTS.alex.at.x, z: SPOTS.alex.at.z, radius: 0.3 });

  // ── The tasks ──
  let activeTask: TaskId | null = null;
  let run: Run = createRun();
  const card = new OrderCard(context.ui);
  const curtainElement = h('div', { class: 'cut', hidden: true }, h('p', { class: 'cut__text' }));
  context.ui.append(curtainElement);
  /** The drink in the learner's hand, kept after the task until the next one starts. */
  let heldCup: props.PaperCup | null = null;
  /** The cup Jo has just put on the pickup counter. */
  let counterCup: props.PaperCup | null = null;
  /** What is in the cup on the pickup counter. */
  let counterDrink: Drink | null = null;
  let calls = 0;
  /** Where the learner gets down to, after sitting. */
  let getDownTo: { at: THREE.Vector3; facing: number } | null = null;

  const blink = async (change: () => void) => {
    curtainElement.querySelector('.cut__text')!.textContent = '';
    curtainElement.hidden = false;
    curtainElement.classList.add('is-on', 'is-quick');
    await wait(260);
    change();
    curtainElement.classList.remove('is-on');
    await wait(300);
    curtainElement.classList.remove('is-quick');
    curtainElement.hidden = true;
  };

  const cupFor = (drink: Drink) => props.paperCup(drink.temp, props.DRINK_COLOUR[drink.id], drink.size === 'small' ? 0.12 : drink.size === 'medium' ? 0.14 : 0.16);
  const holdCup = (cup: props.PaperCup | null) => {
    heldCup = cup;
    if (cup) {
      cup.group.position.set(HELD_CUP.x, HELD_CUP.y, HELD_CUP.z);
      cup.group.rotation.set(0, 0, 0);
      cup.group.scale.setScalar(1);
    }
    player.wear(cup?.group ?? null);
  };

  const applyTask = (task: TaskId | null) => {
    activeTask = task;
    reader.setPaid(false);
    jacket.visible = task === 'find-seat' && run.seatTaken;
    calls = 0;
    counterCup = null;
    counterDrink = null;
    if (task) holdCup(null);
    card.update(task, run);
  };

  const effects = makeEffects();

  const script = (task?: TaskInfo): ConversationScript => {
    const current: TaskId = task && isTask(task.id) ? task.id : 'order-drink';
    run = createRun();
    applyTask(current);
    const thisRun = run;
    return {
      steps: taskSteps(current, run, pickDistractors(run, Math.random)),
      effects,
      done: taskDone(current, run),
      taskDetail: thisRun,
      onStart: () => card.show(),
      onStop: () => {
        card.hide();
        void (async () => {
          if (player.isPerched) await player.getDown(getDownTo?.at ?? player.position, getDownTo?.facing);
          getDownTo = null;
          jacket.visible = false;
          activeTask = null;
          reader.setPaid(false);
        })();
      },
    };
  };

  function makeEffects(): Record<string, (effect: EffectContext) => Promise<void>> {
    const hand = () => player.handPosition(new THREE.Vector3());
    const fly = async (object: THREE.Object3D, to: THREE.Vector3, height = 0.3, seconds = 0.6) => {
      scene.attach(object);
      await arc(object, to, height, seconds);
    };
    /** Something appears on a counter with a little pop. */
    const pop = async (object: THREE.Object3D, spot: THREE.Vector3) => {
      object.position.copy(spot);
      scene.add(object);
      await tween(0.25, (t) => object.scale.setScalar(Math.max(0.01, t)));
    };
    const money = () => box(0.26, 0.008, 0.12, '#8fbf7f');
    return {
      'set-cup': async ({ track }) => {
        const cup = track(run.here ? props.mug() : props.paperCup(run.drink.temp, props.DRINK_COLOUR[run.drink.id]).group);
        sam.nod();
        await pop(cup, ORDER_SPOT);
      },
      'tap-card': async ({ current, track }) => {
        await player.reach();
        if (!current()) return;
        const bankCard = track(box(0.15, 0.006, 0.095, '#4f86c6'));
        bankCard.position.copy(hand());
        await fly(bankCard, world(reader.group, v(0, 0.11, 0.25)), 0.25, 0.5);
        if (!current()) return;
        reader.setPaid(true);
        bounce(reader.group);
        await wait(300);
        bankCard.visible = false;
      },
      'pay-cash': async ({ current, track }) => {
        await player.reach();
        if (!current()) return;
        const bill = track(money());
        bill.position.copy(hand());
        await fly(bill, world(register, v(0, 0.12, 0.18)), 0.3, 0.55);
        if (!current()) return;
        bill.visible = false;
        bounce(register);
        const flights: Promise<void>[] = [];
        for (let i = 0; i < 3; i++) {
          const coin = track(cylinder(0.032, 0.032, 0.008, '#e2b84f', 10));
          coin.position.copy(world(register, v(0, 0.14, 0.18)));
          scene.add(coin);
          flights.push(wait(i * 120).then(() => arc(coin, hand(), 0.3, 0.5)).then(() => void (coin.visible = false)));
        }
        await Promise.all(flights);
      },
      number: async ({ current, track }) => {
        const slip = track(props.receipt(run.number));
        slip.position.copy(world(register, v(0, 0.12, 0.2)));
        scene.add(slip);
        card.revealNumber(run.number);
        await fly(slip, hand(), 0.3, 0.6);
        if (!current()) return;
        slip.visible = false;
      },
      'take-pastry': async ({ track }) => {
        const pastry = track(props.makePastry(run.pastry));
        const from = pastryCase.pastries.get(run.pastry)![0];
        pastry.position.copy(world(from, v(0, 0, 0)));
        scene.add(pastry);
        await fly(pastry, PASTRY_SPOT, 0.35, 0.6);
        takenPastry = pastry;
      },
      warm: async () => {
        if (run.warm && takenPastry) bounce(takenPastry);
      },
      'set-pastry': async ({ current, track }) => {
        if (!takenPastry) return;
        if (run.here) {
          const dish = track(props.plate());
          await pop(dish, PASTRY_SPOT);
          takenPastry.position.y = PASTRY_SPOT.y + 0.027;
          bounce(takenPastry);
          return;
        }
        const bag = track(paperBag());
        await pop(bag, PASTRY_SPOT.clone().add(v(0.25, 0)));
        if (!current()) return;
        await arc(takenPastry, bag.position.clone().add(v(0, 0, 0.24)), 0.2, 0.4);
        takenPastry.visible = false;
        bounce(bag);
      },
      call: async ({ track }) => {
        // The calls before the learner's are other people's drinks.
        const own = calls >= run.calls.length;
        const drink: Drink = own ? run.drink : otherDrink(calls);
        calls++;
        const cup = cupFor(drink);
        track(cup.group);
        counterCup = cup;
        counterDrink = drink;
        jo.nod();
        await pop(cup.group, PICKUP_SPOTS[(calls - 1) % PICKUP_SPOTS.length]);
      },
      'call-gone': async ({ current }) => {
        const cup = counterCup;
        if (!cup) return;
        // Someone else comes for it: it slides off along the counter.
        await arc(cup.group, cup.group.position.clone().add(v(1.2, 0.3)), 0.2, 0.5);
        if (!current()) return;
        cup.group.visible = false;
      },
      'wrong-drink': async ({ track }) => {
        const cup = cupFor(run.wrongDrink);
        track(cup.group);
        counterCup = cup;
        counterDrink = run.wrongDrink;
        jo.nod();
        await pop(cup.group, PICKUP_SPOTS[1]);
      },
      remake: async ({ current, track }) => {
        // Jo turns to the machine, makes a new one, and puts it down instead of the wrong one.
        await tween(0.4, (t) => (jo.group.rotation.y = Math.PI * t));
        if (!current()) return;
        bounce(machine);
        await wait(900);
        if (!current()) return;
        if (counterCup) counterCup.group.visible = false;
        await tween(0.4, (t) => (jo.group.rotation.y = Math.PI * (1 - t)));
        const cup = cupFor(run.fixDrink);
        track(cup.group);
        counterCup = cup;
        counterDrink = run.fixDrink;
        await pop(cup.group, PICKUP_SPOTS[1]);
      },
      'hand-drink': async ({ current }) => {
        const cup = counterCup;
        if (!cup) return;
        await player.reach();
        if (!current()) return;
        await fly(cup.group, hand(), 0.25, 0.5);
        if (!current()) return;
        // The cup that flew is tracked, so it goes when the conversation ends; the one that
        // stays in the hand after the task is a fresh copy of it, untracked.
        cup.group.visible = false;
        const kept = cupFor(counterDrink ?? run.drink);
        if (run.drink.temp === 'hot' || activeTask === 'fix-order') kept.setLid(true);
        holdCup(kept);
        counterCup = null;
      },
      'take-extra': async ({ current, track }) => {
        const source = extras.get(run.extra);
        if (!source) return;
        const piece = track(run.extra === 'napkin' ? box(0.22, 0.015, 0.22, '#ffffff') : run.extra === 'straw' ? cylinder(0.009, 0.009, 0.36, '#5aa56b', 6) : run.extra === 'sleeve' ? box(0.25, 0.015, 0.11, '#b88a5a') : cylinder(0.09, 0.09, 0.02, '#ffffff', 16));
        piece.position.copy(world(source, v(0, 0, 0.3)));
        scene.add(piece);
        await fly(piece, hand(), 0.35, 0.6);
        if (!current()) return;
        piece.visible = false;
        if (heldCup) {
          if (run.extra === 'lid') heldCup.setLid(true);
          if (run.extra === 'sleeve') heldCup.setSleeve(true);
          if (run.extra === 'straw') heldCup.setStraw(true);
          bounce(heldCup.group);
        }
      },
      'sit-chair': async () => {
        getDownTo = { at: SPOTS.alex.talk, facing: Math.atan2(SPOTS.alex.at.x - SPOTS.alex.talk.x, SPOTS.alex.at.z - SPOTS.alex.talk.z) };
        player.stop();
        await player.perchOn(v(FREE_CHAIR.x, FREE_CHAIR.z + 0.02, props.CHAIR_SEAT), Math.PI);
      },
      'sit-stool': async ({ current }) => {
        // The stool nearest the learner.
        const stool = stools.slice().sort((a, b) => a.position.distanceTo(player.position) - b.position.distanceTo(player.position))[0];
        const beside = v(stool.position.x - 0.6, stool.position.z);
        getDownTo = { at: beside, facing: Math.PI / 2 };
        await blink(() => player.place(beside.x, beside.z, Math.PI / 2));
        if (!current()) return;
        await player.perchOn(v(stool.position.x, stool.position.z, props.STOOL_SEAT), Math.PI / 2);
      },
    };
  }
  let takenPastry: THREE.Object3D | null = null;

  /** Someone else's drink, for the calls before the learner's. */
  const otherDrink = (index: number): Drink => {
    const ids = ['americano', 'latte', 'tea', 'mocha'] as const;
    const id = ids[(run.number + index) % ids.length];
    return { id, size: 'medium', temp: index % 2 ? 'iced' : 'hot', milk: MILK_DRINKS.includes(id) ? 'whole-milk' : null };
  };

  // ── People the learner talks to ──
  const portraitOr = (portrait: boolean, wide: [THREE.Vector3, THREE.Vector3], tall: [THREE.Vector3, THREE.Vector3]) => {
    const [position, target] = portrait ? tall : wide;
    return { position, target };
  };
  const makeNpc = (id: keyof typeof PEOPLE, body: NpcBody, wordId: string, talkCamera: Npc['talkCamera']): Npc => ({
    id: PEOPLE[id].id,
    rig: body,
    position: SPOTS[id].at,
    talkSpot: SPOTS[id].talk.clone(),
    talkCamera,
    bubble: `Talk to ${PEOPLE[id].name}`,
    wordId,
    conversation: script,
  });
  const npcs: Npc[] = [
    // Wide enough for the pastry case too: the food task points at things in it.
    makeNpc('sam', sam, 'barista', (portrait) => portraitOr(portrait, [v(-1.4, 2.1, 2.4), v(-2.75, -1.8, 1.0)], [v(-1.9, 2.8, 3.1), v(-2.8, -1.8, 0.95)])),
    // Wide enough for the counter with the lids and straws, east of the pickup counter.
    makeNpc('jo', jo, 'barista', (portrait) => portraitOr(portrait, [v(0.7, 1.5, 2.5), v(2.9, -1.8, 1.0)], [v(0.9, 2.4, 3.2), v(2.7, -1.8, 0.95)])),
    // From straight in front of Alex (over the low front wall): Alex turns to the learner,
    // who stands to the west of the free chair, off the line between the camera and Alex.
    makeNpc('alex', alex, 'customer', (portrait) => portraitOr(portrait, [v(3.6, 5.3, 2.3), v(3.1, 2.3, 0.9)], [v(3.5, 5.8, 3.0), v(3.1, 2.4, 0.85)])),
  ];

  applyTask(null);

  // Dev builds only: stand by whoever gives a task, e.g. lingoCafe.goto('pick-up').
  if (import.meta.env.DEV) {
    (window as unknown as { lingoCafe?: unknown }).lingoCafe = {
      goto(task: TaskId) {
        const spot = SPOTS[task === 'find-seat' ? 'alex' : task.startsWith('order') ? 'sam' : 'jo'].talk;
        player.place(spot.x, spot.z + 0.6, Math.PI);
        context.snapCamera();
      },
    };
  }

  return {
    ground,
    circles,
    boxes,
    spawn: SPAWN,
    startCamera: new THREE.Vector3(12, 14, 24),
    camera: {
      back: 4.4,
      up: 2.5,
      side: 0.8,
      distance: 9,
      minPolarAngle: 0.2,
      maxPolarAngle: 1.32,
      fov: { landscape: 46, portrait: 62 },
    },
    labelAtHit: new Map(['cafe', 'sidewalk', 'wall', 'window', 'door', 'restroom', 'counter', 'pickup-counter', 'menu'].map((id) => [id, 0.35] as [string, number])),
    noBounce: new Set(['cafe', 'sidewalk', 'wall', 'window', 'door', 'restroom', 'counter', 'pickup-counter', 'menu', 'sign', 'clock', 'bookshelf', 'sofa', 'pastry-case', 'espresso-machine']),
    groundWords: new Set(['cafe', 'sidewalk']),
    npcs,
    nav: { minX: -SIDEWALK_HALF, maxX: SIDEWALK_HALF, minZ: NORTH, maxZ: CURB },
    cutaways: walls.cutaways,
    // Other learners see the drink in their hand.
    carrying: () => ({ wrist: heldCup && player.wornItem === heldCup.group ? 'coffee' : undefined }),
    prop: (kind: string): THREE.Object3D | null => {
      if (kind !== 'coffee') return null;
      const cup = props.paperCup('hot');
      cup.setLid(true);
      cup.setSleeve(true);
      cup.group.position.set(HELD_CUP.x, HELD_CUP.y, HELD_CUP.z);
      return cup.group;
    },
  };
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** A paper bag for a pastry to go. Base on y = 0. */
function paperBag(): THREE.Group {
  const bag = new THREE.Group();
  bag.add(at(box(0.16, 0.2, 0.1, '#c9a46c'), 0, 0.1, 0));
  bag.add(at(box(0.16, 0.03, 0.06, '#b8935c'), 0, 0.215, 0));
  return bag;
}

/** The order card in the corner: what to order, as pictures, and the order number. */
class OrderCard {
  private readonly element: HTMLElement;
  private readonly items: HTMLElement;
  private number: HTMLElement | null = null;

  constructor(ui: HTMLElement) {
    this.items = h('div', { class: 'shopping__items order__items' });
    this.element = h('aside', { class: 'shopping order', hidden: true, 'aria-label': 'Your order' }, h('p', { class: 'shopping__title' }, 'Your order'), this.items);
    ui.append(this.element);
  }

  update(task: TaskId | null, run: Run): void {
    const pictures: IconId[] = [];
    const drink = (of: Drink) => {
      pictures.push(`drink:${of.id}`, `size:${of.size}`, `temp:${of.temp}`);
      if (of.milk) pictures.push(`milk:${of.milk}`);
    };
    this.number = null;
    const children: HTMLElement[] = [];
    if (task === 'order-drink') {
      drink(run.drink);
      pictures.push(run.here ? 'place:here' : 'place:to-go', run.pay === 'card' ? 'pay:card' : 'pay:cash');
      this.number = h('span', { class: 'order__number is-unknown' }, '#?');
    } else if (task === 'order-food') {
      pictures.push(`pastry:${run.pastry}`, run.warm ? 'warm:yes' : 'warm:no', run.here ? 'place:here' : 'place:to-go', run.pay === 'card' ? 'pay:card' : 'pay:cash');
    } else if (task === 'pick-up') {
      this.number = h('span', { class: 'order__number' }, `#${run.number}`);
      drink(run.drink);
      pictures.push(`extra:${run.extra}`);
    } else if (task === 'fix-order') {
      drink(run.fixDrink);
    }
    if (this.number && task === 'pick-up') children.push(this.number);
    for (const id of pictures) children.push(h('img', { src: icon(id), alt: '' }));
    if (this.number && task === 'order-drink') children.push(this.number);
    this.items.replaceChildren(...children);
    this.element.dataset.empty = String(children.length === 0);
  }

  revealNumber(number: number): void {
    if (!this.number) return;
    this.number.textContent = `#${number}`;
    this.number.classList.remove('is-unknown');
  }

  show(): void {
    this.element.hidden = this.element.dataset.empty === 'true';
  }

  hide(): void {
    this.element.hidden = true;
  }
}

// Every pastry is in the case (the type import keeps PASTRIES and Pastry in step).
const _pastries: readonly Pastry[] = PASTRIES;
void _pastries;

const cafe: SceneDefinition = {
  content,
  intro: {
    title: ['Corner', ' Café'],
    sub: 'Five tasks at a café, in English. No lessons: just tap whatever you see.',
    steps: [
      'Tap the ground to walk there (or use WASD on a computer); drag, or swipe with two fingers on a trackpad, to look around',
      'Tap things and people to hear their English names and save cards; underlined words in conversations can be tapped too',
      'Pick a task in the list at the top left and talk to the person it names, in any order: order a drink, order something to eat, pick up your drink, fix a wrong order, find a seat',
    ],
    enter: 'Walk into the café',
  },
  canvasLabel: '3D café: tap the ground to walk, tap anything to hear its English name',
  build,
};

export default cafe;
