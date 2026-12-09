// Building blocks for scenes with rooms (a hospital, a school, a flat…), all from primitives
// in the painted toon look: floors with a tile pattern, walls with door and window openings,
// and everyday furniture. Rooms have no ceiling: the camera looks in from above, and a wall
// between the camera and the learner drops to a low stub (a dollhouse cutaway) instead of
// hiding them. Scenes tag what they use with a word (toon.ts `tag`); nothing here is a word.

import * as THREE from 'three';
import type { BoxCollider } from './player';
import { at, box, cylinder, glow, mesh, sphere, textTexture, toon } from './toon';

export const WALL_HEIGHT = 2.7;
export const WALL_THICKNESS = 0.16;
/** How tall a wall stays while it is cut away. */
const STUB_HEIGHT = 0.32;

// ── Floors ──────────────────────────────────────────────────────────────

export interface FloorStyle {
  color: string;
  /** Grout or seam colour. */
  line: string;
  /** Tile size in metres; planks are long thin tiles. */
  tile: [width: number, depth: number];
  /** Offset every other row by half a tile (planks, bricks). */
  stagger?: boolean;
}

/** A rectangle of floor at y = 0, marked as ground (the scene's `wordAt` names it). */
export function buildFloor(minX: number, maxX: number, minZ: number, maxZ: number, style: FloorStyle): THREE.Mesh {
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const texture = textTexture((ctx, w, h) => {
    ctx.fillStyle = style.color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = style.line;
    ctx.lineWidth = 4;
    // Two rows of tiles per texture, so staggered rows repeat cleanly.
    ctx.strokeRect(0, 0, w, h / 2);
    ctx.strokeRect(style.stagger ? -w / 2 : 0, h / 2, w, h / 2);
    if (style.stagger) ctx.strokeRect(w / 2, h / 2, w, h / 2);
  }, 128, 128);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(width / style.tile[0], depth / (style.tile[1] * 2));
  const material = toon('#ffffff', { map: texture, rim: false, brushScale: 0.6, brushStrength: 0.08 });
  const floor = mesh(new THREE.PlaneGeometry(width, depth), material, { castShadow: false });
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((minX + maxX) / 2, 0.002, (minZ + maxZ) / 2);
  floor.userData.terrain = true;
  return floor;
}

// ── Walls ───────────────────────────────────────────────────────────────

export interface Opening {
  /** Distance of the opening's centre from the wall's start. */
  at: number;
  width: number;
  /** A window: the sill height and the top of the glass. A door or gap goes to the floor. */
  kind: 'door' | 'gap' | 'window' | 'interior-window';
  sill?: number;
  top?: number;
}

export interface WallSpec {
  /** Walls run along x or along z, from one corner to the other. */
  from: [x: number, z: number];
  to: [x: number, z: number];
  openings?: Opening[];
}

export interface WallStyle {
  color: string;
  /** Baseboard, frames and the cut edge of a stub. */
  trim: string;
  /** Glass in the windows (outside walls look onto sky). */
  glass?: string;
}

/** One wall that drops to a stub when it would hide the learner. */
export interface Cutaway {
  full: THREE.Group;
  stub: THREE.Group;
  from: THREE.Vector2;
  to: THREE.Vector2;
  /** Seconds it stays cut after it stops being in the way, so it doesn't flicker. */
  hold: number;
}

export interface Walls {
  group: THREE.Group;
  colliders: BoxCollider[];
  cutaways: Cutaway[];
  /** Hang something (a clock, a sign) on wall `index`: it goes when the wall is cut away. */
  mount(index: number, object: THREE.Object3D): void;
  /** What each opening's frame is, by wall then opening, for tagging (window, door). */
  frames: THREE.Group[][];
}

export function buildWalls(specs: WallSpec[], style: WallStyle): Walls {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const cutaways: Cutaway[] = [];
  const frames: THREE.Group[][] = [];
  const wallMaterial = toon(style.color, { brushScale: 0.8, brushStrength: 0.12 });
  const trimMaterial = toon(style.trim);
  const glassMaterial = glow(style.glass ?? '#cfe6f4');

  for (const spec of specs) {
    const [x1, z1] = spec.from;
    const [x2, z2] = spec.to;
    const alongX = Math.abs(z2 - z1) < 1e-6;
    const length = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    // Lay the wall out along local +x, then turn it into place.
    const wall = new THREE.Group();
    wall.position.set(alongX ? Math.min(x1, x2) : x1, 0, alongX ? z1 : Math.min(z1, z2));
    // Turning by -90° takes the wall's +x onto world +z.
    if (!alongX) wall.rotation.y = -Math.PI / 2;
    const full = new THREE.Group();
    const stub = new THREE.Group();
    stub.visible = false;
    wall.add(full, stub);
    group.add(wall);

    const openings = (spec.openings ?? []).slice().sort((a, b) => a.at - b.at);
    const wallFrames: THREE.Group[] = [];
    // Solid runs between openings, plus what sits below and above each opening.
    const pieces: { start: number; end: number; bottom: number; top: number }[] = [];
    let cursor = 0;
    for (const opening of openings) {
      const start = opening.at - opening.width / 2;
      const end = opening.at + opening.width / 2;
      if (start > cursor) pieces.push({ start: cursor, end: start, bottom: 0, top: WALL_HEIGHT });
      const isWindow = opening.kind === 'window' || opening.kind === 'interior-window';
      const sill = isWindow ? (opening.sill ?? 0.9) : 0;
      const top = opening.top ?? (isWindow ? 2.1 : opening.kind === 'gap' ? WALL_HEIGHT : 2.2);
      if (sill > 0) pieces.push({ start, end, bottom: 0, top: sill });
      if (top < WALL_HEIGHT) pieces.push({ start, end, bottom: top, top: WALL_HEIGHT });
      if (opening.kind !== 'gap') {
        const frame = buildFrame(opening.width, sill, top, trimMaterial, isWindow ? glassMaterial : null);
        frame.position.x = opening.at;
        full.add(frame);
        wallFrames.push(frame);
      }
      cursor = end;
    }
    if (cursor < length) pieces.push({ start: cursor, end: length, bottom: 0, top: WALL_HEIGHT });
    frames.push(wallFrames);

    for (const piece of pieces) {
      const width = piece.end - piece.start;
      const height = piece.top - piece.bottom;
      const centre = (piece.start + piece.end) / 2;
      full.add(at(mesh(new THREE.BoxGeometry(width, height, WALL_THICKNESS), wallMaterial), centre, piece.bottom + height / 2, 0));
      if (piece.bottom === 0) {
        // Baseboard on both faces, and the low stub shown while the wall is cut away.
        full.add(at(mesh(new THREE.BoxGeometry(width, 0.1, WALL_THICKNESS + 0.03), trimMaterial, { castShadow: false }), centre, 0.05, 0));
        const stubHeight = Math.min(STUB_HEIGHT, height);
        stub.add(at(mesh(new THREE.BoxGeometry(width, stubHeight, WALL_THICKNESS), wallMaterial, { castShadow: false }), centre, stubHeight / 2, 0));
        stub.add(at(mesh(new THREE.BoxGeometry(width, 0.025, WALL_THICKNESS + 0.01), trimMaterial, { castShadow: false }), centre, stubHeight, 0));
      }
      // Colliders only where the wall reaches the floor (not above a door).
      if (piece.bottom === 0) {
        const half = WALL_THICKNESS / 2 + 0.02;
        if (alongX) colliders.push({ minX: wall.position.x + piece.start, maxX: wall.position.x + piece.end, minZ: z1 - half, maxZ: z1 + half });
        else colliders.push({ minX: x1 - half, maxX: x1 + half, minZ: wall.position.z + piece.start, maxZ: wall.position.z + piece.end });
      }
    }
    cutaways.push({ full, stub, from: new THREE.Vector2(x1, z1), to: new THREE.Vector2(x2, z2), hold: 0 });
  }

  return {
    group,
    colliders,
    cutaways,
    frames,
    mount(index, object) {
      // Mounted things are placed in world space; carry them over into the wall's frame.
      const full = cutaways[index].full;
      full.updateWorldMatrix(true, false);
      const inverse = full.matrixWorld.clone().invert();
      object.applyMatrix4(inverse);
      full.add(object);
    },
  };
}

/** A door or window frame (and its glass) centred on x = 0 in the wall's own frame. */
function buildFrame(width: number, sill: number, top: number, trim: THREE.Material, glass: THREE.Material | null): THREE.Group {
  const frame = new THREE.Group();
  const depth = WALL_THICKNESS + 0.05;
  const bar = 0.07;
  for (const side of [-1, 1]) frame.add(at(mesh(new THREE.BoxGeometry(bar, top - sill, depth), trim), side * (width / 2 - bar / 2), (sill + top) / 2, 0));
  frame.add(at(mesh(new THREE.BoxGeometry(width, bar, depth), trim), 0, top - bar / 2, 0));
  if (glass) {
    frame.add(at(mesh(new THREE.BoxGeometry(width + 0.08, 0.05, depth + 0.08), trim), 0, sill, 0));
    const pane = mesh(new THREE.PlaneGeometry(width - bar * 2, top - sill - bar), glass, { castShadow: false, receiveShadow: false });
    const back = pane.clone();
    back.rotation.y = Math.PI;
    frame.add(at(pane, 0, (sill + top - bar) / 2, 0.005), at(back, 0, (sill + top - bar) / 2, -0.005));
    // A mullion and a white glint so it reads as glass from far away.
    frame.add(at(mesh(new THREE.BoxGeometry(0.04, top - sill, 0.04), trim), 0, (sill + top) / 2, 0));
    const glint = mesh(new THREE.PlaneGeometry(0.08, (top - sill) * 0.55), glow('#f4fbff'), { castShadow: false, receiveShadow: false });
    glint.rotation.z = 0.5;
    const glintBack = glint.clone();
    glintBack.rotation.y = Math.PI;
    frame.add(at(glint, -width * 0.18, (sill + top) / 2 + 0.1, 0.012), at(glintBack, width * 0.18, (sill + top) / 2 + 0.1, -0.012));
  }
  return frame;
}

const segmentPoint = new THREE.Vector2();

/**
 * Cut away the walls standing between the camera (`eye`) and what it looks at (`target`),
 * and put back the ones that no longer are. Call every frame.
 */
export function updateCutaways(cutaways: Cutaway[], eye: THREE.Vector3, target: THREE.Vector3, delta: number): void {
  // Three sight lines: to the target and a body-width either side of it.
  const sideX = -(target.z - eye.z);
  const sideZ = target.x - eye.x;
  const sideLength = Math.hypot(sideX, sideZ) || 1;
  const offsets = [0, 0.4, -0.4];
  for (const cutaway of cutaways) {
    let blocks = false;
    for (const offset of offsets) {
      const targetX = target.x + (sideX / sideLength) * offset;
      const targetZ = target.z + (sideZ / sideLength) * offset;
      if (sightCrosses(eye, targetX, target.y, targetZ, cutaway)) {
        blocks = true;
        break;
      }
    }
    // A camera right up against (or inside) a wall would see through it.
    if (!blocks && eye.y < WALL_HEIGHT + 0.3) {
      blocks = distanceToSegment(eye.x, eye.z, cutaway.from, cutaway.to) < 0.45;
    }
    cutaway.hold = blocks ? 0.35 : Math.max(0, cutaway.hold - delta);
    const cut = cutaway.hold > 0;
    if (cutaway.full.visible === cut) {
      cutaway.full.visible = !cut;
      cutaway.stub.visible = cut;
    }
  }
}

/** Whether the line from the eye to a point passes through the wall below its top. */
function sightCrosses(eye: THREE.Vector3, targetX: number, targetY: number, targetZ: number, wall: Cutaway): boolean {
  // Lengthen the wall a little at both ends so a corner doesn't slip through.
  const wallX = wall.to.x - wall.from.x;
  const wallZ = wall.to.y - wall.from.y;
  const wallLength = Math.hypot(wallX, wallZ);
  const extend = 0.25 / wallLength;
  const ax = wall.from.x - wallX * extend;
  const az = wall.from.y - wallZ * extend;
  const bx = wall.to.x + wallX * extend;
  const bz = wall.to.y + wallZ * extend;
  const sightX = targetX - eye.x;
  const sightZ = targetZ - eye.z;
  const edgeX = bx - ax;
  const edgeZ = bz - az;
  const denominator = sightX * edgeZ - sightZ * edgeX;
  if (Math.abs(denominator) < 1e-9) return false;
  const t = ((ax - eye.x) * edgeZ - (az - eye.z) * edgeX) / denominator;
  const u = ((ax - eye.x) * sightZ - (az - eye.z) * sightX) / denominator;
  if (t <= 0 || t >= 1 || u < 0 || u > 1) return false;
  // Height of the sight line where it crosses the wall.
  return eye.y + (targetY - eye.y) * t < WALL_HEIGHT + 0.15;
}

function distanceToSegment(x: number, z: number, from: THREE.Vector2, to: THREE.Vector2): number {
  const dx = to.x - from.x;
  const dz = to.y - from.y;
  const t = THREE.MathUtils.clamp(((x - from.x) * dx + (z - from.y) * dz) / (dx * dx + dz * dz), 0, 1);
  segmentPoint.set(from.x + dx * t, from.y + dz * t);
  return Math.hypot(x - segmentPoint.x, z - segmentPoint.y);
}

// ── Furniture ───────────────────────────────────────────────────────────
// Each faces +z (its front) with its base on y = 0; the scene turns and places it.

export function chair(seat: string, frame: string): THREE.Group {
  const chairGroup = new THREE.Group();
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) chairGroup.add(at(cylinder(0.018, 0.018, 0.45, frame, 6), x, 0.225, z));
  chairGroup.add(at(box(0.48, 0.07, 0.48, seat), 0, 0.47, 0));
  const back = box(0.48, 0.45, 0.06, seat);
  back.rotation.x = -0.1;
  chairGroup.add(at(back, 0, 0.74, -0.23));
  for (const side of [-1, 1]) chairGroup.add(at(box(0.04, 0.3, 0.04, frame), side * 0.24, 0.62, -0.24));
  return chairGroup;
}

export function sofa(color: string, length = 1.8): THREE.Group {
  const sofaGroup = new THREE.Group();
  sofaGroup.add(at(box(length, 0.22, 0.8, color), 0, 0.2, 0));
  const cushions = Math.max(2, Math.round(length / 0.8));
  for (let i = 0; i < cushions; i++) {
    const width = (length - 0.3) / cushions;
    const cushion = box(width - 0.03, 0.13, 0.62, color);
    sofaGroup.add(at(cushion, -length / 2 + 0.15 + width * (i + 0.5), 0.37, 0.05));
    const back = box(width - 0.03, 0.42, 0.16, color);
    back.rotation.x = -0.12;
    sofaGroup.add(at(back, -length / 2 + 0.15 + width * (i + 0.5), 0.6, -0.3));
  }
  for (const side of [-1, 1]) sofaGroup.add(at(box(0.16, 0.5, 0.8, color), side * (length / 2 - 0.08), 0.35, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sofaGroup.add(at(cylinder(0.03, 0.025, 0.1, '#5c4a3d', 6), x * (length / 2 - 0.1), 0.05, z * 0.32));
  return sofaGroup;
}

export function table(width: number, depth: number, height: number, top: string, legs: string): THREE.Group {
  const tableGroup = new THREE.Group();
  tableGroup.add(at(box(width, 0.05, depth, top), 0, height - 0.025, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tableGroup.add(at(box(0.05, height - 0.05, 0.05, legs), x * (width / 2 - 0.06), (height - 0.05) / 2, z * (depth / 2 - 0.06)));
  return tableGroup;
}

/** A cupboard with doors (and a top to put things on). */
export function cabinet(width: number, height: number, depth: number, color: string, handle = '#b9b2a6'): THREE.Group {
  const cabinetGroup = new THREE.Group();
  cabinetGroup.add(at(box(width, height, depth, color), 0, height / 2, 0));
  const doors = Math.max(1, Math.round(width / 0.5));
  for (let i = 0; i < doors; i++) {
    const x = -width / 2 + (width / doors) * (i + 0.5);
    cabinetGroup.add(at(box(width / doors - 0.04, height - 0.12, 0.015, color), x, height / 2, depth / 2 + 0.006));
    cabinetGroup.add(at(box(0.02, 0.12, 0.03, handle), x + (i % 2 ? -1 : 1) * (width / doors / 2 - 0.07), height * 0.6, depth / 2 + 0.02));
  }
  return cabinetGroup;
}

/** A sink on a small cabinet, with a tap. */
export function sink(cabinetColor: string): THREE.Group {
  const sinkGroup = cabinet(0.7, 0.85, 0.5, cabinetColor);
  sinkGroup.add(at(box(0.74, 0.05, 0.54, '#eef1f2'), 0, 0.875, 0));
  const basin = mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.06, 20), toon('#c9d4d8'));
  basin.scale.z = 0.7;
  sinkGroup.add(at(basin, 0, 0.885, 0.03));
  sinkGroup.add(at(cylinder(0.02, 0.02, 0.2, '#c4cbd0', 8), 0, 1.0, -0.2));
  const spout = cylinder(0.016, 0.016, 0.16, '#c4cbd0', 8);
  spout.rotation.x = Math.PI / 2;
  sinkGroup.add(at(spout, 0, 1.09, -0.13));
  return sinkGroup;
}

export function plant(pot: string, leaves = '#6f9c58'): THREE.Group {
  const plantGroup = new THREE.Group();
  plantGroup.add(at(cylinder(0.2, 0.15, 0.4, pot, 14), 0, 0.2, 0));
  plantGroup.add(at(cylinder(0.18, 0.18, 0.03, '#5b4636', 14), 0, 0.39, 0));
  const leafMaterial = toon(leaves);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const leaf = mesh(new THREE.SphereGeometry(0.12, 8, 6), leafMaterial);
    leaf.scale.set(0.45, 1.5, 0.25);
    leaf.rotation.set(Math.cos(angle) * 0.55, 0, -Math.sin(angle) * 0.55);
    plantGroup.add(at(leaf, Math.sin(angle) * 0.12, 0.62 + (i % 3) * 0.08, Math.cos(angle) * 0.12));
  }
  return plantGroup;
}

/** A round wall clock, its face toward +z. */
export function clock(hours = 3, minutes = 0): THREE.Group {
  const clockGroup = new THREE.Group();
  const rim = cylinder(0.2, 0.2, 0.05, '#4b5563', 24);
  rim.rotation.x = Math.PI / 2;
  clockGroup.add(rim);
  const face = textTexture((ctx, w, h) => {
    ctx.fillStyle = '#fbf8f1';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.fillStyle = '#3b3f46';
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i / 12) * Math.PI * 2);
      ctx.fillRect(-3, -h * 0.44, 6, i % 3 ? 10 : 18);
      ctx.restore();
    }
    ctx.lineCap = 'round';
    const hand = (angle: number, length: number, width: number) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.sin(angle) * length, -Math.cos(angle) * length);
      ctx.stroke();
    };
    ctx.strokeStyle = '#2d3138';
    hand(((hours % 12) + minutes / 60) / 12 * Math.PI * 2, w * 0.24, 9);
    hand((minutes / 60) * Math.PI * 2, w * 0.36, 6);
  }, 128, 128);
  const disc = mesh(new THREE.CircleGeometry(0.18, 28), new THREE.MeshBasicMaterial({ map: face }), { castShadow: false });
  clockGroup.add(at(disc, 0, 0, 0.026));
  return clockGroup;
}

export function trashCan(color: string): THREE.Group {
  const can = new THREE.Group();
  can.add(at(cylinder(0.17, 0.14, 0.45, color, 16), 0, 0.225, 0));
  can.add(at(cylinder(0.18, 0.18, 0.04, color, 16), 0, 0.46, 0));
  can.add(at(box(0.12, 0.03, 0.05, '#e9e4da'), 0, 0.49, 0));
  return can;
}

/** A flat TV on a low stand, the screen toward +z. */
export function television(): THREE.Group {
  const tv = new THREE.Group();
  tv.add(at(box(0.9, 0.5, 0.4, '#8b6f55'), 0, 0.25, 0));
  tv.add(at(box(0.08, 0.12, 0.08, '#2e3238'), 0, 0.56, 0));
  tv.add(at(box(0.86, 0.5, 0.05, '#25282d'), 0, 0.87, 0));
  const screen = textTexture((ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#5a7fa8');
    gradient.addColorStop(1, '#a8cbe0');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(w * 0.7, h * 0.35, h * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6c9d62';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  }, 128, 72);
  tv.add(at(mesh(new THREE.PlaneGeometry(0.8, 0.44), new THREE.MeshBasicMaterial({ map: screen }), { castShadow: false }), 0, 0.87, 0.027));
  return tv;
}

/** A privacy curtain on a free-standing rail, `length` long along x. */
export function curtain(length: number, color: string): THREE.Group {
  const curtainGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    curtainGroup.add(at(cylinder(0.02, 0.02, 2.2, '#b8bfc6', 8), side * length / 2, 1.1, 0));
    curtainGroup.add(at(cylinder(0.14, 0.16, 0.03, '#b8bfc6', 12), side * length / 2, 0.015, 0));
  }
  const rail = cylinder(0.02, 0.02, length, '#b8bfc6', 8);
  rail.rotation.z = Math.PI / 2;
  curtainGroup.add(at(rail, 0, 2.2, 0));
  // Gathered folds: a row of slim, slightly offset panels.
  const material = toon(color, { side: THREE.DoubleSide });
  const folds = Math.round(length / 0.16);
  for (let i = 0; i < folds; i++) {
    const fold = mesh(new THREE.BoxGeometry(length / folds + 0.02, 1.75, 0.02), material);
    fold.rotation.y = (i % 2 ? 1 : -1) * 0.35;
    curtainGroup.add(at(fold, -length / 2 + (length / folds) * (i + 0.5), 1.27, 0));
  }
  return curtainGroup;
}

/** A framed picture for a wall: `draw` paints the canvas. Faces +z. */
export function picture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, frameColor = '#8b6f55'): THREE.Group {
  const pictureGroup = new THREE.Group();
  pictureGroup.add(box(width + 0.08, height + 0.08, 0.04, frameColor));
  const texture = textTexture(draw, 256, Math.round((256 * height) / width));
  pictureGroup.add(at(mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false }), 0, 0, 0.021));
  return pictureGroup;
}

/** A soft rectangular rug at floor level. */
export function rug(width: number, depth: number, color: string, border: string): THREE.Group {
  const rugGroup = new THREE.Group();
  rugGroup.add(at(mesh(new THREE.BoxGeometry(width, 0.012, depth), toon(border, { rim: false }), { castShadow: false }), 0, 0.008, 0));
  rugGroup.add(at(mesh(new THREE.BoxGeometry(width - 0.16, 0.014, depth - 0.16), toon(color, { rim: false }), { castShadow: false }), 0, 0.01, 0));
  return rugGroup;
}

/** A wall shelf or a ceiling-less hanging lamp would float; this is a floor lamp. */
export function floorLamp(shade: string): THREE.Group {
  const lamp = new THREE.Group();
  lamp.add(at(cylinder(0.16, 0.18, 0.04, '#4b4f56', 16), 0, 0.02, 0));
  lamp.add(at(cylinder(0.018, 0.018, 1.45, '#4b4f56', 8), 0, 0.75, 0));
  lamp.add(at(mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.26, 18, 1, true), toon(shade, { side: THREE.DoubleSide })), 0, 1.5, 0));
  lamp.add(at(sphere(0.06, '#fff3cf'), 0, 1.44, 0));
  return lamp;
}

/** A simple painted tree for outside (a trunk and two leafy blobs). */
export function tree(height = 3.2, leaves = '#7fae62'): THREE.Group {
  const treeGroup = new THREE.Group();
  treeGroup.add(at(cylinder(0.09, 0.13, height * 0.5, '#7a5a40', 8), 0, height * 0.25, 0));
  const crown = sphere(height * 0.28, leaves, 12, 10);
  crown.scale.y = 1.15;
  treeGroup.add(at(crown, 0, height * 0.68, 0));
  treeGroup.add(at(sphere(height * 0.18, leaves, 10, 8), height * 0.14, height * 0.86, 0.05));
  return treeGroup;
}
