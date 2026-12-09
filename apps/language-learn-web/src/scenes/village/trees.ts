// Broadleaf trees with soft, rounded canopies, and a far forest on the hills.
//
// A canopy is a cluster of smooth spheres whose normals are bent away from the canopy's
// centre, so the cluster is lit like one fluffy volume — a bright crown, a shaded underside
// — instead of a pile of separately shaded balls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { onFrame } from '../../world/anim';
import { bendNormalsAway } from './environment';
import { FLAT_RADIUS, pathZ, terrainHeight, terrainNormal, VILLAGE_CENTER } from './terrain';
import { at, mesh, seededRandom, tag, toon } from '../../world/toon';
import type { Quality } from '../../world/renderer';

const LEAVES = ['#6f9845', '#7da34d', '#62893e'];
const TRUNK = '#6f5641';

interface Puff {
  center: THREE.Vector3;
  radius: number;
}

function canopyPuffs(random: () => number, size: number, crown: THREE.Vector3): Puff[] {
  const puffs: Puff[] = [{ center: crown.clone().add(new THREE.Vector3(0, 0.25 * size, 0)), radius: 1.05 * size }];
  const ring = 6;
  for (let i = 0; i < ring; i++) {
    const angle = (i / ring) * Math.PI * 2 + random() * 0.6;
    const spread = (0.72 + random() * 0.2) * size;
    puffs.push({
      center: crown.clone().add(new THREE.Vector3(Math.cos(angle) * spread, (random() - 0.6) * 0.45 * size, Math.sin(angle) * spread)),
      radius: (0.62 + random() * 0.25) * size,
    });
  }
  for (let i = 0; i < 3; i++) {
    const angle = random() * Math.PI * 2;
    puffs.push({
      center: crown.clone().add(new THREE.Vector3(Math.cos(angle) * 0.4 * size, 0.75 * size, Math.sin(angle) * 0.4 * size)),
      radius: (0.5 + random() * 0.2) * size,
    });
  }
  return puffs;
}

function puffGeometry(puff: Puff, sharedCenter: THREE.Vector3, segments: number, color: THREE.Color): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(puff.radius, segments, Math.round(segments * 0.7));
  bendNormalsAway(geometry, puff.center, sharedCenter, 0.8);
  geometry.translate(puff.center.x, puff.center.y, puff.center.z);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = color.r;
    colors[i + 1] = color.g;
    colors[i + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const leafMaterial = toon('#ffffff', { vertexColors: true, brushScale: 0.9, brushStrength: 0.28 });

/** A full-detail tree for the village: separate canopy so it can sway. */
export function fluffyTree(random: () => number, size: number): THREE.Group {
  const group = new THREE.Group();
  const trunkHeight = 2.3 * size;
  group.add(at(mesh(new THREE.CylinderGeometry(0.15 * size, 0.27 * size, trunkHeight, 9), toon(TRUNK)), 0, trunkHeight / 2, 0));
  for (const side of [-1, 1]) {
    const branch = mesh(new THREE.CylinderGeometry(0.05 * size, 0.09 * size, 1.0 * size, 7), toon(TRUNK));
    branch.rotation.z = side * 0.75;
    group.add(at(branch, side * 0.3 * size, trunkHeight * 0.82, 0));
  }
  const crown = new THREE.Vector3(0, trunkHeight + 0.7 * size, 0);
  const puffs = canopyPuffs(random, size, crown);
  const sharedCenter = crown.clone().add(new THREE.Vector3(0, -0.35 * size, 0));
  const tint = new THREE.Color(LEAVES[Math.floor(random() * LEAVES.length)]);
  const geometry = mergeGeometries(
    puffs.map((puff, i) => puffGeometry(puff, sharedCenter, 18, tint.clone().offsetHSL(0, 0, (i % 3) * 0.015 - 0.015))),
  );
  // Pivot the canopy at the top of the trunk so it sways around it.
  geometry.translate(0, -trunkHeight, 0);
  const canopy = at(mesh(geometry, leafMaterial), 0, trunkHeight, 0);
  group.add(canopy);
  const phase = random() * 10;
  onFrame((time) => {
    canopy.rotation.z = Math.sin(time * 0.8 + phase) * 0.018;
    canopy.rotation.x = Math.sin(time * 0.6 + phase) * 0.012;
  });
  return group;
}

/** Many low-detail trees as one instanced mesh, in groves on the hills. */
export function buildForest(quality: Quality): THREE.InstancedMesh {
  const random = seededRandom(555);
  const size = 1;
  const trunkHeight = 2.3;
  const crown = new THREE.Vector3(0, trunkHeight + 0.7, 0);
  const sharedCenter = crown.clone().add(new THREE.Vector3(0, -0.35, 0));
  const parts = canopyPuffs(random, size, crown).map((puff) => puffGeometry(puff, sharedCenter, 9, new THREE.Color('#ffffff')));
  const trunk = new THREE.CylinderGeometry(0.16, 0.28, trunkHeight, 6);
  trunk.translate(0, trunkHeight / 2, 0);
  // The instance colour (a leaf green) multiplies every vertex colour, so the trunks come
  // out a dark olive-brown — at this distance that reads fine as bark in shade.
  const trunkColors = new Float32Array(trunk.attributes.position.count * 3).fill(0.55);
  trunk.setAttribute('color', new THREE.BufferAttribute(trunkColors, 3));
  trunk.deleteAttribute('uv');
  for (const part of parts) part.deleteAttribute('uv');
  const geometry = mergeGeometries([trunk, ...parts]);

  const count = quality === 'high' ? 220 : 90;
  const forest = new THREE.InstancedMesh(geometry, leafMaterial, count);
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  let placed = 0;
  // Groves: pick a grove centre, scatter trees around it.
  for (let attempt = 0; attempt < count * 20 && placed < count; attempt++) {
    const angle = random() * Math.PI * 2;
    const distance = FLAT_RADIUS + 26 + random() * 170;
    const groveX = VILLAGE_CENTER.x + Math.cos(angle) * distance;
    const groveZ = VILLAGE_CENTER.y + Math.sin(angle) * distance;
    const grove = 3 + Math.floor(random() * 6);
    for (let i = 0; i < grove && placed < count; i++) {
      const x = groveX + (random() - 0.5) * 16;
      const z = groveZ + (random() - 0.5) * 16;
      // Not on the path, not on cliff faces, and not right in front of the usual view.
      if (Math.abs(z - pathZ(x)) < 4) continue;
      if (terrainNormal(x, z, normal).y < 0.85) continue;
      if (z > 10 && Math.abs(x) < 30) continue;
      const y = terrainHeight(x, z);
      position.set(x, y - 0.2, z);
      rotation.setFromAxisAngle(up, random() * Math.PI * 2);
      const treeSize = 1.1 + random() * 1.1;
      scale.set(treeSize, treeSize * (0.9 + random() * 0.25), treeSize);
      matrix.compose(position, rotation, scale);
      forest.setMatrixAt(placed, matrix);
      color.set(LEAVES[Math.floor(random() * LEAVES.length)]).offsetHSL(0, -0.03, (random() - 0.5) * 0.05);
      forest.setColorAt(placed, color);
      placed++;
    }
  }
  forest.count = placed;
  forest.castShadow = false;
  forest.receiveShadow = false;
  return tag(forest, 'tree', 4);
}
