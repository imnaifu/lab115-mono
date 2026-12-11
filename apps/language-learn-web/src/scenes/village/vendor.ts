// Rosie, the fruit seller: a pig in a cream blouse and a green apron, on the shared animal
// rig; how she moves and reacts is world/npc.ts.

import * as THREE from 'three';
import { buildNpc, type NpcBody } from '../../world/npc';
import { apron } from '../../world/clothes';

export type Vendor = NpcBody;

/** `lookTarget` is asked every frame where she should look (the player, or the camera). */
export function buildVendor(lookTarget: () => THREE.Vector3): Vendor {
  return buildNpc({
    // Tall enough for her shoulders and apron to show above the stall's counter and fruit.
    style: { species: 'pig', height: 1.92, top: '#f1ebdf', trousers: '#55799e', shoes: '#5a3d2c' },
    // Forearms forward over the counter.
    pose: 'counter',
    lookTarget,
    dress: (rig) => apron(rig, '#7fa36f'),
  });
}
