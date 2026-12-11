// Pictures of the characters for the picker, rendered once from the same 3D models the
// learner walks around as.

import * as THREE from 'three';
import { AVATARS, type AvatarId } from '../data/avatars';
import { buildBlocky } from './blocky';
import { AVATAR_CHARACTERS } from './looks';
import { LEARNER_HEIGHT } from './player';

/** Head-and-shoulders portraits of each character, a little turned, for the pickers. */
export interface AvatarPortrait {
  /** Head and shoulders: the faces are what tell the people apart. */
  face: string;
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
    const { look, outfit } = AVATAR_CHARACTERS[avatar.id];
    // The same key as the learner's character, so the texture is painted once.
    const rig = buildBlocky(look, outfit, LEARNER_HEIGHT, `${avatar.id}|traveller`);
    rig.root.rotation.y = 0.35;
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    // Framed on the head itself: a rabbit's whole ears would shrink the face, so long ears
    // show only their lower half (enough to tell a rabbit).
    const headTop = new THREE.Box3().setFromObject(rig.head.children[0]).max.y;
    const earTop = new THREE.Box3().setFromObject(rig.head).max.y;
    const top = Math.min(earTop, headTop + 0.15);
    portraits.set(avatar.id, {
      // Mid-chest to the top of the head.
      face: shoot(rig.chestHeight * 0.92, top, 1.08),
    });
    scene.remove(rig.root);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}
