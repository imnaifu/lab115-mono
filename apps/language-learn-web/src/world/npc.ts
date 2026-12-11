// Someone in a scene the learner talks to, on the shared animal rig (person.ts): idle breathing,
// blinking, a head that turns toward whoever they are talking to and bobs while they talk,
// and wave / nod / head-shake reactions for the dialogue. What they wear is the scene's.

import * as THREE from 'three';
import { onFrame, tween } from './anim';
import { blinker, buildPerson, type PersonRig, type PersonStyle } from './person';

export interface NpcBody {
  group: THREE.Group;
  /** Above their head, for the speech-bubble label. */
  headTop: THREE.Object3D;
  rig: PersonRig;
  setTalking(talking: boolean): void;
  wave(): void;
  nod(): void;
  shake(): void;
  /** Where their right hand is, for things handed over. */
  handPosition(target: THREE.Vector3): THREE.Vector3;
}

export interface NpcOptions {
  style: PersonStyle;
  /** Arms at rest: forearms forward (over a counter, or holding a chart), or hanging down. */
  pose: 'counter' | 'standing';
  /** Asked every frame where they should look (the learner, or the camera). */
  lookTarget: () => THREE.Vector3;
  /** Their clothes and things, added to the rig. */
  dress?: (rig: PersonRig) => void;
}

const REST = {
  counter: { shoulder: -0.25, elbow: -0.85 },
  standing: { shoulder: 0.04, elbow: -0.22 },
};

export function buildNpc({ style, pose, lookTarget, dress }: NpcOptions): NpcBody {
  const rig = buildPerson(style);
  const group = rig.root;
  dress?.(rig);
  // Characters stay readable in the shade: they cast shadows but don't receive them, clothes
  // included.
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) object.receiveShadow = false;
  });

  const rest = REST[pose];
  const leftShoulder = rig.shoulders[1];
  const [rightElbow, leftElbow] = rig.elbows;
  for (const shoulder of rig.shoulders) shoulder.rotation.x = rest.shoulder;
  for (const elbow of rig.elbows) elbow.rotation.x = rest.elbow;

  let talking = false;
  let reaction: 'none' | 'nod' | 'shake' = 'none';
  let reactionStart = 0;
  let smoothYaw = 0;
  let smoothPitch = 0;
  let currentTime = 0;
  const toTarget = new THREE.Vector3();
  const headWorld = new THREE.Vector3();
  const blink = blinker(rig.eyes);
  const headRestY = rig.head.position.y;
  let waving = false;
  // Not everyone breathes in step.
  const phase = Math.random() * 10;

  onFrame((time) => {
    currentTime = time;
    rig.body.position.y = Math.sin(time * 1.8 + phase) * 0.006;
    blink(time);
    // No mouth to move: the head bobs a little in time with the words instead.
    rig.head.position.y = headRestY + (talking ? Math.abs(Math.sin(time * 11)) * 0.012 : 0);
    if (!waving) {
      // Small idle gestures while talking, so they aren't statues.
      leftElbow.rotation.x = rest.elbow + (talking ? Math.sin(time * 2.6) * 0.12 : 0);
      rightElbow.rotation.x = rest.elbow + (talking ? Math.sin(time * 2.1 + 1) * 0.1 : 0);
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
