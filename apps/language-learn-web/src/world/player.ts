// The learner's own character: a traveller with a scarf and a backpack. Walks to a tapped
// point or with the keyboard, slides around obstacles, and has a procedural walk cycle,
// idle breathing, blinking, a talking mouth and a few gestures for the dialogue.

import * as THREE from 'three';
import { ease, onFrame, tween } from './anim';
import { blinker, buildPerson, type PersonRig } from './person';
import { terrainHeight, VILLAGE_CENTER, WALK_RADIUS } from './terrain';
import { at, box, cylinder, mesh, toon } from './toon';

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

const WALK_SPEED = 2.5; // m/s
const BODY_RADIUS = 0.28;
const STRIDE = 1.3; // metres per full walk cycle (two steps)

function dressTraveller(rig: PersonRig): THREE.Object3D {
  // Open leather vest over the shirt (a cylinder with a gap at the front).
  const vest = mesh(new THREE.CylinderGeometry(0.162, 0.168, 0.4, 18, 1, true, 0.5, Math.PI * 2 - 1), toon('#7a5a3e', { side: THREE.DoubleSide }));
  vest.scale.set(1.14, 1, 0.8);
  rig.torso.add(at(vest, 0, 0.17, 0));
  const belt = mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.05, 18), toon('#4b3627'));
  belt.scale.set(1.12, 1, 0.82);
  rig.torso.add(at(belt, 0, -0.01, 0));
  rig.torso.add(at(box(0.05, 0.04, 0.02, '#c9a85a'), 0, -0.01, 0.135));

  // Scarf: a roll around the neck and a tail that streams behind.
  const scarfMaterial = toon('#bf6140');
  const roll = mesh(new THREE.TorusGeometry(0.075, 0.038, 8, 18), scarfMaterial);
  roll.rotation.x = Math.PI / 2;
  rig.torso.add(at(roll, 0, 0.43, 0.005));
  const tailPivot = at(new THREE.Group(), 0.05, 0.43, -0.07);
  const tail = mesh(new THREE.BoxGeometry(0.075, 0.3, 0.022), scarfMaterial);
  tailPivot.add(at(tail, 0, -0.15, 0));
  rig.torso.add(tailPivot);

  // Backpack with a rolled blanket on top, straps over the shoulders.
  const pack = new THREE.Group();
  pack.add(at(box(0.27, 0.32, 0.13, '#a58d63'), 0, 0, 0));
  pack.add(at(box(0.28, 0.1, 0.145, '#8b744d'), 0, 0.12, 0.003));
  pack.add(at(box(0.18, 0.1, 0.05, '#8b744d'), 0, -0.07, -0.08));
  const blanket = cylinder(0.058, 0.058, 0.34, '#6d7f8c', 12);
  blanket.rotation.z = Math.PI / 2;
  pack.add(at(blanket, 0, 0.21, 0));
  rig.torso.add(at(pack, 0, 0.2, -0.19));
  for (const side of [-1, 1]) {
    const strap = box(0.032, 0.32, 0.012, '#5c4531');
    strap.rotation.x = -0.12;
    rig.torso.add(at(strap, side * 0.085, 0.24, 0.113));
  }
  for (const object of [vest, belt, roll, tail, pack]) {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) child.receiveShadow = false;
    });
  }
  return tailPivot;
}

function angleLerp(from: number, to: number, amount: number): number {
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

  private readonly rig: PersonRig;
  private readonly scarfTail: THREE.Object3D;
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

  constructor(
    private readonly circles: CircleCollider[],
    private readonly boxes: BoxCollider[],
  ) {
    this.rig = buildPerson({
      height: 1.66,
      skin: '#eec19c',
      hair: '#4a3426',
      hairStyle: 'short',
      shirt: '#e6dcc6',
      trousers: '#5e6452',
      boots: '#4d3828',
    });
    this.group = this.rig.root;
    this.group.userData.noPick = true;
    this.scarfTail = dressTraveller(this.rig);
    const blink = blinker(this.rig.eyes);
    onFrame((time, delta) => {
      this.time = time;
      blink(time);
      this.update(delta);
    });
  }

  get isMoving(): boolean {
    return this.velocity.lengthSq() > 0.04;
  }

  /** Walking toward a tapped point (or a list of them). */
  get hasPath(): boolean {
    return this.waypoints.length > 0;
  }

  place(x: number, z: number, facing: number): void {
    this.position.set(x, terrainHeight(x, z), z);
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
    const shoulder = this.rig.shoulders[0];
    const elbow = this.rig.elbows[0];
    this.gesturing = true;
    const fromShoulder = shoulder.rotation.x;
    const fromElbow = elbow.rotation.x;
    await tween(0.35, (t) => {
      const eased = ease.outCubic(t);
      shoulder.rotation.x = THREE.MathUtils.lerp(fromShoulder, -1.15, eased);
      elbow.rotation.x = THREE.MathUtils.lerp(fromElbow, -0.35, eased);
    });
    window.setTimeout(() => {
      void tween(0.4, (t) => {
        const eased = ease.inOutCubic(t);
        shoulder.rotation.x = THREE.MathUtils.lerp(-1.15, 0, eased);
        elbow.rotation.x = THREE.MathUtils.lerp(-0.35, -0.2, eased);
      }).then(() => (this.gesturing = false));
    }, 700);
  }

  private update(delta: number): void {
    if (delta <= 0) return;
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
    this.position.y = terrainHeight(this.position.x, this.position.z);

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
    // A soft edge to the world: the village green and the near hills.
    const fromCenterX = this.position.x - VILLAGE_CENTER.x;
    const fromCenterZ = this.position.z - VILLAGE_CENTER.y;
    const fromCenter = Math.hypot(fromCenterX, fromCenterZ);
    if (fromCenter > WALK_RADIUS) {
      this.position.x = VILLAGE_CENTER.x + (fromCenterX / fromCenter) * WALK_RADIUS;
      this.position.z = VILLAGE_CENTER.y + (fromCenterZ / fromCenter) * WALK_RADIUS;
    }
  }

  private animate(moved: number, speed: number, delta: number): void {
    const rig = this.rig;
    const time = this.time;
    const amount = THREE.MathUtils.clamp(speed / WALK_SPEED, 0, 1);
    this.walkPhase += (moved / STRIDE) * Math.PI * 2;
    const phase = this.walkPhase;
    const swing = Math.sin(phase);

    const [rightHip, leftHip] = rig.hips;
    const [rightKnee, leftKnee] = rig.knees;
    // Negative x rotation swings a leg forward. Knees bend while their leg swings through.
    rightHip.rotation.x = -swing * 0.5 * amount;
    leftHip.rotation.x = swing * 0.5 * amount;
    rightKnee.rotation.x = Math.max(0, Math.cos(phase)) * 0.85 * amount + 0.04;
    leftKnee.rotation.x = Math.max(0, -Math.cos(phase)) * 0.85 * amount + 0.04;

    if (!this.gesturing) {
      const [rightShoulder, leftShoulder] = rig.shoulders;
      const [rightElbow, leftElbow] = rig.elbows;
      // Arms swing against the legs; a little sway when standing.
      const idle = Math.sin(time * 1.4) * 0.03 * (1 - amount);
      rightShoulder.rotation.x = swing * 0.42 * amount + idle;
      leftShoulder.rotation.x = -swing * 0.42 * amount - idle;
      rightElbow.rotation.x = -0.18 - 0.3 * amount - Math.max(0, -swing) * 0.25 * amount;
      leftElbow.rotation.x = -0.18 - 0.3 * amount - Math.max(0, swing) * 0.25 * amount;
    }

    // Body: dips at each footfall, leans into the walk, breathes when still.
    rig.body.position.y = -Math.abs(Math.cos(phase)) * 0.035 * amount + Math.sin(time * 1.7) * 0.004;
    rig.torso.rotation.x = 0.07 * amount;
    rig.torso.rotation.y = swing * 0.07 * amount;

    // Scarf tail streams back with speed and flutters in the wind.
    this.scarfTail.rotation.x = 0.12 + 0.75 * amount + Math.sin(time * 6.5) * 0.06 * (0.3 + amount);
    this.scarfTail.rotation.z = Math.sin(time * 3.1) * 0.08;

    // Head: look at something that was just tapped, otherwise ahead; nod on request.
    let yaw = 0;
    let pitch = 0;
    if (this.lookPoint && time < this.lookUntil) {
      const dx = this.lookPoint.x - this.position.x;
      const dz = this.lookPoint.z - this.position.z;
      yaw = THREE.MathUtils.clamp(angleLerp(0, Math.atan2(dx, dz) - this.facing, 1), -1.1, 1.1);
      const dy = this.lookPoint.y - (this.position.y + 1.55);
      pitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.5);
    }
    const sinceNod = time - this.nodStart;
    if (sinceNod < 0.8) pitch += Math.sin(sinceNod * Math.PI * 2.5) * 0.22;
    const follow = 1 - Math.exp(-8 * delta);
    rig.head.rotation.y += (yaw - rig.head.rotation.y) * follow;
    rig.head.rotation.x += (pitch - rig.head.rotation.x) * follow;
    rig.mouth.scale.y = this.talking ? 0.4 + Math.abs(Math.sin(time * 12)) * 1.0 : 0.4;
  }

  private syncTransform(): void {
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
  }
}
