// The grown-ups in the scenes (Rosie, the hospital staff), each an animal built from
// primitives in the same simple style as the learner's character (world/critter.ts): one
// fur colour, two dot eyes, a small nose and the one mark that says which animal it is.
// They are taller than the learner (about as tall as the counters and beds were built
// for), plush-proportioned, and wear their work clothes, which say who they are. The rig
// only builds the parts and exposes the joints; npc.ts animates them, and the scenes dress
// them (onBody gives a point on the clothes for a badge or a tie).

import * as THREE from 'three';
import { at, capsule, mesh, sphere, toon } from './toon';

export type Species = 'pig' | 'cat' | 'sheep' | 'dog' | 'koala' | 'lion' | 'elephant';

export interface PersonStyle {
  species: Species;
  /** Standing height in metres, feet to the top of the head (ears and caps not counted). */
  height: number;
  /** Shirt, blouse or scrubs: covers the round body. */
  top: string;
  /** Sleeve colour (a coat or cardigan over the top); the top's colour if missing. */
  sleeves?: string;
  /** Sleeves down to the paw, or short (forearms show the fur). */
  longSleeves?: boolean;
  /** Trousers; missing, the legs are bare fur (under a skirt or a coat). */
  trousers?: string;
  /** Shoes; missing, bare paws. */
  shoes?: string;
}

// Index 0 is the character's right side (-x, since they face +z), index 1 their left.
type Pair<T> = [right: T, left: T];

export interface PersonRig {
  /** Feet at the origin, facing +z. */
  root: THREE.Group;
  /** Hips and everything above them: bobs and leans while walking. */
  body: THREE.Group;
  /** Pivot at the waist. */
  torso: THREE.Group;
  /** Pivot at the neck. */
  head: THREE.Group;
  eyes: THREE.Mesh[];
  shoulders: Pair<THREE.Group>;
  elbows: Pair<THREE.Group>;
  hips: Pair<THREE.Group>;
  knees: Pair<THREE.Group>;
  /** At the right paw, for things handed over (coins). */
  rightHand: THREE.Object3D;
  /** A little above the head and ears, for labels. */
  headTop: THREE.Object3D;
}

// Reference measurements for a 1.59 m grown-up; everything scales from these.
// (Feet to the top of the head: waist 0.48 + neck 0.6 + head centre 0.23 + head radius 0.28.)
const REFERENCE_HEIGHT = 1.59;
const HIP_Y = 0.5;
export const WAIST_Y = 0.48;
/** The round body, in torso coordinates: an egg centred BODY.y above the waist. */
export const BODY = { y: 0.3, halfWidth: 0.29, halfHeight: 0.33, halfDepth: 0.255 };
const NECK_Y = 0.6;
/** Head radius, and the head's centre above the neck. */
const HEAD_RADIUS = 0.29;
// Low enough that the head sits down on the body, with no neck showing between.
const HEAD_Y = 0.23;

/**
 * Pin something flat (a badge, a tie) on the front of the clothes, facing out from the round
 * body: `x` across and `y` up from the waist in torso coordinates, `lift` how far off the
 * surface. Returns the object, positioned and turned; add it to `rig.torso`.
 */
export function pinToBody<T extends THREE.Object3D>(object: T, x: number, y: number, lift = 0.006): T {
  const across = x / BODY.halfWidth;
  const up = (y - BODY.y) / BODY.halfHeight;
  const out = Math.sqrt(Math.max(0.02, 1 - across * across - up * up));
  const surface = new THREE.Vector3(x, y, BODY.halfDepth * out);
  // The ellipsoid's normal there, so the piece lies flat on the curve instead of poking in.
  const normal = new THREE.Vector3(across / BODY.halfWidth, up / BODY.halfHeight, out / BODY.halfDepth).normalize();
  object.position.copy(surface).addScaledVector(normal, lift);
  object.lookAt(object.position.clone().add(normal));
  return object;
}

/** A point on or around the head, in head radii from its centre, in head coordinates. */
export function headPoint(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x * HEAD_RADIUS, HEAD_Y + y * HEAD_RADIUS, z * HEAD_RADIUS);
}

/** The head's radius in head coordinates, for things sized to it (glasses, caps). */
export const HEAD_SIZE = HEAD_RADIUS;

/** The neck line at the top of the body, where collars, bow ties and stethoscopes sit. */
export const COLLAR_Y = BODY.y + BODY.halfHeight * 0.72;

interface Look {
  fur: string;
  /** The animal's one lighter mark (muzzle, snout), where it has one. */
  light: string;
  nose: string;
}

const LOOKS: Record<Species, Look> = {
  pig: { fur: '#f2b0b5', light: '#f7c6c9', nose: '#c46f7a' },
  cat: { fur: '#cdc4b9', light: '#f3ede4', nose: '#e39a9a' },
  sheep: { fur: '#f1e8dc', light: '#ffffff', nose: '#6b5a52' },
  dog: { fur: '#d7a568', light: '#f3e2c8', nose: '#3b2a22' },
  koala: { fur: '#9da3aa', light: '#dfe2e5', nose: '#3d3739' },
  lion: { fur: '#e2ab55', light: '#f4dcaa', nose: '#4a2f25' },
  elephant: { fur: '#a9b0b8', light: '#c9ced4', nose: '#a9b0b8' },
};

const EYE = '#241c18';

export function buildPerson(style: PersonStyle): PersonRig {
  const look = LOOKS[style.species];
  const root = new THREE.Group();
  const scaled = new THREE.Group();
  scaled.scale.setScalar(style.height / REFERENCE_HEIGHT);
  root.add(scaled);
  const body = new THREE.Group();
  scaled.add(body);

  // ── Legs: short and round, in trousers or bare ──
  const legColour = style.trousers ?? look.fur;
  const hips: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const hip = at(new THREE.Group(), side * 0.12, HIP_Y, 0);
    hip.add(at(capsule(0.1, 0.07, legColour), 0, -0.13, 0));
    const knee = at(new THREE.Group(), 0, -0.25, 0);
    knee.add(at(capsule(0.095, 0.05, legColour), 0, -0.08, 0));
    const foot = sphere(0.11, style.shoes ?? look.fur, 12, 8);
    foot.scale.set(1, 0.55, 1.35);
    knee.add(at(foot, 0, -0.19, 0.04));
    hip.add(knee);
    body.add(hip);
    hips.push(hip);
    knees.push(knee);
  }

  // ── Body: one round egg, in the top's colour ──
  const torso = at(new THREE.Group(), 0, WAIST_Y, 0);
  body.add(torso);
  const egg = sphere(1, style.top, 24, 16);
  egg.scale.set(BODY.halfWidth, BODY.halfHeight, BODY.halfDepth);
  torso.add(at(egg, 0, BODY.y, 0));

  // ── Arms: a short upper arm and forearm with a round paw ──
  const sleeve = style.sleeves ?? style.top;
  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  const hands: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const shoulder = at(new THREE.Group(), side * 0.27, 0.47, 0);
    shoulder.rotation.z = side * 0.12;
    shoulder.add(at(capsule(0.072, 0.09, sleeve), 0, -0.11, 0));
    const elbow = at(new THREE.Group(), 0, -0.22, 0);
    // A ball at the joint keeps the bend from showing a gap.
    elbow.add(sphere(0.07, style.longSleeves ? sleeve : look.fur, 10, 8));
    elbow.add(at(capsule(0.066, 0.07, style.longSleeves ? sleeve : look.fur), 0, -0.1, 0));
    const hand = sphere(0.082, look.fur, 10, 8);
    elbow.add(at(hand, 0, -0.2, 0.005));
    shoulder.add(elbow);
    torso.add(shoulder);
    shoulders.push(shoulder);
    elbows.push(elbow);
    hands.push(hand);
  }

  // ── Head: big and round, two dot eyes, and the animal's own ears and mark ──
  const head = at(new THREE.Group(), 0, NECK_Y, 0);
  torso.add(head);
  const hr = HEAD_RADIUS;
  // Offsets are in head radii from the head's centre.
  const place = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T => at(object, x * hr, HEAD_Y + y * hr, z * hr);
  const skull = sphere(hr, look.fur, 24, 18);
  skull.scale.set(1.04, 0.95, 0.95);
  head.add(place(skull, 0, 0, 0));
  const eyes: THREE.Mesh[] = [];
  const eyeY = style.species === 'pig' ? 0.06 : -0.02;
  for (const side of [-1, 1]) {
    const eye = sphere(hr * 0.085, EYE, 12, 10);
    // 1.25 tall to match the resting height the blinker restores after each blink.
    eye.scale.set(0.85, 1.25, 0.45);
    head.add(place(eye, side * 0.34, eyeY, 0.9));
    eyes.push(eye);
  }
  const tail = at(new THREE.Group(), 0, 0.12, -BODY.halfDepth * 0.95);
  torso.add(tail);
  buildFeatures(style.species, look, head, place, tail);

  const headTop = at(new THREE.Object3D(), 0, HEAD_Y + hr + 0.24, 0);
  head.add(headTop);

  // Characters stay readable in the shade (under the awning, by trees): they cast shadows
  // but don't receive them.
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) object.receiveShadow = false;
  });

  return {
    root,
    body,
    torso,
    head,
    eyes,
    shoulders: shoulders as Pair<THREE.Group>,
    elbows: elbows as Pair<THREE.Group>,
    hips: hips as Pair<THREE.Group>,
    knees: knees as Pair<THREE.Group>,
    rightHand: hands[0],
    headTop,
  };
}

type Place = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number) => T;

/** Ears, nose, the one mark, and a tail where it would show. */
function buildFeatures(species: Species, look: Look, head: THREE.Group, place: Place, tail: THREE.Group): void {
  const hr = HEAD_RADIUS;
  const nose = (radius: number, y: number, z: number) => {
    const dot = sphere(hr * radius, look.nose, 10, 8);
    dot.scale.set(1.3, 0.9, 0.8);
    head.add(place(dot, 0, y, z));
  };
  const roundEar = (x: number, y: number, radius: number, colour = look.fur) => {
    const ear = sphere(hr * radius, colour, 12, 8);
    ear.scale.z = 0.55;
    head.add(place(ear, x, y, -0.05));
  };
  const pointedEar = (side: number, x: number, y: number, radius: number, height: number) => {
    const ear = place(new THREE.Group(), side * x, y, -0.02);
    ear.rotation.z = side * -0.32;
    ear.add(at(mesh(new THREE.ConeGeometry(hr * radius, hr * height, 12), toon(look.fur)), 0, hr * height * 0.45, 0));
    head.add(ear);
  };

  switch (species) {
    case 'pig': {
      // The snout: a short round disc with two nostrils.
      const snout = mesh(new THREE.CylinderGeometry(hr * 0.3, hr * 0.32, hr * 0.24, 18), toon(look.light));
      snout.rotation.x = Math.PI / 2;
      head.add(place(snout, 0, -0.26, 0.92));
      for (const side of [-1, 1]) {
        const nostril = sphere(hr * 0.06, look.nose, 8, 6);
        nostril.scale.set(0.8, 1.2, 0.5);
        head.add(place(nostril, side * 0.1, -0.26, 1.05));
        // Small ears that flop forward at the tip.
        const ear = place(new THREE.Group(), side * 0.58, 0.68, 0.05);
        ear.rotation.set(0.6, 0, side * -0.45);
        ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.22, hr * 0.38, 10), toon(look.fur)), 0, hr * 0.17, 0));
        head.add(ear);
      }
      // A little curly tail.
      const curl = mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 14, Math.PI * 1.6), toon(look.fur));
      curl.rotation.y = Math.PI / 2;
      tail.add(curl);
      break;
    }
    case 'cat': {
      for (const side of [-1, 1]) pointedEar(side, 0.52, 0.7, 0.3, 0.6);
      nose(0.07, -0.18, 0.98);
      // A long tail curling up behind.
      const base = capsule(0.035, 0.22, look.fur);
      base.rotation.x = -0.9;
      tail.add(at(base, 0, 0.02, -0.12));
      const tip = capsule(0.035, 0.16, look.fur);
      tip.rotation.x = 0.2;
      tail.add(at(tip, 0, 0.2, -0.24));
      break;
    }
    case 'sheep': {
      // A cap of wool puffs over the top of the head, and small dark ears out to the side.
      const wool = '#ffffff';
      const puffs: [number, number, number, number][] = [[0, 0.78, 0.1, 0.36], [-0.42, 0.66, 0.05, 0.3], [0.42, 0.66, 0.05, 0.3], [-0.25, 0.7, 0.42, 0.26], [0.25, 0.7, 0.42, 0.26], [0, 0.62, -0.45, 0.34], [-0.55, 0.4, -0.3, 0.28], [0.55, 0.4, -0.3, 0.28]];
      for (const [x, y, z, radius] of puffs) head.add(place(sphere(hr * radius, wool, 12, 8), x, y, z));
      for (const side of [-1, 1]) {
        const ear = sphere(hr * 0.2, look.nose, 10, 8);
        ear.scale.set(1.4, 0.6, 0.6);
        head.add(place(ear, side * 1.02, 0.12, 0));
      }
      nose(0.06, -0.24, 0.95);
      break;
    }
    case 'dog': {
      // Floppy ears hanging down the sides, a little darker than the coat.
      for (const side of [-1, 1]) {
        const ear = sphere(hr * 0.34, '#a8743f', 12, 8);
        ear.scale.set(0.45, 1.1, 0.75);
        ear.rotation.z = side * 0.25;
        head.add(place(ear, side * 0.98, 0.0, 0.0));
      }
      const muzzle = sphere(hr * 0.32, look.light, 14, 10);
      muzzle.scale.set(1.15, 0.8, 0.8);
      head.add(place(muzzle, 0, -0.32, 0.75));
      nose(0.1, -0.2, 1.02);
      const wag = capsule(0.03, 0.1, look.fur);
      wag.rotation.x = -0.6;
      tail.add(at(wag, 0, 0.04, -0.05));
      break;
    }
    case 'koala': {
      // Big round fluffy ears and a big dark nose.
      for (const side of [-1, 1]) roundEar(side * 0.86, 0.5, 0.42);
      const big = sphere(hr * 0.2, look.nose, 12, 10);
      big.scale.set(0.85, 1.25, 0.7);
      head.add(place(big, 0, -0.16, 0.97));
      break;
    }
    case 'lion': {
      // The mane: a ring of darker puffs around the face.
      const mane = '#b8742f';
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2;
        head.add(place(sphere(hr * 0.3, mane, 10, 8), Math.cos(angle) * 0.98, Math.sin(angle) * 0.92, -0.12));
      }
      for (const side of [-1, 1]) roundEar(side * 0.55, 0.88, 0.2);
      const muzzle = sphere(hr * 0.3, look.light, 14, 10);
      muzzle.scale.set(1.2, 0.8, 0.8);
      head.add(place(muzzle, 0, -0.32, 0.78));
      nose(0.09, -0.2, 1.02);
      const swish = capsule(0.025, 0.22, look.fur);
      swish.rotation.x = -0.5;
      tail.add(at(swish, 0, -0.06, -0.12));
      tail.add(at(sphere(0.045, mane, 8, 6), 0, -0.17, -0.22));
      break;
    }
    case 'elephant': {
      // Big flat ears out to the sides and a trunk that curls up at the end.
      for (const side of [-1, 1]) {
        const ear = sphere(hr * 0.62, look.fur, 14, 10);
        ear.scale.set(0.95, 1.05, 0.22);
        ear.rotation.y = side * -0.5;
        head.add(place(ear, side * 0.95, 0.05, -0.2));
      }
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.12, 0.85),
        new THREE.Vector3(0, -0.45, 1.05),
        new THREE.Vector3(0, -0.8, 1.12),
        new THREE.Vector3(0, -1.0, 1.25),
        new THREE.Vector3(0, -0.95, 1.4),
      ].map((point) => point.multiplyScalar(hr)));
      const trunk = mesh(new THREE.TubeGeometry(path, 16, hr * 0.13, 10, false), toon(look.fur));
      trunk.position.y = HEAD_Y;
      head.add(trunk);
      break;
    }
  }
}

/** Blinks every few seconds; call every frame. */
export function blinker(eyes: THREE.Mesh[]): (time: number) => void {
  let nextBlink = 1 + Math.random() * 2;
  return (time) => {
    if (time < nextBlink) return;
    const phase = time - nextBlink;
    const open = phase < 0.14 ? 1 - Math.sin((phase / 0.14) * Math.PI) : 1;
    for (const eye of eyes) eye.scale.y = 1.25 * Math.max(0.1, open);
    if (phase >= 0.14) nextBlink = time + 2 + Math.random() * 3;
  };
}
