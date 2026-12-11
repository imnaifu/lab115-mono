// The hospital's staff, in work clothes that say who they are (world/looks.ts; world/npc.ts
// moves them): Linda at the front desk in a cardigan and glasses, Maya and Grace in nurses'
// and midwife's scrubs, Dr. Lee in scrubs and a surgical cap, Dr. Patel and Dr. Brown in
// white coats.

import * as THREE from 'three';
import { buildNpc, type NpcBody } from '../../world/npc';

export type StaffId = 'linda' | 'maya' | 'lee' | 'grace' | 'patel' | 'brown';

// Linda stands behind the desk, so her arms rest forward on it.
const STAFF: Record<StaffId, { height: number; pose: 'counter' | 'standing' }> = {
  linda: { height: 1.62, pose: 'counter' },
  maya: { height: 1.6, pose: 'standing' },
  lee: { height: 1.68, pose: 'standing' },
  grace: { height: 1.58, pose: 'standing' },
  patel: { height: 1.7, pose: 'standing' },
  brown: { height: 1.68, pose: 'standing' },
};

/** Build one of the staff; `lookTarget` is where they look each frame. */
export function buildStaff(id: StaffId, lookTarget: () => THREE.Vector3): NpcBody {
  return buildNpc({ who: id, ...STAFF[id], lookTarget });
}
