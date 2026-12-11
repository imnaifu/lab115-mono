// The learner's character: a small animal (fox, rabbit or bear) built from primitives,
// proportioned like a plush toy: a big round head on a round body, with stubby one-piece
// legs and arms. There are no knees or elbows on purpose: two-segment limbs made the
// animals read as people in costumes, and bending them showed the seams. Limbs swing
// from the hip and shoulder only; the tail and ears move on their own.
//
// Kept deliberately simple, like a flat sticker animal: one fur colour all over, two dot
// eyes and a small nose, and only the one mark that says which animal it is (the fox's
// white lower face and tail tip, the bear's pale muzzle, the rabbit's long ears). No
// catchlights, cheeks, belly patch, inner ears or mouth.

import * as THREE from 'three';
import type { AvatarId } from '../data/avatars';
import { at, capsule, mesh, sphere, toon } from './toon';

// Index 0 is the character's right side (-x, since they face +z), index 1 their left.
type Pair<T> = [right: T, left: T];

export interface CritterRig {
  /** Feet at the origin, facing +z. */
  root: THREE.Group;
  /** Hips and everything above them: bobs while walking. */
  body: THREE.Group;
  /** Pivot at the waist: leans and waddles. */
  torso: THREE.Group;
  /** Pivot at the neck. */
  head: THREE.Group;
  eyes: THREE.Mesh[];
  shoulders: Pair<THREE.Group>;
  hips: Pair<THREE.Group>;
  rightHand: THREE.Object3D;
  tail: THREE.Group;
  /** Ear pivots at their base, for twitches. */
  ears: THREE.Group[];
  /** World-unit measurements above the feet. */
  eyeHeight: number;
  chestHeight: number;
  /** Metres covered by one full walk cycle (two steps); short legs take quick little steps. */
  stride: number;
  /** Torso-local fit for clothes (the hospital gown). */
  fit: { neckY: number; bodyRadius: number; bodyHeight: number };
}

interface Species {
  /** Everything, paws and ears included. */
  fur: string;
  /** The one lighter mark: the fox's lower face and tail tip, the bear's muzzle, the
   *  rabbit's tail. */
  light: string;
  nose: string;
  scale: number;
  hipHeight: number;
  legRadius: number;
  hipSpread: number;
  bodyRadius: number;
  bodyHeight: number;
  headRadius: number;
  armRadius: number;
  /** Unscaled metres per walk cycle. */
  stride: number;
}

const SPECIES: Record<AvatarId, Species> = {
  fox: {
    fur: '#dd7638', light: '#f8efe2', nose: '#3b2a22', scale: 1.22,
    hipHeight: 0.15, legRadius: 0.06, hipSpread: 0.085, bodyRadius: 0.19, bodyHeight: 0.34, headRadius: 0.25, armRadius: 0.05, stride: 0.62,
  },
  rabbit: {
    fur: '#e2d3bf', light: '#fbf6ee', nose: '#e3999a', scale: 1.2,
    hipHeight: 0.14, legRadius: 0.062, hipSpread: 0.09, bodyRadius: 0.2, bodyHeight: 0.33, headRadius: 0.245, armRadius: 0.052, stride: 0.6,
  },
  bear: {
    fur: '#93603f', light: '#e2c39c', nose: '#3b2a22', scale: 1.22,
    hipHeight: 0.15, legRadius: 0.075, hipSpread: 0.1, bodyRadius: 0.23, bodyHeight: 0.36, headRadius: 0.26, armRadius: 0.062, stride: 0.6,
  },
};

const EYE = '#241c18';

export function buildCritter(kind: AvatarId): CritterRig {
  const species = SPECIES[kind];
  const { fur, light, nose, hipHeight, legRadius, bodyRadius, bodyHeight, headRadius: hr, armRadius } = species;
  const root = new THREE.Group();
  const scaled = new THREE.Group();
  scaled.scale.setScalar(species.scale);
  root.add(scaled);
  const body = new THREE.Group();
  scaled.add(body);

  // ── Legs: one stubby piece each, hinged inside the body, with a soft foot ──
  const hips: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const hip = at(new THREE.Group(), side * species.hipSpread, hipHeight, 0);
    const legLength = Math.max(0.001, hipHeight - legRadius * 2);
    hip.add(at(capsule(legRadius, legLength, fur), 0, -hipHeight / 2 + 0.01, 0));
    const foot = sphere(legRadius * 1.2, fur, 12, 8);
    // Rabbits get long feet; the others a rounded paw.
    foot.scale.set(1, 0.55, kind === 'rabbit' ? 1.9 : 1.35);
    hip.add(at(foot, 0, -hipHeight + legRadius * 0.62, kind === 'rabbit' ? 0.05 : 0.025));
    body.add(hip);
    hips.push(hip);
  }

  // ── Torso: one round egg ──
  const waistY = hipHeight - 0.01;
  const torso = at(new THREE.Group(), 0, waistY, 0);
  body.add(torso);
  const egg = sphere(bodyRadius, fur, 22, 16);
  egg.scale.set(1, bodyHeight / (bodyRadius * 2), 0.9);
  torso.add(at(egg, 0, bodyHeight * 0.42, 0));

  // ── Arms: short nubs angled out from the body, ending in a paw ──
  const armLength = bodyHeight * 0.5;
  const shoulders: THREE.Group[] = [];
  const hands: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const shoulder = at(new THREE.Group(), side * bodyRadius * 0.8, bodyHeight * 0.62, 0.02);
    shoulder.rotation.z = side * 0.42;
    shoulder.add(at(capsule(armRadius, armLength - armRadius * 2, fur), 0, -armLength / 2 + armRadius * 0.5, 0));
    const hand = sphere(armRadius * 1.18, fur, 10, 8);
    shoulder.add(at(hand, 0, -armLength + armRadius, 0));
    torso.add(shoulder);
    shoulders.push(shoulder);
    hands.push(hand);
  }

  // ── Head: big and round, two dot eyes low and wide apart ──
  const neckY = bodyHeight * 0.9;
  const head = at(new THREE.Group(), 0, neckY, 0.01);
  torso.add(head);
  const center = new THREE.Vector3(0, hr * 0.82, 0);
  // Offsets are in head radii from the head's centre.
  const place = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T => at(object, center.x + x * hr, center.y + y * hr, center.z + z * hr);
  const skull = sphere(hr, fur, 24, 18);
  skull.scale.set(kind === 'bear' ? 1.06 : 1.02, kind === 'fox' ? 0.92 : 0.95, 0.95);
  head.add(place(skull, 0, 0, 0));

  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = sphere(hr * 0.1, EYE, 12, 10);
    // 1.25 tall to match the resting height the blinker restores after each blink.
    eye.scale.set(0.85, 1.25, 0.45);
    head.add(place(eye, side * 0.36, -0.04, 0.9));
    eyes.push(eye);
  }

  const ears: THREE.Group[] = [];
  if (kind === 'fox') {
    // The white lower face, a soft bump rather than a snout, with the nose on its tip.
    const muzzle = sphere(hr * 0.5, light, 16, 12);
    muzzle.scale.set(1.3, 0.72, 0.8);
    head.add(place(muzzle, 0, -0.4, 0.6));
    head.add(place(sphere(hr * 0.075, nose, 8, 6), 0, -0.25, 0.99));
    for (const side of [-1, 1]) {
      const ear = place(new THREE.Group(), side * 0.55, 0.7, -0.05);
      ear.rotation.z = side * -0.3;
      ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.36, hr * 0.85, 12), toon(fur)), 0, hr * 0.42, 0));
      head.add(ear);
      ears.push(ear);
    }
  } else if (kind === 'rabbit') {
    for (const side of [-1, 1]) {
      const ear = place(new THREE.Group(), side * 0.32, 0.8, -0.1);
      ear.rotation.set(-0.1, 0, side * -0.12);
      const outer = capsule(hr * 0.2, hr * 1.25, fur);
      outer.scale.z = 0.55;
      ear.add(at(outer, 0, hr * 0.8, 0));
      head.add(ear);
      ears.push(ear);
    }
    const dot = sphere(hr * 0.075, nose, 8, 6);
    dot.scale.set(1.2, 0.85, 0.8);
    head.add(place(dot, 0, -0.2, 0.96));
  } else {
    const muzzle = sphere(hr * 0.38, light, 14, 10);
    muzzle.scale.set(1.15, 0.8, 0.8);
    head.add(place(muzzle, 0, -0.34, 0.72));
    const dot = sphere(hr * 0.11, nose, 10, 8);
    dot.scale.set(1.3, 0.9, 0.8);
    head.add(place(dot, 0, -0.22, 1.0));
    for (const side of [-1, 1]) {
      const ear = place(new THREE.Group(), side * 0.68, 0.68, -0.05);
      const outer = sphere(hr * 0.3, fur, 12, 8);
      outer.scale.z = 0.6;
      ear.add(outer);
      head.add(ear);
      ears.push(ear);
    }
  }

  // ── Tail, from the back of the body ──
  const tail = at(new THREE.Group(), 0, waistY + bodyHeight * 0.16, -bodyRadius * 0.82);
  if (kind === 'fox') {
    // A big brush, white at the tip, swept up and out to one side. Straight back it
    // points at the follow camera and shows only its white end; angled, its length shows.
    // The sweep sits on an inner pivot so the walk can still sway the tail group itself.
    const sweep = new THREE.Group();
    sweep.rotation.set(0.55, 0.75, 0);
    tail.add(sweep);
    const brush = sphere(0.11, fur, 14, 10);
    brush.scale.set(0.95, 0.95, 2);
    sweep.add(at(brush, 0, 0, -0.2));
    const tip = sphere(0.085, light, 12, 8);
    tip.scale.set(1, 1, 1.3);
    sweep.add(at(tip, 0, 0.01, -0.42));
  } else if (kind === 'rabbit') {
    tail.add(sphere(0.075, light, 12, 8));
  } else {
    tail.add(sphere(0.06, fur, 10, 8));
  }
  body.add(tail);

  // The walk animation adds ear flicks on top of each ear's resting tilt.
  for (const ear of ears) ear.userData.restX = ear.rotation.x;

  // Characters stay readable in the shade: they cast shadows but don't receive them.
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) object.receiveShadow = false;
  });

  const scale = species.scale;
  return {
    root,
    body,
    torso,
    head,
    eyes,
    shoulders: shoulders as Pair<THREE.Group>,
    hips: hips as Pair<THREE.Group>,
    rightHand: hands[0],
    tail,
    ears,
    eyeHeight: (waistY + neckY + hr * 0.8) * scale,
    chestHeight: (waistY + bodyHeight * 0.6) * scale,
    stride: species.stride * scale,
    fit: { neckY, bodyRadius, bodyHeight },
  };
}
