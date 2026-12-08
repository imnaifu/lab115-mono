// A jointed person built from primitives, shared by the player and Rosie. Proportions are
// close to life (about 6½ heads tall) rather than big-headed, to suit the open, painted
// landscape. The rig only builds the parts and exposes the joints; player.ts and
// vendor.ts animate them.

import * as THREE from 'three';
import { at, box, capsule, mesh, sphere, toon } from './toon';

export interface PersonStyle {
  /** Standing height in metres, feet to crown. */
  height: number;
  skin: string;
  hair: string;
  hairStyle: 'short' | 'bun';
  shirt: string;
  trousers: string;
  boots: string;
  blush?: boolean;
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
  /** Pivot at the top of the neck. */
  head: THREE.Group;
  eyes: THREE.Mesh[];
  mouth: THREE.Mesh;
  shoulders: Pair<THREE.Group>;
  elbows: Pair<THREE.Group>;
  hips: Pair<THREE.Group>;
  knees: Pair<THREE.Group>;
  /** At the right hand, for things handed over (coins). */
  rightHand: THREE.Object3D;
  /** A little above the crown, for labels. */
  headTop: THREE.Object3D;
}

// Reference measurements for a 1.65 m person; everything scales from these.
const HIP_Y = 0.86;
const SEGMENT = 0.4; // thigh and shin
const WAIST_Y = 0.95;

export function buildPerson(style: PersonStyle): PersonRig {
  const root = new THREE.Group();
  const scaled = new THREE.Group();
  scaled.scale.setScalar(style.height / 1.65);
  root.add(scaled);

  const body = new THREE.Group();
  scaled.add(body);

  // ── Legs ──
  const hips: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const hip = at(new THREE.Group(), side * 0.09, HIP_Y, 0);
    hip.add(at(capsule(0.066, SEGMENT - 0.12, style.trousers), 0, -SEGMENT / 2, 0));
    const knee = at(new THREE.Group(), 0, -SEGMENT, 0);
    knee.add(at(capsule(0.056, SEGMENT - 0.11, style.trousers), 0, -SEGMENT / 2 + 0.02, 0));
    // Boot: a cuff around the lower shin and a foot.
    knee.add(at(mesh(new THREE.CylinderGeometry(0.064, 0.06, 0.2, 12), toon(style.boots)), 0, -SEGMENT + 0.13, 0));
    knee.add(at(box(0.1, 0.075, 0.23, style.boots), 0, -SEGMENT - 0.022, 0.04));
    hip.add(knee);
    body.add(hip);
    hips.push(hip);
    knees.push(knee);
  }
  const pelvis = sphere(0.15, style.trousers, 16, 10);
  pelvis.scale.set(1.08, 0.62, 0.78);
  body.add(at(pelvis, 0, HIP_Y + 0.04, 0));

  // ── Torso ──
  const torso = at(new THREE.Group(), 0, WAIST_Y, 0);
  body.add(torso);
  const chest = capsule(0.15, 0.22, style.shirt);
  chest.scale.set(1.14, 1, 0.76);
  torso.add(at(chest, 0, 0.19, 0));
  torso.add(at(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), toon(style.skin)), 0, 0.44, 0));

  // ── Arms ──
  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  const hands: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const shoulder = at(new THREE.Group(), side * 0.2, 0.4, 0);
    shoulder.rotation.z = side * 0.07;
    shoulder.add(at(capsule(0.048, 0.18, style.shirt), 0, -0.13, 0));
    const elbow = at(new THREE.Group(), 0, -0.27, 0);
    elbow.add(at(capsule(0.042, 0.16, style.shirt), 0, -0.12, 0));
    const hand = sphere(0.046, style.skin, 10, 8);
    hand.scale.set(0.85, 1.15, 1);
    elbow.add(at(hand, 0, -0.27, 0.005));
    shoulder.add(elbow);
    torso.add(shoulder);
    shoulders.push(shoulder);
    elbows.push(elbow);
    hands.push(hand);
  }

  // ── Head ──
  const head = at(new THREE.Group(), 0, 0.46, 0);
  torso.add(head);
  const skull = sphere(0.118, style.skin, 20, 16);
  skull.scale.set(0.94, 1.06, 1);
  head.add(at(skull, 0, 0.115, 0));
  for (const side of [-1, 1]) head.add(at(sphere(0.024, style.skin, 8, 6), side * 0.112, 0.11, -0.005));
  head.add(at(sphere(0.015, style.skin, 8, 6), 0, 0.1, 0.118));

  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = sphere(0.016, '#2b2624', 8, 6);
    eye.scale.set(0.85, 1.25, 0.5);
    head.add(at(eye, side * 0.042, 0.128, 0.104));
    eyes.push(eye);
    const brow = box(0.042, 0.009, 0.01, style.hair);
    brow.rotation.z = side * -0.1;
    head.add(at(brow, side * 0.043, 0.162, 0.106));
    if (style.blush) {
      const cheek = sphere(0.022, '#eea08f', 8, 6);
      cheek.scale.z = 0.3;
      head.add(at(cheek, side * 0.068, 0.088, 0.1));
    }
  }
  const mouth = sphere(0.017, '#8a3b36', 10, 6);
  mouth.scale.set(1.5, 0.4, 0.4);
  head.add(at(mouth, 0, 0.062, 0.106));

  // Hair: a cap over the back and top of the skull, plus style-specific pieces.
  const hairMaterial = toon(style.hair);
  const cap = mesh(new THREE.SphereGeometry(0.127, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMaterial);
  cap.rotation.x = -0.38;
  cap.scale.set(0.97, 1.06, 1.02);
  head.add(at(cap, 0, 0.125, -0.012));
  if (style.hairStyle === 'short') {
    // A few tufts over the forehead and crown so it reads as cut hair, not a helmet.
    const tufts: [number, number, number, number][] = [[-0.05, 0.205, 0.07, 0.3], [0.01, 0.215, 0.08, -0.1], [0.06, 0.2, 0.065, -0.4], [0.0, 0.235, -0.02, 0]];
    for (const [x, y, z, tilt] of tufts) {
      const tuft = mesh(new THREE.ConeGeometry(0.035, 0.09, 6), hairMaterial);
      tuft.rotation.set(1.2, 0, tilt);
      head.add(at(tuft, x, y, z));
    }
  } else {
    head.add(at(sphere(0.058, style.hair, 12, 10), 0, 0.225, -0.085));
  }

  const headTop = at(new THREE.Object3D(), 0, 0.34, 0);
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
    mouth,
    shoulders: shoulders as Pair<THREE.Group>,
    elbows: elbows as Pair<THREE.Group>,
    hips: hips as Pair<THREE.Group>,
    knees: knees as Pair<THREE.Group>,
    rightHand: hands[0],
    headTop,
  };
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
