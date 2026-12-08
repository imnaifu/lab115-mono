// Rosie, the fruit seller, on the shared person rig: idle breathing, blinking, a head that
// turns toward whoever she is talking to, a flapping mouth while she talks, and wave / nod
// / head-shake reactions for the dialogue.

import * as THREE from 'three';
import { onFrame, tween } from './anim';
import { blinker, buildPerson } from './person';
import { at, box, mesh, sphere, toon } from './toon';

export interface Vendor {
  group: THREE.Group;
  /** Above her head, for the speech-bubble label. */
  headTop: THREE.Object3D;
  setTalking(talking: boolean): void;
  wave(): void;
  nod(): void;
  shake(): void;
}

/** `lookTarget` is asked every frame where she should look (the player, or the camera). */
export function buildVendor(lookTarget: () => THREE.Vector3): Vendor {
  const rig = buildPerson({
    height: 1.62,
    skin: '#f1c7a5',
    hair: '#6f4630',
    hairStyle: 'bun',
    shirt: '#f1ebdf',
    trousers: '#5b4a3f',
    boots: '#5a3d2c',
    blush: true,
  });
  const group = rig.root;
  group.userData.vendor = true;

  // Skirt over the hips, apron over skirt and blouse.
  const skirt = mesh(new THREE.CylinderGeometry(0.17, 0.3, 0.52, 18), toon('#55799e'));
  rig.body.add(at(skirt, 0, 0.68, 0));
  const apronMaterial = toon('#7fa36f', { side: THREE.DoubleSide });
  const apron = mesh(new THREE.CylinderGeometry(0.18, 0.31, 0.62, 18, 1, true, -0.95, 1.9), apronMaterial);
  rig.body.add(at(apron, 0, 0.72, 0.012));
  const bib = box(0.2, 0.22, 0.02, '#7fa36f');
  rig.torso.add(at(bib, 0, 0.16, 0.12));
  rig.torso.add(at(box(0.11, 0.07, 0.022, '#6d9160'), 0, -0.02, 0.17));
  for (const side of [-1, 1]) {
    const strap = box(0.03, 0.24, 0.02, '#7fa36f');
    strap.rotation.z = side * 0.2;
    rig.torso.add(at(strap, side * 0.09, 0.33, 0.1));
  }
  // A small yellow flower clip in her hair.
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    rig.head.add(at(sphere(0.014, '#f2c64e', 6, 4), 0.085 + Math.cos(angle) * 0.016, 0.2 + Math.sin(angle) * 0.016, 0.03));
  }
  rig.head.add(at(sphere(0.01, '#d9772f', 6, 4), 0.085, 0.2, 0.038));
  skirt.receiveShadow = false;
  apron.receiveShadow = false;

  // Resting pose: forearms forward over the counter.
  const leftShoulder = rig.shoulders[1];
  const [rightElbow, leftElbow] = rig.elbows;
  for (const shoulder of rig.shoulders) shoulder.rotation.x = -0.25;
  for (const elbow of rig.elbows) elbow.rotation.x = -0.85;

  let talking = false;
  let reaction: 'none' | 'nod' | 'shake' = 'none';
  let reactionStart = 0;
  let smoothYaw = 0;
  let smoothPitch = 0;
  let currentTime = 0;
  const toTarget = new THREE.Vector3();
  const headWorld = new THREE.Vector3();
  const blink = blinker(rig.eyes);
  let waving = false;

  onFrame((time) => {
    currentTime = time;
    rig.body.position.y = Math.sin(time * 1.8) * 0.006;
    blink(time);
    rig.mouth.scale.y = talking ? 0.4 + Math.abs(Math.sin(time * 13)) * 1.0 : 0.4;
    if (!waving) {
      // Small idle gestures while talking, so she isn't a statue.
      leftElbow.rotation.x = -0.85 + (talking ? Math.sin(time * 2.6) * 0.12 : 0);
      rightElbow.rotation.x = -0.85 + (talking ? Math.sin(time * 2.1 + 1) * 0.1 : 0);
    }

    // Turn the head toward the target, within a natural range. The smoothed yaw is kept
    // separately so a head-shake can be layered on top without accumulating.
    rig.head.getWorldPosition(headWorld);
    toTarget.subVectors(lookTarget(), headWorld);
    const targetYaw = THREE.MathUtils.clamp(Math.atan2(toTarget.x, toTarget.z) - group.rotation.y, -0.9, 0.9);
    smoothYaw += (targetYaw - smoothYaw) * 0.08;
    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(toTarget.y, Math.hypot(toTarget.x, toTarget.z)), -0.35, 0.35);
    smoothPitch += (targetPitch - smoothPitch) * 0.1;
    let pitch = smoothPitch;
    let shakeOffset = 0;
    const reactionTime = time - reactionStart;
    if (reaction === 'nod' && reactionTime < 0.8) pitch += Math.sin(reactionTime * Math.PI * 2.5) * 0.2;
    else if (reaction === 'shake' && reactionTime < 0.9) shakeOffset = Math.sin(reactionTime * Math.PI * 4) * 0.35 * (1 - reactionTime / 0.9);
    else reaction = 'none';
    rig.head.rotation.y = smoothYaw + shakeOffset;
    rig.head.rotation.x = pitch;
    rig.head.rotation.z = talking ? Math.sin(time * 2.2) * 0.04 : 0;
    // The upper body follows the head a little.
    rig.torso.rotation.y = smoothYaw * 0.25;
  });

  return {
    group,
    headTop: rig.headTop,
    setTalking(value) {
      talking = value;
    },
    wave() {
      if (waving) return;
      waving = true;
      const baseShoulder = leftShoulder.rotation.clone();
      const baseElbow = leftElbow.rotation.clone();
      void tween(1.5, (t) => {
        const raise = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1);
        leftShoulder.rotation.z = baseShoulder.z + raise * 2.3;
        leftShoulder.rotation.x = baseShoulder.x * (1 - raise);
        leftElbow.rotation.x = baseElbow.x * (1 - raise);
        leftElbow.rotation.z = Math.sin(t * Math.PI * 7) * 0.45 * raise;
      }).then(() => {
        leftShoulder.rotation.copy(baseShoulder);
        leftElbow.rotation.copy(baseElbow);
        waving = false;
      });
    },
    nod() {
      reaction = 'nod';
      reactionStart = currentTime;
    },
    shake() {
      reaction = 'shake';
      reactionStart = currentTime;
    },
  };
}
