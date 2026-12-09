// Picture icons rendered once from the same 3D models the learner sees: the fruit for the
// shopping list, and the characters for the picker.

import * as THREE from 'three';
import { AVATARS, type AvatarId } from '../data/avatars';
import { buildCritter } from './critter';
import { makeFruit } from './stall';

export function renderFruitIcons(ids: string[], size = 128): Map<string, string> {
  const icons = new Map<string, string>();
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#c7d3b0', 1.6));
  const light = new THREE.DirectionalLight('#fff3dc', 2.4);
  light.position.set(-1, 2, 2);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);

  for (const id of ids) {
    const fruit = makeFruit(id);
    if (id === 'banana') fruit.rotation.z = 0.3;
    scene.add(fruit);
    // Frame the model by its bounding sphere so every icon fills the square the same way.
    const bounds = new THREE.Box3().setFromObject(fruit);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(15)) * 1.05;
    camera.position.set(sphere.center.x, sphere.center.y + distance * 0.35, sphere.center.z + distance * 0.94);
    camera.lookAt(sphere.center);
    renderer.render(scene, camera);
    icons.set(id, canvas.toDataURL('image/png'));
    scene.remove(fruit);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return icons;
}

/** Head-and-shoulders portraits of each character, a little turned, for the picker. */
export interface AvatarPortrait {
  /** Head and shoulders, for small round buttons. */
  face: string;
  /** The whole character, for the start card picker. */
  full: string;
}

export function renderAvatarPortraits(size = 160): Map<AvatarId, AvatarPortrait> {
  const portraits = new Map<AvatarId, AvatarPortrait>();
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#c7d3b0', 1.5));
  const light = new THREE.DirectionalLight('#fff3dc', 2.3);
  light.position.set(-1.5, 2, 2.5);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 20);
  // Fit the camera to a vertical span of the character, looking slightly down at it.
  const shoot = (bottom: number, top: number, margin: number): string => {
    const center = new THREE.Vector3(0, (top + bottom) / 2, 0);
    const half = (top - bottom) / 2;
    const distance = (half / Math.tan(THREE.MathUtils.degToRad(13))) * margin;
    camera.position.set(center.x + distance * 0.12, center.y + distance * 0.08, center.z + distance);
    camera.lookAt(center);
    renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  };

  for (const avatar of AVATARS) {
    const rig = buildCritter(avatar.id);
    rig.root.rotation.y = 0.35;
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(rig.head).max.y;
    portraits.set(avatar.id, {
      // Mid-chest to above the ears.
      face: shoot(rig.chestHeight * 0.92, top, 1.08),
      // Feet to ears: the plush proportions are the point.
      full: shoot(-0.02, top, 1.12),
    });
    scene.remove(rig.root);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}
