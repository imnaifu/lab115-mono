// Work clothes and accessories for the grown-up animals (person.ts): an apron, scrubs details,
// a white coat, glasses and the like, fitted to the round body and big head. Kept to a few
// simple shapes each, like the animals themselves; they are what says who is who.

import * as THREE from 'three';
import { BODY, COLLAR_Y, HEAD_SIZE, WAIST_Y, headPoint, pinToBody, type PersonRig } from './person';
import { at, box, cylinder, mesh, sphere, toon } from './toon';

/**
 * A piece of cloth over the front of the round body: the part of a slightly bigger egg between
 * `phiHalf` either side of the front and from `thetaFrom` to `thetaTo` down from the top
 * (radians; the collar line is about 0.77, the bottom π).
 */
function shell(colour: string, phiHalf: number, thetaFrom: number, thetaTo: number, grow = 1.03): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, 28, 16, Math.PI / 2 - phiHalf, phiHalf * 2, thetaFrom, thetaTo - thetaFrom);
  const piece = mesh(geometry, toon(colour, { side: THREE.DoubleSide }));
  piece.scale.set(BODY.halfWidth * grow, BODY.halfHeight * grow, BODY.halfDepth * grow);
  piece.position.y = BODY.y;
  return piece;
}

/** A bib apron from the chest down, with a pocket. */
export function apron(rig: PersonRig, colour: string): void {
  rig.torso.add(shell(colour, 0.85, 0.85, Math.PI - 0.3));
  rig.torso.add(pinToBody(box(0.15, 0.08, 0.014, colour), 0, 0.17, 0.03));
}

/** A V neckline in a darker shade of the scrubs. */
export function vNeck(rig: PersonRig, colour: string): void {
  rig.torso.add(pinToBody(box(0.1, 0.1, 0.012, colour), 0, COLLAR_Y - 0.02, 0.004).rotateZ(Math.PI / 4));
}

/** A white name badge with a coloured stripe, on the left of the chest. */
export function badge(rig: PersonRig, stripe: string): void {
  rig.torso.add(pinToBody(box(0.08, 0.1, 0.012, '#fbfbfb'), 0.13, 0.42, 0.006));
  rig.torso.add(pinToBody(box(0.08, 0.024, 0.014, stripe), 0.13, 0.455, 0.008));
}

/** A white blouse collar peeking out at the neck. */
export function collar(rig: PersonRig, colour = '#fbfbfb'): void {
  rig.torso.add(shell(colour, 0.75, 0.62, 0.86, 1.035));
}

/** An ID card hanging at the chest. */
export function idCard(rig: PersonRig): void {
  rig.torso.add(pinToBody(box(0.075, 0.1, 0.012, '#fbfbfb'), 0, 0.36, 0.008));
  rig.torso.add(pinToBody(box(0.075, 0.022, 0.014, '#4f9a94'), 0, 0.395, 0.01));
}

/** Round glasses on the face, in front of the eyes. */
export function glasses(rig: PersonRig, colour = '#3b3f46'): void {
  const material = toon(colour);
  for (const side of [-1, 1]) {
    rig.head.add(at(mesh(new THREE.TorusGeometry(HEAD_SIZE * 0.19, 0.008, 6, 18), material, { castShadow: false }), ...headPoint(side * 0.34, -0.02, 0.97).toArray()));
  }
  rig.head.add(at(box(HEAD_SIZE * 0.3, 0.008, 0.008, colour), ...headPoint(0, 0.02, 1.0).toArray()));
}

/**
 * A white coat: the body's top is the coat (style.top white, long white sleeves); this adds the
 * shirt showing down the open front and the coat's skirt hanging below the waist.
 */
export function whiteCoat(rig: PersonRig, shirt: string): void {
  rig.torso.add(shell(shirt, 0.28, 0.7, 1.75, 1.01));
  const coat = toon('#f6f5f1', { side: THREE.DoubleSide });
  // Open at the front (a gap of ±0.35 rad around +z), flaring a little over the legs.
  const skirt = mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.34, 20, 1, true, 0.35, Math.PI * 2 - 0.7), coat);
  skirt.scale.z = 0.9;
  rig.body.add(at(skirt, 0, WAIST_Y - 0.12, 0));
}

/** A tie down the shirt. */
export function tie(rig: PersonRig, colour: string): void {
  rig.torso.add(pinToBody(box(0.05, 0.05, 0.014, colour), 0, COLLAR_Y - 0.03, 0.02));
  rig.torso.add(pinToBody(box(0.045, 0.2, 0.012, colour), 0, 0.37, 0.018));
}

/** A bow tie at the collar. */
export function bowTie(rig: PersonRig, colour: string): void {
  const bow = new THREE.Group();
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.ConeGeometry(0.035, 0.06, 4), toon(colour));
    wing.rotation.z = side * Math.PI / 2;
    bow.add(at(wing, side * 0.03, 0, 0));
  }
  bow.add(sphere(0.016, colour, 8, 6));
  rig.torso.add(pinToBody(bow, 0, COLLAR_Y - 0.02, 0.025));
}

/** Round the neck and down the front, with the round chest piece. */
export function stethoscope(rig: PersonRig): void {
  const loop = mesh(new THREE.TorusGeometry(0.19, 0.011, 6, 24, Math.PI), toon('#2f3542'));
  // Lie it round the neck (the arc in front), dipping a little toward the chest.
  loop.rotation.x = Math.PI / 2 + 0.45;
  loop.scale.y = 0.9;
  rig.torso.add(at(loop, 0, COLLAR_Y + 0.01, 0));
  const piece = new THREE.Group();
  piece.add(cylinder(0.026, 0.026, 0.014, '#c3cad1', 14).rotateX(Math.PI / 2));
  rig.torso.add(pinToBody(piece, 0.1, 0.34, 0.012));
}

/** A puffy surgical cap over the top of the head. */
export function scrubCap(rig: PersonRig, colour: string): void {
  const cap = sphere(HEAD_SIZE * 1.02, colour, 20, 12);
  cap.scale.set(1.05, 0.55, 1.05);
  rig.head.add(at(cap, ...headPoint(0, 0.5, -0.06).toArray()));
}

/** A fob watch pinned on the chest, as midwives wear. */
export function fobWatch(rig: PersonRig): void {
  const face = new THREE.Group();
  face.add(cylinder(0.03, 0.03, 0.014, '#d9dde1', 14).rotateX(Math.PI / 2));
  rig.torso.add(pinToBody(face, -0.13, 0.42, 0.01));
}

/** A little yellow star badge, for the children. */
export function starBadge(rig: PersonRig): void {
  rig.torso.add(pinToBody(sphere(0.03, '#f2c94c', 8, 6), -0.13, 0.4, 0.012));
}
