// A tiny animation loop: per-frame updaters for ambient motion (wind, the cat breathing…)
// and short tweens for reactions (a tapped object bouncing, fruit flying into the bag).

import * as THREE from 'three';

type Updater = (time: number, delta: number) => void;

interface Tween {
  start: number;
  duration: number;
  step: (progress: number) => void;
  resolve: () => void;
}

const updaters = new Set<Updater>();
const tweens = new Set<Tween>();
let now = 0;

export function onFrame(updater: Updater): () => void {
  updaters.add(updater);
  return () => updaters.delete(updater);
}

export function tick(time: number, delta: number): void {
  now = time;
  updaters.forEach((updater) => updater(time, delta));
  tweens.forEach((tween) => {
    const progress = Math.min(1, (time - tween.start) / tween.duration);
    tween.step(progress);
    if (progress >= 1) {
      tweens.delete(tween);
      tween.resolve();
    }
  });
}

export function tween(duration: number, step: (progress: number) => void): Promise<void> {
  return new Promise((resolve) => {
    tweens.add({ start: now, duration, step, resolve });
  });
}

export const ease = {
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
};

const bouncing = new WeakSet<THREE.Object3D>();

/** Squash-and-stretch hop, used whenever something is tapped or named. */
export function bounce(object: THREE.Object3D): void {
  if (bouncing.has(object)) return;
  bouncing.add(object);
  const baseY = object.position.y;
  const baseScale = object.scale.clone();
  void tween(0.55, (t) => {
    const hop = Math.sin(t * Math.PI) * 0.18 * (1 - t * 0.3);
    const squash = 1 + Math.sin(t * Math.PI * 2) * 0.08 * (1 - t);
    object.position.y = baseY + hop * Math.max(0.4, Math.min(1.2, baseScale.y));
    object.scale.set(baseScale.x / squash, baseScale.y * squash, baseScale.z / squash);
  }).then(() => {
    object.position.y = baseY;
    object.scale.copy(baseScale);
    bouncing.delete(object);
  });
}

/** Move an object along a parabola from its current position to `to` (world units). */
export function arc(object: THREE.Object3D, to: THREE.Vector3, height: number, duration: number): Promise<void> {
  const from = object.position.clone();
  return tween(duration, (t) => {
    const eased = ease.inOutCubic(t);
    object.position.lerpVectors(from, to, eased);
    object.position.y += Math.sin(eased * Math.PI) * height;
  });
}
