// The hospital: having a baby, from the front desk to going home. One floor with five rooms
// off a hallway (labor, delivery, nursery on the north side; the lobby and the recovery room
// on the south), the entrance and an ambulance outside. The learner is the mother; six
// conversations take her through it in order (dialogue.ts), and between them she walks from
// room to room herself. Two cuts skip time: the hours after the epidural, and the days
// before going home.

import * as THREE from 'three';
import type { ConversationScript, EffectContext } from '../../engine/conversation';
import type { BuildContext, BuiltScene, Npc, Objective, SceneDefinition } from '../../engine/scene';
import { h } from '../../ui/dom';
import { arc, bounce, ease, tween } from '../../world/anim';
import {
  buildFloor,
  buildWalls,
  cabinet,
  chair,
  clock,
  curtain,
  picture,
  plant,
  rug,
  sink,
  sofa,
  table,
  television,
  trashCan,
  tree,
  type FloorStyle,
  type WallSpec,
} from '../../world/indoor';
import type { NpcBody } from '../../world/npc';
import type { BoxCollider, CircleCollider, Ground } from '../../world/player';
import { at, box, glow, mesh, tag, toon } from '../../world/toon';
import { content } from './content';
import { babyWords, createRun, NAMES, PEOPLE, STAGE_PERSON, STAGES, stageDone, stageSteps, WEIGHTS, type Run } from './dialogue';
import { buildStaff, type StaffId } from './people';
import * as props from './props';

// ── Layout (metres; north is -z) ─────────────────────────────────────────
const WEST = -10;
const EAST = 10;
const NORTH = -7;
const HALL_NORTH = -1.3;
const HALL_SOUTH = 1.3;
const SOUTH = 7;
const PLAZA_SOUTH = 11.6;
const LABOR_EAST = -3.4;
const DELIVERY_EAST = 3.4;
const LOBBY_EAST = 2;
const ENTRANCE_X = -6;

function roomAt(x: number, z: number): string {
  if (z > SOUTH) return 'sidewalk';
  if (z > HALL_SOUTH) return x < LOBBY_EAST ? 'lobby' : 'recovery-room';
  if (z > HALL_NORTH) return 'hallway';
  return x < LABOR_EAST ? 'labor-room' : x < DELIVERY_EAST ? 'delivery-room' : 'nursery';
}

const ROOM_WORDS = ['lobby', 'hallway', 'labor-room', 'delivery-room', 'nursery', 'recovery-room', 'sidewalk'];

const ground: Ground = {
  heightAt: () => 0,
  isWalkable: (x, z) => x > WEST + 0.2 && x < EAST - 0.2 && z > NORTH + 0.2 && z < PLAZA_SOUTH - 0.2,
  wordAt: (point) => roomAt(point.x, point.z),
  confine(position) {
    position.x = THREE.MathUtils.clamp(position.x, WEST + 0.3, EAST - 0.3);
    position.z = THREE.MathUtils.clamp(position.z, NORTH + 0.3, PLAZA_SOUTH - 0.3);
  },
};

const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z);

// Where people stand, and where the learner stands to talk to them.
const SPOTS = {
  linda: { at: v(-0.15, 4.6), facing: -Math.PI / 2, talk: v(-1.85, 4.6) },
  mayaLabor: { at: v(-5.25, -5.1), facing: -Math.PI / 2, talk: v(-5.9, -3.7) },
  lee: { at: v(-4.55, -4.5), facing: -Math.PI / 2 - 0.3, talk: v(-5.75, -4.1) },
  // Either side of the delivery bed, turned a little toward the room, so neither stands
  // between the talk camera and the bed.
  grace: { at: v(-1.15, -5.0), facing: Math.PI / 2 - 0.4, talk: v(-0.5, -3.3) },
  patel: { at: v(1.1, -4.9), facing: -Math.PI / 2 + 0.4 },
  brown: { at: v(7.0, -5.75), facing: -Math.PI / 2, talk: v(5.75, -5.4) },
  mayaRecovery: { at: v(6.9, 2.85), facing: -0.3, talk: v(5.85, 4.3) },
};

// The two time cuts drop the learner here.
const DELIVERY_START = { x: -0.5, z: -3.3, facing: Math.PI };
const GOING_HOME = { x: ENTRANCE_X, z: 9.3, facing: 0 };
const SPAWN = { x: ENTRANCE_X, z: 10.2, facing: Math.PI };

const WALLS: WallSpec[] = [
  // 0–2: north outside wall, a window in each room.
  { from: [WEST, NORTH], to: [LABOR_EAST, NORTH], openings: [{ at: 3.3, width: 1.8, kind: 'window' }] },
  { from: [LABOR_EAST, NORTH], to: [DELIVERY_EAST, NORTH], openings: [{ at: 3.4, width: 1.8, kind: 'window' }] },
  { from: [DELIVERY_EAST, NORTH], to: [EAST, NORTH], openings: [{ at: 3.3, width: 1.8, kind: 'window' }] },
  // 3–5: west outside wall.
  { from: [WEST, NORTH], to: [WEST, HALL_NORTH], openings: [{ at: 2.0, width: 1.4, kind: 'window' }] },
  { from: [WEST, HALL_NORTH], to: [WEST, HALL_SOUTH] },
  { from: [WEST, HALL_SOUTH], to: [WEST, SOUTH], openings: [{ at: 3.0, width: 1.6, kind: 'window' }] },
  // 6–8: east outside wall.
  { from: [EAST, NORTH], to: [EAST, HALL_NORTH], openings: [{ at: 1.2, width: 1.2, kind: 'window' }] },
  { from: [EAST, HALL_NORTH], to: [EAST, HALL_SOUTH] },
  { from: [EAST, HALL_SOUTH], to: [EAST, SOUTH], openings: [{ at: 4.5, width: 1.4, kind: 'window' }] },
  // 9–10: south outside wall, with the entrance.
  { from: [WEST, SOUTH], to: [LOBBY_EAST, SOUTH], openings: [{ at: 1.5, width: 1.4, kind: 'window' }, { at: ENTRANCE_X - WEST, width: 2.2, kind: 'door', top: 2.3 }, { at: 8.6, width: 1.8, kind: 'window' }] },
  { from: [LOBBY_EAST, SOUTH], to: [EAST, SOUTH], openings: [{ at: 4.0, width: 2.0, kind: 'window' }] },
  // 11–13: the hallway's north side, a door into each room (and the nursery's viewing window).
  { from: [WEST, HALL_NORTH], to: [LABOR_EAST, HALL_NORTH], openings: [{ at: 4.6, width: 1.4, kind: 'door' }] },
  { from: [LABOR_EAST, HALL_NORTH], to: [DELIVERY_EAST, HALL_NORTH], openings: [{ at: 3.4, width: 1.6, kind: 'door' }] },
  { from: [DELIVERY_EAST, HALL_NORTH], to: [EAST, HALL_NORTH], openings: [{ at: 1.8, width: 1.4, kind: 'door' }, { at: 4.7, width: 2.4, kind: 'interior-window', sill: 0.85, top: 2.0 }] },
  // 14–15: the hallway's south side: open to the lobby, a door to the recovery room.
  { from: [WEST, HALL_SOUTH], to: [LOBBY_EAST, HALL_SOUTH], openings: [{ at: ENTRANCE_X - WEST, width: 4.0, kind: 'gap' }] },
  { from: [LOBBY_EAST, HALL_SOUTH], to: [EAST, HALL_SOUTH], openings: [{ at: 2.0, width: 1.4, kind: 'door' }] },
  // 16–18: between rooms.
  { from: [LABOR_EAST, NORTH], to: [LABOR_EAST, HALL_NORTH] },
  { from: [DELIVERY_EAST, NORTH], to: [DELIVERY_EAST, HALL_NORTH] },
  { from: [LOBBY_EAST, HALL_SOUTH], to: [LOBBY_EAST, SOUTH] },
];

const OBJECTIVES: string[] = [
  'Check in with Linda at the front desk',
  'Cross the hallway to the labor room and find Nurse Maya',
  'Dr. Lee, the anesthesiologist, is here: talk to him by the bed',
  'The baby is coming! Talk to Grace, the midwife',
  'Carry the baby to the nursery and find Dr. Brown',
  'Go across the hallway to the recovery room and find Nurse Maya',
];

function build(context: BuildContext): BuiltScene {
  const { scene, overlay, player, camera, quality } = context;
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];

  // ── Light, sky and the ground outside ──
  scene.background = new THREE.Color('#d6e6f0');
  scene.fog = new THREE.Fog('#d6e6f0', 45, 110);
  overlay.fog = scene.fog;
  scene.add(new THREE.HemisphereLight('#e4eef8', '#cdbfa6', 1.35));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.1);
  sun.position.set(9, 22, 13);
  sun.castShadow = true;
  const mapSize = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  sun.target.position.set(0, 0, 2);
  scene.add(sun, sun.target);
  // A soft fill from the other side, so walls facing away from the sun aren't grey.
  const fill = new THREE.DirectionalLight('#eef3ff', 0.75);
  fill.position.set(-12, 14, -8);
  scene.add(fill);

  const grass = mesh(new THREE.PlaneGeometry(160, 160), toon('#a9c98f', { rim: false, brushScale: 0.3, brushStrength: 0.15 }), { castShadow: false });
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  scene.add(grass);
  const road = mesh(new THREE.PlaneGeometry(60, 4.2), toon('#7f848c', { rim: false }), { castShadow: false });
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.01, PLAZA_SOUTH + 2.3);
  scene.add(road);
  for (let x = -28; x < 30; x += 4) {
    const dash = mesh(new THREE.PlaneGeometry(2, 0.14), toon('#f2eee2', { rim: false }), { castShadow: false });
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, -0.005, PLAZA_SOUTH + 2.3);
    scene.add(dash);
  }

  // ── Floors: each room its own, and the room is the word for its floor ──
  const floors: [number, number, number, number, FloorStyle][] = [
    [WEST, LOBBY_EAST, HALL_SOUTH, SOUTH, { color: '#ece4d4', line: '#d9cdb7', tile: [0.6, 0.6] }],
    [WEST, EAST, HALL_NORTH, HALL_SOUTH, { color: '#dfe6e8', line: '#c6d1d5', tile: [0.5, 0.5] }],
    [WEST, LABOR_EAST, NORTH, HALL_NORTH, { color: '#dcc29c', line: '#c7a981', tile: [1.2, 0.18], stagger: true }],
    [LABOR_EAST, DELIVERY_EAST, NORTH, HALL_NORTH, { color: '#d8e9e5', line: '#c0d7d1', tile: [0.5, 0.5] }],
    [DELIVERY_EAST, EAST, NORTH, HALL_NORTH, { color: '#f5e8c8', line: '#e6d4a8', tile: [0.4, 0.4] }],
    [LOBBY_EAST, EAST, HALL_SOUTH, SOUTH, { color: '#d7bc94', line: '#c2a47a', tile: [1.2, 0.18], stagger: true }],
    [WEST, EAST, SOUTH, PLAZA_SOUTH, { color: '#ddd6c8', line: '#c8bfad', tile: [0.8, 0.8] }],
  ];
  for (const [minX, maxX, minZ, maxZ, look] of floors) scene.add(buildFloor(minX, maxX, minZ, maxZ, look));

  // ── Walls ──
  const walls = buildWalls(WALLS, { color: '#e6efe9', trim: '#8fa8a0', glass: '#cfe5f3' });
  scene.add(walls.group);
  boxes.push(...walls.colliders);
  // Tag every piece: plain wall, and each opening's frame as a window, a door or the entrance.
  WALLS.forEach((spec, index) => {
    const cutaway = walls.cutaways[index];
    for (const part of [...cutaway.full.children, ...cutaway.stub.children]) if (part instanceof THREE.Mesh) tag(part, 'wall', 0.4);
    const framed = (spec.openings ?? []).slice().sort((a, b) => a.at - b.at).filter((opening) => opening.kind !== 'gap');
    framed.forEach((opening, frameIndex) => {
      const frame = walls.frames[index][frameIndex];
      const isEntrance = index === 9 && opening.kind === 'door';
      tag(frame, isEntrance ? 'entrance' : opening.kind === 'door' ? 'door' : 'window', 2.3);
    });
  });

  /** Put something in the scene, turned, and (optionally) make it solid. */
  const place = <T extends THREE.Object3D>(object: T, x: number, z: number, facing = 0, solid?: [halfWidth: number, halfDepth: number] | number): T => {
    object.position.set(x, object.position.y, z);
    object.rotation.y = facing;
    scene.add(object);
    if (typeof solid === 'number') circles.push({ x, z, radius: solid });
    else if (solid) {
      // Quarter turns swap width and depth.
      const turned = Math.abs(Math.sin(facing)) > 0.7;
      const [halfX, halfZ] = turned ? [solid[1], solid[0]] : solid;
      boxes.push({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
    }
    return object;
  };
  /** Hang something on wall `index` (it goes when the wall is cut away). */
  const hang = (index: number, object: THREE.Object3D, x: number, y: number, z: number, facing: number) => {
    object.position.set(x, y, z);
    object.rotation.y = facing;
    walls.mount(index, object);
    return object;
  };
  const world = (object: THREE.Object3D, local: THREE.Vector3) => {
    object.updateWorldMatrix(true, true);
    return object.localToWorld(local.clone());
  };

  // Doors stand open against the wall, inside each room.
  const doorLeaf = (width: number) => {
    const leaf = new THREE.Group();
    leaf.add(at(box(width, 2.15, 0.05, '#c9a77f'), width / 2, 1.075, 0));
    leaf.add(at(box(0.04, 0.04, 0.16, '#d9dde1'), width - 0.12, 1.05, 0));
    leaf.add(at(mesh(new THREE.PlaneGeometry(0.25, 0.6), glow('#d8eaf3'), { castShadow: false }), width * 0.5, 1.5, 0.026));
    return tag(leaf, 'door', 2.3);
  };
  hang(11, doorLeaf(1.3), -6.05, 0, -1.4, Math.PI / 2);
  hang(12, doorLeaf(1.5), -0.75, 0, -1.4, Math.PI / 2);
  hang(13, doorLeaf(1.3), 4.55, 0, -1.4, Math.PI / 2);
  hang(15, doorLeaf(1.3), 3.35, 0, 1.4, -Math.PI / 2);

  // Signs over the doors, on the hallway side.
  const doorSign = (text: string) => tag(props.signPlate(text, 0.9), 'sign', 0.3);
  hang(11, doorSign('Labor Room'), -5.4, 2.42, -1.2, 0);
  hang(12, doorSign('Delivery Room'), 0, 2.42, -1.2, 0);
  hang(13, doorSign('Nursery'), 5.2, 2.42, -1.2, 0);
  hang(15, doorSign('Recovery'), 4.0, 2.42, 1.2, Math.PI);
  hang(14, tag(props.signPlate('Labor & Delivery ↑', 1.3, '#2f5d8a'), 'sign', 0.4), -1.2, 2.0, 1.4, Math.PI);
  hang(9, tag(props.hospitalSign(), 'hospital', 0.6), ENTRANCE_X, 3.0, SOUTH + 0.12, 0);
  hang(14, tag(clock(3, 10), 'clock', 0.35), -2.9, 2.0, 1.4, Math.PI);
  hang(16, tag(clock(9, 40), 'clock', 0.35), LABOR_EAST - 0.1, 2.0, -4.2, -Math.PI / 2);
  hang(17, tag(clock(11, 5), 'clock', 0.35), DELIVERY_EAST - 0.1, 2.0, -4.6, -Math.PI / 2);
  // Hand sanitizer by the room doors, as hospitals have.
  const wallSanitizer = () => {
    const unit = new THREE.Group();
    unit.add(at(box(0.12, 0.22, 0.1, '#f2f4f5'), 0, 0, 0.05));
    unit.add(at(box(0.06, 0.03, 0.05, '#4f9a94'), 0, -0.12, 0.08));
    return tag(unit, 'hand-sanitizer', 0.3);
  };
  hang(11, wallSanitizer(), -6.6, 1.25, -1.2, 0);
  hang(13, wallSanitizer(), 6.25, 1.25, -1.2, 0);

  // ── Outside ──
  place(tag(props.ambulance().group, 'ambulance', 2.6), 4.4, 9.5, 0, [2.6, 1.05]);
  for (const [x, z, height] of [[-12.5, 9, 3.6], [12.6, 8.4, 3.2], [-12.8, 1.5, 3.4], [12.8, -3, 3.8], [-12.6, -5.5, 3.2], [7.5, -9.4, 3.6], [-6, -9.6, 3.3], [1.2, -9.2, 3.0]] as const) {
    scene.add(at(tree(height), x, 0, z));
  }
  for (const x of [-9.2, -2.6, 0.8]) {
    const bush = mesh(new THREE.SphereGeometry(0.45, 12, 10), toon('#86b06a'));
    bush.scale.y = 0.7;
    place(bush, x, 7.55, 0, 0.45).position.y = 0.3;
  }

  // ── Lobby ──
  const desk = props.frontDesk(2.8);
  place(tag(desk.group, 'front-desk', 1.2), -0.9, 4.6, -Math.PI / 2, [1.42, 0.45]);
  tag(desk.computer, 'computer', 0.5);
  tag(desk.sanitizer, 'hand-sanitizer', 0.3);
  const counter = (along: number) => world(desk.group, desk.counter(along));
  const form = props.clipboardForm();
  const formHome = counter(0.15);
  scene.add(tag(at(form.group, formHome.x, formHome.y, formHome.z), 'form', 0.3));
  form.group.rotation.y = -Math.PI / 2 + 0.15;
  const penProp = tag(props.pen(), 'pen', 0.25);
  const penHome = counter(0.55);
  scene.add(at(penProp, penHome.x, penHome.y, penHome.z));
  penProp.rotation.y = 0.4;
  const deskBracelet = tag(props.idBracelet(), 'id-bracelet', 0.25);
  const braceletHome = counter(-0.4);
  scene.add(at(deskBracelet, braceletHome.x, braceletHome.y, braceletHome.z));
  const card = tag(props.insuranceCard(), 'insurance-card', 0.25);
  scene.add(card);
  // The bracelet she wears, on her paw.
  const wornBracelet = props.idBracelet();
  wornBracelet.scale.setScalar(0.75);
  for (let i = 0; i < 5; i++) place(tag(chair('#7fb0a8', '#6b6f76'), 'chair', 1.0), WEST + 0.5, 2.4 + i * 0.62, Math.PI / 2, [0.28, 0.28]);
  place(tag(props.vendingMachine(), 'vending-machine', 2.1), WEST + 0.48, 6.45, Math.PI / 2, [0.42, 0.52]);
  place(tag(plant('#c98b5a'), 'plant', 1.0), LOBBY_EAST - 0.45, SOUTH - 0.45, 0, 0.3);
  place(tag(plant('#6f8fb0'), 'plant', 1.0), WEST + 0.45, HALL_SOUTH + 0.45, 0, 0.3);
  place(tag(props.wheelchair(), 'wheelchair', 1.1), -3.4, 6.3, Math.PI - 0.3, [0.36, 0.42]);
  place(rug(2.6, 1.3, '#c8dcd8', '#8fa8a0'), ENTRANCE_X, 6.2);
  place(tag(trashCan('#9aa3ab'), 'trash-can', 0.6), -2.0, 6.6, 0, 0.22);
  hang(5, picture(1.2, 0.8, (ctx, w, hgt) => {
    ctx.fillStyle = '#cfe3ec';
    ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = '#9cc58a';
    ctx.beginPath();
    ctx.ellipse(w * 0.3, hgt, w * 0.5, hgt * 0.45, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.8, hgt, w * 0.4, hgt * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4d27a';
    ctx.beginPath();
    ctx.arc(w * 0.75, hgt * 0.3, hgt * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }), WEST + 0.1, 1.7, 3.0 + HALL_SOUTH + 0, Math.PI / 2);

  // ── Labor room ──
  const laborBed = props.hospitalBed();
  place(tag(laborBed.group, 'hospital-bed', 1.0), -6.7, -5.6, 0, [0.5, 1.02]);
  tag(laborBed.pillow, 'pillow', 0.25);
  tag(laborBed.blanket, 'blanket', 0.25);
  tag(laborBed.callButton, 'call-button', 0.25);
  const gown = new THREE.Group();
  gown.add(at(box(0.36, 0.06, 0.28, '#a9cbe3'), 0, 0.03, 0));
  for (let i = 0; i < 6; i++) gown.add(at(mesh(new THREE.CircleGeometry(0.014, 8), toon('#6f9cc0'), { castShadow: false }).rotateX(-Math.PI / 2), -0.12 + (i % 3) * 0.12, 0.062, -0.07 + Math.floor(i / 3) * 0.14));
  const gownHome = world(laborBed.group, laborBed.foot);
  scene.add(tag(at(gown, gownHome.x, gownHome.y, gownHome.z), 'hospital-gown', 0.3));
  const laborMonitor = props.monitor();
  place(tag(laborMonitor.group, 'monitor', 1.8), -7.65, -6.45, 0.3, 0.3);
  tag(laborMonitor.cuff, 'blood-pressure', 0.3);
  const iv = place(tag(props.ivPole(), 'iv', 2.2), -5.75, -6.45, -0.6, 0.25);
  place(tag(curtain(2.4, '#bcd9d2'), 'curtain', 2.4), -8.45, -5.4, Math.PI / 2, [0.12, 1.2]);
  place(tag(props.birthingBall(), 'birthing-ball', 0.8), -4.1, -2.2, 0, 0.34);
  place(tag(sink('#d9cfc0'), 'sink', 1.2), WEST + 0.27, -2.2, Math.PI / 2, [0.27, 0.36]);
  hang(3, tag(props.glovesBox(), 'gloves', 0.25), WEST + 0.09, 1.45, -3.0, Math.PI / 2);
  place(tag(trashCan('#e1e5e8'), 'trash-can', 0.6), WEST + 0.3, -3.6, 0, 0.22);
  place(tag(chair('#d08c6a', '#8a7a6a'), 'chair', 1.0), -3.95, -3.3, -Math.PI / 2, [0.28, 0.28]);
  const overbed = place(table(0.75, 0.42, 0.85, '#efe8dc', '#b9c0c6'), -7.85, -4.25, 0, [0.38, 0.22]);
  const iceCup = tag(props.iceChipsCup(), 'ice-chips', 0.3);
  scene.add(at(iceCup, -7.65, 0.85, -4.2));
  overbed.updateWorldMatrix(true, true);
  const epiduralCart = place(tag(props.coveredCart('#8fb3e0'), 'tray', 1.1), -4.45, -5.75, 0, [0.33, 0.25]);
  hang(0, picture(0.7, 0.5, (ctx, w, hgt) => {
    ctx.fillStyle = '#f6efe2';
    ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = '#e8a7b5';
    ctx.beginPath();
    ctx.arc(w / 2, hgt / 2, hgt * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }), -4.3, 1.7, NORTH + 0.1, 0);

  // ── Delivery room ──
  const deliveryBed = props.deliveryBed();
  place(tag(deliveryBed.group, 'delivery-bed', 1.0), 0, -5.5, 0, [0.5, 0.98]);
  tag(deliveryBed.pillow, 'pillow', 0.25);
  tag(deliveryBed.blanket, 'blanket', 0.25);
  tag(deliveryBed.callButton, 'call-button', 0.25);
  place(tag(props.surgicalLight(), 'surgical-light', 2.4), 1.55, -6.55, -0.95, 0.32);
  const warmer = props.babyWarmer();
  place(tag(warmer.group, 'baby-warmer', 2.2), 2.75, -3.3, -Math.PI / 2, [0.36, 0.3]);
  tag(warmer.towel, 'towel', 0.2);
  place(tag(props.coveredCart(), 'cart', 1.1), -2.55, -3.9, Math.PI / 2, [0.33, 0.25]);
  place(tag(props.stool(), 'stool', 0.7), 0.85, -3.4, 0, 0.24);
  const deliveryMonitor = props.monitor();
  deliveryMonitor.setOn(true);
  place(tag(deliveryMonitor.group, 'monitor', 1.8), -1.4, -6.45, 0.2, 0.3);
  tag(deliveryMonitor.cuff, 'blood-pressure', 0.3);
  place(tag(sink('#d9cfc0'), 'sink', 1.2), LABOR_EAST + 0.27, -2.2, Math.PI / 2, [0.27, 0.36]);
  hang(16, tag(props.glovesBox(), 'gloves', 0.25), LABOR_EAST + 0.09, 1.45, -3.0, Math.PI / 2);
  place(tag(trashCan('#e1e5e8'), 'trash-can', 0.6), 2.9, -6.55, 0, 0.22);

  // ── Nursery ──
  place(cabinet(3.0, 0.9, 0.6, '#f2e9d8', '#c9b18a'), 6.7, NORTH + 0.4, 0, [1.5, 0.32]);
  const top = 0.9;
  const scale = props.babyScale();
  place(tag(scale.group, 'scale', 0.4), 5.65, NORTH + 0.42, 0).position.y = top;
  const tape = props.measuringTape();
  place(tag(tape, 'measuring-tape', 0.2), 6.45, NORTH + 0.35, 0.3).position.y = top;
  const tapeHome = tape.position.clone();
  const inkPad = props.inkPad();
  place(tag(inkPad, 'ink-pad', 0.2), 6.85, NORTH + 0.5, 0).position.y = top;
  const footprints = props.footprintCard();
  place(tag(footprints.group, 'footprint', 0.2), 7.2, NORTH + 0.42, -0.1).position.y = top;
  const thermometerProp = props.thermometer();
  place(tag(thermometerProp, 'thermometer', 0.2), 7.65, NORTH + 0.5, 0.4).position.y = top;
  const thermometerHome = thermometerProp.position.clone();
  place(tag(props.stethoscope(), 'stethoscope', 0.2), 7.85, NORTH + 0.32, 0).position.y = top;
  const babyBlanket = props.babyBlanket();
  place(tag(babyBlanket, 'baby-blanket', 0.2), 8.0, NORTH + 0.4, 0.2).position.y = top + 0.0;
  const hatProp = props.babyHat('#f2b8c6');
  place(tag(hatProp, 'hat', 0.2), 8.02, NORTH + 0.42, 0).position.y = top + 0.05;
  hang(2, tag(picture(0.9, 0.55, (ctx, w, hgt) => {
    ctx.fillStyle = '#fdf4e3';
    ctx.fillRect(0, 0, w, hgt);
    const colours = ['#f2b8c6', '#8fc3e6', '#f6d36b', '#9ad1c2'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = colours[i];
      ctx.beginPath();
      ctx.arc(w * (0.18 + i * 0.21), hgt * 0.5, hgt * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  }), 'sign', 0.4), 7.9, 1.75, NORTH + 0.1, 0);
  const changing = props.changingTable();
  place(tag(changing, 'changing-table', 1.1), EAST - 0.32, -4.1, -Math.PI / 2, [0.5, 0.3]);
  const stack = tag(props.diaperStack(), 'diaper', 0.3);
  scene.add(at(stack, EAST - 0.3, 0.92, -4.35));
  const looseDiaper = tag(props.diaper(), 'diaper', 0.2);
  scene.add(at(looseDiaper, EAST - 0.35, 0.92, -3.95));
  const looseDiaperHome = looseDiaper.position.clone();
  scene.add(at(tag(props.wipes(), 'wipes', 0.2), EAST - 0.32, 0.92, -3.65));
  // Other families' newborns, asleep in front of the viewing window.
  const newbornHats = ['#8fc3e6', '#f2b8c6', '#f6d36b'];
  newbornHats.forEach((hat, index) => {
    const crib = props.bassinet(hat === '#8fc3e6' ? '#bfdcf0' : '#f6c1cf');
    place(tag(crib.group, 'bassinet', 1.1), 7.0 + index * 1.0, -2.05, Math.PI / 2, [0.38, 0.25]);
    const sleeper = props.buildBaby(hat);
    sleeper.setLook('swaddle');
    sleeper.group.position.copy(crib.spot);
    sleeper.group.rotation.y = Math.PI / 2 * (index % 2 ? 1 : -1);
    crib.group.add(tag(sleeper.group, 'newborn', 0.3));
  });
  place(tag(props.rockingChair(), 'rocking-chair', 1.2), 4.25, -2.5, 2.4, 0.4);
  const sideTable = place(table(0.5, 0.4, 0.62, '#e9dcc6', '#c9b18a'), 4.05, -4.2, 0, [0.27, 0.22]);
  sideTable.updateWorldMatrix(true, true);
  scene.add(at(tag(props.babyBottle(), 'bottle', 0.3), 3.95, 0.62, -4.25));
  scene.add(at(tag(props.pacifier(), 'pacifier', 0.2), 4.2, 0.62, -4.1));
  place(tag(sink('#e9dcc6'), 'sink', 1.2), DELIVERY_EAST + 0.27, -5.6, Math.PI / 2, [0.27, 0.36]);
  place(tag(trashCan('#e1e5e8'), 'trash-can', 0.6), DELIVERY_EAST + 0.3, -6.6, 0, 0.22);

  // ── Recovery room ──
  const recoveryBed = props.hospitalBed('#c9a7c9', '#f6f4f4', '#e3c4d8');
  place(tag(recoveryBed.group, 'hospital-bed', 1.0), 8.75, 4.6, -Math.PI / 2, [0.5, 1.02]);
  tag(recoveryBed.pillow, 'pillow', 0.25);
  tag(recoveryBed.blanket, 'blanket', 0.25);
  tag(recoveryBed.callButton, 'call-button', 0.25);
  place(cabinet(0.6, 0.7, 0.45, '#e6d3b8', '#b9a07c'), EAST - 0.3, 3.0, -Math.PI / 2, [0.25, 0.32]);
  scene.add(at(tag(props.flowers(), 'flower', 0.6), EAST - 0.3, 0.7, 2.85));
  scene.add(at(tag(props.waterPitcher(), 'water-pitcher', 0.35), EAST - 0.32, 0.7, 3.2));

  const sex = () => run.sex;
  const balloonProp = props.balloon('#f2a3b8');
  place(tag(balloonProp, 'balloon', 1.7), EAST - 0.6, 2.55, 0);
  place(tag(sofa('#93b5c6', 1.8), 'sofa', 0.9), 4.3, SOUTH - 0.5, Math.PI, [0.92, 0.42]);
  scene.add(at(tag(props.teddyBear(), 'teddy-bear', 0.5), 4.9, 0.42, SOUTH - 0.45));
  place(tag(television(), 'tv', 1.3), LOBBY_EAST + 0.32, 4.4, Math.PI / 2, [0.46, 0.22]);
  const recoveryTable = place(table(0.8, 0.45, 0.8, '#efe8dc', '#b9c0c6'), 6.75, 5.45, 0, [0.42, 0.25]);
  recoveryTable.updateWorldMatrix(true, true);
  const certificate = props.birthCertificate();
  certificate.group.scale.setScalar(1.5);
  certificate.group.rotation.y = -Math.PI / 2;
  scene.add(at(tag(certificate.group, 'birth-certificate', 0.25), 6.6, 0.8, 5.45));
  const pen2 = tag(props.pen(), 'pen', 0.25);
  scene.add(at(pen2, 6.82, 0.8, 5.62));
  pen2.rotation.y = 0.5;
  scene.add(at(tag(props.breastPump(), 'breast-pump', 0.25), 7.0, 0.8, 5.35));
  const pen2Home = pen2.position.clone();
  const seat = props.carSeat();
  place(tag(seat.group, 'car-seat', 0.7), 4.7, 5.5, Math.PI / 2 + 0.3, 0.38);
  const seatHome = { position: seat.group.position.clone(), rotation: seat.group.rotation.y };
  const bedside = props.bassinet('#f6c1cf');
  place(tag(bedside.group, 'bassinet', 1.1), 8.4, 6.3, Math.PI / 2, [0.38, 0.25]);
  place(tag(plant('#c98b5a'), 'plant', 1.0), LOBBY_EAST + 0.45, HALL_SOUTH + 0.5, 0, 0.3);
  hang(10, picture(1.0, 0.6, (ctx, w, hgt) => {
    ctx.fillStyle = '#fbe9ee';
    ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = '#e88aa0';
    ctx.font = `bold ${Math.round(hgt * 0.3)}px serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Welcome, baby!', w / 2, hgt * 0.6);
  }), 8.4, 1.7, SOUTH - 0.1, Math.PI);

  // ── The staff ──
  const playerHead = new THREE.Vector3();
  const lookTarget = (at: THREE.Vector3) => () => {
    playerHead.copy(player.position).setY(player.position.y + player.eyeHeight);
    return context.isTalking() || playerHead.distanceTo(at) < 6 ? playerHead : camera.position;
  };
  const staff = {} as Record<StaffId, NpcBody>;
  const positions: Record<StaffId, THREE.Vector3> = {
    linda: SPOTS.linda.at.clone(),
    maya: SPOTS.mayaLabor.at.clone(),
    lee: SPOTS.lee.at.clone(),
    grace: SPOTS.grace.at.clone(),
    patel: SPOTS.patel.at.clone(),
    brown: SPOTS.brown.at.clone(),
  };
  const facings: Record<StaffId, number> = {
    linda: SPOTS.linda.facing,
    maya: SPOTS.mayaLabor.facing,
    lee: SPOTS.lee.facing,
    grace: SPOTS.grace.facing,
    patel: SPOTS.patel.facing,
    brown: SPOTS.brown.facing,
  };
  for (const id of Object.keys(positions) as StaffId[]) {
    const body = buildStaff(id, lookTarget(positions[id]));
    body.group.position.copy(positions[id]);
    body.group.rotation.y = facings[id];
    scene.add(body.group);
    staff[id] = body;
    circles.push({ x: positions[id].x, z: positions[id].z, radius: 0.3 });
  }
  // Maya moves rooms, so her circle is updated with her (it is the last one pushed for her).
  const mayaCircle = circles.find((circle) => circle.x === positions.maya.x && circle.z === positions.maya.z)!;
  const leeCircle = circles.find((circle) => circle.x === positions.lee.x && circle.z === positions.lee.z)!;

  // ── The baby ──
  const baby = props.buildBaby('#f2b8c6');
  tag(baby.group, 'baby', 0.3);
  const lengthStrip = new THREE.Group();
  const stripTexture = document.createElement('canvas');
  stripTexture.width = 128;
  stripTexture.height = 32;
  const stripCanvas = new THREE.CanvasTexture(stripTexture);
  stripCanvas.colorSpace = THREE.SRGBColorSpace;
  lengthStrip.add(mesh(new THREE.BoxGeometry(0.5, 0.004, 0.03), new THREE.MeshBasicMaterial({ map: stripCanvas }), { castShadow: false }));
  lengthStrip.visible = false;
  scene.add(lengthStrip);

  // ── The story ──
  let stage = 0;
  let run: Run = createRun();
  let chosenName: string | null = null;
  let cutting = false;
  const revealed = { weight: false, length: false };

  const ui = context.ui;
  const notes = new NotesCard(ui);
  const curtainElement = h('div', { class: 'cut', hidden: true }, h('p', { class: 'cut__text' }));
  ui.append(curtainElement);

  const restShoulders = (body: NpcBody) => {
    for (const shoulder of body.rig.shoulders) shoulder.rotation.x = 0.04;
  };

  /** Where the baby is: nowhere yet, in Dr. Patel's arms, the mother's, on the scale, in the car seat. */
  const putBaby = (where: 'none' | 'patel' | 'mother' | 'scale' | 'car-seat') => {
    restShoulders(staff.patel);
    if (player.holding === baby.group) {
      scene.attach(baby.group);
      player.hold(null);
    }
    baby.group.removeFromParent();
    baby.group.visible = where !== 'none';
    baby.group.scale.setScalar(1);
    baby.group.rotation.set(0, 0, 0);
    if (where === 'patel') {
      for (const shoulder of staff.patel.rig.shoulders) shoulder.rotation.x = -1.0;
      baby.group.position.set(0, 0.18, 0.24);
      baby.group.rotation.y = Math.PI / 2;
      staff.patel.rig.torso.add(baby.group);
    } else if (where === 'mother') {
      baby.group.rotation.y = Math.PI / 2;
      baby.group.scale.setScalar(0.8);
      player.hold(baby.group);
    } else if (where === 'scale') {
      baby.group.position.copy(world(scale.group, scale.spot));
      baby.group.rotation.y = Math.PI / 2;
      scene.add(baby.group);
    } else if (where === 'car-seat') {
      baby.group.position.copy(seat.spot);
      baby.group.rotation.set(-0.35, 0, 0);
      baby.group.scale.setScalar(0.9);
      seat.group.add(baby.group);
    }
  };

  /** The world as it is when stage `index` begins (also how a left conversation is undone). */
  const applyStage = (index: number) => {
    const name = STAGES[index] ?? 'done';
    player.curl(false);
    player.setOutfit(index >= 2 && index <= 5 ? 'gown' : 'traveller');
    player.wear(index >= 1 ? wornBracelet : null);
    deskBracelet.visible = index === 0;
    card.visible = false;
    form.setSigned(index >= 1);
    penProp.position.copy(penHome);
    gown.visible = index <= 1;
    laborMonitor.setOn(index >= 2);
    iceCup.visible = index >= 2;
    staff.lee.group.visible = name === 'epidural';
    leeCircle.radius = name === 'epidural' ? 0.3 : 0;
    // Maya looks after the labor room, then the recovery room.
    const mayaSpot = index <= 2 ? SPOTS.mayaLabor : SPOTS.mayaRecovery;
    positions.maya.copy(mayaSpot.at);
    staff.maya.group.position.copy(mayaSpot.at);
    staff.maya.group.rotation.y = mayaSpot.facing;
    mayaCircle.x = mayaSpot.at.x;
    mayaCircle.z = mayaSpot.at.z;
    mayaNpc.talkSpot.copy(mayaSpot.talk);
    // The baby, and what the nursery did.
    baby.setLook(index >= 5 ? 'swaddle' : 'towel');
    revealed.weight = revealed.length = index >= 5;
    scale.show(index >= 5 && index <= 5 ? WEIGHTS[run.weight].display : '0.0 lb');
    lengthStrip.visible = false;
    tape.position.copy(tapeHome);
    thermometerProp.position.copy(thermometerHome);
    footprints.setPrinted(index >= 5);
    babyBlanket.visible = hatProp.visible = index <= 4;
    looseDiaper.position.copy(looseDiaperHome);
    looseDiaper.visible = index <= 4;
    certificate.setName(index >= 6 ? chosenName : null);
    pen2.position.copy(pen2Home);
    // The car seat waits by the sofa, until she carries it home.
    if (player.holding === seat.group) {
      scene.attach(seat.group);
      player.hold(null);
    }
    seat.group.removeFromParent();
    scene.add(seat.group);
    seat.group.position.copy(seatHome.position);
    seat.group.rotation.set(0, seatHome.rotation, 0);
    seat.group.scale.setScalar(1);
    if (index <= 3) putBaby('none');
    else if (index <= 5) putBaby('mother');
    else {
      putBaby('car-seat');
      seat.group.rotation.set(0, Math.PI / 2, 0);
      seat.group.scale.setScalar(0.62);
      player.hold(seat.group);
    }
    notes.update(index, run, revealed);
  };

  /** Fade to white with a line of text, change the world, and fade back. */
  const cut = async (text: string, change: () => void) => {
    cutting = true;
    curtainElement.querySelector('.cut__text')!.textContent = text;
    curtainElement.hidden = false;
    curtainElement.classList.remove('is-on');
    void curtainElement.offsetWidth;
    curtainElement.classList.add('is-on');
    await wait(700);
    change();
    context.snapCamera();
    await wait(1600);
    curtainElement.classList.remove('is-on');
    await wait(700);
    curtainElement.hidden = true;
    cutting = false;
  };
  /** A quick white blink, for things that happen too fast to show (changing, the birth). */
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

  const finishStage = (finished: string) => {
    stage++;
    if (finished === 'epidural') {
      void cut('A few hours later, you are fully dilated…', () => {
        applyStage(stage);
        player.place(DELIVERY_START.x, DELIVERY_START.z, DELIVERY_START.facing);
      });
    } else if (finished === 'recovery') {
      void cut('Two days later, it is time to go home!', () => {
        applyStage(stage);
        player.place(GOING_HOME.x, GOING_HOME.z, GOING_HOME.facing);
      });
    } else {
      applyStage(stage);
      if (finished === 'labor') bounce(staff.lee.group);
    }
  };

  const restart = () =>
    void cut('Starting over', () => {
      run = createRun();
      stage = 0;
      chosenName = null;
      applyStage(0);
      player.place(SPAWN.x, SPAWN.z, SPAWN.facing);
    });

  // Where she gets down to when a bed conversation ends, and what she turns to: whoever or
  // wherever is next, so the camera settles behind her looking that way.
  const standAfter: Record<string, { at: THREE.Vector3; face: THREE.Vector3 }> = {
    labor: { at: SPOTS.mayaLabor.talk, face: SPOTS.lee.at },
    epidural: { at: SPOTS.lee.talk, face: SPOTS.lee.at },
    delivery: { at: SPOTS.grace.talk, face: v(0, HALL_NORTH) },
  };

  const effects = makeEffects();

  const script = (): ConversationScript => {
    const current = STAGES[stage];
    applyStage(stage);
    let finished = false;
    return {
      steps: stageSteps(current, run),
      effects,
      done: stageDone(current, run),
      onStart: () => notes.show(),
      onFinish: () => {
        finished = true;
      },
      onStop: () => {
        notes.hide();
        void (async () => {
          const after = standAfter[current];
          if (player.isPerched) await player.getDown(after?.at ?? player.position, after && Math.atan2(after.face.x - after.at.x, after.face.z - after.at.z));
          if (finished) finishStage(current);
          else applyStage(stage);
        })();
      },
    };
  };

  function makeEffects(): Record<string, (effect: EffectContext) => Promise<void>> {
    const toPlayer = () => player.position.clone().add(new THREE.Vector3(0, player.chestHeight, 0));
    const fly = async (object: THREE.Object3D, to: THREE.Vector3, height = 0.3, seconds = 0.6) => {
      scene.attach(object);
      await arc(object, to, height, seconds);
    };
    return {
      // Check-in.
      'show-card': async ({ current }) => {
        await player.reach();
        if (!current()) return;
        card.position.copy(player.handPosition(new THREE.Vector3()));
        card.visible = true;
        await fly(card, counter(-0.05), 0.25, 0.5);
      },
      'card-to-desk': async ({ current }) => {
        await fly(card, world(desk.group, new THREE.Vector3(-0.3, 0.75, -0.3)), 0.25, 0.6);
        if (!current()) return;
        bounce(form.group);
      },
      'sign-form': async ({ current }) => {
        const from = penProp.position.clone();
        await fly(penProp, form.group.position.clone().add(new THREE.Vector3(0, 0.03, 0.05)), 0.2, 0.45);
        if (!current()) return;
        await tween(0.8, (t) => (penProp.position.z = form.group.position.z + 0.05 + Math.sin(t * Math.PI * 6) * 0.04));
        form.setSigned(true);
        await fly(penProp, from, 0.15, 0.4);
      },
      'bracelet-on': async ({ current }) => {
        await fly(deskBracelet, toPlayer(), 0.3, 0.55);
        if (!current()) return;
        deskBracelet.visible = false;
        player.wear(wornBracelet);
        player.nod();
      },
      // Labor room.
      'change-gown': async ({ current }) => {
        await blink(() => {
          gown.visible = false;
          player.setOutfit('gown');
        });
        if (!current()) return;
        await player.perchOn(world(laborBed.group, laborBed.seat), 0);
      },
      'monitor-on': async () => {
        laborMonitor.setOn(true);
        bounce(laborMonitor.group);
      },
      'iv-in': async () => bounce(iv),
      contraction: async () => laborMonitor.contraction(),
      'ice-chips': async ({ choice }) => {
        if (!choice?.en.includes('ice')) return;
        iceCup.visible = true;
        bounce(iceCup);
      },
      // The epidural.
      'sit-on-bed': async () => {
        await player.perchOn(world(laborBed.group, laborBed.edge), Math.PI / 2);
      },
      curl: async () => player.curl(true),
      epidural: async ({ current }) => {
        bounce(epiduralCart);
        await wait(1200);
        if (!current()) return;
        staff.lee.nod();
        player.curl(false);
      },
      'press-call': async () => bounce(laborBed.callButton),
      // The delivery.
      'sit-delivery': async () => {
        await player.perchOn(world(deliveryBed.group, deliveryBed.seat), 0);
      },
      push: async ({ current }) => {
        deliveryMonitor.contraction();
        player.curl(true);
        await wait(2200);
        if (!current()) return;
        player.curl(false);
      },
      birth: async ({ current }) => {
        player.curl(true);
        await wait(900);
        if (!current()) return;
        await blink(() => {
          player.curl(false);
          putBaby('patel');
          baby.cry(3);
        });
      },
      'baby-cry': async () => baby.cry(3.5),
      'hand-baby': async ({ current }) => {
        restShoulders(staff.patel);
        await fly(baby.group, toPlayer(), 0.35, 0.8);
        if (!current()) return;
        putBaby('mother');
        player.nod();
      },
      // The nursery.
      'baby-to-scale': async ({ current }) => {
        await fly(baby.group, world(scale.group, scale.spot), 0.3, 0.7);
        if (!current()) return;
        putBaby('scale');
        const weight = WEIGHTS[run.weight];
        // The reading counts up, then settles on the weight.
        await tween(1.0, (t) => scale.show(t < 1 ? `${(ease.outCubic(t) * 7).toFixed(1)} lb` : weight.display));
        scale.show(weight.display);
        revealed.weight = true;
        notes.update(stage, run, revealed);
      },
      measure: async ({ current }) => {
        const beside = baby.group.position.clone().add(new THREE.Vector3(0, -0.02, 0.12));
        await fly(tape, beside.clone().add(new THREE.Vector3(-0.28, 0, 0)), 0.2, 0.5);
        if (!current()) return;
        drawStrip(stripTexture, stripCanvas, run.length);
        lengthStrip.position.copy(beside);
        lengthStrip.visible = true;
        await tween(0.6, (t) => lengthStrip.scale.set(Math.max(0.01, t), 1, 1));
        revealed.length = true;
        notes.update(stage, run, revealed);
      },
      footprints: async ({ current }) => {
        bounce(inkPad);
        await wait(500);
        if (!current()) return;
        footprints.setPrinted(true);
        bounce(footprints.group);
      },
      thermometer: async ({ current }) => {
        await fly(thermometerProp, baby.group.position.clone().add(new THREE.Vector3(0.2, 0.08, 0.06)), 0.2, 0.5);
        await wait(700);
        if (!current()) return;
        await fly(thermometerProp, thermometerHome, 0.2, 0.5);
      },
      diaper: async ({ current }) => {
        await fly(looseDiaper, baby.group.position.clone().add(new THREE.Vector3(0, 0.08, 0)), 0.3, 0.6);
        if (!current()) return;
        looseDiaper.visible = false;
        bounce(baby.group);
      },
      swaddle: async ({ current }) => {
        await Promise.all([fly(babyBlanket, baby.group.position.clone(), 0.3, 0.6), fly(hatProp, baby.group.position.clone().add(new THREE.Vector3(0.15, 0.08, 0)), 0.35, 0.6)]);
        if (!current()) return;
        babyBlanket.visible = hatProp.visible = false;
        baby.setLook('swaddle');
        lengthStrip.visible = false;
        bounce(baby.group);
      },
      'baby-to-arms': async ({ current }) => {
        await fly(baby.group, toPlayer(), 0.35, 0.7);
        if (!current()) return;
        putBaby('mother');
      },
      // The recovery room.
      name: async ({ choice }) => {
        chosenName = choice?.en.match(/name is (\w+)/)?.[1] ?? NAMES[sex()][0];
      },
      certificate: async ({ current }) => {
        const over = certificate.group.position.clone().add(new THREE.Vector3(0, 0.03, 0));
        await fly(pen2, over, 0.2, 0.45);
        if (!current()) return;
        await tween(0.8, (t) => (pen2.position.x = over.x + Math.sin(t * Math.PI * 6) * 0.05));
        certificate.setName(chosenName);
        await fly(pen2, pen2Home, 0.15, 0.4);
      },
      'baby-to-car-seat': async ({ current }) => {
        await fly(baby.group, world(seat.group, seat.spot).add(new THREE.Vector3(0, 0.1, 0)), 0.35, 0.7);
        if (!current()) return;
        putBaby('car-seat');
        bounce(seat.group);
      },
    };
  }

  // ── People the learner talks to ──
  const portraitOr = (portrait: boolean, wide: [THREE.Vector3, THREE.Vector3], tall: [THREE.Vector3, THREE.Vector3]) => {
    const [position, target] = portrait ? tall : wide;
    return { position, target };
  };
  const available = (id: string) => () => !cutting && stage < STAGES.length && PEOPLE[STAGE_PERSON[STAGES[stage]]].id === id;
  const makeNpc = (id: StaffId, wordId: string, talkSpot: THREE.Vector3, talkCamera: Npc['talkCamera']): Npc => ({
    id: PEOPLE[id].id,
    rig: staff[id],
    position: positions[id],
    talkSpot: talkSpot.clone(),
    talkCamera,
    bubble: `Talk to ${PEOPLE[id].name}`,
    available: available(PEOPLE[id].id),
    wordId,
    conversation: script,
  });
  const mayaNpc = makeNpc('maya', 'nurse', SPOTS.mayaLabor.talk, (portrait) =>
    stage <= 2
      ? portraitOr(portrait, [v(-4.2, -1.9, 2.5), v(-6.1, -5.0, 0.9)], [v(-4.6, -1.6, 3.3), v(-6.2, -5.0, 0.8)])
      : portraitOr(portrait, [v(3.6, 6.3, 2.4), v(6.4, 4.0, 0.9)], [v(3.4, 6.6, 3.1), v(6.4, 4.1, 0.8)]),
  );
  const npcs: Npc[] = [
    makeNpc('linda', 'receptionist', SPOTS.linda.talk, (portrait) => portraitOr(portrait, [v(-4.1, 6.3, 2.3), v(-0.9, 4.5, 1.0)], [v(-4.6, 6.9, 3.0), v(-0.9, 4.5, 0.9)])),
    mayaNpc,
    makeNpc('lee', 'anesthesiologist', SPOTS.lee.talk, (portrait) => portraitOr(portrait, [v(-8.0, -2.1, 2.4), v(-5.4, -5.0, 0.95)], [v(-8.2, -1.7, 3.2), v(-5.5, -5.0, 0.85)])),
    makeNpc('grace', 'midwife', SPOTS.grace.talk, (portrait) => portraitOr(portrait, [v(0.45, -1.5, 2.6), v(0, -5.0, 0.95)], [v(0.4, -1.2, 3.3), v(0, -4.9, 0.85)])),
    makeNpc('brown', 'pediatrician', SPOTS.brown.talk, (portrait) => portraitOr(portrait, [v(4.6, -2.6, 2.3), v(6.3, -6.0, 0.95)], [v(4.8, -2.0, 3.0), v(6.3, -5.9, 0.85)])),
  ];
  // Dr. Patel speaks in Grace's conversation; he is tapped for his word but has no bubble.
  npcs.push({ ...makeNpc('patel', 'doctor', SPOTS.grace.talk, () => ({ position: v(0, 3, 0), target: v(0, 0, 0) })), available: () => false });

  applyStage(0);

  // Dev builds only: jump to a stage from the console, e.g. lingoHospital.goto(3).
  if (import.meta.env.DEV) {
    const starts = [SPAWN, SPOTS.mayaLabor.talk, SPOTS.lee.talk, DELIVERY_START, SPOTS.brown.talk, SPOTS.mayaRecovery.talk, GOING_HOME];
    (window as unknown as { lingoHospital?: unknown }).lingoHospital = {
      goto(index: number) {
        stage = index;
        applyStage(index);
        const start = starts[index];
        player.place(start.x, start.z, 'facing' in start ? start.facing : Math.PI);
        context.snapCamera();
      },
    };
  }

  return {
    ground,
    circles,
    boxes,
    spawn: SPAWN,
    startCamera: new THREE.Vector3(15, 17, 30),
    camera: {
      back: 4.4,
      up: 2.5,
      side: 0.8,
      minDistance: 2.2,
      maxDistance: 18,
      minPolarAngle: 0.2,
      maxPolarAngle: 1.32,
      fov: { landscape: 46, portrait: 62 },
    },
    labelAtHit: new Map([...ROOM_WORDS, 'wall', 'window', 'door', 'entrance', 'ambulance', 'hospital', 'curtain', 'front-desk'].map((id) => [id, 0.35] as [string, number])),
    noBounce: new Set([...ROOM_WORDS, 'wall', 'window', 'door', 'entrance', 'ambulance', 'hospital', 'curtain', 'front-desk', 'vending-machine', 'hospital-bed', 'delivery-bed', 'surgical-light', 'baby-warmer', 'sign', 'clock', 'gloves', 'hand-sanitizer']),
    groundWords: new Set(ROOM_WORDS),
    npcs,
    nav: { minX: WEST, maxX: EAST, minZ: NORTH, maxZ: PLAZA_SOUTH },
    cutaways: walls.cutaways,
    objective: (): Objective | null => {
      if (cutting || context.isTalking()) return null;
      if (stage < STAGES.length) return { text: OBJECTIVES[stage] };
      const words = babyWords(run.sex);
      return {
        text: `Congratulations! ${chosenName ?? 'Your baby'} is here, healthy, and going home with you (${words.its})`,
        action: { label: 'Start over', onClick: restart },
      };
    },
    // Other learners see her carrying her baby (then the car seat) and wearing the bracelet.
    carrying: () => ({
      held: player.holding === baby.group ? 'baby' : player.holding === seat.group ? 'car-seat' : undefined,
      wrist: player.wornItem === wornBracelet ? 'bracelet' : undefined,
    }),
    prop: (kind: string): THREE.Object3D | null => {
      // Turned and sized as putBaby and applyStage do for her own.
      if (kind === 'baby') {
        const held = props.buildBaby('#f2b8c6').group;
        held.rotation.y = Math.PI / 2;
        held.scale.setScalar(0.8);
        return held;
      }
      if (kind === 'car-seat') {
        const carried = props.carSeat();
        const inside = props.buildBaby('#f2b8c6').group;
        inside.position.copy(carried.spot);
        inside.rotation.set(-0.35, 0, 0);
        inside.scale.setScalar(0.9);
        carried.group.add(inside);
        carried.group.rotation.set(0, Math.PI / 2, 0);
        carried.group.scale.setScalar(0.62);
        return carried.group;
      }
      if (kind === 'bracelet') {
        const worn = props.idBracelet();
        worn.scale.setScalar(0.75);
        return worn;
      }
      return null;
    },
  };
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Draw the measuring strip along the baby, marked with the length in inches. */
function drawStrip(canvas: HTMLCanvasElement, texture: THREE.CanvasTexture, inches: number): void {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6dd7d';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#6b5a2a';
  for (let x = 4; x < 128; x += 6) ctx.fillRect(x, 0, 1.5, x % 30 < 6 ? 14 : 8);
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${inches} in`, 124, 28);
  texture.needsUpdate = true;
}

/** The notes card in the corner: the facts the conversations ask about. */
class NotesCard {
  private readonly element: HTMLElement;
  private readonly rows: HTMLElement;

  constructor(ui: HTMLElement) {
    this.rows = h('dl', { class: 'notes__rows' });
    this.element = h('aside', { class: 'notes', hidden: true, 'aria-label': 'My notes' }, h('p', { class: 'notes__title' }, 'My notes'), this.rows);
    ui.append(this.element);
  }

  update(stage: number, run: Run, revealed: { weight: boolean; length: boolean }): void {
    const row = (label: string, value: string) => [h('dt', {}, label), h('dd', {}, value)];
    const rows = [
      ...row('Pregnant', `${run.weeks} weeks`),
      ...row('Contractions', `every ${run.interval} min`),
      ...row('Pain', `${run.pain} out of 10`),
    ];
    if (stage >= 4) {
      rows.push(...row('Baby', run.sex === 'girl' ? 'girl' : 'boy'));
      rows.push(...row('Weight', revealed.weight ? WEIGHTS[run.weight].display : 'not yet'));
      rows.push(...row('Length', revealed.length ? `${run.length} in` : 'not yet'));
    }
    this.rows.replaceChildren(...rows);
  }

  show(): void {
    this.element.hidden = false;
  }

  hide(): void {
    this.element.hidden = true;
  }
}

const hospital: SceneDefinition = {
  content,
  intro: {
    title: ['Baby', ' Day'],
    sub: "Welcome a new baby at the hospital. You're the mom-to-be, from checking in to taking your baby home.",
    steps: [
      'Tap the ground to walk there (or use WASD on a computer); drag, or swipe with two fingers on a trackpad, to look around',
      'Tap things and people to hear their English names and save cards; underlined words in conversations can be tapped too',
      'Follow the hint at the top to find who to talk to: check-in, labor, epidural, birth, newborn checkup, going home',
    ],
    enter: 'Walk into the hospital',
  },
  canvasLabel: '3D hospital: tap the ground to walk, tap anything to hear its English name',
  build,
};

export default hospital;
