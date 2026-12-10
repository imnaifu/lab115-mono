// HTML labels pinned to points in the 3D scene (word pop-ups, Rosie's "talk" bubble).
// Positions are re-projected every frame; labels behind the camera are hidden.

import * as THREE from 'three';

interface Pinned {
  element: HTMLElement;
  target: THREE.Object3D;
  offsetY: number;
}

export class LabelLayer {
  private readonly pinned = new Set<Pinned>();
  private readonly world = new THREE.Vector3();

  constructor(private readonly root: HTMLElement) {}

  pin(element: HTMLElement, target: THREE.Object3D, offsetY: number): () => void {
    const entry = { element, target, offsetY };
    this.pinned.add(entry);
    this.root.append(element);
    return () => {
      this.pinned.delete(entry);
      element.remove();
    };
  }

  update(camera: THREE.Camera, width: number, height: number): void {
    for (const { element, target, offsetY } of this.pinned) {
      target.getWorldPosition(this.world);
      this.world.y += offsetY;
      this.world.project(camera);
      const visible = this.world.z < 1 && Math.abs(this.world.x) < 1.2 && Math.abs(this.world.y) < 1.2;
      element.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) continue;
      const x = (this.world.x * 0.5 + 0.5) * width;
      // A word with its meaning is a few lines tall: keep the whole box on screen when the
      // thing is near the top of the view, instead of cutting the word off.
      const y = Math.max((-this.world.y * 0.5 + 0.5) * height, element.offsetHeight + 4);
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
