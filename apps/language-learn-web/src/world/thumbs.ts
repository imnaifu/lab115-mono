// Picture icons of the fruit for the shopping list, rendered once from the same 3D models
// so the list matches what the learner sees on the stall.

import * as THREE from 'three';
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
