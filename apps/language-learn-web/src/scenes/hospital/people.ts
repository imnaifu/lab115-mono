// The hospital's staff, each an animal on the shared rig (world/person.ts; world/npc.ts moves
// them) in work clothes that say who they are (world/clothes.ts): Linda the cat at the front
// desk in a cardigan and glasses, Maya the sheep and Grace the koala in nurses' and midwife's
// scrubs, Dr. Lee the dog in scrubs and a surgical cap, Dr. Patel the lion and Dr. Brown the
// elephant in white coats.

import * as THREE from 'three';
import { badge, bowTie, collar, fobWatch, glasses, idCard, scrubCap, starBadge, stethoscope, tie, vNeck, whiteCoat } from '../../world/clothes';
import { buildNpc, type NpcBody } from '../../world/npc';

export type StaffId = 'linda' | 'maya' | 'lee' | 'grace' | 'patel' | 'brown';

const WHITE_COAT = '#f6f5f1';

/** Build one of the staff; `lookTarget` is where they look each frame. */
export function buildStaff(id: StaffId, lookTarget: () => THREE.Vector3): NpcBody {
  switch (id) {
    case 'linda':
      return buildNpc({
        style: { species: 'cat', height: 1.66, top: '#b7a4d8', longSleeves: true, trousers: '#4b4f63', shoes: '#3a3230' },
        pose: 'counter',
        lookTarget,
        dress: (rig) => {
          collar(rig);
          idCard(rig);
          glasses(rig, '#7a4b6c');
        },
      });
    case 'maya':
      return buildNpc({
        style: { species: 'sheep', height: 1.66, top: '#5aa6a0', trousers: '#5aa6a0', shoes: '#eef1f2' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          vNeck(rig, '#3f7f7a');
          badge(rig, '#e0483e');
        },
      });
    case 'lee':
      return buildNpc({
        style: { species: 'dog', height: 1.72, top: '#7d9fd1', trousers: '#7d9fd1', shoes: '#e5e7ea' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          vNeck(rig, '#5b7db0');
          badge(rig, '#2f5d8a');
          scrubCap(rig, '#f2c94c');
        },
      });
    case 'grace':
      return buildNpc({
        style: { species: 'koala', height: 1.62, top: '#2f4a78', trousers: '#2f4a78', shoes: '#1f2a3a' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          vNeck(rig, '#22385c');
          badge(rig, '#f2c94c');
          fobWatch(rig);
        },
      });
    case 'patel':
      return buildNpc({
        style: { species: 'lion', height: 1.74, top: WHITE_COAT, longSleeves: true, trousers: '#3e4a5c', shoes: '#2a2420' },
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
        style: { species: 'elephant', height: 1.72, top: WHITE_COAT, longSleeves: true, trousers: '#5b4a3f', shoes: '#3a2e26' },
        pose: 'standing',
        lookTarget,
        dress: (rig) => {
          whiteCoat(rig, '#f2e3b0');
          bowTie(rig, '#e86f5a');
          stethoscope(rig);
          glasses(rig);
          starBadge(rig);
        },
      });
  }
}
