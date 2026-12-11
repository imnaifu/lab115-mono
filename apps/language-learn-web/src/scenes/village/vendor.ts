// Rosie, the fruit seller, in a cream blouse and a green apron (world/looks.ts); how she
// moves and reacts is world/npc.ts.

import * as THREE from 'three';
import { buildNpc, type NpcBody } from '../../world/npc';

export type Vendor = NpcBody;

/** `lookTarget` is asked every frame where she should look (the player, or the camera). */
export function buildVendor(lookTarget: () => THREE.Vector3): Vendor {
  return buildNpc({
    who: 'rosie',
    height: 1.65,
    // On a step behind the counter (1.03 m), so her apron and shoulders show above it and
    // the fruit; her feet are out of sight.
    raised: 0.35,
    // Arms forward over the counter.
    pose: 'counter',
    lookTarget,
  });
}
