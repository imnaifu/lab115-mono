// The other learners in the scene, as the room (connection.ts) reports them: each one's own
// character, walking where they walk a moment behind (so it moves smoothly between messages),
// with their name over their head. They can't be tapped or bumped into.

import * as THREE from 'three';
import { DEFAULT_AVATAR, getAvatar, type AvatarId } from '../data/avatars';
import { h, icon } from '../ui/dom';
import type { LabelLayer } from '../ui/labels';
import { angleLerp, Player, type Ground } from '../world/player';
import type { Look, Move, RoomEvents } from './connection';

// Shown this far behind the newest message: a little over one gap between messages (10 a second),
// so there's nearly always a next point to move toward.
const DELAY = 0.15;
// Farther than this between two messages is a jump (a scene moving them), not a walk.
const JUMP = 3;
// After standing still this long, the next message starts a walk from where they stood.
const STILL = 0.25;

interface Sample {
  time: number;
  move: Move;
}

interface Other {
  player: Player;
  look: Look | null;
  samples: Sample[];
  anchor: THREE.Object3D;
  tag: HTMLElement;
  unpin: () => void;
  held: { kind: string; object: THREE.Object3D } | null;
  wrist: { kind: string; object: THREE.Object3D } | null;
}

export interface CrowdOptions {
  scene: THREE.Scene;
  labels: LabelLayer;
  ground: Ground;
  /** A scene's thing to carry or wear, made fresh ("baby"); null if the scene has none. */
  prop(kind: string): THREE.Object3D | null;
  /** At most this many shown, the nearest (a phone draws fewer). */
  maxShown: number;
}

export class Crowd implements RoomEvents {
  private readonly others = new Map<string, Other>();
  private readonly position = new THREE.Vector3();

  constructor(private readonly options: CrowdOptions) {}

  get count(): number {
    return this.others.size;
  }

  onRoom(players: Map<string, { look: Look; pos?: Move }>): void {
    for (const id of [...this.others.keys()]) if (!players.has(id)) this.onLeft(id);
    for (const [id, { look, pos }] of players) {
      this.onLook(id, look);
      if (pos) this.onMove(id, pos);
    }
  }

  onMove(id: string, move: Move): void {
    const other = this.others.get(id) ?? this.add(id);
    const now = performance.now() / 1000;
    const last = other.samples.at(-1);
    if (last && Math.hypot(move.x - last.move.x, move.z - last.move.z) > JUMP) {
      // Moved by the scene (a cut to another room): there at once, no dash across the map.
      other.samples = [];
    } else if (last && now - last.time > STILL) {
      // Setting off after standing: from where they stood, starting just now.
      other.samples = [{ time: now - 0.1, move: last.move }];
    }
    other.samples.push({ time: now, move });
    // A second's worth is plenty.
    while (other.samples.length > 2 && other.samples[1].time < now - 1) other.samples.shift();
  }

  onLook(id: string, look: Look): void {
    const other = this.others.get(id) ?? this.add(id);
    const before = other.look;
    other.look = look;
    const { player } = other;
    const avatar: AvatarId = getAvatar(look.avatar)?.id ?? DEFAULT_AVATAR;
    if (avatar !== before?.avatar) player.setAvatar(avatar);
    player.setOutfit(look.outfit === 'gown' ? 'gown' : 'traveller');
    player.curl(look.curled);
    if ((look.held ?? null) !== (other.held?.kind ?? null)) {
      other.held = this.carry(look.held);
      player.hold(other.held?.object ?? null);
    }
    if ((look.wrist ?? null) !== (other.wrist?.kind ?? null)) {
      other.wrist = this.carry(look.wrist);
      player.wear(other.wrist?.object ?? null);
    }
    const box = other.tag.firstElementChild as HTMLElement;
    box.replaceChildren(...(look.name ? [h('span', {}, look.name)] : []), ...(look.talking ? [icon('chat')] : []));
    other.tag.classList.toggle('label--empty', !look.name && !look.talking);
  }

  onLeft(id: string): void {
    const other = this.others.get(id);
    if (!other) return;
    other.unpin();
    other.player.dispose();
    this.others.delete(id);
  }

  onLost(): void {
    for (const id of [...this.others.keys()]) this.onLeft(id);
  }

  /** Each frame: everyone to where they were a moment ago; the nearest shown, with name tags. */
  update(viewer: THREE.Vector3, hideTags: boolean): void {
    const now = performance.now() / 1000;
    const showing = now - DELAY;
    const ranked: { other: Other; distance: number }[] = [];
    for (const other of this.others.values()) {
      const { samples } = other;
      if (samples.length === 0 || !other.look) {
        other.player.group.visible = false;
        other.tag.hidden = true;
        continue;
      }
      // The two messages either side of the moment shown (or the newest, once past it).
      let index = samples.findIndex((sample) => sample.time > showing);
      if (index === -1) index = samples.length;
      const from = samples[Math.max(0, index - 1)];
      const to = samples[Math.min(index, samples.length - 1)];
      const span = to.time - from.time;
      const t = span > 0 ? THREE.MathUtils.clamp((showing - from.time) / span, 0, 1) : 1;
      const x = THREE.MathUtils.lerp(from.move.x, to.move.x, t);
      const z = THREE.MathUtils.lerp(from.move.z, to.move.z, t);
      const perched = other.look.perched;
      // Their own height only when sitting up on something; walking, this scene's own floor.
      const y = perched ? THREE.MathUtils.lerp(from.move.y, to.move.y, t) : this.options.ground.heightAt(x, z);
      other.player.drive(this.position.set(x, y, z), angleLerp(from.move.f, to.move.f, t), perched);
      other.anchor.position.y = other.player.headTop;
      ranked.push({ other, distance: Math.hypot(x - viewer.x, z - viewer.z) });
    }
    ranked.sort((a, b) => a.distance - b.distance);
    ranked.forEach(({ other }, rank) => {
      const shown = rank < this.options.maxShown;
      other.player.group.visible = shown;
      other.tag.hidden = !shown || hideTags || other.tag.classList.contains('label--empty');
    });
  }

  private add(id: string): Other {
    const player = new Player(DEFAULT_AVATAR);
    player.group.visible = false;
    this.options.scene.add(player.group);
    const anchor = new THREE.Object3D();
    player.group.add(anchor);
    const tag = h('div', { class: 'label label--name label--other', 'aria-hidden': 'true' }, h('div', { class: 'label__box' }));
    tag.hidden = true;
    const unpin = this.options.labels.pin(tag, anchor, 0.06);
    const other: Other = { player, look: null, samples: [], anchor, tag, unpin, held: null, wrist: null };
    this.others.set(id, other);
    return other;
  }

  private carry(kind: string | undefined): { kind: string; object: THREE.Object3D } | null {
    if (!kind) return null;
    const object = this.options.prop(kind);
    return object ? { kind, object } : null;
  }
}
