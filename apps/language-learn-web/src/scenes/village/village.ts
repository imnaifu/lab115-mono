// Everything around the stall: trees, a cottage, the well, a bench with a sleeping cat,
// a fence with a bird, a cart, a barrel, a bicycle, rocks, flowers and a butterfly.

import * as THREE from 'three';
import { onFrame } from '../../world/anim';
import type { CircleCollider } from '../../world/player';
import { terrainHeight } from './terrain';
import { at, blob, box, cylinder, mesh, seededRandom, sphere, tag, toon } from '../../world/toon';
import { fluffyTree } from './trees';

const WOOD = '#a0703f';
const WOOD_DARK = '#6e4a2e';

export interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

export interface Village {
  group: THREE.Group;
  /** Circles where grass should not grow (under props). */
  obstacles: Obstacle[];
  /** Circles the player can't walk through. */
  colliders: CircleCollider[];
}

function house(random: () => number): { house: THREE.Group; smoke: THREE.Group } {
  const root = new THREE.Group();

  const walls = new THREE.Group();
  walls.add(at(box(3.2, 2.3, 2.6, '#ebdfc6'), 0, 1.15 + 0.3, 0));
  walls.add(at(box(3.32, 0.32, 2.72, '#a9a49a'), 0, 0.16, 0));
  // Timber corner beams.
  for (const x of [-1, 1]) for (const z of [-1, 1]) walls.add(at(box(0.14, 2.3, 0.14, '#7a5232'), x * 1.56, 1.45, z * 1.26));
  walls.add(at(box(3.26, 0.14, 2.66, '#7a5232'), 0, 2.6, 0));
  root.add(tag(walls, 'house', 4.2));

  // Gable roof: a triangle extruded front-to-back, so the pointed end faces the stall.
  const shape = new THREE.Shape();
  shape.moveTo(-1.95, 0);
  shape.lineTo(1.95, 0);
  shape.lineTo(0, 1.55);
  shape.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(shape, { depth: 3.1, bevelEnabled: false });
  roofGeometry.translate(0, 0, -1.55);
  const roof = mesh(roofGeometry, toon('#b05d47'));
  root.add(tag(at(roof, 0, 2.67, 0), 'roof', 1.7));
  // Gable wall under the roof (cream triangle) with a round window.
  const gableGeometry = new THREE.ShapeGeometry(shape);
  const gable = mesh(gableGeometry, toon('#ebdfc6', { side: THREE.DoubleSide }));
  gable.scale.set(0.84, 0.84, 1);
  walls.add(at(gable, 0, 2.67, 1.31));

  const door = new THREE.Group();
  door.add(at(box(0.8, 1.38, 0.1, '#7a4b2d'), 0, 0.69, 0));
  for (const y of [0.35, 0.95]) door.add(at(box(0.66, 0.05, 0.11, '#69401f'), 0, y, 0.005));
  door.add(at(sphere(0.04, '#e8b931', 8, 6), 0.27, 0.68, 0.07));
  root.add(tag(at(door, 0, 0.32, 1.3), 'door', 1.6));

  const makeWindow = () => {
    const windowGroup = new THREE.Group();
    windowGroup.add(at(box(0.64, 0.64, 0.06, '#9fd3ea'), 0, 0, 0));
    windowGroup.add(at(box(0.74, 0.08, 0.09, '#fffaf0'), 0, 0.34, 0));
    windowGroup.add(at(box(0.74, 0.08, 0.09, '#fffaf0'), 0, -0.34, 0));
    windowGroup.add(at(box(0.08, 0.74, 0.09, '#fffaf0'), 0.34, 0, 0));
    windowGroup.add(at(box(0.08, 0.74, 0.09, '#fffaf0'), -0.34, 0, 0));
    windowGroup.add(at(box(0.05, 0.64, 0.08, '#fffaf0'), 0, 0, 0));
    windowGroup.add(at(box(0.64, 0.05, 0.08, '#fffaf0'), 0, 0, 0));
    // Flower box under the sill.
    windowGroup.add(at(box(0.7, 0.14, 0.18, '#8b5e3c'), 0, -0.46, 0.06));
    return windowGroup;
  };
  for (const x of [-0.95, 0.95]) root.add(tag(at(makeWindow(), x, 1.65, 1.3), 'window', 0.6));
  const roundWindow = new THREE.Group();
  const pane = cylinder(0.24, 0.24, 0.06, '#9fd3ea', 16);
  pane.rotation.x = Math.PI / 2;
  roundWindow.add(pane);
  const frame = mesh(new THREE.TorusGeometry(0.25, 0.04, 6, 18), toon('#fffaf0'));
  roundWindow.add(frame);
  root.add(tag(at(roundWindow, 0, 3.25, 1.34), 'window', 0.45));

  // Little flowers in the window boxes.
  for (const x of [-0.95, 0.95]) {
    const flowers = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      flowers.add(at(sphere(0.06, ['#e8505b', '#f6d04d', '#f39ab5', '#f7f3ea'][i], 6, 5), (i - 1.5) * 0.15, 0, 0));
    }
    root.add(tag(at(flowers, x, 1.17, 1.38), 'flower', 0.2));
  }

  const chimney = new THREE.Group();
  chimney.add(at(box(0.42, 1.3, 0.42, '#b5583f'), 0, 0.65, 0));
  chimney.add(at(box(0.5, 0.1, 0.5, '#8f4130'), 0, 1.32, 0));
  root.add(tag(at(chimney, 0.95, 3.05, -0.6), 'chimney', 1.6));

  // Smoke puffs drift up from the chimney and fade by shrinking.
  const smoke = new THREE.Group();
  const puffMaterial = new THREE.MeshToonMaterial({ color: '#f4f4f0', transparent: true, opacity: 0.85 });
  const puffs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), puffMaterial);
    puff.userData.noPick = true;
    puffs.push(puff);
    smoke.add(puff);
  }
  smoke.position.set(0.95, 4.5, -0.6);
  root.add(smoke);
  const offsets = puffs.map(() => random());
  onFrame((time) => {
    puffs.forEach((puff, i) => {
      const life = (time * 0.16 + i / puffs.length + offsets[i] * 0.05) % 1;
      puff.position.set(Math.sin(life * 4 + i) * 0.25 + life * 0.8, life * 2.6, Math.cos(life * 3 + i) * 0.15);
      const size = Math.sin(life * Math.PI) * (0.7 + life);
      puff.scale.setScalar(Math.max(0.01, size));
    });
  });

  return { house: root, smoke };
}

function well(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.78, 0.82, 0.75, '#a7a39a', 14), 0, 0.375, 0));
  group.add(at(cylinder(0.84, 0.84, 0.1, '#8f8b83', 14), 0, 0.78, 0));
  const water = cylinder(0.62, 0.62, 0.02, '#3d7590', 14);
  water.castShadow = false;
  group.add(at(water, 0, 0.62, 0));
  for (const x of [-0.72, 0.72]) group.add(at(box(0.12, 1.55, 0.12, '#8b5e3c'), x, 1.5, 0));
  const axle = cylinder(0.05, 0.05, 1.5, '#7a5232', 8);
  axle.rotation.z = Math.PI / 2;
  group.add(at(axle, 0, 1.95, 0));
  group.add(at(cylinder(0.012, 0.012, 0.75, '#d9c49a', 4), 0, 1.55, 0));
  for (const side of [-1, 1]) {
    const plank = box(1.85, 0.06, 0.62, '#a65b45');
    plank.rotation.x = side * 0.62;
    group.add(at(plank, 0, 2.38, side * 0.25));
  }
  return group;
}

function bucket(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.3, 14, 1, true), toon('#6b8fa3', { side: THREE.DoubleSide })), 0, 0.15, 0));
  group.add(at(cylinder(0.15, 0.15, 0.02, '#5a7a8d', 14), 0, 0.01, 0));
  group.add(at(cylinder(0.17, 0.17, 0.02, '#3d7590', 14), 0, 0.24, 0));
  const handle = mesh(new THREE.TorusGeometry(0.19, 0.012, 5, 14, Math.PI), toon('#4a5560'));
  group.add(at(handle, 0, 0.3, 0));
  return group;
}

function bench(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) group.add(at(box(1.7, 0.06, 0.14, WOOD), 0, 0.46, (i - 1) * 0.16));
  for (const x of [-0.7, 0.7]) {
    group.add(at(box(0.08, 0.46, 0.44, WOOD_DARK), x, 0.23, 0));
    group.add(at(box(0.08, 0.55, 0.06, WOOD_DARK), x, 0.72, -0.24));
  }
  for (const y of [0.68, 0.88]) {
    const plank = box(1.7, 0.12, 0.05, WOOD);
    plank.rotation.x = -0.12;
    group.add(at(plank, 0, y, -0.27));
  }
  return group;
}

function cat(): THREE.Group {
  const group = new THREE.Group();
  const fur = '#f0a24b';
  const body = sphere(0.2, fur);
  body.scale.set(1.35, 0.62, 1);
  group.add(at(body, 0, 0.12, 0));
  const head = new THREE.Group();
  head.add(sphere(0.12, fur));
  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.045, 0.08, 4), toon(fur));
    ear.rotation.z = side * -0.35;
    head.add(at(ear, side * 0.065, 0.1, 0));
    // Closed eyes: two short dark lines.
    head.add(at(box(0.04, 0.008, 0.01, '#3b2a1f'), side * 0.045, 0.015, 0.112));
  }
  head.add(at(sphere(0.014, '#e57d84', 6, 4), 0, -0.02, 0.118));
  group.add(at(head, 0.26, 0.13, 0.04));
  const tail = mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 12, Math.PI * 0.9), toon('#e08b35'));
  tail.rotation.x = Math.PI / 2;
  tail.rotation.z = Math.PI * 0.55;
  group.add(at(tail, -0.02, 0.06, 0));
  // Darker stripes on the back.
  for (let i = 0; i < 3; i++) {
    const stripe = box(0.03, 0.02, 0.26, '#d9822f');
    group.add(at(stripe, -0.12 + i * 0.1, 0.235, 0));
  }
  onFrame((time) => {
    // Slow breathing while asleep.
    body.scale.y = 0.62 + Math.sin(time * 1.6) * 0.025;
  });
  return group;
}

function fence(length: number): THREE.Group {
  const group = new THREE.Group();
  const posts = Math.round(length / 1.1);
  for (let i = 0; i <= posts; i++) {
    const x = -length / 2 + (i * length) / posts;
    group.add(at(box(0.12, 0.85, 0.12, '#c8a070'), x, 0.425, 0));
    const cap = mesh(new THREE.ConeGeometry(0.09, 0.14, 4), toon('#c8a070'));
    cap.rotation.y = Math.PI / 4;
    group.add(at(cap, x, 0.92, 0));
  }
  for (const y of [0.32, 0.66]) group.add(at(box(length, 0.08, 0.05, '#b48a5a'), 0, y, 0.07));
  return group;
}

function bird(): THREE.Group {
  const group = new THREE.Group();
  const body = sphere(0.075, '#4a8fd6', 10, 8);
  body.scale.set(1.25, 0.95, 0.95);
  group.add(at(body, 0, 0.07, 0));
  const belly = sphere(0.055, '#f5f1e6', 8, 6);
  group.add(at(belly, 0.025, 0.05, 0));
  const head = new THREE.Group();
  head.add(sphere(0.05, '#4a8fd6', 10, 8));
  const beak = mesh(new THREE.ConeGeometry(0.016, 0.05, 5), toon('#f2a33a'));
  beak.rotation.z = -Math.PI / 2;
  head.add(at(beak, 0.06, -0.005, 0));
  for (const side of [-1, 1]) head.add(at(sphere(0.01, '#1f2329', 6, 4), 0.03, 0.015, side * 0.035));
  group.add(at(head, 0.07, 0.15, 0));
  const tail = box(0.08, 0.015, 0.05, '#3b76b5');
  tail.rotation.z = 0.4;
  group.add(at(tail, -0.11, 0.1, 0));
  // Looks around and hops now and then.
  onFrame((time) => {
    head.rotation.y = Math.sin(time * 0.9) > 0.6 ? 0.6 : Math.sin(time * 0.9) < -0.6 ? -0.5 : 0;
    const hopPhase = time % 4.5;
    group.position.y = hopPhase < 0.3 ? Math.sin((hopPhase / 0.3) * Math.PI) * 0.08 + group.userData.baseY : group.userData.baseY;
  });
  return group;
}

function cart(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(1.45, 0.1, 0.95, WOOD), 0, 0.5, 0));
  for (const side of [-1, 1]) group.add(at(box(1.45, 0.3, 0.06, '#b78350'), 0, 0.7, side * 0.45));
  group.add(at(box(0.06, 0.3, 0.95, '#b78350'), 0.7, 0.7, 0));
  group.add(at(box(0.06, 0.3, 0.95, '#b78350'), -0.7, 0.7, 0));
  for (const side of [-1, 1]) {
    const wheel = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 14), toon(WOOD_DARK));
    wheel.rotation.x = Math.PI / 2;
    group.add(at(wheel, 0.1, 0.38, side * 0.55));
    const hub = cylinder(0.08, 0.08, 0.12, '#4a4f55', 8);
    hub.rotation.x = Math.PI / 2;
    group.add(at(hub, 0.1, 0.38, side * 0.55));
    const handle = box(1.2, 0.06, 0.06, WOOD_DARK);
    handle.rotation.z = 0.32;
    group.add(at(handle, -1.15, 0.32, side * 0.38));
  }
  // Two sacks of flour in the back.
  for (let i = 0; i < 2; i++) {
    const sack = blob(0.26, '#e3d3ad', 1);
    sack.scale.set(1, 1.2, 0.85);
    group.add(at(sack, -0.3 + i * 0.5, 0.82, (i - 0.5) * 0.25));
  }
  return group;
}

function barrel(): THREE.Group {
  const group = new THREE.Group();
  const profile = [[0, 0], [0.3, 0], [0.34, 0.2], [0.36, 0.38], [0.34, 0.56], [0.3, 0.76], [0, 0.76]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  );
  group.add(mesh(new THREE.LatheGeometry(profile, 16), toon('#9b6838')));
  for (const y of [0.14, 0.62]) {
    const hoop = mesh(new THREE.TorusGeometry(0.335, 0.018, 5, 20), toon('#555c63'));
    hoop.rotation.x = Math.PI / 2;
    group.add(at(hoop, 0, y, 0));
  }
  group.add(at(cylinder(0.29, 0.29, 0.02, '#b98652', 16), 0, 0.76, 0));
  return group;
}

function bicycle(): THREE.Group {
  const group = new THREE.Group();
  const frameColor = '#4f8a85';
  for (const x of [-0.52, 0.52]) {
    const wheel = mesh(new THREE.TorusGeometry(0.33, 0.035, 6, 20), toon('#2f3542'));
    group.add(at(wheel, x, 0.35, 0));
    const hub = cylinder(0.04, 0.04, 0.06, '#9aa3ab', 8);
    hub.rotation.x = Math.PI / 2;
    group.add(at(hub, x, 0.35, 0));
  }
  const tube = (from: [number, number], to: [number, number]) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    const part = cylinder(0.022, 0.022, length, frameColor, 6);
    part.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    return at(part, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0);
  };
  const pedal: [number, number] = [-0.02, 0.36];
  const seat: [number, number] = [-0.12, 0.82];
  const head: [number, number] = [0.38, 0.82];
  group.add(tube([-0.52, 0.35], pedal), tube(pedal, seat), tube(seat, head), tube(pedal, head), tube([-0.52, 0.35], seat), tube(head, [0.52, 0.35]));
  group.add(at(box(0.24, 0.05, 0.1, '#2f3542'), -0.14, 0.87, 0));
  const bar = cylinder(0.018, 0.018, 0.45, '#2f3542', 6);
  bar.rotation.x = Math.PI / 2;
  group.add(at(bar, 0.4, 0.92, 0));
  // A little basket on the front, because it's a village bike.
  group.add(at(box(0.24, 0.16, 0.3, '#c58a45'), 0.52, 0.86, 0));
  return group;
}

function flowerPatch(random: () => number, count: number): THREE.Group {
  const group = new THREE.Group();
  const colors = ['#e8505b', '#f6d04d', '#f7f3ea', '#9b6bd3', '#f39ab5'];
  for (let i = 0; i < count; i++) {
    const flower = new THREE.Group();
    const height = 0.22 + random() * 0.2;
    flower.add(at(cylinder(0.01, 0.012, height, '#4f8a35', 4), 0, height / 2, 0));
    const color = colors[Math.floor(random() * colors.length)];
    const head = new THREE.Group();
    for (let p = 0; p < 5; p++) {
      const angle = (p / 5) * Math.PI * 2;
      const petal = sphere(0.04, color, 6, 4);
      petal.scale.set(1, 0.35, 0.7);
      petal.rotation.y = -angle;
      head.add(at(petal, Math.cos(angle) * 0.045, 0, Math.sin(angle) * 0.045));
    }
    head.add(sphere(0.025, color === '#f6d04d' ? '#e07b2a' : '#f6c23d', 6, 4));
    head.rotation.x = 0.3;
    flower.add(at(head, 0, height, 0));
    const leaf = sphere(0.04, '#5c9b3b', 6, 4);
    leaf.scale.set(1.4, 0.25, 0.6);
    flower.add(at(leaf, 0.04, height * 0.4, 0));
    flower.position.set((random() - 0.5) * 0.9, 0, (random() - 0.5) * 0.9);
    flower.rotation.y = random() * Math.PI * 2;
    group.add(flower);
  }
  const phase = random() * 10;
  onFrame((time) => {
    group.children.forEach((flower, i) => {
      flower.rotation.z = Math.sin(time * 1.6 + phase + i) * 0.06;
    });
  });
  return group;
}

function butterfly(home: THREE.Vector3, random: () => number): THREE.Group {
  const group = new THREE.Group();
  const wingMaterial = toon('#f6a23a', { side: THREE.DoubleSide });
  const wings: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    const wing = mesh(new THREE.CircleGeometry(0.075, 10), wingMaterial, { castShadow: false });
    wing.scale.set(1, 0.8, 1);
    wing.rotation.x = -Math.PI / 2;
    pivot.add(at(wing, 0, 0, side * 0.07));
    const spot = mesh(new THREE.CircleGeometry(0.025, 8), toon('#2f3542', { side: THREE.DoubleSide }), { castShadow: false });
    spot.rotation.x = -Math.PI / 2;
    pivot.add(at(spot, 0.015, 0.002, side * 0.085));
    pivot.userData.side = side;
    wings.push(pivot);
    group.add(pivot);
  }
  const body = cylinder(0.01, 0.01, 0.1, '#2f3542', 5);
  body.rotation.z = Math.PI / 2;
  group.add(body);
  // A larger invisible sphere makes the tiny butterfly easy to tap.
  const hitArea = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  group.add(hitArea);

  const phase = random() * 10;
  const previous = new THREE.Vector3();
  onFrame((time) => {
    previous.copy(group.position);
    const t = time * 0.35 + phase;
    group.position.set(
      home.x + Math.sin(t) * 1.3 + Math.sin(t * 2.7) * 0.3,
      home.y + 0.7 + Math.sin(t * 1.9) * 0.3 + Math.abs(Math.sin(time * 9)) * 0.05,
      home.z + Math.cos(t * 0.8) * 1.0,
    );
    const dx = group.position.x - previous.x;
    const dz = group.position.z - previous.z;
    if (Math.abs(dx) + Math.abs(dz) > 1e-5) group.rotation.y = Math.atan2(-dz, dx);
    const flap = Math.sin(time * 18) * 0.9;
    for (const wing of wings) wing.rotation.x = wing.userData.side * flap;
  });
  return group;
}

export function buildVillage(): Village {
  const random = seededRandom(2024);
  const group = new THREE.Group();
  const obstacles: Obstacle[] = [];
  const colliders: CircleCollider[] = [];
  // `grassRadius` keeps blades out from under the prop; `collider` (defaulting to the same)
  // stops the player walking through it.
  const place = (object: THREE.Object3D, wordId: string, anchorY: number, x: number, z: number, grassRadius: number, rotationY = 0, collider = grassRadius) => {
    object.position.set(x, object.position.y + terrainHeight(x, z), z);
    object.rotation.y = rotationY;
    group.add(tag(object, wordId, anchorY));
    if (grassRadius > 0) obstacles.push({ x, z, radius: grassRadius });
    if (collider > 0) colliders.push({ x, z, radius: collider });
    return object;
  };

  // Trees near the stall, then a loose ring further out for depth.
  const nearTrees: [number, number, number][] = [[-5.4, -2.4, 1.15], [6.6, -1.2, 0.95], [-9.2, 3.6, 1.0], [7.5, -9.5, 1.25], [10.5, 4.8, 0.85], [-12, -8, 1.2]];
  for (const [x, z, size] of nearTrees) place(fluffyTree(random, size), 'tree', 5.6 * size, x, z, 0.7, random() * Math.PI, 0.3 * size);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + random() * 0.3;
    const distance = 19 + random() * 14;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance - 3;
    // Keep the view down the path in front of the stall open.
    if (z > 6 && Math.abs(x) < 16) continue;
    const size = 0.95 + random() * 0.6;
    place(fluffyTree(random, size), 'tree', 5.6 * size, x, z, 0.7, random() * Math.PI, 0.3 * size);
  }

  const { house: cottage } = house(random);
  place(cottage, 'house', 4.2, 5.2, -5.8, 2.4, -0.45, 0);
  // The cottage is a rotated box: three circles along its long side approximate it.
  for (const along of [-0.9, 0, 0.9]) {
    colliders.push({ x: 5.2 + Math.cos(-0.45) * along, z: -5.8 - Math.sin(-0.45) * along, radius: 1.4 });
  }

  place(well(), 'well', 2.7, -3.9, 0.8, 1.0, 0.3, 0.95);
  place(bucket(), 'bucket', 0.5, -2.85, 1.65, 0.3, 0.4, 0.22);

  const seat = place(bench(), 'bench', 1.2, 3.5, 1.3, 0.9, -0.55, 0.8);
  const sleepyCat = cat();
  sleepyCat.position.set(-0.3, 0.49, 0.02);
  sleepyCat.rotation.y = 0.2;
  seat.add(tag(sleepyCat, 'cat', 0.45));

  const backFence = place(fence(7.2), 'fence', 1.2, -5.8, -4.2, 0, 0.08, 0);
  for (let i = 0; i < 7; i++) {
    obstacles.push({ x: -9.2 + i * 1.1, z: -4.4 + i * 0.09, radius: 0.35 });
    colliders.push({ x: -9.2 + i * 1.1, z: -4.4 + i * 0.09, radius: 0.25 });
  }
  const perch = bird();
  perch.userData.baseY = 0.98;
  perch.position.set(1.65, 0.98, 0);
  backFence.add(tag(perch, 'bird', 0.4));

  place(cart(), 'cart', 1.4, -6.6, -0.4, 1.2, 0.65, 1.0);
  place(barrel(), 'barrel', 1.0, 2.35, -0.55, 0.5, 0, 0.42);

  place(bicycle(), 'bicycle', 1.2, 2.55, -4.1, 0.8, 0.35, 0.6);

  const rockSpots: [number, number, number][] = [[-2.4, 4.6, 0.32], [5.9, 3.4, 0.45], [-7.4, -2.8, 0.55], [8.8, -3.5, 0.4], [-11, 7, 0.7], [13, 9, 0.9], [-15, -3, 1.1]];
  for (const [x, z, size] of rockSpots) {
    const rock = blob(size, '#9b968a', 1, 0.18, random);
    rock.scale.y = 0.65;
    rock.position.y = size * 0.25;
    place(rock, 'rock', size + 0.2, x, z, size + 0.1, random() * Math.PI, size * 0.85);
  }

  const flowerSpots: [number, number, number][] = [[-2.7, 2.6, 8], [2.3, 2.0, 7], [-1.3, 4.9, 6], [3.6, -3.2, 8], [1.2, 5.3, 6], [-4.8, -3.2, 7], [6.5, 6.5, 9], [-7, 6, 8]];
  for (const [x, z, count] of flowerSpots) {
    place(flowerPatch(random, count), 'flower', 0.6, x, z, 0.6, 0, 0);
  }
  group.add(tag(butterfly(new THREE.Vector3(2.0, 0, 2.6), random), 'butterfly', 0.3));
  group.add(tag(butterfly(new THREE.Vector3(-2.2, 0, 3.6), random), 'butterfly', 0.3));

  // No grass under the stall itself.
  obstacles.push({ x: 0, z: 0, radius: 2.4 }, { x: -2.25, z: 0.65, radius: 0.8 });
  return { group, obstacles, colliders };
}
