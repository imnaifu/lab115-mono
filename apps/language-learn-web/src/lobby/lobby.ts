// The station behind the home page: renders it full-screen with the learner's character on the
// platform, idling, glancing around and waving now and then. The page's panels float on top. On
// wide screens the character stands a third of the way across (the scene list covers the right);
// on narrow ones near the top (the panels scroll up from below).

import * as THREE from 'three';
import type { AvatarId } from '../data/avatars';
import { h } from '../ui/dom';
import { LabelLayer } from '../ui/labels';
import { tick } from '../world/anim';
import { Player } from '../world/player';
import { detectQuality, ToonRenderer } from '../world/renderer';
import { buildStation, PLATFORM_TOP } from './station';

export interface Lobby {
  setAvatar(avatar: AvatarId): void;
  /** The English name over the character's head; null for none. */
  setName(name: string | null): void;
  wave(): void;
}

/** Wide screens: where the character stands, as a share of the screen. */
const WIDE_SPOT = { x: 0.3, y: 0.6 };
const NARROW_SPOT = { x: 0.5, y: 0.34 };
const NARROW_WIDTH = 760;

export function startLobby(host: HTMLElement, avatar: AvatarId): Lobby {
  const quality = detectQuality();
  const canvas = h('canvas', { class: 'station3d__canvas', 'aria-hidden': 'true' });
  const renderer = new ToonRenderer(canvas, quality);
  renderer.setBloomStrength(0.08);
  host.append(canvas);
  const labelRoot = h('div', { class: 'labels' });
  host.append(labelRoot);
  const labels = new LabelLayer(labelRoot);

  const station = buildStation(quality);
  const player = new Player(avatar);
  const flat = { heightAt: () => PLATFORM_TOP, isWalkable: () => true, confine: () => undefined };
  player.setWorld(flat, [], []);
  // Facing the camera, turned a little towards the middle of the screen.
  player.place(0, 0.4, 0.25);
  station.scene.add(player.group);

  const anchor = new THREE.Object3D();
  player.group.add(anchor);
  const tagBox = h('div', { class: 'label__box' });
  const tag = h('div', { class: 'label label--name', 'aria-hidden': 'true' }, tagBox);
  tag.hidden = true;
  labels.pin(tag, anchor, 0.08);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1200);
  const look = new THREE.Vector3();
  const base = new THREE.Vector3();
  const stillCamera = window.matchMedia('(prefers-reduced-motion: reduce)');

  const frame = () => {
    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    const narrow = width < NARROW_WIDTH;
    const spot = narrow ? NARROW_SPOT : WIDE_SPOT;
    // Aim the camera at the character, then shift the picture so they land on `spot`: render a
    // window of a bigger virtual screen whose centre is the character.
    const fullWidth = width * (1 + 2 * Math.abs(0.5 - spot.x));
    const fullHeight = height * (1 + 2 * Math.abs(0.5 - spot.y));
    camera.aspect = fullWidth / fullHeight;
    camera.fov = narrow ? 34 : 30;
    camera.setViewOffset(fullWidth, fullHeight, spot.x < 0.5 ? fullWidth - width : 0, spot.y < 0.5 ? fullHeight - height : 0, width, height);
    // Far enough back to see the station around the character, looking a little down.
    const distance = narrow ? 11.5 : 9;
    look.set(player.position.x + 0.2, PLATFORM_TOP + player.chestHeight, player.position.z);
    base.set(look.x + 1.2, look.y + 0.7, look.z + distance);
    camera.position.copy(base);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
  };
  frame();
  new ResizeObserver(frame).observe(host);

  // ── Idling: glance at things, nod, wave now and then ──
  let nextIdle = 3;
  let nextWave = 1.2;
  const idle = (time: number) => {
    if (time >= nextWave) {
      void player.wave();
      nextWave = time + 14 + Math.random() * 10;
      nextIdle = Math.max(nextIdle, time + 3);
      return;
    }
    if (time < nextIdle) return;
    const roll = Math.random();
    if (roll < 0.7) player.lookAt(station.sights[Math.floor(Math.random() * station.sights.length)], 2 + Math.random() * 1.5);
    else player.nod();
    nextIdle = time + 4 + Math.random() * 4;
  };

  let last = performance.now() / 1000;
  let started = 0;
  let shown = false;
  const loop = () => {
    requestAnimationFrame(loop);
    const now = performance.now() / 1000;
    const delta = Math.min(0.05, now - last);
    last = now;
    started ||= now;
    tick(now, delta);
    idle(now - started);
    anchor.position.y = player.headTop;
    if (!stillCamera.matches) {
      // A slow drift, as if someone were holding the camera.
      camera.position.set(base.x + Math.sin(now * 0.13) * 0.12, base.y + Math.sin(now * 0.17) * 0.05, base.z);
      camera.lookAt(look);
    }
    renderer.render(station.scene, station.overlay, camera);
    labels.update(camera, host.clientWidth, host.clientHeight);
    if (!shown) {
      shown = true;
      // Fades in over the plain sky colour the page starts with.
      host.classList.add('is-ready');
    }
  };
  requestAnimationFrame(loop);

  let currentAvatar = avatar;
  return {
    setAvatar(next) {
      if (next === currentAvatar) return;
      currentAvatar = next;
      player.setAvatar(next);
      // A new character says hello.
      nextWave = Math.min(nextWave, performance.now() / 1000 - started + 0.4);
    },
    setName(name) {
      tagBox.textContent = name ?? '';
      tag.hidden = !name;
    },
    wave() {
      nextWave = 0;
    },
  };
}
