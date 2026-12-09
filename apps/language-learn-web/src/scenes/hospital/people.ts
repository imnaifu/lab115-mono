// The hospital's staff on the shared person rig (world/npc.ts moves them): what each wears.
// Scrubs are the shirt and trousers colours; a white coat is a white shirt (the sleeves)
// with a coloured shirt front and the coat's skirt over the hips. Measurements are in the
// rig's own 1.65 m units (world/person.ts): the chest front is at z ≈ 0.12, the neck at
// y ≈ 0.44 above the waist, the eyes at y ≈ 0.13 in the head.

import * as THREE from 'three';
import { buildNpc, type NpcBody } from '../../world/npc';
import type { PersonRig } from '../../world/person';
import { at, box, cylinder, mesh, sphere, toon } from '../../world/toon';

export type StaffId = 'linda' | 'maya' | 'lee' | 'grace' | 'patel' | 'brown';

function vNeck(rig: PersonRig, colour: string): void {
  const neck = box(0.075, 0.075, 0.012, colour);
  neck.rotation.z = Math.PI / 4;
  rig.torso.add(at(neck, 0, 0.375, 0.108));
}

function badge(rig: PersonRig, stripe: string): void {
  rig.torso.add(at(box(0.05, 0.065, 0.01, '#fbfbfb'), 0.075, 0.25, 0.118));
  rig.torso.add(at(box(0.05, 0.015, 0.012, stripe), 0.075, 0.275, 0.119));
}

function pocketWithPen(rig: PersonRig, colour: string): void {
  rig.torso.add(at(box(0.07, 0.06, 0.01, colour), -0.075, 0.22, 0.118));
  rig.torso.add(at(cylinder(0.006, 0.006, 0.05, '#2b5fa8', 6), -0.09, 0.255, 0.122));
}

function glasses(rig: PersonRig, colour = '#3b3f46'): void {
  const material = toon(colour);
  for (const side of [-1, 1]) {
    const rim = mesh(new THREE.TorusGeometry(0.024, 0.0035, 5, 14), material, { castShadow: false });
    rig.head.add(at(rim, side * 0.042, 0.128, 0.112));
  }
  rig.head.add(at(box(0.03, 0.004, 0.004, colour), 0, 0.132, 0.114));
}

/** A white coat: the sleeves are the shirt colour; this adds the skirt and lapels. */
function whiteCoat(rig: PersonRig, shirtFront: string): void {
  const coat = toon('#f6f5f1', { side: THREE.DoubleSide });
  // Open at the front (a gap of ±0.35 rad around +z).
  const skirt = mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.52, 18, 1, true, 0.35, Math.PI * 2 - 0.7), coat);
  skirt.receiveShadow = false;
  rig.body.add(at(skirt, 0, 0.66, 0));
  rig.torso.add(at(box(0.1, 0.24, 0.01, shirtFront), 0, 0.25, 0.115));
  for (const side of [-1, 1]) {
    const lapel = box(0.05, 0.26, 0.012, '#f6f5f1');
    lapel.rotation.z = side * 0.25;
    rig.torso.add(at(lapel, side * 0.06, 0.24, 0.12));
  }
}

function tie(rig: PersonRig, colour: string): void {
  rig.torso.add(at(box(0.03, 0.15, 0.01, colour), 0, 0.27, 0.122));
  rig.torso.add(at(box(0.036, 0.03, 0.012, colour), 0, 0.355, 0.122));
}

function bowTie(rig: PersonRig, colour: string): void {
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.ConeGeometry(0.025, 0.04, 4), toon(colour));
    wing.rotation.z = side * Math.PI / 2;
    rig.torso.add(at(wing, side * 0.02, 0.37, 0.118));
  }
  rig.torso.add(at(sphere(0.01, colour, 6, 4), 0, 0.37, 0.122));
}

/** Round the neck and down the front, with the round chest piece. */
function stethoscope(rig: PersonRig): void {
  for (const side of [-1, 1]) {
    const tube = cylinder(0.006, 0.006, 0.18, '#2f3542', 6);
    tube.rotation.z = side * 0.12;
    rig.torso.add(at(tube, side * 0.07, 0.33, 0.115));
  }
  rig.torso.add(at(cylinder(0.022, 0.022, 0.012, '#c3cad1', 12).rotateX(Math.PI / 2), 0.055, 0.235, 0.125));
}

/** A puffy scrub cap with a little pattern. */
function scrubCap(rig: PersonRig, colour: string, dots: string): void {
  const cap = sphere(0.13, colour, 18, 12);
  cap.scale.set(1, 0.6, 1.06);
  rig.head.add(at(cap, 0, 0.19, -0.012));
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    rig.head.add(at(sphere(0.013, dots, 6, 4), Math.sin(angle) * 0.1, 0.22, Math.cos(angle) * 0.1 - 0.01));
  }
}

function watch(rig: PersonRig): void {
  const forearm = rig.elbows[1];
  const strap = mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 14), toon('#2f3542'));
  strap.rotation.x = Math.PI / 2;
  forearm.add(at(strap, 0, -0.22, 0));
}

/** Build one of the staff; `lookTarget` is where they look each frame. */
export function buildStaff(id: StaffId, lookTarget: () => THREE.Vector3): NpcBody {
  switch (id) {
    case 'linda':
      return buildNpc({
        style: { height: 1.63, skin: '#ebbd96', hair: '#4a3022', hairStyle: 'bun', shirt: '#b7a4d8', trousers: '#4b4f63', boots: '#3a3230', blush: true },
        pose: 'counter',
        lookTarget,
        dress: (rig) => {
          // A white blouse collar under the cardigan, a lanyard and glasses.
          rig.torso.add(at(box(0.12, 0.05, 0.012, '#fbfbfb'), 0, 0.39, 0.105));
          for (const side of [-1, 1]) {
            const cord = box(0.012, 0.2, 0.008, '#4f9a94');
            cord.rotation.z = side * 0.25;
            rig.torso.add(at(cord, side * 0.035, 0.3, 0.12));
          }
          rig.torso.add(at(box(0.055, 0.075, 0.01, '#fbfbfb'), 0, 0.18, 0.125));
          glasses(rig, '#7a4b6c');
        },
      });
    case 'maya':
      return buildNpc({
        style: { height: 1.66, skin: '#c98f6b', hair: '#2a1d18', hairStyle: 'bun', shirt: '#5aa6a0', trousers: '#5aa6a0', boots: '#eef1f2', blush: true },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          vNeck(rig, '#3f7f7a');
          badge(rig, '#e0483e');
          pocketWithPen(rig, '#4f9690');
          watch(rig);
        },
      });
    case 'lee':
      return buildNpc({
        style: { height: 1.74, skin: '#f0c8a6', hair: '#1f1a17', hairStyle: 'short', shirt: '#7d9fd1', trousers: '#7d9fd1', boots: '#e5e7ea' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          vNeck(rig, '#5b7db0');
          badge(rig, '#2f5d8a');
          scrubCap(rig, '#f2c94c', '#e86f5a');
        },
      });
    case 'grace':
      return buildNpc({
        style: { height: 1.62, skin: '#8d5a3c', hair: '#1b1310', hairStyle: 'bun', shirt: '#2f4a78', trousers: '#2f4a78', boots: '#1f2a3a', blush: true },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          vNeck(rig, '#22385c');
          badge(rig, '#f2c94c');
          // A fob watch pinned on the chest, as midwives wear.
          rig.torso.add(at(cylinder(0.02, 0.02, 0.01, '#d9dde1', 12).rotateX(Math.PI / 2), -0.075, 0.25, 0.122));
        },
      });
    case 'patel':
      return buildNpc({
        style: { height: 1.76, skin: '#b07a55', hair: '#1a1412', hairStyle: 'short', shirt: '#f6f5f1', trousers: '#3e4a5c', boots: '#2a2420' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          whiteCoat(rig, '#8fb3e0');
          tie(rig, '#b5473f');
          stethoscope(rig);
          badge(rig, '#2f5d8a');
        },
      });
    case 'brown':
      return buildNpc({
        style: { height: 1.7, skin: '#f3cfb3', hair: '#a8a49e', hairStyle: 'short', shirt: '#f6f5f1', trousers: '#5b4a3f', boots: '#3a2e26' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          whiteCoat(rig, '#f2e3b0');
          bowTie(rig, '#e86f5a');
          stethoscope(rig);
          glasses(rig);
          // A cheerful badge for the children: a little yellow star.
          rig.torso.add(at(sphere(0.022, '#f2c94c', 6, 4), -0.08, 0.27, 0.122));
        },
      });
  }
}
