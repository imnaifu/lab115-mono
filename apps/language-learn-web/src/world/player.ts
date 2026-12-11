// The learner's own character: one of six people (picked on the start card, looks.ts), in
// their own clothes or a hospital gown when a scene calls for one. Walks to a tapped point
// or with the keyboard, slides around obstacles, and has a procedural walk cycle, idle
// breathing, a head that bobs while talking and a few gestures for the dialogue.

import * as THREE from 'three';
import type { AvatarId } from '../data/avatars';
import { ease, onFrame, tween } from './anim';
import { buildBlocky, CARRY_ANGLE, strideLength, type BlockyRig } from './blocky';
import { AVATAR_CHARACTERS, gownOutfit } from './looks';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** What a scene's floor is like: the walker stands on it and can't leave it. */
export interface Ground {
  heightAt(x: number, z: number): number;
  /** Whether a tapped point is somewhere to walk to. */
  isWalkable(x: number, z: number): boolean;
  /** Move a point back inside the walkable area if it has left it. */
  confine(position: THREE.Vector3): void;
  /** The word for a tapped point on a terrain mesh (userData.terrain), e.g. grass or path. */
  wordAt?(point: THREE.Vector3): string;
}

const FLAT: Ground = { heightAt: () => 0, isWalkable: () => true, confine: () => undefined };

const WALK_SPEED = 2.5; // m/s
const BODY_RADIUS = 0.28;
export const LEARNER_HEIGHT = 1.5;
/** How far the legs swing either way while walking, in radians. */
const LEG_SWING = 0.45;

export function angleLerp(from: number, to: number, amount: number): number {
  let difference = to - from;
  while (difference > Math.PI) difference -= Math.PI * 2;
  while (difference < -Math.PI) difference += Math.PI * 2;
  return from + difference * amount;
}

export class Player {
  readonly group: THREE.Group;
  readonly position = new THREE.Vector3();
  facing = 0;
  /** While true, input is ignored (e.g. during the conversation). */
  frozen = false;

  private rig!: BlockyRig;
  private readonly velocity = new THREE.Vector3();
  private readonly input = new THREE.Vector2();
  private waypoints: THREE.Vector3[] = [];
  private onArrive: (() => void) | null = null;
  private walkPhase = 0;
  private talking = false;
  private gesturing = false;
  private lookPoint: THREE.Vector3 | null = null;
  private lookUntil = 0;
  private stuckTime = 0;
  private nodStart = -10;
  private time = 0;
  private ground: Ground = FLAT;
  private circles: CircleCollider[] = [];
  private boxes: BoxCollider[] = [];
  private outfit: 'traveller' | 'gown' = 'traveller';
  /** Something carried in both arms (a baby), in front of the chest. */
  private held: THREE.Object3D | null = null;
  /** Height while sitting up on something (a bed); null when standing on the ground. */
  private perchY: number | null = null;
  /** Worn on the right wrist (a hospital bracelet); kept when the character changes. */
  private wristItem: THREE.Object3D | null = null;
  /** Bent forward (rounding the back for an epidural, or pushing). */
  private curled = false;
  /** Moved by someone else's messages (another learner), not by input: where to stand now. */
  private puppet: { position: THREE.Vector3; facing: number; perched: boolean } | null = null;
  private puppetSpeed = 0;
  private readonly stopFrames: () => void;

  constructor(avatar: AvatarId) {
    this.group = new THREE.Group();
    this.group.userData.noPick = true;
    this.setAvatar(avatar);
    this.stopFrames = onFrame((time, delta) => {
      this.time = time;
      this.update(delta);
    });
  }

  /** Gone for good (another learner who left): off the scene, and no longer animated. */
  dispose(): void {
    this.stopFrames();
    this.group.removeFromParent();
  }

  /** The scene the player is in: its floor and what can't be walked through. */
  setWorld(ground: Ground, circles: CircleCollider[], boxes: BoxCollider[]): void {
    this.ground = ground;
    this.circles = circles;
    this.boxes = boxes;
  }

  /** Swap the character model in place; position, facing and any walk carry on. */
  setAvatar(avatar: AvatarId): void {
    if (this.rig) this.group.remove(this.rig.root);
    this.avatar = avatar;
    const { look, outfit } = AVATAR_CHARACTERS[avatar];
    // 'traveller' is their own clothes (the name stays: other players send it).
    const gown = this.outfit === 'gown';
    this.rig = buildBlocky(look, gown ? gownOutfit(look) : outfit, LEARNER_HEIGHT, `${avatar}|${this.outfit}`);
    this.group.add(this.rig.root);
    // Measured before anything is put in the hands, so a held baby doesn't lift the name tag.
    this.group.updateMatrixWorld(true);
    this.top = new THREE.Box3().setFromObject(this.rig.root).max.y - this.group.getWorldPosition(new THREE.Vector3()).y;
    if (this.held) this.hold(this.held);
    if (this.wristItem) this.wear(this.wristItem);
  }

  /** Put something on the right wrist (null takes it off). */
  wear(object: THREE.Object3D | null): void {
    if (this.wristItem && this.wristItem !== object) this.wristItem.removeFromParent();
    this.wristItem = object;
    if (object) this.rig.rightHand.add(object);
  }

  /** Round the back forward (true) or sit up straight again. */
  curl(on: boolean): void {
    this.curled = on;
  }

  private avatar: AvatarId = 'woman-a';
  /** The character's skin colour (their baby in the hospital has the same). */
  get skin(): string {
    return AVATAR_CHARACTERS[this.avatar].look.skin;
  }
  private top = 1;

  /** Their own clothes ('traveller'), or a hospital gown. */
  setOutfit(outfit: 'traveller' | 'gown'): void {
    if (outfit === this.outfit) return;
    this.outfit = outfit;
    this.setAvatar(this.avatar);
  }

  /** Carry something in both arms in front of the chest (null puts it down). */
  hold(object: THREE.Object3D | null): void {
    // Something handed on (moved out of the arms first) stays where it went.
    if (this.held && this.held !== object && this.held.parent === this.rig.chest) this.held.removeFromParent();
    this.held = object;
    if (!object) return;
    // The caller turns it as it should lie in the arms; only its place is set here.
    object.position.set(0, 0, 0.06);
    this.rig.chest.add(object);
  }

  get holding(): THREE.Object3D | null {
    return this.held;
  }

  /** Hop up onto something (a bed) and sit there, facing a direction, until getDown. */
  async perchOn(point: THREE.Vector3, facing: number): Promise<void> {
    this.stop();
    const from = this.position.clone();
    const fromFacing = this.facing;
    this.perchY = Math.max(from.y, point.y);
    await tween(0.55, (t) => {
      const eased = ease.inOutCubic(t);
      this.position.lerpVectors(from, point, eased);
      this.position.y += Math.sin(t * Math.PI) * 0.35;
      this.facing = angleLerp(fromFacing, facing, eased);
      this.perchY = this.position.y;
    });
    this.perchY = point.y;
  }

  /** Hop down from a perch onto the ground at a point, turning to `facing` if given. */
  async getDown(point: THREE.Vector3, facing?: number): Promise<void> {
    if (this.perchY === null) return;
    // Turned at once (before the hop), so a follow camera placed right after lands behind
    // the new heading instead of behind the way she sat.
    if (facing !== undefined) this.facing = facing;
    const from = this.position.clone();
    const to = new THREE.Vector3(point.x, this.ground.heightAt(point.x, point.z), point.z);
    await tween(0.5, (t) => {
      const eased = ease.inOutCubic(t);
      this.position.lerpVectors(from, to, eased);
      this.position.y += Math.sin(t * Math.PI) * 0.3;
      this.perchY = this.position.y;
    });
    this.perchY = null;
  }

  /**
   * For another learner's character: stand here now, facing this way (perched: sitting up on
   * something). It walks (legs, arms, lean) as fast as it is moved.
   */
  drive(position: THREE.Vector3, facing: number, perched: boolean): void {
    this.puppet = { position: position.clone(), facing, perched };
  }

  get isCurled(): boolean {
    return this.curled;
  }

  /** What is on the right wrist (a hospital bracelet), if anything. */
  get wornItem(): THREE.Object3D | null {
    return this.wristItem;
  }

  get wearing(): 'traveller' | 'gown' {
    return this.outfit;
  }

  get isPerched(): boolean {
    return this.perchY !== null;
  }

  /** Eye level above the ground, for whoever looks at the player. */
  get eyeHeight(): number {
    return this.rig.eyeHeight;
  }

  /** The top of the character above its feet: where a name tag sits. */
  get headTop(): number {
    return this.top;
  }

  /** Where the follow camera orbits, above the ground. */
  get chestHeight(): number {
    return this.rig.chestHeight;
  }

  get isMoving(): boolean {
    return this.velocity.lengthSq() > 0.04;
  }

  /** Walking toward a tapped point (or a list of them). */
  get hasPath(): boolean {
    return this.waypoints.length > 0;
  }

  place(x: number, z: number, facing: number): void {
    this.perchY = null;
    this.waypoints = [];
    this.onArrive = null;
    this.position.set(x, this.ground.heightAt(x, z), z);
    this.facing = facing;
    this.velocity.set(0, 0, 0);
    this.syncTransform();
  }

  /** Keyboard direction in world space (x, z), length ≤ 1; zero when no keys are held. */
  setInput(x: number, z: number): void {
    this.input.set(x, z);
    if (this.input.lengthSq() > 0 && !this.frozen) {
      // Taking the keys cancels any tap-to-walk, including a walk to Rosie.
      this.waypoints = [];
      this.onArrive = null;
    }
  }

  walkTo(points: THREE.Vector3[], onArrive?: () => void): void {
    this.waypoints = points.map((point) => point.clone());
    this.onArrive = onArrive ?? null;
    this.stuckTime = 0;
  }

  stop(): void {
    this.waypoints = [];
    this.onArrive = null;
  }

  /** Turn on the spot to face a point. */
  async turnTowards(point: THREE.Vector3): Promise<void> {
    const from = this.facing;
    const to = Math.atan2(point.x - this.position.x, point.z - this.position.z);
    await tween(0.35, (t) => {
      this.facing = angleLerp(from, to, ease.outCubic(t));
    });
  }

  lookAt(point: THREE.Vector3, seconds = 2.5): void {
    this.lookPoint = point.clone();
    this.lookUntil = this.time + seconds;
  }

  setTalking(value: boolean): void {
    this.talking = value;
  }

  nod(): void {
    this.nodStart = this.time;
  }

  handPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.rig.rightHand.getWorldPosition(target);
  }

  /** Hold the right hand out (to pay), then lower it. Resolves when the hand is out. */
  async reach(): Promise<void> {
    // The arm is one piece, so the whole gesture is a swing from the shoulder.
    const shoulder = this.rig.shoulders[0];
    this.gesturing = true;
    const fromShoulder = shoulder.rotation.x;
    await tween(0.35, (t) => {
      shoulder.rotation.x = THREE.MathUtils.lerp(fromShoulder, -1.3, ease.outCubic(t));
    });
    window.setTimeout(() => {
      void tween(0.4, (t) => {
        shoulder.rotation.x = THREE.MathUtils.lerp(-1.3, 0, ease.inOutCubic(t));
      }).then(() => (this.gesturing = false));
    }, 700);
  }

  /** Raise the right hand and wave it (hello, on the home page). Skipped mid-gesture or carrying. */
  async wave(): Promise<void> {
    if (this.gesturing || this.held) return;
    // shoulders[0] is on the character's right (−x when facing the camera); swinging it round z
    // past the head lifts the hand up and out to that side.
    const shoulder = this.rig.shoulders[0];
    const restZ = 0;
    const raisedZ = -2.6;
    this.gesturing = true;
    shoulder.rotation.x = -0.15;
    await tween(0.3, (t) => {
      shoulder.rotation.z = THREE.MathUtils.lerp(restZ, raisedZ, ease.outCubic(t));
    });
    await tween(1.1, (t) => {
      shoulder.rotation.z = raisedZ + Math.sin(t * Math.PI * 4) * 0.28;
    });
    await tween(0.35, (t) => {
      shoulder.rotation.z = THREE.MathUtils.lerp(raisedZ, restZ, ease.inOutCubic(t));
    });
    this.gesturing = false;
  }

  private update(delta: number): void {
    if (delta <= 0) return;
    if (this.puppet) {
      const { position, facing, perched } = this.puppet;
      const moved = Math.hypot(position.x - this.position.x, position.z - this.position.z);
      // Smoothed, so a message arriving late doesn't make the legs stutter.
      this.puppetSpeed += (moved / delta - this.puppetSpeed) * (1 - Math.exp(-10 * delta));
      this.position.copy(position);
      this.facing = facing;
      this.perchY = perched ? position.y : null;
      this.animate(moved, this.puppetSpeed, delta);
      this.syncTransform();
      return;
    }
    if (this.perchY !== null) {
      // Sitting up on something: no walking, just breathing and looking about.
      this.position.y = this.perchY;
      this.velocity.set(0, 0, 0);
      this.animate(0, 0, delta);
      this.syncTransform();
      return;
    }
    const desired = new THREE.Vector3();
    let finishedWalk = false;
    if (!this.frozen && this.input.lengthSq() > 0) {
      desired.set(this.input.x, 0, this.input.y).multiplyScalar(WALK_SPEED);
    } else if (this.waypoints.length > 0) {
      const target = this.waypoints[0];
      const toTarget = new THREE.Vector3(target.x - this.position.x, 0, target.z - this.position.z);
      const distance = toTarget.length();
      const last = this.waypoints.length === 1;
      if (distance < (last ? 0.12 : 0.45)) {
        this.waypoints.shift();
        if (this.waypoints.length === 0) finishedWalk = true;
      } else {
        // Ease in to the final point instead of stopping dead.
        const slow = last ? Math.min(1, distance / 0.7) : 1;
        desired.copy(toTarget).divideScalar(distance).multiplyScalar(WALK_SPEED * Math.max(0.25, slow));
      }
    }

    const before = this.position.clone();
    this.velocity.lerp(desired, 1 - Math.exp(-10 * delta));
    if (desired.lengthSq() === 0 && this.velocity.lengthSq() < 0.0004) this.velocity.set(0, 0, 0);
    this.position.addScaledVector(this.velocity, delta);
    this.collide();
    this.position.y = this.ground.heightAt(this.position.x, this.position.z);

    // Give up on a tap target we can't reach (walking into a wall) after a moment.
    const moved = Math.hypot(this.position.x - before.x, this.position.z - before.z);
    if (this.waypoints.length > 0 && moved < WALK_SPEED * delta * 0.2) {
      this.stuckTime += delta;
      if (this.stuckTime > 0.6) this.stop();
    } else {
      this.stuckTime = 0;
    }

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.15) this.facing = angleLerp(this.facing, Math.atan2(this.velocity.x, this.velocity.z), 1 - Math.exp(-12 * delta));
    this.animate(moved, speed, delta);
    this.syncTransform();

    if (finishedWalk && this.onArrive) {
      const callback = this.onArrive;
      this.onArrive = null;
      callback();
    }
  }

  private collide(): void {
    for (const circle of this.circles) {
      const dx = this.position.x - circle.x;
      const dz = this.position.z - circle.z;
      const distance = Math.hypot(dx, dz);
      const minimum = circle.radius + BODY_RADIUS;
      if (distance < minimum && distance > 1e-5) {
        this.position.x = circle.x + (dx / distance) * minimum;
        this.position.z = circle.z + (dz / distance) * minimum;
      }
    }
    for (const rect of this.boxes) {
      const nearestX = THREE.MathUtils.clamp(this.position.x, rect.minX, rect.maxX);
      const nearestZ = THREE.MathUtils.clamp(this.position.z, rect.minZ, rect.maxZ);
      const dx = this.position.x - nearestX;
      const dz = this.position.z - nearestZ;
      const distance = Math.hypot(dx, dz);
      if (distance < BODY_RADIUS) {
        if (distance > 1e-5) {
          this.position.x = nearestX + (dx / distance) * BODY_RADIUS;
          this.position.z = nearestZ + (dz / distance) * BODY_RADIUS;
        } else {
          // Inside the box: leave through the nearest side.
          const exits = [
            [rect.minX - BODY_RADIUS - this.position.x, 0],
            [rect.maxX + BODY_RADIUS - this.position.x, 0],
            [0, rect.minZ - BODY_RADIUS - this.position.z],
            [0, rect.maxZ + BODY_RADIUS - this.position.z],
          ].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
          this.position.x += exits[0];
          this.position.z += exits[1];
        }
      }
    }
    this.ground.confine(this.position);
  }

  private animate(moved: number, speed: number, delta: number): void {
    const rig = this.rig;
    const time = this.time;
    const amount = THREE.MathUtils.clamp(speed / WALK_SPEED, 0, 1);
    this.walkPhase += (moved / strideLength(rig, LEG_SWING)) * Math.PI * 2;
    const phase = this.walkPhase;
    const swing = Math.sin(phase);

    // Everything below is in Kenney's units (the character is 2.7 tall), not metres.
    const [rightHip, leftHip] = rig.hips;
    // Negative x rotation swings a leg forward. The legs are one piece (no knees).
    const legAngle = swing * LEG_SWING * amount;
    rightHip.rotation.x = -legAngle;
    leftHip.rotation.x = legAngle;
    // Sitting up on a bed: legs straight out in front.
    const sitting = this.perchY !== null;
    if (sitting) {
      rightHip.rotation.x = -Math.PI / 2;
      leftHip.rotation.x = -Math.PI / 2;
    }

    if (this.held) {
      // Both arms forward, cradling what is carried.
      for (const shoulder of rig.shoulders) {
        shoulder.rotation.x = CARRY_ANGLE + Math.sin(time * 1.4) * 0.02;
        shoulder.rotation.z = 0;
      }
    } else if (!this.gesturing) {
      const [rightShoulder, leftShoulder] = rig.shoulders;
      for (const shoulder of rig.shoulders) shoulder.rotation.z = 0;
      // Arms swing against the legs; a little sway when standing.
      const idle = Math.sin(time * 1.4) * 0.03 * (1 - amount);
      rightShoulder.rotation.x = swing * 0.5 * amount + idle;
      leftShoulder.rotation.x = -swing * 0.5 * amount - idle;
    }

    // Body: sinks as the legs spread (a straight leg swung out lifts its foot, so this keeps
    // the planted foot on the ground), with a small bounce as the legs pass each other;
    // leans into the walk; breathes when still.
    const sink = 1 - Math.cos(legAngle);
    rig.body.position.y = Math.abs(Math.cos(phase)) * 0.03 * amount - sink + Math.sin(time * 1.7) * 0.008 - (sitting ? rig.sitDrop : 0);
    rig.torso.rotation.x += ((this.curled ? 0.5 : 0.06 * amount) - rig.torso.rotation.x) * (1 - Math.exp(-6 * delta));
    rig.torso.rotation.y = swing * 0.06 * amount;
    rig.torso.rotation.z = swing * 0.04 * amount;

    // Head: look at something that was just tapped, otherwise ahead; nod on request.
    let yaw = 0;
    let pitch = 0;
    if (this.lookPoint && time < this.lookUntil) {
      const dx = this.lookPoint.x - this.position.x;
      const dz = this.lookPoint.z - this.position.z;
      yaw = THREE.MathUtils.clamp(angleLerp(0, Math.atan2(dx, dz) - this.facing, 1), -1.1, 1.1);
      const dy = this.lookPoint.y - (this.position.y + rig.eyeHeight);
      pitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.5);
    }
    const sinceNod = time - this.nodStart;
    if (sinceNod < 0.8) pitch += Math.sin(sinceNod * Math.PI * 2.5) * 0.22;
    const follow = 1 - Math.exp(-8 * delta);
    rig.head.rotation.y += (yaw - rig.head.rotation.y) * follow;
    rig.head.rotation.x += (pitch - rig.head.rotation.x) * follow;
    // No mouth to move: the head bobs a little in time with the words instead.
    rig.head.position.y = rig.neckY + (this.talking ? Math.abs(Math.sin(time * 11)) * 0.025 : 0);
  }

  private syncTransform(): void {
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
  }
}
