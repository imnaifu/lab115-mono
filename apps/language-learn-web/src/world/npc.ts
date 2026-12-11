// Someone in a scene the learner talks to, on the Blocky rig (blocky.ts, dressed by
// looks.ts): idle breathing, a head that turns toward whoever they are talking to and bobs
// while they talk, small arm movements while talking, and wave / nod / head-shake reactions
// for the dialogue.

import * as THREE from 'three';
import { onFrame, tween } from './anim';
import { buildBlocky, type BlockyRig } from './blocky';
import { PEOPLE, type PersonId } from './looks';

export interface NpcBody {
  group: THREE.Group;
  /** Above their head, for the speech-bubble label. */
  headTop: THREE.Object3D;
  rig: BlockyRig;
  setTalking(talking: boolean): void;
  wave(): void;
  nod(): void;
  shake(): void;
  /** Where their right hand is, for things handed over. */
  handPosition(target: THREE.Vector3): THREE.Vector3;
}

export interface NpcOptions {
  who: PersonId;
  /** Standing height in metres. */
  height: number;
  /** Arms at rest: forward (resting on a counter), or hanging down. */
  pose: 'counter' | 'standing';
  /** Asked every frame where they should look (the learner, or the camera). */
  lookTarget: () => THREE.Vector3;
  /** Standing this far up (metres) on something unseen: a step behind a counter. */
  raised?: number;
  /** Sitting with the legs straight out in front (on a chair): the scene puts their feet's
   *  origin at the seat's height. */
  seated?: boolean;
}

// Shoulder swing at rest; negative brings the arms forward.
const REST = { counter: -0.55, standing: 0 };

export function buildNpc({ who, height, pose, lookTarget, raised = 0, seated = false }: NpcOptions): NpcBody {
  const { look, outfit } = PEOPLE[who];
  const rig = buildBlocky(look, outfit, height, who);
  const group = rig.root;
  // Everything under the root moves up; the root stays where the scene puts it.
  for (const child of group.children) child.position.y += raised;
  const rest = REST[pose];
  const [rightShoulder, leftShoulder] = rig.shoulders;
  for (const shoulder of rig.shoulders) shoulder.rotation.x = rest;
  // As the learner sits (player.ts): no knees, so the legs go straight out.
  if (seated) for (const hip of rig.hips) hip.rotation.x = -Math.PI / 2;
  const sitDrop = seated ? rig.sitDrop : 0;

  let talking = false;
  let reaction: 'none' | 'nod' | 'shake' = 'none';
  let reactionStart = 0;
  let smoothYaw = 0;
  let smoothPitch = 0;
  let currentTime = 0;
  const toTarget = new THREE.Vector3();
  const headWorld = new THREE.Vector3();
  const headRestY = rig.head.position.y;
  let waving = false;
  // Not everyone breathes in step.
  const phase = Math.random() * 10;

  onFrame((time) => {
    currentTime = time;
    // Kenney's units: the whole character is 2.7 tall.
    rig.body.position.y = Math.sin(time * 1.8 + phase) * 0.012 - sitDrop;
    // No mouth to move: the head bobs a little in time with the words instead.
    rig.head.position.y = headRestY + (talking ? Math.abs(Math.sin(time * 11)) * 0.025 : 0);
    if (!waving) {
      // Small gestures while talking, so they aren't statues.
      leftShoulder.rotation.x = rest + (talking ? Math.sin(time * 2.6) * 0.12 : 0);
      rightShoulder.rotation.x = rest + (talking ? Math.sin(time * 2.1 + 1) * 0.1 : 0);
    }

    // Turn the head toward the target, within a natural range. The smoothed yaw is kept
    // separately so a head-shake can be layered on top without accumulating.
    rig.head.getWorldPosition(headWorld);
    toTarget.subVectors(lookTarget(), headWorld);
    const targetYaw = THREE.MathUtils.clamp(angleDifference(Math.atan2(toTarget.x, toTarget.z), group.rotation.y), -0.9, 0.9);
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
    rig,
    setTalking(value) {
      talking = value;
    },
    wave() {
      if (waving) return;
      waving = true;
      const baseShoulder = leftShoulder.rotation.clone();
      void tween(1.5, (t) => {
        const raise = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1);
        // Out to the side and up past the head, waggling from the shoulder (there's no elbow).
        leftShoulder.rotation.z = baseShoulder.z + raise * (2.6 + Math.sin(t * Math.PI * 7) * 0.25);
        leftShoulder.rotation.x = baseShoulder.x * (1 - raise);
      }).then(() => {
        leftShoulder.rotation.copy(baseShoulder);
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
    handPosition: (target) => rig.rightHand.getWorldPosition(target),
  };
}

/** The signed difference between two angles, in -π..π. */
function angleDifference(to: number, from: number): number {
  let difference = to - from;
  while (difference > Math.PI) difference -= Math.PI * 2;
  while (difference < -Math.PI) difference += Math.PI * 2;
  return difference;
}
