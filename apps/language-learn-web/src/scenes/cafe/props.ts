// The café's things, built from primitives in the painted toon look. Each faces +z (its
// front) with its base on y = 0 unless said otherwise; the scene turns, places and tags them.

import * as THREE from 'three';
import { at, box, cylinder, enlarge, mesh, sphere, textTexture, toon } from '../../world/toon';
import type { Pastry } from './dialogue';

const STEEL = '#c3c9cf';
const DARK_STEEL = '#7d858d';
const WOOD = '#9b6a4a';
const COUNTER_TOP = '#efe6d8';
const COFFEE = '#5a3a26';
const LATTE = '#c99f72';

/** See-through glass: unlit, faint, and never hiding what is behind it. */
function glass(colour = '#dff1f6', opacity = 0.22): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false });
}

/** Taps go through it (glass in front of things to tap). */
function noHit<T extends THREE.Object3D>(object: T): T {
  object.raycast = () => {};
  return object;
}

/** A flat face with a canvas drawing, unlit so it reads like a printed sign. */
function face(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, pixels = 512): THREE.Mesh {
  const texture = textTexture(draw, pixels, Math.round((pixels * height) / width));
  return mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false, receiveShadow: false });
}

// ── The counters ────────────────────────────────────────────────────────

/** A shop counter: wood panels in front, a pale stone top. Its top is at `height`. */
export function counter(length: number, height = 1.0, depth = 0.7): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(length, height - 0.05, depth, WOOD), 0, (height - 0.05) / 2, 0));
  // Vertical boards on the customer side, and a dark kick plate along the floor.
  for (let x = -length / 2 + 0.25; x < length / 2 - 0.1; x += 0.3) {
    group.add(at(box(0.015, height - 0.2, 0.01, '#87583b'), x, (height - 0.05) / 2 + 0.05, depth / 2 + 0.005));
  }
  group.add(at(box(length, 0.1, 0.02, '#5c3d2a'), 0, 0.05, depth / 2 + 0.01));
  group.add(at(box(length + 0.06, 0.05, depth + 0.06, COUNTER_TOP), 0, height - 0.025, 0));
  return group;
}

/** A low cupboard along a wall, with a shelf of mugs on the wall above it. */
export function backBar(length: number): THREE.Group {
  const group = new THREE.Group();
  const height = 0.95;
  group.add(at(box(length, height - 0.05, 0.6, '#d9c7ad'), 0, (height - 0.05) / 2, 0));
  for (let x = -length / 2 + 0.3; x < length / 2; x += 0.6) group.add(at(box(0.56, height - 0.2, 0.01, '#cdb898'), x, height / 2, 0.305));
  group.add(at(box(length + 0.04, 0.05, 0.64, COUNTER_TOP), 0, height - 0.025, 0));
  return group;
}

/** A wall shelf with mugs and jars of beans; its back is at z = 0. */
export function wallShelf(length: number): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(length, 0.04, 0.24, '#8a5d40'), 0, 0, 0.12));
  for (let x = -length / 2 + 0.15; x < length / 2 - 0.1; x += 0.22) {
    const cup = mug(x % 0.44 < 0.22 ? '#f4efe6' : '#c8553d');
    cup.position.set(x, 0.02, 0.12);
    cup.rotation.y = 0.6;
    group.add(cup);
  }
  return group;
}

export function espressoMachine(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.9, 0.42, 0.5, STEEL), 0, 0.21, 0));
  group.add(at(box(0.86, 0.22, 0.02, '#c8553d'), 0, 0.27, 0.255));
  group.add(at(box(0.92, 0.04, 0.52, DARK_STEEL), 0, 0.44, 0));
  // Cups warming on top.
  for (const x of [-0.25, -0.1, 0.1, 0.25]) group.add(at(cylinder(0.035, 0.03, 0.06, '#f4efe6', 12), x, 0.49, 0));
  // Two group heads with their handles, and the drip tray under them.
  for (const x of [-0.2, 0.2]) {
    group.add(at(cylinder(0.045, 0.045, 0.06, DARK_STEEL, 14), x, 0.13, 0.3));
    group.add(at(box(0.03, 0.03, 0.18, '#2e2a28'), x, 0.11, 0.42));
  }
  group.add(at(box(0.7, 0.03, 0.14, DARK_STEEL), 0, 0.015, 0.3));
  // The steam wand, angled down at the side.
  const wand = cylinder(0.008, 0.008, 0.22, DARK_STEEL, 6);
  wand.rotation.z = 0.35;
  group.add(at(wand, 0.42, 0.2, 0.3));
  return group;
}

export function coffeeGrinder(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.18, 0.28, 0.22, '#3a3533'), 0, 0.14, 0));
  group.add(at(cylinder(0.04, 0.05, 0.06, DARK_STEEL, 12), 0, 0.31, 0));
  // The hopper, full of beans.
  group.add(at(cylinder(0.075, 0.045, 0.06, '#6a4430', 14), 0, 0.37, 0));
  const hopper = mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.22, 16), glass('#e8f2f5', 0.35), { castShadow: false });
  group.add(at(hopper, 0, 0.45, 0));
  group.add(at(cylinder(0.105, 0.105, 0.02, '#2e2a28', 16), 0, 0.57, 0));
  return group;
}

/** Two bags of coffee beans and an open jar of them. */
export function coffeeBeans(): THREE.Group {
  const group = new THREE.Group();
  for (const [x, tilt] of [[-0.12, 0.05], [0.12, -0.08]] as const) {
    const bag = new THREE.Group();
    bag.add(at(box(0.18, 0.26, 0.1, '#b88a5a'), 0, 0.13, 0));
    bag.add(at(box(0.19, 0.05, 0.11, '#9c7048'), 0, 0.27, 0));
    bag.add(at(box(0.1, 0.08, 0.005, '#f2e8d8'), 0, 0.14, 0.052));
    bag.rotation.y = tilt;
    group.add(at(bag, x, 0, 0));
  }
  return group;
}

export function milkPitcher(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.045, 0.055, 0.12, STEEL, 14), 0, 0.06, 0));
  const spout = box(0.03, 0.02, 0.04, STEEL);
  spout.rotation.x = -0.4;
  group.add(at(spout, 0, 0.12, 0.05));
  const handle = mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 10, Math.PI), toon(STEEL));
  handle.rotation.y = Math.PI / 2;
  handle.rotation.x = Math.PI / 2;
  group.add(at(handle, 0, 0.07, -0.06));
  return enlarge(group);
}

export function cashRegister(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.42, 0.1, 0.36, '#3d3f45'), 0, 0.05, 0));
  group.add(at(box(0.38, 0.015, 0.06, '#575a62'), 0, 0.07, 0.17));
  group.add(at(cylinder(0.02, 0.025, 0.14, '#3d3f45', 8), 0, 0.17, -0.06));
  const screen = new THREE.Group();
  screen.add(box(0.32, 0.22, 0.025, '#2b2d31'));
  screen.add(at(face(0.29, 0.19, (ctx, w, h) => {
    ctx.fillStyle = '#e9f3f1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4f9a94';
    for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) ctx.fillRect(14 + column * (w - 20) / 4, 14 + row * (h - 20) / 3, (w - 20) / 4 - 10, (h - 20) / 3 - 10);
  }, 256), 0, 0, 0.0135));
  // The screen faces the barista (−z); the scene turns the register so it does.
  screen.rotation.y = Math.PI;
  screen.rotation.x = 0.35;
  group.add(at(screen, 0, 0.3, -0.06));
  return group;
}

export interface CardReader {
  group: THREE.Group;
  setPaid(paid: boolean): void;
}

/** A card reader on a little stand, its screen toward the customer (+z). */
export function cardReader(): CardReader {
  const group = new THREE.Group();
  group.add(at(cylinder(0.05, 0.06, 0.02, '#3d3f45', 12), 0, 0.01, 0));
  const body = new THREE.Group();
  body.add(box(0.1, 0.16, 0.03, '#2b2d31'));
  const screenMaterial = new THREE.MeshBasicMaterial({ color: '#bfe3ff' });
  body.add(at(mesh(new THREE.PlaneGeometry(0.07, 0.07), screenMaterial, { castShadow: false }), 0, 0.03, 0.016));
  for (let i = 0; i < 9; i++) body.add(at(box(0.016, 0.01, 0.004, '#575a62'), -0.022 + (i % 3) * 0.022, -0.025 - Math.floor(i / 3) * 0.016, 0.016));
  body.rotation.x = -0.5;
  group.add(at(body, 0, 0.1, 0));
  enlarge(group);
  return {
    group,
    setPaid(paid) {
      screenMaterial.color.set(paid ? '#8fd694' : '#bfe3ff');
    },
  };
}

export function tipJar(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 5; i++) group.add(at(cylinder(0.018, 0.018, 0.005, '#e2b84f', 10), -0.025 + (i % 3) * 0.025, 0.004 + Math.floor(i / 3) * 0.006, (i % 2) * 0.02 - 0.01));
  group.add(at(box(0.05, 0.004, 0.025, '#8fbf7f'), 0.01, 0.014, 0.0));
  group.add(at(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.15, 16, 1, true), glass('#e3f2f6', 0.3), { castShadow: false }), 0, 0.075, 0));
  group.add(at(face(0.08, 0.035, (ctx, w, h) => {
    ctx.fillStyle = '#f6efdd';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5c3d2a';
    ctx.font = `bold ${Math.round(h * 0.7)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TIPS', w / 2, h / 2 + 2);
  }, 128), 0, 0.08, 0.061));
  return enlarge(group);
}

/** The receipt that comes out of the register: a strip of paper with the order number. */
export function receipt(number: number): THREE.Mesh {
  const paper = face(0.14, 0.24, (ctx, w, h) => {
    ctx.fillStyle = '#fbf8f1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8d8a84';
    for (let y = 14; y < h * 0.45; y += 10) ctx.fillRect(10, y, w - 20 - ((y * 7) % 30), 4);
    ctx.fillStyle = '#2e2a28';
    ctx.font = `bold ${Math.round(w * 0.34)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`#${number}`, w / 2, h * 0.78);
  }, 128);
  (paper.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
  return paper;
}

// ── Pastries ────────────────────────────────────────────────────────────

export function makePastry(id: Pastry): THREE.Group {
  const group = new THREE.Group();
  if (id === 'croissant') {
    // Five rolled lumps along a gentle curve, fattest in the middle, alternating shades so the
    // layers read.
    for (let i = 0; i < 5; i++) {
      const along = (i - 2) / 2;
      const radius = 0.03 - Math.abs(along) * 0.011;
      const lump = sphere(radius, i % 2 ? '#c9853f' : '#dfa458', 10, 8);
      lump.scale.set(0.8, 0.75, 1);
      lump.rotation.y = along * 0.7;
      group.add(at(lump, along * 0.05, radius * 0.75, -Math.abs(along) * 0.025 + 0.015));
    }
  } else if (id === 'muffin') {
    group.add(at(cylinder(0.04, 0.03, 0.045, '#e9d6b4', 14), 0, 0.0225, 0));
    const top = mesh(new THREE.SphereGeometry(0.048, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#a2643d'));
    group.add(at(top, 0, 0.042, 0));
    for (const [x, z] of [[0.02, 0.015], [-0.018, -0.01], [0.005, -0.025], [-0.02, 0.022]]) group.add(at(sphere(0.007, '#4a4a8a', 6, 4), x, 0.075, z));
  } else if (id === 'bagel') {
    const ring = mesh(new THREE.TorusGeometry(0.04, 0.02, 10, 18), toon('#c98a4a'));
    ring.rotation.x = -Math.PI / 2;
    group.add(at(ring, 0, 0.018, 0));
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      group.add(at(box(0.006, 0.003, 0.004, '#f4ead2'), Math.cos(angle) * 0.04, 0.038, Math.sin(angle) * 0.04));
    }
  } else {
    group.add(at(cylinder(0.05, 0.05, 0.014, '#d9a35f', 16), 0, 0.007, 0));
    for (const [x, z] of [[0.02, 0.01], [-0.02, 0.02], [-0.01, -0.025], [0.025, -0.02], [0, 0]]) group.add(at(box(0.01, 0.006, 0.01, '#4a2e22'), x, 0.016, z));
  }
  return enlarge(group);
}

export interface PastryCase {
  group: THREE.Group;
  /** Every pastry in the case, by kind (the scene tags them). */
  pastries: Map<Pastry, THREE.Group[]>;
}

/** A glass case on the counter: two shelves of pastries behind glass. Base on y = 0. */
export function pastryCase(width = 1.4): PastryCase {
  const group = new THREE.Group();
  const depth = 0.55;
  const height = 0.5;
  group.add(at(box(width, 0.04, depth, '#5c3d2a'), 0, 0.02, 0));
  group.add(at(box(width - 0.06, 0.015, depth - 0.06, '#f4efe6'), 0, 0.26, 0));
  group.add(at(box(width, 0.03, depth, '#5c3d2a'), 0, height, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) group.add(at(box(0.025, height, 0.025, '#5c3d2a'), x * (width / 2 - 0.0125), height / 2, z * (depth / 2 - 0.0125)));
  // Glass on the customer's side and the ends; open at the back for the barista.
  const front = noHit(mesh(new THREE.PlaneGeometry(width - 0.05, height - 0.05), glass(), { castShadow: false, receiveShadow: false }));
  group.add(at(front, 0, height / 2, depth / 2 - 0.01));
  for (const side of [-1, 1]) {
    const end = noHit(mesh(new THREE.PlaneGeometry(depth - 0.05, height - 0.05), glass(), { castShadow: false, receiveShadow: false }));
    end.rotation.y = Math.PI / 2;
    group.add(at(end, side * (width / 2 - 0.01), height / 2, 0));
  }
  const pastries = new Map<Pastry, THREE.Group[]>();
  const rows: [Pastry, number, number][] = [
    ['croissant', 0.27, -width / 4],
    ['muffin', 0.27, width / 4],
    ['bagel', 0.045, -width / 4],
    ['cookie', 0.045, width / 4],
  ];
  for (const [id, shelfY, centreX] of rows) {
    const items: THREE.Group[] = [];
    for (let i = 0; i < 3; i++) {
      const pastry = makePastry(id);
      pastry.position.set(centreX - 0.21 + i * 0.21, shelfY, 0.06);
      pastry.rotation.y = i * 0.7;
      group.add(pastry);
      items.push(pastry);
    }
    pastries.set(id, items);
  }
  return { group, pastries };
}

// ── Cups and the things on the counter by the window ───────────────────

export function mug(colour = '#f4efe6', drink: string | null = null): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.042, 0.038, 0.09, colour, 14), 0, 0.045, 0));
  const handle = mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 12), toon(colour));
  group.add(at(handle, 0.045, 0.048, 0));
  if (drink) group.add(at(cylinder(0.036, 0.036, 0.004, drink, 14), 0, 0.085, 0));
  return enlarge(group);
}

export function plate(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.11, 0.08, 0.015, '#f7f4ee', 20), 0, 0.0075, 0));
  return enlarge(group);
}

export interface PaperCup {
  group: THREE.Group;
  setLid(on: boolean): void;
  setSleeve(on: boolean): void;
  setStraw(on: boolean): void;
}

/** A take-away cup: white paper for a hot drink, clear plastic with ice for an iced one.
 *  `drink` is the colour of what's in it. Base on y = 0. */
export function paperCup(kind: 'hot' | 'iced', drink = LATTE, height = 0.14): PaperCup {
  const group = new THREE.Group();
  const top = 0.046;
  const bottom = 0.034;
  if (kind === 'hot') {
    group.add(at(cylinder(top, bottom, height, '#f7f4ee', 16), 0, height / 2, 0));
    group.add(at(cylinder(top * 0.92, top * 0.92, 0.003, drink, 16), 0, height - 0.006, 0));
  } else {
    group.add(at(cylinder(top * 0.9, bottom * 0.9, height * 0.85, drink, 16), 0, height * 0.43, 0));
    for (const [x, z] of [[0.015, 0.01], [-0.015, 0.012], [0, -0.016]]) group.add(at(box(0.022, 0.022, 0.022, '#eef7fa'), x, height * 0.82, z));
    group.add(at(mesh(new THREE.CylinderGeometry(top, bottom, height, 16, 1, true), glass('#eaf5f8', 0.35), { castShadow: false }), 0, height / 2, 0));
  }
  const lid = new THREE.Group();
  if (kind === 'hot') {
    lid.add(at(cylinder(top + 0.003, top + 0.003, 0.012, '#ffffff', 16), 0, 0.006, 0));
    lid.add(at(cylinder(top * 0.8, top + 0.001, 0.008, '#ffffff', 16), 0, 0.016, 0));
  } else {
    lid.add(at(mesh(new THREE.SphereGeometry(top + 0.002, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), glass('#f2fafc', 0.45), { castShadow: false }), 0, 0, 0));
  }
  lid.position.y = height;
  const sleeve = at(cylinder(top * 0.97 + 0.002, top * 0.86 + 0.002, 0.05, '#b88a5a', 16), 0, height * 0.55, 0);
  const straw = at(cylinder(0.005, 0.005, 0.22, '#5aa56b', 6), 0.012, height + 0.03, 0);
  straw.rotation.z = 0.12;
  group.add(lid, sleeve, straw);
  lid.visible = sleeve.visible = straw.visible = false;
  enlarge(group);
  return {
    group,
    setLid: (on) => (lid.visible = on),
    setSleeve: (on) => (sleeve.visible = on),
    setStraw: (on) => (straw.visible = on),
  };
}

/** Colour of the drink in the cup. */
export const DRINK_COLOUR: Record<string, string> = { latte: LATTE, cappuccino: '#d9bd98', americano: COFFEE, mocha: '#7a4a32', tea: '#b5793a' };

export function lidStack(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 8; i++) group.add(at(cylinder(0.05, 0.05, 0.012, '#ffffff', 16), 0, 0.006 + i * 0.012, 0));
  return enlarge(group);
}

export function sleeveStack(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const band = box(0.14, 0.006, 0.06, i % 2 ? '#b88a5a' : '#a67a4f');
    band.rotation.y = (i % 3) * 0.08;
    group.add(at(band, 0, 0.003 + i * 0.006, 0));
  }
  return enlarge(group);
}

export function strawHolder(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.04, 0.035, 0.12, '#e8ecee', 14), 0, 0.06, 0));
  for (let i = 0; i < 7; i++) {
    const straw = cylinder(0.004, 0.004, 0.22, i % 2 ? '#5aa56b' : '#e8e1d2', 6);
    const angle = (i / 7) * Math.PI * 2;
    straw.rotation.z = Math.cos(angle) * 0.12;
    straw.rotation.x = Math.sin(angle) * 0.12;
    group.add(at(straw, Math.cos(angle) * 0.018, 0.13, Math.sin(angle) * 0.018));
  }
  return enlarge(group);
}

export function napkinDispenser(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.16, 0.1, 0.1, STEEL), 0, 0.05, 0));
  group.add(at(box(0.12, 0.04, 0.005, '#ffffff'), 0, 0.07, 0.052));
  group.add(at(box(0.13, 0.012, 0.09, '#ffffff'), 0, 0.106, 0));
  return enlarge(group);
}

export function sugarJar(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.04, 0.04, 0.07, '#ffffff', 14), 0, 0.035, 0));
  group.add(at(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 14, 1, true), glass('#eef6f8', 0.35), { castShadow: false }), 0, 0.05, 0));
  group.add(at(cylinder(0.048, 0.048, 0.015, STEEL, 14), 0, 0.105, 0));
  return enlarge(group);
}

/** A cup of wooden stirrers (or spoons), standing up. */
export function stickCup(kind: 'stirrer' | 'spoon'): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.035, 0.03, 0.09, kind === 'spoon' ? '#4f9a94' : '#e8ecee', 14), 0, 0.045, 0));
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const stick = kind === 'spoon' ? new THREE.Group() : box(0.008, 0.16, 0.003, '#d8b98a');
    if (kind === 'spoon') {
      stick.add(at(box(0.008, 0.13, 0.003, STEEL), 0, 0, 0));
      const bowl = sphere(0.012, STEEL, 8, 6);
      bowl.scale.set(1, 1.4, 0.4);
      stick.add(at(bowl, 0, 0.07, 0));
    }
    stick.rotation.z = Math.cos(angle) * 0.15;
    stick.rotation.x = Math.sin(angle) * 0.15;
    group.add(at(stick, Math.cos(angle) * 0.012, 0.12, Math.sin(angle) * 0.012));
  }
  return enlarge(group);
}

export function recyclingBin(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.38, 0.7, 0.38, '#4f86c6'), 0, 0.35, 0));
  group.add(at(box(0.4, 0.04, 0.4, '#3f6fa6'), 0, 0.72, 0));
  group.add(at(box(0.2, 0.02, 0.06, '#26466e'), 0, 0.745, 0));
  group.add(at(face(0.24, 0.24, (ctx, w, h) => {
    ctx.fillStyle = '#4f86c6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = w * 0.07;
    ctx.lineJoin = 'round';
    // Three arrows chasing each other round a triangle.
    for (let i = 0; i < 3; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      const next = angle + (Math.PI * 2) / 3;
      const radius = w * 0.32;
      const x1 = w / 2 + Math.cos(angle) * radius;
      const y1 = h / 2 + Math.sin(angle) * radius;
      const x2 = w / 2 + Math.cos(next) * radius;
      const y2 = h / 2 + Math.sin(next) * radius;
      const endX = x1 + (x2 - x1) * 0.75;
      const endY = y1 + (y2 - y1) * 0.75;
      ctx.beginPath();
      ctx.moveTo(x1 + (x2 - x1) * 0.12, y1 + (y2 - y1) * 0.12);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      const head = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(endX + Math.cos(head) * w * 0.07, endY + Math.sin(head) * w * 0.07);
      ctx.lineTo(endX + Math.cos(head + 2.3) * w * 0.08, endY + Math.sin(head + 2.3) * w * 0.08);
      ctx.lineTo(endX + Math.cos(head - 2.3) * w * 0.08, endY + Math.sin(head - 2.3) * w * 0.08);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  }, 128), 0, 0.42, 0.191));
  return group;
}

// ── Signs and boards ────────────────────────────────────────────────────

/** The menu over the back counter: drinks by size, then the pastries. Its back is at z = 0. */
export function menuBoard(): THREE.Group {
  const group = new THREE.Group();
  const width = 3.0;
  const height = 1.15;
  group.add(at(box(width + 0.1, height + 0.1, 0.05, '#5c3d2a'), 0, 0, 0.025));
  group.add(at(face(width, height, (ctx, w, h) => {
    ctx.fillStyle = '#2f3a36';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4efe2';
    ctx.textBaseline = 'middle';
    const line = h / 8.5;
    const heading = (text: string, x: number, y: number) => {
      ctx.font = `bold ${Math.round(line * 0.8)}px sans-serif`;
      ctx.fillStyle = '#f2c94c';
      ctx.fillText(text, x, y);
      ctx.fillStyle = '#f4efe2';
    };
    ctx.font = `bold ${Math.round(line * 0.7)}px sans-serif`;
    heading('COFFEE & TEA', w * 0.04, line);
    ctx.font = `${Math.round(line * 0.62)}px sans-serif`;
    const columns = [w * 0.37, w * 0.45, w * 0.53];
    ['S', 'M', 'L'].forEach((size, index) => ctx.fillText(size, columns[index] + 8, line));
    ['Latte', 'Cappuccino', 'Americano', 'Mocha', 'Tea'].forEach((name, row) => {
      const y = line * (2.2 + row * 1.15);
      ctx.fillText(name, w * 0.04, y);
      ['3.50', '4.25', '4.75'].forEach((price, index) => ctx.fillText(price, columns[index], y));
    });
    ctx.fillText('Milk: whole · oat · almond', w * 0.04, line * 8.0);
    heading('PASTRIES', w * 0.66, line);
    ctx.font = `${Math.round(line * 0.62)}px sans-serif`;
    [['Croissant', '3.25'], ['Muffin', '2.75'], ['Bagel', '2.50'], ['Cookie', '2.00']].forEach(([name, price], row) => {
      const y = line * (2.2 + row * 1.15);
      ctx.fillText(name, w * 0.66, y);
      ctx.fillText(price, w * 0.88, y);
    });
  }, 1024), 0, 0, 0.051));
  return group;
}

/** A small plate with a word on it ("Pickup", "Restroom"), lettered on both sides. */
export function signPlate(text: string, width = 0.7, colour = '#5c3d2a'): THREE.Group {
  const plate = new THREE.Group();
  const height = width * 0.28;
  plate.add(box(width + 0.04, height + 0.04, 0.03, '#efe6d8'));
  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(h * 0.52)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  };
  const front = face(width, height, draw, 384);
  const back = front.clone();
  back.rotation.y = Math.PI;
  plate.add(at(front, 0, 0, 0.016), at(back, 0, 0, -0.016));
  return plate;
}

/** The café's sign on a post by the door: a cup and the name, on both sides. */
export function cafeSign(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.04, 0.05, 2.4, '#3a3533', 10), 0, 1.2, 0));
  group.add(at(box(0.9, 0.04, 0.04, '#3a3533'), 0.4, 2.3, 0));
  const board = new THREE.Group();
  board.add(box(0.8, 0.5, 0.05, '#2f3a36'));
  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#2f3a36';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f4efe2';
    // A cup with steam.
    ctx.fillRect(w * 0.42, h * 0.2, w * 0.16, h * 0.18);
    ctx.beginPath();
    ctx.arc(w * 0.6, h * 0.29, h * 0.05, -Math.PI / 2, Math.PI / 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#f4efe2';
    ctx.stroke();
    ctx.font = `bold ${Math.round(h * 0.2)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Corner Café', w / 2, h * 0.66);
  };
  const front = face(0.76, 0.46, draw, 512);
  const back = front.clone();
  back.rotation.y = Math.PI;
  board.add(at(front, 0, 0, 0.026), at(back, 0, 0, -0.026));
  group.add(at(board, 0.55, 1.98, 0));
  return group;
}

/** A sidewalk A-frame chalkboard. */
export function chalkboard(): THREE.Group {
  const group = new THREE.Group();
  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#2f3a36';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4efe2';
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(h * 0.1)}px sans-serif`;
    ctx.fillText('Corner Café', w / 2, h * 0.18);
    ctx.font = `${Math.round(h * 0.075)}px sans-serif`;
    ctx.fillText('Coffee · Tea', w / 2, h * 0.38);
    ctx.fillText('Fresh pastries', w / 2, h * 0.5);
    ctx.fillStyle = '#f2c94c';
    ctx.fillText('Come on in!', w / 2, h * 0.72);
  };
  for (const side of [-1, 1]) {
    const panel = new THREE.Group();
    panel.add(at(box(0.6, 0.9, 0.03, '#8a5d40'), 0, 0.45, 0));
    panel.add(at(face(0.52, 0.8, draw, 256), 0, 0.46, 0.016 * 1.0));
    panel.rotation.x = side * 0.22;
    panel.rotation.y = side === 1 ? 0 : Math.PI;
    group.add(at(panel, 0, 0, side * -0.1));
  }
  return group;
}

// ── Furniture ───────────────────────────────────────────────────────────

/** A tall stool with a round seat; the seat's top is at 0.78. */
export function barStool(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.17, 0.2, 0.03, DARK_STEEL, 16), 0, 0.015, 0));
  group.add(at(cylinder(0.025, 0.025, 0.72, DARK_STEEL, 8), 0, 0.38, 0));
  const ring = mesh(new THREE.TorusGeometry(0.14, 0.012, 6, 18), toon(DARK_STEEL));
  ring.rotation.x = Math.PI / 2;
  group.add(at(ring, 0, 0.3, 0));
  group.add(at(cylinder(0.18, 0.17, 0.06, '#7a4a32', 16), 0, 0.75, 0));
  return group;
}

export const STOOL_SEAT = 0.78;
export const CHAIR_SEAT = 0.505;

export function bookshelf(): THREE.Group {
  const group = new THREE.Group();
  const width = 1.0;
  const height = 1.8;
  const depth = 0.32;
  group.add(at(box(width, height, 0.03, '#8a5d40'), 0, height / 2, -depth / 2 + 0.015));
  for (const side of [-1, 1]) group.add(at(box(0.03, height, depth, '#8a5d40'), side * (width / 2 - 0.015), height / 2, 0));
  const colours = ['#c8553d', '#4f86c6', '#f2c94c', '#5aa56b', '#8e6bb0', '#e8e1d2', '#2f3a36'];
  let colour = 0;
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 0.04 + shelf * 0.44;
    group.add(at(box(width - 0.04, 0.03, depth, '#8a5d40'), 0, y, 0));
    // A row of books, leaving a gap at one end.
    let x = -width / 2 + 0.06;
    while (x < width / 2 - 0.16 - (shelf % 2) * 0.2) {
      const bookWidth = 0.04 + ((colour * 7) % 4) * 0.01;
      const bookHeight = 0.26 + ((colour * 5) % 3) * 0.04;
      group.add(at(box(bookWidth, bookHeight, 0.22, colours[colour % colours.length]), x + bookWidth / 2, y + 0.015 + bookHeight / 2, 0.01));
      x += bookWidth + 0.005;
      colour++;
    }
  }
  return group;
}

/** A book lying flat, its spine toward +x. */
export function book(colour = '#4f86c6'): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.16, 0.035, 0.22, colour), 0, 0.0175, 0));
  group.add(at(box(0.15, 0.028, 0.21, '#f6f1e4'), -0.006, 0.0175, 0));
  return enlarge(group, 1.4);
}

/** An open laptop, the screen toward −z (its user sits on that side). */
export function laptop(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.32, 0.015, 0.22, '#a9b0b8'), 0, 0.0075, 0));
  const lidGroup = new THREE.Group();
  lidGroup.add(at(box(0.32, 0.21, 0.012, '#a9b0b8'), 0, 0.105, 0));
  lidGroup.add(at(face(0.29, 0.18, (ctx, w, h) => {
    ctx.fillStyle = '#e9f3f1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9cc1d8';
    for (let i = 0; i < 6; i++) ctx.fillRect(16, 16 + i * 20, w * (0.4 + ((i * 3) % 5) * 0.1), 8);
  }, 256), 0, 0.105, -0.007));
  lidGroup.children[1].rotation.y = Math.PI;
  lidGroup.rotation.x = 0.25;
  group.add(at(lidGroup, 0, 0.015, 0.11));
  return group;
}

/** A jacket hung over the back of a chair (its back is at z = −0.23, as world/indoor.ts builds it). */
export function jacketOnChair(): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(0.5, 0.36, 0.1, '#6b7f5a'), 0, 0.78, -0.23));
  group.add(at(box(0.5, 0.05, 0.14, '#5b6d4c'), 0, 0.97, -0.23));
  for (const side of [-1, 1]) group.add(at(box(0.08, 0.38, 0.06, '#6b7f5a'), side * 0.2, 0.62, -0.17));
  return group;
}

/** A floor planter along the low front wall: a box of soil and leafy plants. */
export function planter(length: number): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(length, 0.12, 0.3, '#8a5d40'), 0, 0.06, 0));
  for (let x = -length / 2 + 0.2; x < length / 2; x += 0.35) {
    const leaves = sphere(0.16, x % 0.7 < 0.35 ? '#6f9c58' : '#86b06a', 10, 8);
    leaves.scale.y = 0.75;
    group.add(at(leaves, x, 0.2, 0));
  }
  return group;
}
