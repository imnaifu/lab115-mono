// Rosie, the fruit seller: her clothes on the shared person rig; how she moves and reacts
// is world/npc.ts.

import * as THREE from 'three';
import { buildNpc, type NpcBody } from '../../world/npc';
import { at, box, mesh, sphere, toon } from '../../world/toon';

export type Vendor = NpcBody;

/** `lookTarget` is asked every frame where she should look (the player, or the camera). */
export function buildVendor(lookTarget: () => THREE.Vector3): Vendor {
  return buildNpc({
    style: {
      height: 1.62,
      skin: '#f1c7a5',
      hair: '#6f4630',
      hairStyle: 'bun',
      shirt: '#f1ebdf',
      trousers: '#5b4a3f',
      boots: '#5a3d2c',
      blush: true,
    },
    // Forearms forward over the counter.
    pose: 'counter',
    lookTarget,
    dress: (rig) => {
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
    },
  });
}
