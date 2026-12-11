// The people in the scenes, the learner and everyone they talk to: Kenney's "Blocky
// Characters" (CC0, https://kenney.nl/assets/blocky-characters). Six boxes (head, body, two
// arms, two legs), built here on the pack's texture layout. People's heads are Kenney's art
// (heads.png, made by tools/characters/make-heads.py, some recoloured); the learner's
// characters are animals, their heads painted here with box ears on top. The clothes are
// painted on the body, arms and legs at runtime, so the same boxes dress as a nurse, a
// doctor or a fruit seller (looks.ts says who wears what).
//
// Kenney's proportions, in its own units: 2.7 tall (legs 1.0, body 0.9, head 0.8), 0.8 wide
// at the body and 1.6 across the arms. The rig scales that to each character's height. No
// knees or elbows: limbs swing from the hip and shoulder, as in the pack's own animations.

import * as THREE from 'three';
import headsUrl from './heads.png';
import { toon } from './toon';

// Index 0 is the character's right side (-x, since they face +z), index 1 their left.
type Pair<T> = [right: T, left: T];

/** A box's faces, by the axis each one faces. +x is the character's left. */
export type FaceName = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';
export type PartName = 'head' | 'torso' | 'armLeft' | 'armRight' | 'legLeft' | 'legRight';
type Rect = [left: number, top: number, right: number, bottom: number];

/** Kenney's units → the character's full height. */
const MODEL_HEIGHT = 2.7;
const HIP_Y = 1.0;
/** Hips to the neck. */
const TORSO_HEIGHT = 0.9;
/** Above the hips, where the arms hang from (their top is 0.1 higher). */
const SHOULDER_Y = 0.8;
const HEAD_SIZE = 0.8;
const ARM_LENGTH = 1.1;
const LIMB_WIDTH = 0.4;

// Where each face of each part sits on Kenney's 1024×1024 texture (in its pixels), as seen
// from outside the box and upright; the top face has its back edge up, the bottom face its
// front edge up. This is the layout THREE.BoxGeometry's UVs follow too, so remapping them
// is enough.
const SOURCE = 1024;
const LAYOUT: Record<PartName, Record<FaceName, Rect>> = {
  head: { px: [251, 132, 368, 249], nx: [18, 132, 135, 249], py: [133, 6, 250, 123], ny: [133, 257, 250, 374], pz: [134, 132, 251, 249], nz: [389, 132, 506, 249] },
  torso: { px: [228, 790, 316, 922], nx: [5, 790, 92, 922], py: [102, 693, 219, 780], ny: [101, 933, 218, 1021], pz: [101, 790, 218, 922], nz: [326, 790, 443, 922] },
  armLeft: { px: [899, 603, 958, 764], nx: [771, 603, 829, 764], py: [771, 537, 830, 596], ny: [835, 537, 893, 595], pz: [835, 603, 894, 764], nz: [963, 603, 1022, 764] },
  armRight: { px: [611, 603, 670, 764], nx: [483, 603, 541, 764], py: [483, 537, 541, 596], ny: [546, 537, 605, 595], pz: [547, 603, 606, 764], nz: [675, 603, 734, 764] },
  legLeft: { px: [899, 871, 957, 1017], nx: [771, 871, 830, 1017], py: [771, 803, 829, 861], ny: [835, 803, 893, 862], pz: [835, 871, 894, 1017], nz: [962, 871, 1021, 1017] },
  legRight: { px: [611, 871, 670, 1017], nx: [483, 871, 542, 1017], py: [483, 803, 541, 862], ny: [546, 803, 605, 862], pz: [547, 871, 605, 1017], nz: [675, 871, 733, 1017] },
};
// BoxGeometry's face order.
const BOX_FACES: FaceName[] = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
const SIDES: FaceName[] = ['px', 'nx', 'pz', 'nz'];

// Two textures per character. The head's is Kenney's head block (the texture's top-left
// 512×384) at full size, since faces are seen close up in conversations. The clothes are
// flat colours, so the rest is painted at half Kenney's size; a dozen characters stay small
// on a phone's GPU.
const ATLAS = 512;
const PIXEL = ATLAS / SOURCE;
// heads.png: the head blocks in tiles, 4 across.
const HEAD_TILE = { width: 512, height: 384, columns: 4 };

/** What a character is, under the clothes. */
export interface Look {
  /** Kenney's head: a tile in heads.png (the order of HEADS in tools/characters/make-heads.py).
   *  Left out for an animal. */
  head?: number;
  /** For the hands, the neck and bare legs: the head's skin colour. */
  skin: string;
  /** Hair down the back and over the shoulders, in this colour. */
  longHair?: string;
  /** An animal's head instead of Kenney's (the learner's characters). */
  animal?: AnimalHead;
}

/**
 * An animal's head on the same box: fur all round, a face painted on the front, and two
 * box ears on top. Set the look's skin to the fur, so the hands match.
 */
export interface AnimalHead {
  fur: string;
  /** The snout and chin. */
  muzzle: string;
  nose: string;
  ears: EarShape;
  /** Inside the ears (not shown on floppy ears, which face the head). */
  earInner?: string;
  /** Ears in another colour than the fur (a panda's black ears). */
  earColour?: string;
  /** Painted on the fur before the face: cheeks, eye patches, a stripe. */
  markings?: (paint: Painter) => void;
}

export type EarShape = 'pointed' | 'long' | 'round' | 'floppy';

export interface Outfit {
  /** Shirt, blouse, scrubs, coat or gown: the body and the top of the arms. */
  top: string;
  /** Short sleeves show the forearm; long ones reach the hand. */
  sleeves: 'short' | 'long';
  /** Sleeves in another colour (a cardigan over a blouse). */
  sleeveColour?: string;
  trousers: string;
  shoes: string;
  /** How far down the legs the top hangs (a coat, a gown), as a fraction of the leg. */
  hem?: number;
  /** Bare legs below the hem (a hospital gown). */
  bareLegs?: boolean;
  /** Painted over the clothes and head: a collar, a badge, a stethoscope, glasses. */
  details?: (paint: Painter) => void;
}

/**
 * Draws on a character's texture. Positions and sizes are fractions of one face of one part:
 * (0, 0) is the face's top-left as seen from outside, (1, 1) its bottom-right.
 */
export interface Painter {
  rect(part: PartName, face: FaceName, x: number, y: number, width: number, height: number, colour: string): void;
  /** An ellipse centred at (x, y); radii are fractions of the face's width and height. */
  ellipse(part: PartName, face: FaceName, x: number, y: number, radiusX: number, radiusY: number, colour: string): void;
  polygon(part: PartName, face: FaceName, points: [number, number][], colour: string): void;
  /** A line through the points; `width` is a fraction of the face's width. */
  line(part: PartName, face: FaceName, points: [number, number][], width: number, colour: string): void;
  /** The same rectangle on each face given (a band round an arm or a leg). */
  band(part: PartName, faces: FaceName[], y: number, height: number, colour: string): void;
}

export interface BlockyRig {
  /** Feet at the origin, facing +z, in metres. */
  root: THREE.Group;
  /** Hips and everything above them, in Kenney's units: bobs while walking. */
  body: THREE.Group;
  /** Pivot at the hips. */
  torso: THREE.Group;
  /** Pivot at the neck. */
  head: THREE.Group;
  shoulders: Pair<THREE.Group>;
  hips: Pair<THREE.Group>;
  /** At the right hand. Unscaled: what is added here is in metres. */
  rightHand: THREE.Group;
  /** In front of the chest, on the forearms when both arms are held out (shoulders at
   *  CARRY_ANGLE): for things carried. Unscaled, like rightHand. */
  chest: THREE.Group;
  /** A little above the head, for labels. */
  headTop: THREE.Object3D;
  /** Metres per Kenney unit. */
  scale: number;
  height: number;
  eyeHeight: number;
  chestHeight: number;
  /** Lowered this far (Kenney's units) to sit with the legs out in front. */
  sitDrop: number;
  /** The head's resting height above the hips (Kenney's units), for a bob while talking. */
  neckY: number;
}

let heads: HTMLImageElement | null = null;
let loading: Promise<void> | null = null;

/** Fetch the heads; every character built before this resolves would have a blank head. */
export function loadCharacters(): Promise<void> {
  loading ??= new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => {
      heads = image;
      resolve();
    };
    // Offline or blocked: characters still appear, with plain heads.
    image.onerror = () => resolve();
    image.src = headsUrl;
  });
  return loading;
}

function partGeometry(part: PartName, width: number, height: number, depth: number, centreY: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(0, centreY, 0);
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  BOX_FACES.forEach((face, faceIndex) => {
    const [left, top, right, bottom] = LAYOUT[part][face];
    for (let corner = 0; corner < 4; corner++) {
      const index = faceIndex * 4 + corner;
      const u = uv.getX(index);
      const v = uv.getY(index);
      // BoxGeometry's v runs bottom to top; the texture's rows top to bottom (flipY undoes it).
      uv.setXY(index, (left + u * (right - left)) / SOURCE, 1 - (top + (1 - v) * (bottom - top)) / SOURCE);
    }
  });
  return geometry;
}

// One set of boxes for everyone; each pivot is at the part's joint.
let geometries: Record<PartName, THREE.BufferGeometry> | null = null;
function partGeometries(): Record<PartName, THREE.BufferGeometry> {
  geometries ??= {
    head: partGeometry('head', HEAD_SIZE, HEAD_SIZE, HEAD_SIZE, HEAD_SIZE / 2),
    torso: partGeometry('torso', 0.8, TORSO_HEIGHT, 0.6, TORSO_HEIGHT / 2),
    // Arms hang from the middle of their top, which is a little above the shoulder line.
    armLeft: partGeometry('armLeft', LIMB_WIDTH, ARM_LENGTH, LIMB_WIDTH, 0.1 - ARM_LENGTH / 2),
    armRight: partGeometry('armRight', LIMB_WIDTH, ARM_LENGTH, LIMB_WIDTH, 0.1 - ARM_LENGTH / 2),
    legLeft: partGeometry('legLeft', LIMB_WIDTH, HIP_Y, LIMB_WIDTH, -HIP_Y / 2),
    legRight: partGeometry('legRight', LIMB_WIDTH, HIP_Y, LIMB_WIDTH, -HIP_Y / 2),
  };
  return geometries;
}

function shade(colour: string, amount: number): string {
  return `#${new THREE.Color(colour).multiplyScalar(amount).getHexString()}`;
}

interface Canvases {
  head: CanvasRenderingContext2D;
  body: CanvasRenderingContext2D;
}

/** Which canvas a part is painted on, and Kenney pixels → that canvas's pixels. */
function canvasOf(canvases: Canvases, part: PartName): { context: CanvasRenderingContext2D; pixel: number } {
  return part === 'head' ? { context: canvases.head, pixel: 1 } : { context: canvases.body, pixel: PIXEL };
}

function makePainter(canvases: Canvases): Painter {
  const box = (part: PartName, face: FaceName) => {
    const [left, top, right, bottom] = LAYOUT[part][face];
    const { pixel } = canvasOf(canvases, part);
    return { left: left * pixel, top: top * pixel, width: (right - left) * pixel, height: (bottom - top) * pixel };
  };
  const toCanvas = (part: PartName, face: FaceName, points: [number, number][]) => {
    const { left, top, width, height } = box(part, face);
    return points.map(([x, y]) => [left + x * width, top + y * height] as const);
  };
  const painter: Painter = {
    rect(part, face, x, y, width, height, colour) {
      const area = box(part, face);
      const { context } = canvasOf(canvases, part);
      context.fillStyle = colour;
      context.fillRect(area.left + x * area.width, area.top + y * area.height, width * area.width, height * area.height);
    },
    ellipse(part, face, x, y, radiusX, radiusY, colour) {
      const area = box(part, face);
      const { context } = canvasOf(canvases, part);
      context.fillStyle = colour;
      context.beginPath();
      context.ellipse(area.left + x * area.width, area.top + y * area.height, radiusX * area.width, radiusY * area.height, 0, 0, Math.PI * 2);
      context.fill();
    },
    polygon(part, face, points, colour) {
      const { context } = canvasOf(canvases, part);
      context.fillStyle = colour;
      context.beginPath();
      for (const [x, y] of toCanvas(part, face, points)) context.lineTo(x, y);
      context.closePath();
      context.fill();
    },
    line(part, face, points, width, colour) {
      const { context } = canvasOf(canvases, part);
      context.strokeStyle = colour;
      context.lineWidth = width * box(part, face).width;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      for (const [x, y] of toCanvas(part, face, points)) context.lineTo(x, y);
      context.stroke();
    },
    band(part, faces, y, height, colour) {
      for (const face of faces) painter.rect(part, face, 0, y, 1, height, colour);
    },
  };
  return painter;
}

/**
 * Fur all round, then on the front: markings, a muzzle across the lower half with the nose
 * on top of it, and two eyes above. Flat blocks, like Kenney's faces.
 */
function paintAnimalFace(animal: AnimalHead, paint: Painter, fill: (faces: FaceName[], colour: string) => void): void {
  fill(BOX_FACES, animal.fur);
  animal.markings?.(paint);
  paint.rect('head', 'pz', 0.27, 0.58, 0.46, 0.3, animal.muzzle);
  paint.rect('head', 'pz', 0.4, 0.58, 0.2, 0.1, animal.nose);
  // A short line down from the nose.
  paint.rect('head', 'pz', 0.48, 0.68, 0.04, 0.08, shade(animal.nose, 0.9));
  for (const x of [0.22, 0.64]) {
    paint.rect('head', 'pz', x, 0.38, 0.14, 0.16, '#2a221e');
    // A catch-light, so the eyes look alive.
    paint.rect('head', 'pz', x + 0.02, 0.39, 0.05, 0.06, '#ffffff');
  }
}

/** Fill whole faces, a little past their edges so mipmaps don't pull in what lies beside them. */
function paintTextures(look: Look, outfit: Outfit): { head: HTMLCanvasElement; body: HTMLCanvasElement } {
  const canvas = (width: number, height: number) => {
    const created = document.createElement('canvas');
    created.width = width;
    created.height = height;
    return created;
  };
  const headCanvas = canvas(HEAD_TILE.width, HEAD_TILE.height);
  const bodyCanvas = canvas(ATLAS, ATLAS);
  const canvases: Canvases = { head: headCanvas.getContext('2d')!, body: bodyCanvas.getContext('2d')! };
  const paint = makePainter(canvases);
  const fillFaces = (part: PartName, faces: FaceName[], colour: string) => {
    const { context, pixel } = canvasOf(canvases, part);
    context.fillStyle = colour;
    for (const face of faces) {
      const [left, top, right, bottom] = LAYOUT[part][face];
      context.fillRect(left * pixel - 2, top * pixel - 2, (right - left) * pixel + 4, (bottom - top) * pixel + 4);
    }
  };

  // ── Head: an animal's, painted; or Kenney's, from the sheet ──
  if (look.animal) {
    paintAnimalFace(look.animal, paint, (faces, colour) => fillFaces('head', faces, colour));
  } else if (heads && look.head !== undefined) {
    const column = look.head % HEAD_TILE.columns;
    const row = Math.floor(look.head / HEAD_TILE.columns);
    canvases.head.drawImage(heads, column * HEAD_TILE.width, row * HEAD_TILE.height, HEAD_TILE.width, HEAD_TILE.height, 0, 0, HEAD_TILE.width, HEAD_TILE.height);
  } else {
    fillFaces('head', BOX_FACES, look.skin);
  }

  // ── Body: the top all round, the trousers' waistband at the bottom unless it hangs lower ──
  fillFaces('torso', BOX_FACES, outfit.top);
  const hem = outfit.hem ?? 0;
  if (hem === 0) {
    paint.band('torso', SIDES, 0.9, 0.1, outfit.trousers);
    fillFaces('torso', ['ny'], outfit.trousers);
  }

  // ── Arms: sleeve, then the bare forearm and hand ──
  const sleeve = outfit.sleeveColour ?? outfit.top;
  const sleeveLength = outfit.sleeves === 'long' ? 0.86 : 0.36;
  for (const arm of ['armLeft', 'armRight'] as const) {
    fillFaces(arm, SIDES, look.skin);
    fillFaces(arm, ['ny'], look.skin);
    fillFaces(arm, ['py'], sleeve);
    paint.band(arm, SIDES, -0.02, sleeveLength + 0.02, sleeve);
    // A slightly darker cuff, so the sleeve's end reads at a distance.
    paint.band(arm, SIDES, sleeveLength - 0.035, 0.035, shade(sleeve, 0.85));
  }

  // ── Legs: trousers (or the top's hem, then bare skin) down to the shoes ──
  const shoeHeight = 0.15;
  for (const leg of ['legLeft', 'legRight'] as const) {
    fillFaces(leg, SIDES, outfit.bareLegs ? look.skin : outfit.trousers);
    fillFaces(leg, ['py'], hem > 0 ? outfit.top : outfit.trousers);
    fillFaces(leg, ['ny'], shade(outfit.shoes, 0.8));
    if (hem > 0) {
      paint.band(leg, SIDES, -0.02, hem + 0.02, outfit.top);
      paint.band(leg, SIDES, hem - 0.03, 0.03, shade(outfit.top, 0.88));
    }
    paint.band(leg, SIDES, 1 - shoeHeight, shoeHeight + 0.02, outfit.shoes);
  }

  // ── Long hair: down the back, and a lock over each shoulder in front ──
  if (look.longHair) {
    const hair = look.longHair;
    paint.polygon('torso', 'nz', [[0.1, -0.02], [0.9, -0.02], [0.9, 0.36], [0.5, 0.46], [0.1, 0.36]], hair);
    paint.polygon('torso', 'pz', [[-0.02, -0.02], [0.24, -0.02], [0.24, 0.26], [0.12, 0.32], [-0.02, 0.28]], hair);
    paint.polygon('torso', 'pz', [[0.76, -0.02], [1.02, -0.02], [1.02, 0.28], [0.88, 0.32], [0.76, 0.26]], hair);
    paint.rect('torso', 'px', -0.02, -0.02, 1.04, 0.24, hair);
    paint.rect('torso', 'nx', -0.02, -0.02, 1.04, 0.24, hair);
  }

  outfit.details?.(paint);
  return { head: headCanvas, body: bodyCanvas };
}

interface Materials {
  head: THREE.MeshToonMaterial;
  body: THREE.MeshToonMaterial;
}
const materials = new Map<string, Materials>();

/** The materials for a look in an outfit; `key` shares them between characters dressed alike. */
function materialsFor(look: Look, outfit: Outfit, key?: string): Materials {
  const cached = key ? materials.get(key) : undefined;
  if (cached) return cached;
  const painted = paintTextures(look, outfit);
  const material = (canvas: HTMLCanvasElement) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    // Only a whisper of the painted-brush grain: it would smudge the faces.
    return toon('#ffffff', { map: texture, brushStrength: 0.05 });
  };
  const made = { head: material(painted.head), body: material(painted.body) };
  // The head's UVs are on Kenney's whole 1024 texture; its canvas is only the head block.
  const headMap = made.head.map!;
  headMap.repeat.set(SOURCE / HEAD_TILE.width, SOURCE / HEAD_TILE.height);
  headMap.offset.set(0, 1 - SOURCE / HEAD_TILE.height);
  if (key) materials.set(key, made);
  return made;
}

// Ears, in Kenney's units on the head (0.8 across): an outer box and a thin inner one in
// front of it. Pointed ears step in at the top, the way Kenney draws a slope.
interface EarBox {
  width: number;
  height: number;
  /** Centre, above the head's base. */
  y: number;
}
const EARS: Record<EarShape, { x: number; tilt: number; depth: number; boxes: EarBox[]; inner?: EarBox; top: number }> = {
  pointed: {
    x: 0.24,
    tilt: 0,
    depth: 0.1,
    boxes: [{ width: 0.26, height: 0.16, y: HEAD_SIZE + 0.08 }, { width: 0.14, height: 0.12, y: HEAD_SIZE + 0.22 }],
    inner: { width: 0.12, height: 0.12, y: HEAD_SIZE + 0.07 },
    top: 0.28,
  },
  long: {
    x: 0.18,
    tilt: 0.12,
    depth: 0.08,
    boxes: [{ width: 0.16, height: 0.5, y: HEAD_SIZE + 0.25 }],
    inner: { width: 0.08, height: 0.38, y: HEAD_SIZE + 0.26 },
    top: 0.5,
  },
  round: {
    // On the corners, half sunk into the head.
    x: 0.3,
    tilt: 0,
    depth: 0.1,
    boxes: [{ width: 0.24, height: 0.2, y: HEAD_SIZE + 0.04 }],
    inner: { width: 0.12, height: 0.1, y: HEAD_SIZE + 0.05 },
    top: 0.14,
  },
  floppy: {
    // Flat against the sides of the head, hanging from just above it.
    x: HEAD_SIZE / 2 + 0.06,
    tilt: 0,
    depth: 0.32,
    boxes: [{ width: 0.12, height: 0.44, y: HEAD_SIZE - 0.2 }],
    top: 0.02,
  },
};
const earGeometries = new Map<string, THREE.BoxGeometry>();
function earGeometry(width: number, height: number, depth: number): THREE.BoxGeometry {
  const key = `${width}|${height}|${depth}`;
  let geometry = earGeometries.get(key);
  if (!geometry) {
    geometry = new THREE.BoxGeometry(width, height, depth);
    earGeometries.set(key, geometry);
  }
  return geometry;
}

/** Two ears on top of the head; returns how far they reach above it. */
function addEars(head: THREE.Group, animal: AnimalHead): number {
  const shape = EARS[animal.ears];
  const outer = toon(animal.earColour ?? animal.fur);
  const inner = animal.earInner ? toon(animal.earInner) : null;
  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(side * shape.x, 0, -0.05);
    // Leaning out a little at the top.
    ear.rotation.z = -side * shape.tilt;
    for (const { width, height, y } of shape.boxes) {
      const block = new THREE.Mesh(earGeometry(width, height, shape.depth), outer);
      block.position.y = y;
      ear.add(block);
    }
    if (shape.inner && inner) {
      const lining = new THREE.Mesh(earGeometry(shape.inner.width, shape.inner.height, 0.02), inner);
      lining.position.set(0, shape.inner.y, shape.depth / 2 + 0.01);
      ear.add(lining);
    }
    for (const mesh of ear.children) (mesh as THREE.Mesh).castShadow = true;
    head.add(ear);
  }
  return shape.top;
}

/** Something added under a scaled part that should keep its own size in metres. */
function unscaled(scale: number, x: number, y: number, z: number): THREE.Group {
  const anchor = new THREE.Group();
  anchor.position.set(x, y, z);
  anchor.scale.setScalar(1 / scale);
  return anchor;
}

/**
 * Build a character `height` metres tall. `key` names this look in this outfit, so that
 * characters dressed alike (other learners) share one texture; leave it out for one-offs.
 */
export function buildBlocky(look: Look, outfit: Outfit, height: number, key?: string): BlockyRig {
  const parts = partGeometries();
  const scale = height / MODEL_HEIGHT;
  const material = materialsFor(look, outfit, key);
  const part = (name: PartName) => {
    const created = new THREE.Mesh(parts[name], name === 'head' ? material.head : material.body);
    // Characters stay readable in the shade (under awnings, by trees): they cast shadows
    // but don't receive them.
    created.castShadow = true;
    created.receiveShadow = false;
    return created;
  };

  const root = new THREE.Group();
  const scaled = new THREE.Group();
  scaled.scale.setScalar(scale);
  root.add(scaled);
  const body = new THREE.Group();
  scaled.add(body);

  const hips: THREE.Group[] = [];
  for (const [name, side] of [['legRight', -1], ['legLeft', 1]] as const) {
    const hip = new THREE.Group();
    hip.position.set(side * LIMB_WIDTH / 2, HIP_Y, 0);
    hip.add(part(name));
    body.add(hip);
    hips.push(hip);
  }

  const torso = new THREE.Group();
  torso.position.y = HIP_Y;
  torso.add(part('torso'));
  body.add(torso);

  const shoulders: THREE.Group[] = [];
  for (const [name, side] of [['armRight', -1], ['armLeft', 1]] as const) {
    const shoulder = new THREE.Group();
    // Kenney's arms sit a little behind the body's middle.
    shoulder.position.set(side * (0.4 + LIMB_WIDTH / 2), SHOULDER_Y, -0.1);
    shoulder.add(part(name));
    torso.add(shoulder);
    shoulders.push(shoulder);
  }

  const head = new THREE.Group();
  head.position.y = TORSO_HEIGHT;
  head.add(part('head'));
  torso.add(head);

  const earHeight = look.animal ? addEars(head, look.animal) : 0;
  const headTop = new THREE.Object3D();
  // Above the ears, so a rabbit's don't poke through the name label.
  headTop.position.y = HEAD_SIZE + earHeight + 0.25;
  head.add(headTop);
  // At the wrist, where a bracelet goes; things handed over sit just below it.
  const rightHand = unscaled(scale, 0, 0.22 - ARM_LENGTH, 0);
  shoulders[0].add(rightHand);
  const chest = unscaled(scale, 0, TORSO_HEIGHT * 0.68, 0.42);
  torso.add(chest);

  return {
    root,
    body,
    torso,
    head,
    shoulders: shoulders as Pair<THREE.Group>,
    hips: hips as Pair<THREE.Group>,
    rightHand,
    chest,
    headTop,
    scale,
    height,
    // Kenney's eyes are a little under the middle of the face.
    eyeHeight: (HIP_Y + TORSO_HEIGHT + HEAD_SIZE * 0.45) * scale,
    chestHeight: (HIP_Y + TORSO_HEIGHT * 0.6) * scale,
    // The hips come down until the legs, straight out in front, rest on the seat.
    sitDrop: HIP_Y - LIMB_WIDTH / 2,
    neckY: TORSO_HEIGHT,
  };
}

/** Shoulder swing (radians, forward) that holds both arms out under something carried. */
export const CARRY_ANGLE = -1.25;

/** How wide an arm or leg is, in metres, on a character `height` metres tall. */
export function limbWidth(height: number): number {
  return (LIMB_WIDTH * height) / MODEL_HEIGHT;
}

/** Metres covered by one full walk cycle (two steps), for legs swinging `swing` radians. */
export function strideLength(rig: BlockyRig, swing: number): number {
  return 4 * HIP_Y * rig.scale * Math.sin(swing);
}
