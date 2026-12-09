// The learner's character: a small upright animal (fox, rabbit or bear) built from
// primitives. It has the same joints as person.ts (hips, knees, shoulders, elbows, head)
// so player.ts can walk and gesture with any of them, plus a tail and ears that move.
// Storybook proportions: a big head on a short body, smaller than Rosie.

import * as THREE from 'three';
import type { AvatarId } from '../data/avatars';
import { at, capsule, mesh, sphere, toon } from './toon';

// Index 0 is the character's right side (-x, since they face +z), index 1 their left.
type Pair<T> = [right: T, left: T];

export interface CritterRig {
  /** Feet at the origin, facing +z. */
  root: THREE.Group;
  /** Hips and everything above them: bobs and leans while walking. */
  body: THREE.Group;
  /** Pivot at the waist. */
  torso: THREE.Group;
  /** Pivot at the neck. */
  head: THREE.Group;
  eyes: THREE.Mesh[];
  mouth: THREE.Mesh;
  shoulders: Pair<THREE.Group>;
  elbows: Pair<THREE.Group>;
  hips: Pair<THREE.Group>;
  knees: Pair<THREE.Group>;
  rightHand: THREE.Object3D;
  tail: THREE.Group;
  /** Ear pivots at their base, for twitches. */
  ears: THREE.Group[];
  /** World-unit measurements above the feet. */
  eyeHeight: number;
  chestHeight: number;
  /** Metres covered by one full walk cycle (two steps); short legs take quick steps. */
  stride: number;
  /** Torso-local fit for the scarf and backpack. */
  fit: { neckY: number; bodyRadius: number; bodyHeight: number };
}

interface Species {
  fur: string;
  /** Chest, muzzle, tail tip. */
  light: string;
  /** Nose, paws or ear tips, depending on the animal. */
  dark: string;
  scale: number;
  legLength: number;
  legRadius: number;
  hipSpread: number;
  bodyRadius: number;
  bodyHeight: number;
  headRadius: number;
  armRadius: number;
}

const SPECIES: Record<AvatarId, Species> = {
  fox: {
    fur: '#d8743a', light: '#f4e7d4', dark: '#4a3229', scale: 1.15,
    legLength: 0.4, legRadius: 0.05, hipSpread: 0.085, bodyRadius: 0.16, bodyHeight: 0.36, headRadius: 0.19, armRadius: 0.043,
  },
  rabbit: {
    fur: '#d3bea5', light: '#fbf6ee', dark: '#d98f8c', scale: 1.1,
    legLength: 0.38, legRadius: 0.055, hipSpread: 0.09, bodyRadius: 0.17, bodyHeight: 0.34, headRadius: 0.185, armRadius: 0.045,
  },
  bear: {
    fur: '#8b5a3c', light: '#d8b58c', dark: '#3b2a22', scale: 1.15,
    legLength: 0.38, legRadius: 0.068, hipSpread: 0.11, bodyRadius: 0.21, bodyHeight: 0.38, headRadius: 0.205, armRadius: 0.058,
  },
};

export function buildCritter(kind: AvatarId): CritterRig {
  const species = SPECIES[kind];
  const { fur, light, dark, legLength, legRadius, bodyRadius, bodyHeight, headRadius: hr, armRadius } = species;
  const root = new THREE.Group();
  const scaled = new THREE.Group();
  scaled.scale.setScalar(species.scale);
  root.add(scaled);
  const body = new THREE.Group();
  scaled.add(body);

  // ── Legs: thigh, shin and a paw whose sole rests on y = 0 ──
  const segment = legLength / 2;
  const footHeight = kind === 'rabbit' ? 0.06 : 0.07;
  // Fox: dark "socks" on the lower legs, as real foxes have.
  const shinColor = kind === 'fox' ? dark : fur;
  const pawColor = kind === 'fox' ? dark : kind === 'bear' ? '#6e4630' : fur;
  const hips: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const hip = at(new THREE.Group(), side * species.hipSpread, legLength, 0);
    hip.add(at(capsule(legRadius * 1.15, segment - legRadius * 1.6, fur), 0, -segment / 2, 0));
    const knee = at(new THREE.Group(), 0, -segment, 0);
    knee.add(at(capsule(legRadius, segment - legRadius * 1.8, shinColor), 0, -segment / 2 + 0.01, 0));
    const paw = sphere(0.06, pawColor, 12, 8);
    // Rabbits get long feet; the others a rounded paw.
    if (kind === 'rabbit') paw.scale.set(1.15, footHeight / 0.12, 2.1);
    else paw.scale.set(1.15, footHeight / 0.12, 1.45);
    knee.add(at(paw, 0, -segment + footHeight / 2, kind === 'rabbit' ? 0.05 : 0.03));
    hip.add(knee);
    body.add(hip);
    hips.push(hip);
    knees.push(knee);
  }
  const pelvis = sphere(bodyRadius * 1.02, fur, 16, 10);
  pelvis.scale.set(1, 0.7, 0.85);
  body.add(at(pelvis, 0, legLength + 0.04, 0));

  // ── Torso: a pear shape with a lighter belly ──
  const waistY = legLength + 0.06;
  const torso = at(new THREE.Group(), 0, waistY, 0);
  body.add(torso);
  const belly = sphere(bodyRadius, fur, 18, 12);
  belly.scale.set(1, (bodyHeight * 0.62) / bodyRadius / 1.2, 0.88);
  torso.add(at(belly, 0, bodyHeight * 0.34, 0));
  const chest = sphere(bodyRadius * 0.86, fur, 18, 12);
  chest.scale.set(1, 1.05, 0.86);
  torso.add(at(chest, 0, bodyHeight * 0.68, 0));
  const patch = sphere(bodyRadius * 0.72, light, 14, 10);
  patch.scale.set(0.86, 1.25, 0.42);
  torso.add(at(patch, 0, bodyHeight * 0.45, bodyRadius * 0.6));

  // ── Arms ──
  const armSegment = bodyHeight * 0.46;
  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  const hands: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const shoulder = at(new THREE.Group(), side * bodyRadius * 0.92, bodyHeight * 0.78, 0);
    shoulder.rotation.z = side * 0.12;
    shoulder.add(at(capsule(armRadius, armSegment - armRadius * 1.6, fur), 0, -armSegment / 2, 0));
    const elbow = at(new THREE.Group(), 0, -armSegment, 0);
    elbow.add(at(capsule(armRadius * 0.92, armSegment - armRadius * 2, kind === 'fox' ? dark : fur), 0, -armSegment / 2 + 0.01, 0));
    const hand = sphere(armRadius * 1.15, pawColor, 10, 8);
    elbow.add(at(hand, 0, -armSegment + 0.005, 0.005));
    shoulder.add(elbow);
    torso.add(shoulder);
    shoulders.push(shoulder);
    elbows.push(elbow);
    hands.push(hand);
  }

  // ── Head ──
  const neckY = bodyHeight - 0.02;
  const head = at(new THREE.Group(), 0, neckY, 0.01);
  torso.add(head);
  const center = new THREE.Vector3(0, hr * 0.85, 0);
  const place = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T => at(object, center.x + x * hr, center.y + y * hr, center.z + z * hr);
  const skull = sphere(hr, fur, 22, 16);
  skull.scale.set(kind === 'bear' ? 1.05 : 1, kind === 'fox' ? 0.92 : 0.98, 0.96);
  head.add(place(skull, 0, 0, 0));

  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = sphere(hr * 0.11, '#241c18', 10, 8);
    eye.scale.set(0.8, 1.1, 0.5);
    // A catchlight makes a small dark eye read as alive; it blinks with the eye.
    const glint = sphere(hr * 0.035, '#ffffff', 6, 4);
    glint.scale.set(1.25, 0.9, 1);
    eye.add(at(glint, hr * 0.03, hr * 0.04, hr * 0.06));
    head.add(place(eye, side * 0.38, kind === 'bear' ? 0.08 : 0.12, 0.86));
    eyes.push(eye);
  }

  const mouth = sphere(hr * 0.09, '#5a2e2a', 10, 6);
  mouth.scale.set(1.4, 0.4, 0.5);
  const ears: THREE.Group[] = [];

  if (kind === 'fox') {
    const snout = mesh(new THREE.ConeGeometry(hr * 0.42, hr * 0.9, 14), toon(fur));
    snout.rotation.x = Math.PI / 2;
    head.add(place(snout, 0, -0.2, 0.9));
    const jaw = sphere(hr * 0.4, light, 12, 8);
    jaw.scale.set(1, 0.58, 1.2);
    head.add(place(jaw, 0, -0.38, 0.62));
    head.add(place(sphere(hr * 0.1, dark, 8, 6), 0, -0.16, 1.34));
    for (const side of [-1, 1]) {
      // White cheek ruff.
      const ruff = sphere(hr * 0.34, light, 10, 8);
      ruff.scale.set(1, 0.8, 0.8);
      head.add(place(ruff, side * 0.62, -0.35, 0.32));
      const ear = place(new THREE.Group(), side * 0.52, 0.72, -0.05);
      ear.rotation.z = side * -0.32;
      ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.3, hr * 0.78, 10), toon(fur)), 0, hr * 0.39, 0));
      const inner = mesh(new THREE.ConeGeometry(hr * 0.18, hr * 0.5, 8), toon(light));
      ear.add(at(inner, 0, hr * 0.3, hr * 0.1));
      ear.add(at(mesh(new THREE.ConeGeometry(hr * 0.13, hr * 0.26, 8), toon(dark)), 0, hr * 0.68, 0));
      head.add(ear);
      ears.push(ear);
    }
    head.add(place(mouth, 0, -0.5, 0.86));
  } else if (kind === 'rabbit') {
    for (const side of [-1, 1]) {
      const cheek = sphere(hr * 0.25, light, 10, 8);
      head.add(place(cheek, side * 0.17, -0.3, 0.8));
      const ear = place(new THREE.Group(), side * 0.34, 0.78, -0.12);
      ear.rotation.set(-0.12, 0, side * -0.14);
      const outer = capsule(hr * 0.21, hr * 1.35, fur);
      outer.scale.z = 0.55;
      ear.add(at(outer, 0, hr * 0.85, 0));
      const inner = capsule(hr * 0.12, hr * 1.1, dark);
      inner.scale.z = 0.3;
      ear.add(at(inner, 0, hr * 0.85, hr * 0.07));
      head.add(ear);
      ears.push(ear);
    }
    const nose = sphere(hr * 0.085, dark, 8, 6);
    nose.scale.set(1.2, 0.85, 0.8);
    head.add(place(nose, 0, -0.12, 0.98));
    head.add(place(mouth, 0, -0.52, 0.86));
  } else {
    const muzzle = sphere(hr * 0.42, light, 14, 10);
    muzzle.scale.set(1.12, 0.8, 0.8);
    head.add(place(muzzle, 0, -0.3, 0.72));
    const nose = sphere(hr * 0.13, dark, 10, 8);
    nose.scale.set(1.3, 0.9, 0.8);
    head.add(place(nose, 0, -0.14, 1.04));
    for (const side of [-1, 1]) {
      const ear = place(new THREE.Group(), side * 0.66, 0.7, -0.05);
      const outer = sphere(hr * 0.3, fur, 12, 8);
      outer.scale.z = 0.6;
      ear.add(outer);
      const inner = sphere(hr * 0.17, light, 10, 6);
      inner.scale.z = 0.4;
      ear.add(at(inner, 0, -hr * 0.02, hr * 0.12));
      head.add(ear);
      ears.push(ear);
    }
    head.add(place(mouth, 0, -0.55, 0.98));
  }

  // ── Tail, from the back of the hips ──
  const tail = at(new THREE.Group(), 0, legLength + 0.06, -bodyRadius * 0.82);
  if (kind === 'fox') {
    // A big brush hanging down and back, white at the tip; seen from the follow camera it
    // has to read as a shape below the backpack, not end-on as a disc.
    tail.rotation.x = -0.75;
    const brush = sphere(0.095, fur, 14, 10);
    brush.scale.set(0.9, 0.9, 2.1);
    tail.add(at(brush, 0, 0, -0.19));
    const tip = sphere(0.075, light, 12, 8);
    tip.scale.set(0.95, 0.95, 1.35);
    tail.add(at(tip, 0, 0.02, -0.4));
  } else if (kind === 'rabbit') {
    tail.add(sphere(0.07, light, 12, 8));
  } else {
    tail.add(sphere(0.055, fur, 10, 8));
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
    elbows: elbows as Pair<THREE.Group>,
    hips: hips as Pair<THREE.Group>,
    knees: knees as Pair<THREE.Group>,
    rightHand: hands[0],
    tail,
    ears,
    eyeHeight: (waistY + neckY + hr * 0.95) * scale,
    chestHeight: (waistY + bodyHeight * 0.6) * scale,
    stride: legLength * 2.3 * scale,
    fit: { neckY, bodyRadius, bodyHeight },
  };
}
