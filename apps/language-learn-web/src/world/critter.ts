// The learner's character: a small animal (fox, rabbit or bear) built from primitives,
// proportioned like a plush toy: a big round head on a round body, with stubby one-piece
// legs and arms. There are no knees or elbows on purpose: two-segment limbs made the
// animals read as people in costumes, and bending them showed the seams. Limbs swing
// from the hip and shoulder only; the tail and ears move on their own.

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
  mouth: THREE.Mesh;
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
  /** Torso-local fit for the scarf and backpack. */
  fit: { neckY: number; bodyRadius: number; bodyHeight: number };
}

interface Species {
  fur: string;
  /** Belly, muzzle, tail tip. */
  light: string;
  /** Nose, and ear tips or inner ears, depending on the animal. */
  dark: string;
  /** Feet and hand paws. */
  paw: string;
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
    fur: '#d8743a', light: '#f6ead9', dark: '#4a3229', paw: '#4a3229', scale: 1.22,
    hipHeight: 0.15, legRadius: 0.06, hipSpread: 0.085, bodyRadius: 0.19, bodyHeight: 0.34, headRadius: 0.25, armRadius: 0.05, stride: 0.62,
  },
  rabbit: {
    fur: '#d3bea5', light: '#fbf6ee', dark: '#e3999a', paw: '#f1e6d8', scale: 1.2,
    hipHeight: 0.14, legRadius: 0.062, hipSpread: 0.09, bodyRadius: 0.2, bodyHeight: 0.33, headRadius: 0.245, armRadius: 0.052, stride: 0.6,
  },
  bear: {
    fur: '#8b5a3c', light: '#dcbb93', dark: '#3b2a22', paw: '#6e4630', scale: 1.22,
    hipHeight: 0.15, legRadius: 0.075, hipSpread: 0.1, bodyRadius: 0.23, bodyHeight: 0.36, headRadius: 0.26, armRadius: 0.062, stride: 0.6,
  },
};

const BLUSH = '#f2a291';

export function buildCritter(kind: AvatarId): CritterRig {
  const species = SPECIES[kind];
  const { fur, light, dark, paw, hipHeight, legRadius, bodyRadius, bodyHeight, headRadius: hr, armRadius } = species;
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
    const foot = sphere(legRadius * 1.2, paw, 12, 8);
    // Rabbits get long feet; the others a rounded paw.
    foot.scale.set(1, 0.55, kind === 'rabbit' ? 1.9 : 1.35);
    hip.add(at(foot, 0, -hipHeight + legRadius * 0.62, kind === 'rabbit' ? 0.05 : 0.025));
    body.add(hip);
    hips.push(hip);
  }

  // ── Torso: one round egg with a lighter belly ──
  const waistY = hipHeight - 0.01;
  const torso = at(new THREE.Group(), 0, waistY, 0);
  body.add(torso);
  const egg = sphere(bodyRadius, fur, 22, 16);
  egg.scale.set(1, bodyHeight / (bodyRadius * 2), 0.9);
  torso.add(at(egg, 0, bodyHeight * 0.42, 0));
  const belly = sphere(bodyRadius * 0.72, light, 16, 12);
  belly.scale.set(0.9, 1.05, 0.45);
  torso.add(at(belly, 0, bodyHeight * 0.36, bodyRadius * 0.62));

  // ── Arms: short nubs angled out from the body, ending in a paw ──
  const armLength = bodyHeight * 0.5;
  const shoulders: THREE.Group[] = [];
  const hands: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const shoulder = at(new THREE.Group(), side * bodyRadius * 0.8, bodyHeight * 0.62, 0.02);
    shoulder.rotation.z = side * 0.42;
    shoulder.add(at(capsule(armRadius, armLength - armRadius * 2, fur), 0, -armLength / 2 + armRadius * 0.5, 0));
    const hand = sphere(armRadius * 1.18, kind === 'fox' ? dark : fur, 10, 8);
    shoulder.add(at(hand, 0, -armLength + armRadius, 0));
    torso.add(shoulder);
    shoulders.push(shoulder);
    hands.push(hand);
  }

  // ── Head: big and round, eyes low and wide apart, pink cheeks ──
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
    const eye = sphere(hr * 0.12, '#241c18', 12, 10);
    // 1.25 tall to match the resting height the blinker restores after each blink.
    eye.scale.set(0.85, 1.25, 0.5);
    // A big catchlight makes a small dark eye read as alive; it blinks with the eye.
    const glint = sphere(hr * 0.045, '#ffffff', 8, 6);
    eye.add(at(glint, hr * 0.035, hr * 0.045, hr * 0.055));
    head.add(place(eye, side * 0.36, -0.02, 0.9));
    eyes.push(eye);
    const blush = sphere(hr * 0.13, BLUSH, 10, 8);
    blush.scale.set(1.3, 0.75, 0.4);
    head.add(place(blush, side * 0.58, -0.26, 0.74));
  }

  const mouth = sphere(hr * 0.08, '#5a2e2a', 10, 6);
  mouth.scale.set(1.4, 0.4, 0.5);
  const ears: THREE.Group[] = [];

  if (kind === 'fox') {
    // A short rounded snout over a white muzzle: still a fox, but a cub's face.
    const muzzle = sphere(hr * 0.4, light, 14, 10);
    muzzle.scale.set(1.15, 0.75, 0.95);
    head.add(place(muzzle, 0, -0.34, 0.68));
    const snout = sphere(hr * 0.28, light, 12, 10);
    snout.scale.set(1, 0.8, 1.1);
    head.add(place(snout, 0, -0.24, 0.9));
    head.add(place(sphere(hr * 0.09, dark, 8, 6), 0, -0.16, 1.18));
    for (const side of [-1, 1]) {
      // Fluffy white cheeks.
      const ruff = sphere(hr * 0.3, light, 10, 8);
      ruff.scale.set(1, 0.8, 0.8);
      head.add(place(ruff, side * 0.7, -0.32, 0.3));
      const ear = place(new THREE.Group(), side * 0.55, 0.7, -0.05);
      ear.rotation.z = side * -0.3;
      ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.36, hr * 0.85, 12), toon(fur)), 0, hr * 0.42, 0));
      ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.22, hr * 0.55, 10), toon(light)), 0, hr * 0.33, hr * 0.12));
      ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.15, hr * 0.28, 8), toon(dark)), 0, hr * 0.72, 0));
      head.add(ear);
      ears.push(ear);
    }
    head.add(place(mouth, 0, -0.48, 0.98));
  } else if (kind === 'rabbit') {
    for (const side of [-1, 1]) {
      const cheek = sphere(hr * 0.24, light, 10, 8);
      head.add(place(cheek, side * 0.16, -0.32, 0.82));
      const ear = place(new THREE.Group(), side * 0.32, 0.8, -0.1);
      ear.rotation.set(-0.1, 0, side * -0.12);
      const outer = capsule(hr * 0.2, hr * 1.25, fur);
      outer.scale.z = 0.55;
      ear.add(at(outer, 0, hr * 0.8, 0));
      const inner = capsule(hr * 0.12, hr * 1.0, dark);
      inner.scale.z = 0.3;
      ear.add(at(inner, 0, hr * 0.8, hr * 0.07));
      head.add(ear);
      ears.push(ear);
    }
    const nose = sphere(hr * 0.085, dark, 8, 6);
    nose.scale.set(1.2, 0.85, 0.8);
    head.add(place(nose, 0, -0.16, 0.98));
    head.add(place(mouth, 0, -0.5, 0.88));
  } else {
    const muzzle = sphere(hr * 0.4, light, 14, 10);
    muzzle.scale.set(1.15, 0.82, 0.85);
    head.add(place(muzzle, 0, -0.32, 0.72));
    const nose = sphere(hr * 0.13, dark, 10, 8);
    nose.scale.set(1.35, 0.9, 0.8);
    head.add(place(nose, 0, -0.18, 1.04));
    for (const side of [-1, 1]) {
      const ear = place(new THREE.Group(), side * 0.68, 0.68, -0.05);
      const outer = sphere(hr * 0.3, fur, 12, 8);
      outer.scale.z = 0.6;
      ear.add(outer);
      const inner = sphere(hr * 0.17, light, 10, 6);
      inner.scale.z = 0.4;
      ear.add(at(inner, 0, -hr * 0.02, hr * 0.12));
      head.add(ear);
      ears.push(ear);
    }
    head.add(place(mouth, 0, -0.52, 0.98));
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
    mouth,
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
