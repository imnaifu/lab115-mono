// The hospital's own things, from primitives in the painted toon look. Each faces +z with
// its base on y = 0; index.ts places, turns and tags them. Some come with handles for the
// story: spots to put the baby, a monitor screen that draws a heartbeat, a scale that shows
// a weight, a certificate that takes a name.

import * as THREE from 'three';
import { onFrame } from '../../world/anim';
import { at, box, cylinder, glow, mesh, sphere, textTexture, toon } from '../../world/toon';

const METAL = '#c3cad1';
const DARK_METAL = '#7b848e';

function caster(): THREE.Group {
  const wheel = new THREE.Group();
  wheel.add(at(cylinder(0.012, 0.012, 0.06, DARK_METAL, 6), 0, 0.07, 0));
  const tyre = cylinder(0.035, 0.035, 0.025, '#3b3f45', 10);
  tyre.rotation.z = Math.PI / 2;
  wheel.add(at(tyre, 0, 0.035, 0));
  return wheel;
}

/** A five-legged rolling base with a pole up to `height` (monitors, IV poles, lamps). */
function rollingStand(height: number, radius = 0.28): THREE.Group {
  const stand = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const leg = box(radius, 0.03, 0.04, DARK_METAL);
    leg.rotation.y = -angle;
    stand.add(at(leg, (Math.cos(angle) * radius) / 2, 0.08, (Math.sin(angle) * radius) / 2));
    stand.add(at(caster(), Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
  }
  stand.add(at(cylinder(0.018, 0.018, height - 0.08, METAL, 8), 0, 0.08 + (height - 0.08) / 2, 0));
  return stand;
}

// ── Beds ────────────────────────────────────────────────────────────────

export interface Bed {
  group: THREE.Group;
  pillow: THREE.Object3D;
  blanket: THREE.Object3D;
  callButton: THREE.Object3D;
  /** Local point (on the mattress) where someone sits up, facing +z. */
  seat: THREE.Vector3;
  /** Local point on the side of the bed (+x), for sitting on its edge facing +x. */
  edge: THREE.Vector3;
  /** Local top of the mattress at the foot, for things laid on the bed. */
  foot: THREE.Vector3;
}

/** A hospital bed: head at -z, foot at +z, with rails, a raised back and a call button. */
export function hospitalBed(frame = '#8fb5c4', sheet = '#f4f6f6', blanketColor = '#efcfae'): Bed {
  const group = new THREE.Group();
  const length = 2.0;
  const width = 0.95;
  const top = 0.6;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) group.add(at(caster(), x * (width / 2 - 0.08), 0, z * (length / 2 - 0.12)));
  group.add(at(box(width - 0.1, 0.1, length - 0.2, DARK_METAL), 0, 0.2, 0));
  for (const x of [-1, 1]) group.add(at(box(0.06, 0.3, 0.06, DARK_METAL), x * 0.3, 0.32, 0));
  group.add(at(box(width, 0.08, length, METAL), 0, 0.45, 0));
  // Mattress: flat at the foot, the back raised at the head.
  group.add(at(box(width - 0.06, 0.12, length * 0.58, sheet), 0, top - 0.06, length * 0.2));
  const back = new THREE.Group();
  back.position.set(0, top - 0.06, -length * 0.08);
  back.rotation.x = 0.45;
  back.add(at(box(width - 0.06, 0.12, length * 0.42, sheet), 0, 0, -length * 0.21));
  const pillow = mesh(new THREE.BoxGeometry(width * 0.62, 0.12, 0.34), toon('#ffffff'));
  pillow.scale.y = 0.9;
  back.add(at(pillow, 0, 0.1, -length * 0.3));
  group.add(back);
  // Headboard and footboard panels.
  group.add(at(box(width + 0.04, 0.55, 0.06, frame), 0, 0.75, -length / 2));
  group.add(at(box(width + 0.04, 0.35, 0.06, frame), 0, 0.62, length / 2));
  // Side rails along the upper half.
  for (const x of [-1, 1]) {
    const rail = box(0.04, 0.22, length * 0.38, frame);
    group.add(at(rail, x * (width / 2 + 0.02), top + 0.08, -length * 0.18));
  }
  const blanket = box(width - 0.02, 0.06, 0.5, blanketColor);
  group.add(at(blanket, 0, top + 0.03, length / 2 - 0.35));
  // The call button: a little remote clipped to the right rail.
  const callButton = new THREE.Group();
  callButton.add(box(0.06, 0.13, 0.03, '#e9e6df'));
  callButton.add(at(cylinder(0.018, 0.018, 0.012, '#e05d4f', 12), 0, 0.03, 0.018).rotateX(Math.PI / 2));
  callButton.position.set(width / 2 + 0.06, top + 0.06, -length * 0.08);
  group.add(callButton);
  return {
    group,
    pillow,
    blanket,
    callButton,
    seat: new THREE.Vector3(0, top, length * 0.05),
    edge: new THREE.Vector3(width / 2 - 0.05, top, length * 0.05),
    foot: new THREE.Vector3(0, top, length / 2 - 0.3),
  };
}

/** The delivery bed: like a hospital bed, a little higher, teal, with hand grips. */
export function deliveryBed(): Bed {
  const bed = hospitalBed('#6fb3a8', '#eef6f4', '#cfe5df');
  bed.group.scale.set(1, 1.05, 0.96);
  for (const x of [-1, 1]) {
    const grip = new THREE.Group();
    grip.add(at(cylinder(0.015, 0.015, 0.2, METAL, 8), 0, 0.1, 0));
    const handle = cylinder(0.022, 0.022, 0.14, '#3c5e74', 8);
    handle.rotation.x = Math.PI / 2;
    grip.add(at(handle, 0, 0.2, 0.05));
    grip.position.set(x * 0.52, 0.62, 0.15);
    bed.group.add(grip);
  }
  return bed;
}

// ── Machines and stands ─────────────────────────────────────────────────

export interface Monitor {
  group: THREE.Group;
  /** The blood-pressure cuff hanging from it. */
  cuff: THREE.Object3D;
  setOn(on: boolean): void;
  /** A contraction: the lower curve rises and falls over a few seconds. */
  contraction(): void;
}

/** The fetal monitor on a rolling stand: heartbeat on top, contractions below. */
export function monitor(): Monitor {
  const group = rollingStand(1.25);
  const screenBox = box(0.5, 0.38, 0.16, '#e7e9ea');
  group.add(at(screenBox, 0, 1.38, 0));
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  group.add(at(mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false }), 0, 1.39, 0.081));
  group.add(at(box(0.3, 0.06, 0.14, '#d5d9dc'), 0, 1.16, 0));
  // The blood-pressure cuff hangs off a hook on the side.
  const cuff = new THREE.Group();
  const band = box(0.1, 0.22, 0.05, '#3e5f8a');
  cuff.add(band);
  const hose = cylinder(0.008, 0.008, 0.3, '#2f3540', 6);
  cuff.add(at(hose, 0.02, 0.24, 0));
  cuff.position.set(0.3, 1.1, 0);
  group.add(cuff);

  let on = false;
  let contractionStart = -100;
  let time = 0;
  let lastDraw = -1;
  const draw = () => {
    ctx.fillStyle = '#10202a';
    ctx.fillRect(0, 0, 256, 192);
    if (!on) {
      ctx.fillStyle = '#2d4a3c';
      ctx.beginPath();
      ctx.arc(232, 172, 5, 0, Math.PI * 2);
      ctx.fill();
      texture.needsUpdate = true;
      return;
    }
    // Heartbeat: a wandering line around 140 bpm, with the number and a heart.
    const beat = 138 + Math.round(Math.sin(time * 0.7) * 4);
    ctx.fillStyle = '#7cf0a2';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(String(beat), 14, 42);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('FHR', 100, 26);
    ctx.fillStyle = Math.sin(time * 14) > 0 ? '#ff7a7a' : '#a34848';
    ctx.font = '26px sans-serif';
    ctx.fillText('♥', 100, 50);
    ctx.strokeStyle = '#7cf0a2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const t = time * 2 + x * 0.05;
      const y = 82 + Math.sin(t) * 6 + Math.sin(t * 2.7) * 3;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Contractions: a baseline with a hump that scrolls in from the right.
    ctx.fillStyle = '#ffb35c';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('TOCO', 14, 124);
    ctx.strokeStyle = '#ffb35c';
    ctx.beginPath();
    const since = time - contractionStart;
    for (let x = 0; x <= 256; x += 4) {
      // The newest moment is on the right; each pixel back is a little earlier.
      const momentAgo = (256 - x) / 40;
      const age = since - momentAgo;
      const hump = age > 0 && age < 5 ? Math.sin((age / 5) * Math.PI) : 0;
      const y = 178 - 8 - hump * 44 + Math.sin(time * 1.3 + x * 0.1) * 1.5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    texture.needsUpdate = true;
  };
  draw();
  onFrame((now) => {
    time = now;
    // A screen at ~12 fps is plenty, and keeps the canvas upload cheap.
    if (on && now - lastDraw > 0.08) {
      lastDraw = now;
      draw();
    }
  });

  return {
    group,
    cuff,
    setOn(value) {
      on = value;
      draw();
    },
    contraction() {
      contractionStart = time;
    },
  };
}

/** An IV pole with a bag and a line hanging down. */
export function ivPole(): THREE.Group {
  const pole = rollingStand(2.0, 0.24);
  for (const side of [-1, 1]) {
    const hook = cylinder(0.008, 0.008, 0.16, METAL, 6);
    hook.rotation.z = side * 1.1;
    pole.add(at(hook, side * 0.07, 1.98, 0));
  }
  const bag = mesh(new THREE.CapsuleGeometry(0.07, 0.16, 4, 10), toon('#dcecf5'));
  bag.scale.z = 0.45;
  pole.add(at(bag, 0.12, 1.74, 0));
  pole.add(at(box(0.08, 0.06, 0.012, '#f2f2f2'), 0.12, 1.74, 0.033));
  pole.add(at(cylinder(0.014, 0.014, 0.08, '#e6f2f7', 8), 0.12, 1.57, 0));
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.12, 1.53, 0), new THREE.Vector3(0.16, 1.2, 0.05), new THREE.Vector3(0.22, 0.95, 0.2), new THREE.Vector3(0.3, 0.9, 0.45)]);
  pole.add(mesh(new THREE.TubeGeometry(curve, 16, 0.006, 5), toon('#eef4f6'), { castShadow: false }));
  return pole;
}

export function birthingBall(color = '#9d8fd0'): THREE.Group {
  const ball = new THREE.Group();
  ball.add(at(sphere(0.32, color, 24, 18), 0, 0.32, 0));
  return ball;
}

export function wheelchair(): THREE.Group {
  const chair = new THREE.Group();
  const seat = '#3d6b8c';
  chair.add(at(box(0.46, 0.05, 0.44, seat), 0, 0.5, 0));
  const back = box(0.46, 0.45, 0.04, seat);
  back.rotation.x = -0.12;
  chair.add(at(back, 0, 0.75, -0.23));
  for (const side of [-1, 1]) {
    // Big wheel with a hand rim, the small front caster, armrest and push handle.
    const wheel = mesh(new THREE.TorusGeometry(0.29, 0.025, 8, 28), toon('#30343a'));
    wheel.rotation.y = Math.PI / 2;
    chair.add(at(wheel, side * 0.28, 0.31, -0.06));
    const rim = mesh(new THREE.TorusGeometry(0.25, 0.008, 6, 24), toon(METAL));
    rim.rotation.y = Math.PI / 2;
    chair.add(at(rim, side * 0.31, 0.31, -0.06));
    for (let i = 0; i < 3; i++) {
      const spoke = cylinder(0.006, 0.006, 0.56, METAL, 4);
      spoke.rotation.x = (i / 3) * Math.PI;
      chair.add(at(spoke, side * 0.28, 0.31, -0.06));
    }
    chair.add(at(caster(), side * 0.2, 0, 0.26));
    chair.add(at(box(0.04, 0.04, 0.4, DARK_METAL), side * 0.25, 0.7, 0));
    chair.add(at(box(0.03, 0.5, 0.03, METAL), side * 0.24, 0.5, -0.24));
    const handle = cylinder(0.02, 0.02, 0.12, '#2e3238', 8);
    handle.rotation.x = Math.PI / 2;
    chair.add(at(handle, side * 0.24, 0.98, -0.3));
    // Footrest.
    chair.add(at(box(0.16, 0.02, 0.12, DARK_METAL), side * 0.1, 0.12, 0.34));
  }
  return chair;
}

/** The overhead heater, tray and towel the newborn is warmed on. */
export function babyWarmer(): { group: THREE.Group; towel: THREE.Object3D; spot: THREE.Vector3 } {
  const group = new THREE.Group();
  group.add(at(box(0.7, 0.75, 0.5, '#e4e9ec'), 0, 0.375, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) group.add(at(caster(), x * 0.3, 0, z * 0.2));
  group.add(at(box(0.74, 0.08, 0.56, '#f7fafb'), 0, 0.8, 0));
  for (const side of [-1, 1]) group.add(at(box(0.74, 0.12, 0.02, '#d8e8ef'), 0, 0.88, side * 0.28));
  group.add(at(cylinder(0.025, 0.025, 1.2, METAL, 8), 0.34, 1.4, -0.26));
  const hood = box(0.5, 0.08, 0.36, '#dfe5e8');
  group.add(at(hood, 0.14, 2.0, -0.06));
  group.add(at(mesh(new THREE.BoxGeometry(0.4, 0.02, 0.26), glow('#ffb37a'), { castShadow: false }), 0.14, 1.955, -0.06));
  const towel = box(0.32, 0.05, 0.22, '#fdfbf6');
  group.add(at(towel, -0.18, 0.87, 0.05));
  return { group, towel, spot: new THREE.Vector3(0.1, 0.86, 0) };
}

/** A big round surgical light on a floor stand, its arm reaching over toward +z. */
export function surgicalLight(): THREE.Group {
  const lamp = rollingStand(2.2, 0.32);
  const arm = box(0.06, 0.06, 1.0, '#d9dde1');
  lamp.add(at(arm, 0, 2.2, 0.45));
  const head = new THREE.Group();
  head.add(cylinder(0.32, 0.28, 0.12, '#eef1f3', 24));
  head.add(at(mesh(new THREE.CircleGeometry(0.24, 24), glow('#fffbe9'), { castShadow: false }), 0, -0.061, 0).rotateX(Math.PI / 2));
  head.add(at(cylinder(0.05, 0.05, 0.08, '#b8c0c6', 10), 0, -0.07, 0));
  head.rotation.x = 0.25;
  head.position.set(0, 2.05, 0.95);
  lamp.add(head);
  return lamp;
}

/** A steel cart with its top covered by a blue drape (nothing sharp on show). */
export function coveredCart(drape = '#6f9fd1'): THREE.Group {
  const cart = new THREE.Group();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    cart.add(at(caster(), x * 0.27, 0, z * 0.18));
    cart.add(at(cylinder(0.014, 0.014, 0.82, METAL, 6), x * 0.27, 0.48, z * 0.18));
  }
  cart.add(at(box(0.62, 0.03, 0.44, METAL), 0, 0.35, 0));
  cart.add(at(box(0.64, 0.04, 0.46, METAL), 0, 0.88, 0));
  const cloth = box(0.66, 0.08, 0.48, drape);
  cart.add(at(cloth, 0, 0.94, 0));
  for (const side of [-1, 1]) cart.add(at(box(0.66, 0.16, 0.012, drape), 0, 0.86, side * 0.245));
  return cart;
}

export function stool(): THREE.Group {
  const seat = rollingStand(0.5, 0.22);
  seat.add(at(cylinder(0.2, 0.2, 0.08, '#4a5a6a', 18), 0, 0.54, 0));
  return seat;
}

/** A box of gloves in a wall holder (mount it on a wall, back toward the wall). */
export function glovesBox(): THREE.Group {
  const holder = new THREE.Group();
  holder.add(at(box(0.28, 0.16, 0.13, '#cfd6db'), 0, 0, 0.065));
  holder.add(at(box(0.25, 0.12, 0.12, '#7d6cc6'), 0, 0.01, 0.075));
  const glove = sphere(0.035, '#b7a9ec', 8, 6);
  glove.scale.set(1.4, 0.6, 1);
  holder.add(at(glove, 0, 0.08, 0.08));
  return holder;
}

/** A big plastic cup with a lid and straw: ice chips. */
export function iceChipsCup(): THREE.Group {
  const cup = new THREE.Group();
  cup.add(at(cylinder(0.055, 0.045, 0.16, '#f5f1e8', 14), 0, 0.08, 0));
  cup.add(at(cylinder(0.058, 0.058, 0.015, '#d9534f', 14), 0, 0.165, 0));
  const straw = cylinder(0.006, 0.006, 0.12, '#f0a04b', 6);
  straw.rotation.z = 0.2;
  cup.add(at(straw, 0.01, 0.22, 0));
  return cup;
}

// ── Nursery ─────────────────────────────────────────────────────────────

export interface Scale {
  group: THREE.Group;
  /** Where a baby lies on it. */
  spot: THREE.Vector3;
  show(reading: string): void;
}

export function babyScale(): Scale {
  const group = new THREE.Group();
  group.add(at(box(0.42, 0.08, 0.3, '#eef1f2'), 0, 0.04, 0));
  const tray = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 18, 1, true, Math.PI / 2, Math.PI), toon('#f7fafb', { side: THREE.DoubleSide }));
  tray.rotation.z = Math.PI / 2;
  group.add(at(tray, 0, 0.2, 0.02));
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 40;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const show = (reading: string) => {
    ctx.fillStyle = '#a9c8a0';
    ctx.fillRect(0, 0, 128, 40);
    ctx.fillStyle = '#1f2d24';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(reading, 64, 29);
    texture.needsUpdate = true;
  };
  show('0.0 lb');
  group.add(at(box(0.2, 0.08, 0.04, '#d9dee1'), 0, 0.045, 0.16));
  group.add(at(mesh(new THREE.PlaneGeometry(0.17, 0.055), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false }), 0, 0.045, 0.181));
  return { group, spot: new THREE.Vector3(0, 0.12, 0.02), show };
}

export function measuringTape(): THREE.Group {
  const tape = new THREE.Group();
  const coil = cylinder(0.05, 0.05, 0.035, '#f2c94c', 16);
  tape.add(at(coil, 0, 0.018, 0));
  tape.add(at(cylinder(0.02, 0.02, 0.037, '#d6a83a', 10), 0, 0.018, 0));
  tape.add(at(box(0.16, 0.004, 0.02, '#f6dd7d'), 0.12, 0.004, 0));
  return tape;
}

export interface FootprintCard {
  group: THREE.Group;
  setPrinted(printed: boolean): void;
}

export function footprintCard(): FootprintCard {
  const group = new THREE.Group();
  group.add(at(box(0.24, 0.006, 0.18, '#fdfbf7'), 0, 0.003, 0));
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 120;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const foot = (x: number, flip: number) => {
    ctx.save();
    ctx.translate(x, 70);
    ctx.scale(flip, 1);
    ctx.beginPath();
    ctx.ellipse(0, 10, 11, 22, 0.15, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(-9 + i * 4.5, -17 + Math.abs(i - 1) * 1.5, 2.8 - i * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  const setPrinted = (printed: boolean) => {
    ctx.fillStyle = '#fdfbf7';
    ctx.fillRect(0, 0, 160, 120);
    ctx.strokeStyle = '#e8a7b5';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 150, 110);
    ctx.fillStyle = '#9a8f86';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('My First Footprints', 80, 26);
    if (printed) {
      ctx.fillStyle = '#3a3f55';
      foot(58, 1);
      foot(102, -1);
    }
    texture.needsUpdate = true;
  };
  setPrinted(false);
  const face = mesh(new THREE.PlaneGeometry(0.22, 0.165), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false });
  face.rotation.x = -Math.PI / 2;
  group.add(at(face, 0, 0.0065, 0));
  return { group, setPrinted };
}

export function inkPad(): THREE.Group {
  const pad = new THREE.Group();
  pad.add(at(box(0.12, 0.025, 0.08, '#4a5878'), 0, 0.0125, 0));
  pad.add(at(box(0.1, 0.004, 0.06, '#1f2433'), 0, 0.027, 0));
  return pad;
}

export function thermometer(): THREE.Group {
  const stick = new THREE.Group();
  const body = cylinder(0.012, 0.016, 0.14, '#f2f4f6', 8);
  body.rotation.z = Math.PI / 2;
  stick.add(at(body, 0, 0.016, 0));
  stick.add(at(box(0.04, 0.004, 0.018, '#88b8d8'), -0.02, 0.031, 0));
  stick.add(at(sphere(0.008, METAL, 6, 4), 0.075, 0.016, 0));
  return stick;
}

export function stethoscope(): THREE.Group {
  const scope = new THREE.Group();
  const loop = mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 20), toon('#2f3542'));
  loop.rotation.x = Math.PI / 2;
  scope.add(at(loop, 0, 0.008, 0));
  const tube = cylinder(0.007, 0.007, 0.16, '#2f3542', 6);
  tube.rotation.z = Math.PI / 2;
  scope.add(at(tube, 0.16, 0.008, 0));
  scope.add(at(cylinder(0.03, 0.03, 0.015, METAL, 14), 0.25, 0.008, 0));
  return scope;
}

export interface Bassinet {
  group: THREE.Group;
  spot: THREE.Vector3;
}

/** A clear-sided hospital bassinet on a little cart, with a name card at the foot. */
export function bassinet(card = '#f6c1cf'): Bassinet {
  const group = new THREE.Group();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    group.add(at(caster(), x * 0.2, 0, z * 0.32));
    group.add(at(cylinder(0.014, 0.014, 0.62, METAL, 6), x * 0.2, 0.38, z * 0.32));
  }
  group.add(at(box(0.44, 0.03, 0.7, '#dfe3e6'), 0, 0.25, 0));
  group.add(at(box(0.46, 0.03, 0.72, METAL), 0, 0.69, 0));
  const plastic = toon('#d7e9f3');
  group.add(at(mesh(new THREE.BoxGeometry(0.42, 0.02, 0.68), plastic), 0, 0.715, 0));
  for (const side of [-1, 1]) {
    group.add(at(mesh(new THREE.BoxGeometry(0.42, 0.26, 0.02), plastic), 0, 0.84, side * 0.34));
    group.add(at(mesh(new THREE.BoxGeometry(0.02, 0.26, 0.7), plastic), side * 0.21, 0.84, 0));
  }
  group.add(at(box(0.38, 0.04, 0.62, '#ffffff'), 0, 0.745, 0));
  group.add(at(box(0.16, 0.1, 0.01, card), 0, 0.86, 0.355));
  return { group, spot: new THREE.Vector3(0, 0.78, 0) };
}

export function changingTable(): THREE.Group {
  const tableGroup = new THREE.Group();
  tableGroup.add(at(box(1.0, 0.85, 0.55, '#e9dcc6'), 0, 0.425, 0));
  for (let i = 0; i < 2; i++) tableGroup.add(at(box(0.9, 0.3, 0.012, '#dccbb0'), 0, 0.22 + i * 0.36, 0.28));
  const pad = textTexture((ctx, w, h) => {
    ctx.fillStyle = '#f7f3ec';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bfe0d6';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 14, h);
  }, 128, 64);
  tableGroup.add(at(mesh(new THREE.BoxGeometry(0.9, 0.07, 0.5), toon('#ffffff', { map: pad })), 0, 0.885, 0));
  for (const side of [-1, 1]) tableGroup.add(at(box(0.04, 0.1, 0.5, '#e9dcc6'), side * 0.47, 0.92, 0));
  tableGroup.add(at(box(1.0, 0.1, 0.04, '#e9dcc6'), 0, 0.92, -0.25));
  return tableGroup;
}

export function rockingChair(): THREE.Group {
  const chair = new THREE.Group();
  const wood = '#a67c58';
  for (const side of [-1, 1]) {
    // The rocker: short pieces along the bottom of a big circle, seen from the side.
    for (let i = 0; i < 7; i++) {
      const angle = -0.5 + (i / 6) * 1.0;
      const piece = box(0.035, 0.035, 0.12, wood);
      piece.rotation.x = -angle;
      chair.add(at(piece, side * 0.24, 0.72 - Math.cos(angle) * 0.7, Math.sin(angle) * 0.7));
    }
    chair.add(at(box(0.04, 0.42, 0.04, wood), side * 0.24, 0.27, 0.18));
    chair.add(at(box(0.04, 0.95, 0.04, wood), side * 0.24, 0.55, -0.22));
    chair.add(at(box(0.05, 0.04, 0.44, wood), side * 0.25, 0.68, 0));
  }
  chair.add(at(box(0.5, 0.05, 0.46, wood), 0, 0.46, 0));
  chair.add(at(box(0.46, 0.06, 0.4, '#d97f6b'), 0, 0.51, 0.02));
  for (let i = 0; i < 4; i++) chair.add(at(box(0.04, 0.5, 0.025, wood), -0.15 + i * 0.1, 0.78, -0.22));
  chair.add(at(box(0.52, 0.06, 0.05, wood), 0, 1.03, -0.22));
  return chair;
}

export function diaper(): THREE.Group {
  const folded = new THREE.Group();
  folded.add(at(box(0.16, 0.035, 0.12, '#fbfbf8'), 0, 0.018, 0));
  for (const side of [-1, 1]) folded.add(at(box(0.03, 0.036, 0.04, '#8fc3e6'), side * 0.075, 0.02, -0.03));
  return folded;
}

/** A small stack of diapers. */
export function diaperStack(): THREE.Group {
  const stack = new THREE.Group();
  for (let i = 0; i < 4; i++) stack.add(at(diaper(), (i % 2) * 0.01, i * 0.036, 0));
  return stack;
}

export function wipes(): THREE.Group {
  const pack = new THREE.Group();
  const soft = box(0.2, 0.06, 0.12, '#cfe6f2');
  pack.add(at(soft, 0, 0.03, 0));
  pack.add(at(box(0.08, 0.012, 0.05, '#ffffff'), 0, 0.066, 0));
  return pack;
}

export function babyBottle(): THREE.Group {
  const bottle = new THREE.Group();
  bottle.add(at(cylinder(0.03, 0.03, 0.12, '#eef5f8', 12), 0, 0.06, 0));
  bottle.add(at(cylinder(0.027, 0.027, 0.08, '#fffdf4', 12), 0, 0.045, 0));
  bottle.add(at(cylinder(0.032, 0.032, 0.02, '#8ec5e6', 12), 0, 0.13, 0));
  bottle.add(at(cylinder(0.008, 0.016, 0.035, '#f1d5a6', 8), 0, 0.157, 0));
  return bottle;
}

export function pacifier(): THREE.Group {
  const dummy = new THREE.Group();
  const shield = cylinder(0.03, 0.03, 0.01, '#9ad1c2', 12);
  dummy.add(at(shield, 0, 0.01, 0));
  const ring = mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 14), toon('#9ad1c2'));
  dummy.add(at(ring, 0, 0.03, 0));
  return dummy;
}

/** The striped receiving blanket every hospital has, as a texture. */
function stripedTexture(base = '#f9f7f2'): THREE.CanvasTexture {
  const texture = textTexture((ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7fb1dc';
    ctx.fillRect(0, h * 0.18, w, h * 0.07);
    ctx.fillRect(0, h * 0.68, w, h * 0.07);
    ctx.fillStyle = '#ee9aae';
    ctx.fillRect(0, h * 0.27, w, h * 0.04);
    ctx.fillRect(0, h * 0.77, w, h * 0.04);
  }, 64, 64);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
const STRIPES = stripedTexture();

export function babyBlanket(): THREE.Group {
  const folded = new THREE.Group();
  folded.add(at(mesh(new THREE.BoxGeometry(0.26, 0.05, 0.2), toon('#ffffff', { map: STRIPES })), 0, 0.025, 0));
  return folded;
}

export function babyHat(color = '#f2b8c6'): THREE.Group {
  const hat = new THREE.Group();
  hat.add(at(mesh(new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(color)), 0, 0, 0));
  hat.add(at(cylinder(0.062, 0.062, 0.02, '#ffffff', 14), 0, 0.005, 0));
  hat.add(at(sphere(0.018, '#ffffff', 8, 6), 0, 0.06, 0));
  return hat;
}

// ── The baby ────────────────────────────────────────────────────────────

/** The learner's baby is the learner's own animal; the other families' newborns are others. */
export type BabyKind = 'fox' | 'rabbit' | 'bear' | 'pig' | 'cat' | 'sheep';

interface BabyLook {
  fur: string;
  ears: 'pointed' | 'long' | 'round' | 'small' | 'wool';
  /** The one lighter mark (the fox's white lower face, the bear's muzzle, the pig's snout). */
  mark?: string;
  nose: string;
}

// The same colours as the grown-up animals (world/critter.ts, world/person.ts).
const BABY_LOOKS: Record<BabyKind, BabyLook> = {
  fox: { fur: '#dd7638', ears: 'pointed', mark: '#f8efe2', nose: '#3b2a22' },
  rabbit: { fur: '#e2d3bf', ears: 'long', nose: '#e3999a' },
  bear: { fur: '#93603f', ears: 'round', mark: '#e2c39c', nose: '#3b2a22' },
  pig: { fur: '#f2b0b5', ears: 'small', mark: '#f7c6c9', nose: '#c46f7a' },
  cat: { fur: '#cdc4b9', ears: 'pointed', nose: '#e39a9a' },
  sheep: { fur: '#f1e8dc', ears: 'wool', nose: '#6b5a52' },
};

export interface Baby {
  group: THREE.Group;
  /** Wrapped in a plain towel just after birth, or swaddled in the striped blanket with a hat. */
  setLook(look: 'towel' | 'swaddle'): void;
  /** Which animal (the learner can change theirs). */
  setKind(kind: BabyKind): void;
  cry(seconds: number): void;
}

/** A newborn bundle lying on its back, head toward +z (the crown), face up. */
export function buildBaby(kind: BabyKind, hatColor = '#f2b8c6'): Baby {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const towelMaterial = toon('#fbf9f3');
  const swaddleMaterial = toon('#ffffff', { map: STRIPES });
  const bundle = mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 14), towelMaterial);
  bundle.rotation.x = Math.PI / 2;
  bundle.scale.set(1, 1, 0.8);
  inner.add(at(bundle, 0, 0.07, -0.03));
  // The head and face are rebuilt when the animal changes.
  const head = new THREE.Group();
  inner.add(head);
  // A mouth only while crying: like the grown-ups, the baby has no mouth otherwise.
  const mouth = sphere(0.011, '#8a3b36', 8, 6);
  mouth.visible = false;
  inner.add(at(mouth, 0, 0.158, 0.112));
  const hat = babyHat(hatColor);
  hat.rotation.x = 1.2;
  inner.add(at(hat, 0, 0.11, 0.18));

  const setKind = (next: BabyKind) => {
    head.clear();
    const look = BABY_LOOKS[next];
    head.add(at(sphere(0.075, look.fur, 16, 12), 0, 0.09, 0.15));
    // Closed eyes (little arcs) and a nose dot, toward the chin from the middle of the face.
    for (const side of [-1, 1]) {
      const eye = mesh(new THREE.TorusGeometry(0.011, 0.003, 4, 8, Math.PI), toon('#241c18'));
      eye.rotation.x = -Math.PI / 2 + 0.5;
      head.add(at(eye, side * 0.026, 0.16, 0.165));
    }
    if (look.mark) {
      const mark = sphere(0.036, look.mark, 12, 8);
      mark.scale.set(1.2, 0.5, 1);
      head.add(at(mark, 0, 0.152, 0.128));
    }
    if (next === 'pig') {
      head.add(at(cylinder(0.022, 0.022, 0.02, look.mark!, 12), 0, 0.165, 0.13));
    } else {
      head.add(at(sphere(0.009, look.nose, 6, 4), 0, 0.167, 0.138));
    }
    // Ears at the crown end, poking out from under a hat.
    for (const side of [-1, 1]) {
      if (look.ears === 'pointed' || look.ears === 'small') {
        const size = look.ears === 'pointed' ? 1 : 0.75;
        const ear = mesh(new THREE.ConeGeometry(0.022 * size, 0.05 * size, 8), toon(look.fur));
        ear.rotation.set(Math.PI / 2 - 0.5, 0, side * -0.4);
        head.add(at(ear, side * 0.05, 0.13, 0.205));
      } else if (look.ears === 'long') {
        const ear = mesh(new THREE.CapsuleGeometry(0.015, 0.08, 4, 8), toon(look.fur));
        ear.rotation.set(Math.PI / 2, side * 0.25, 0);
        head.add(at(ear, side * 0.035, 0.12, 0.26));
      } else if (look.ears === 'round') {
        const ear = sphere(0.024, look.fur, 10, 8);
        ear.scale.z = 0.6;
        head.add(at(ear, side * 0.055, 0.14, 0.2));
      } else {
        head.add(at(sphere(0.026, '#ffffff', 8, 6), side * 0.035, 0.145, 0.205));
      }
    }
    if (look.ears === 'wool') head.add(at(sphere(0.028, '#ffffff', 8, 6), 0, 0.155, 0.215));
    // A tiny paw by the face.
    head.add(at(sphere(0.02, look.fur, 8, 6), 0.05, 0.14, 0.09));
  };
  setKind(kind);

  let crying = 0;
  let time = 0;
  onFrame((now, delta) => {
    time = now;
    crying = Math.max(0, crying - delta);
    const wail = crying > 0 ? Math.abs(Math.sin(now * 9)) : 0;
    mouth.visible = crying > 0;
    mouth.scale.set(1.3 + wail * 0.3, 0.4 + wail * 1.6, 0.6);
    inner.rotation.z = crying > 0 ? Math.sin(now * 18) * 0.05 : 0;
    // Breathing.
    bundle.scale.y = 1 + Math.sin(time * 3) * 0.015;
  });

  const setLook = (look: 'towel' | 'swaddle') => {
    bundle.material = look === 'towel' ? towelMaterial : swaddleMaterial;
    hat.visible = look === 'swaddle';
  };
  setLook('towel');
  return {
    group,
    setLook,
    setKind,
    cry(seconds) {
      crying = seconds;
    },
  };
}

// ── Recovery room ───────────────────────────────────────────────────────

export function flowers(): THREE.Group {
  const bunch = new THREE.Group();
  bunch.add(at(cylinder(0.07, 0.05, 0.22, '#bfe3e8', 14), 0, 0.11, 0));
  const colours = ['#f28b9b', '#f6c453', '#ffffff', '#b99be8', '#f28b9b', '#f6a96b', '#ffffff'];
  colours.forEach((colour, index) => {
    const angle = (index / colours.length) * Math.PI * 2;
    const lean = 0.25 + (index % 2) * 0.12;
    const stem = cylinder(0.006, 0.006, 0.26, '#5d8f4d', 4);
    stem.rotation.set(Math.cos(angle) * lean, 0, -Math.sin(angle) * lean);
    const top = new THREE.Vector3(Math.sin(angle) * lean * 0.26, 0.22 + 0.26 * Math.cos(lean), Math.cos(angle) * lean * 0.26);
    bunch.add(at(stem, top.x / 2, 0.22 + 0.13, top.z / 2));
    for (let petal = 0; petal < 5; petal++) {
      const petalAngle = (petal / 5) * Math.PI * 2;
      bunch.add(at(sphere(0.022, colour, 6, 4), top.x + Math.cos(petalAngle) * 0.022, top.y, top.z + Math.sin(petalAngle) * 0.022));
    }
    bunch.add(at(sphere(0.014, '#f2b84b', 6, 4), top.x, top.y + 0.01, top.z));
  });
  return bunch;
}

/** A balloon on a string, tied to a weight; it bobs. */
export function balloon(color: string): THREE.Group {
  const group = new THREE.Group();
  group.add(at(cylinder(0.04, 0.05, 0.05, '#c9a54a', 10), 0, 0.025, 0));
  const float = new THREE.Group();
  const ball = sphere(0.2, color, 18, 14);
  ball.scale.y = 1.15;
  float.add(at(ball, 0, 1.35, 0));
  float.add(at(cylinder(0.025, 0.01, 0.04, color, 8), 0, 1.11, 0));
  float.add(at(cylinder(0.003, 0.003, 1.05, '#ece6da', 4), 0, 0.57, 0));
  group.add(float);
  const phase = Math.random() * 6;
  onFrame((time) => {
    float.rotation.z = Math.sin(time * 0.8 + phase) * 0.06;
    float.rotation.x = Math.sin(time * 0.6 + phase) * 0.04;
  });
  return group;
}

export function teddyBear(): THREE.Group {
  const bear = new THREE.Group();
  const fur = '#c99a6b';
  bear.add(at(sphere(0.12, fur, 12, 10), 0, 0.12, 0));
  bear.add(at(sphere(0.09, fur, 12, 10), 0, 0.29, 0.01));
  for (const side of [-1, 1]) {
    bear.add(at(sphere(0.035, fur, 8, 6), side * 0.07, 0.37, 0));
    bear.add(at(sphere(0.045, fur, 8, 6), side * 0.11, 0.15, 0.05));
    bear.add(at(sphere(0.05, fur, 8, 6), side * 0.07, 0.04, 0.09));
    bear.add(at(sphere(0.01, '#2b2321', 6, 4), side * 0.03, 0.31, 0.085));
  }
  bear.add(at(sphere(0.035, '#ead2b5', 8, 6), 0, 0.27, 0.08));
  bear.add(at(sphere(0.012, '#2b2321', 6, 4), 0, 0.28, 0.112));
  bear.add(at(box(0.14, 0.03, 0.03, '#d9534f'), 0, 0.215, 0.07));
  return bear;
}

export function breastPump(): THREE.Group {
  const pump = new THREE.Group();
  pump.add(at(box(0.16, 0.1, 0.1, '#f1f3f5'), 0, 0.05, 0));
  pump.add(at(box(0.08, 0.02, 0.003, '#7fc6b8'), 0, 0.07, 0.051));
  for (const side of [-1, 1]) {
    const funnel = mesh(new THREE.ConeGeometry(0.04, 0.06, 14, 1, true), toon('#e8f2f6', { side: THREE.DoubleSide }));
    funnel.rotation.x = Math.PI / 2;
    pump.add(at(funnel, side * 0.12, 0.05, 0.08));
    pump.add(at(cylinder(0.018, 0.018, 0.08, '#f6f2e6', 10), side * 0.12, 0.04, 0.03));
  }
  return pump;
}

export interface CarSeat {
  group: THREE.Group;
  spot: THREE.Vector3;
}

/** An infant car seat: a padded shell, a carry handle and a little canopy. */
export function carSeat(): CarSeat {
  const group = new THREE.Group();
  const shell = mesh(new THREE.SphereGeometry(0.3, 18, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#55657a', { side: THREE.DoubleSide }));
  shell.scale.set(0.75, 0.7, 1.15);
  group.add(at(shell, 0, 0.26, 0));
  const pad = mesh(new THREE.SphereGeometry(0.27, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#a9c1d6', { side: THREE.DoubleSide }));
  pad.scale.set(0.72, 0.62, 1.1);
  group.add(at(pad, 0, 0.27, 0));
  group.add(at(box(0.36, 0.06, 0.62, '#3f4a59'), 0, 0.03, 0));
  const handle = mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 24, Math.PI), toon('#3f4a59'));
  handle.rotation.y = Math.PI / 2;
  group.add(at(handle, 0, 0.27, 0.02));
  const canopy = mesh(new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI, 0, Math.PI / 2), toon('#7fa9c9', { side: THREE.DoubleSide }));
  canopy.rotation.y = Math.PI / 2;
  canopy.scale.set(0.95, 0.8, 0.85);
  group.add(at(canopy, 0, 0.27, 0.2));
  return { group, spot: new THREE.Vector3(0, 0.18, -0.06) };
}

export interface Certificate {
  group: THREE.Group;
  setName(name: string | null): void;
}

export function birthCertificate(): Certificate {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 150;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const setName = (name: string | null) => {
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, 200, 150);
    ctx.strokeStyle = '#c9a54a';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 188, 138);
    ctx.fillStyle = '#6b5a3a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px serif';
    ctx.fillText('Certificate of Birth', 100, 36);
    ctx.strokeStyle = '#b8ad97';
    ctx.lineWidth = 1.5;
    for (const y of [78, 104, 124]) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(160, y);
      ctx.stroke();
    }
    if (name) {
      ctx.fillStyle = '#2b3a67';
      ctx.font = 'italic bold 22px serif';
      ctx.fillText(name, 100, 74);
    }
    texture.needsUpdate = true;
  };
  setName(null);
  group.add(at(box(0.22, 0.004, 0.165, '#fffaf0'), 0, 0.002, 0));
  const face = mesh(new THREE.PlaneGeometry(0.21, 0.158), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false });
  face.rotation.x = -Math.PI / 2;
  group.add(at(face, 0, 0.0045, 0));
  return { group, setName };
}

/** The classic pink hospital water pitcher, with a cup. */
export function waterPitcher(): THREE.Group {
  const pitcher = new THREE.Group();
  pitcher.add(at(cylinder(0.07, 0.065, 0.2, '#e9a6b0', 14), 0, 0.1, 0));
  pitcher.add(at(cylinder(0.072, 0.072, 0.03, '#df94a0', 14), 0, 0.205, 0));
  const handle = mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), toon('#df94a0'));
  handle.rotation.z = -Math.PI / 2;
  pitcher.add(at(handle, 0.07, 0.12, 0));
  pitcher.add(at(cylinder(0.035, 0.03, 0.09, '#f3eee4', 10), -0.14, 0.045, 0.02));
  return pitcher;
}

// ── Front desk and lobby ────────────────────────────────────────────────

export interface FrontDesk {
  group: THREE.Group;
  computer: THREE.Object3D;
  sanitizer: THREE.Object3D;
  /** Local points on the counter top, on the visitor's side (+z). */
  counter: (along: number) => THREE.Vector3;
}

/** The front desk: a tall counter facing +z, with a lower work surface behind it. */
export function frontDesk(length = 2.8): FrontDesk {
  const group = new THREE.Group();
  // Kept low (0.85 m): the learner is a small animal, about a metre tall.
  const panel = box(length, 0.8, 0.12, '#d7c3a4');
  group.add(at(panel, 0, 0.4, 0.3));
  group.add(at(box(length + 0.06, 0.05, 0.4, '#f2ede3'), 0, 0.83, 0.24));
  group.add(at(box(length, 0.05, 0.62, '#efe8db'), 0, 0.72, -0.16));
  // Open behind, for the receptionist's knees: just the two ends hold the work surface up.
  for (const side of [-1, 1]) group.add(at(box(0.05, 0.7, 0.62, '#c9b393'), side * (length / 2 - 0.025), 0.35, -0.16));
  const sign = textTexture((ctx, w, h) => {
    ctx.fillStyle = '#4f9a94';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Front Desk', w / 2, 52);
    ctx.font = '26px sans-serif';
    ctx.fillText('Check-in', w / 2, 92);
  }, 320, 112);
  group.add(at(mesh(new THREE.PlaneGeometry(0.9, 0.315), new THREE.MeshBasicMaterial({ map: sign }), { castShadow: false }), 0, 0.42, 0.362));

  const computer = new THREE.Group();
  computer.add(at(box(0.5, 0.32, 0.04, '#2f3439'), 0, 0.25, 0));
  computer.add(at(mesh(new THREE.PlaneGeometry(0.46, 0.28), glow('#9cc6e0'), { castShadow: false }), 0, 0.25, -0.021).rotateY(Math.PI));
  computer.add(at(box(0.06, 0.1, 0.06, '#2f3439'), 0, 0.05, 0.02));
  computer.add(at(box(0.18, 0.015, 0.14, '#2f3439'), 0, 0.008, 0.02));
  computer.add(at(box(0.4, 0.02, 0.14, '#3b4046'), 0, 0.01, -0.22));
  computer.position.set(0.4, 0.745, -0.05);
  group.add(computer);

  const sanitizer = new THREE.Group();
  sanitizer.add(at(cylinder(0.035, 0.035, 0.14, '#e6f1f6', 12), 0, 0.07, 0));
  sanitizer.add(at(cylinder(0.012, 0.012, 0.05, '#ffffff', 8), 0, 0.165, 0));
  sanitizer.add(at(box(0.06, 0.012, 0.014, '#ffffff'), 0.02, 0.19, 0));
  sanitizer.position.set(length / 2 - 0.2, 0.855, 0.25);
  group.add(sanitizer);
  return { group, computer, sanitizer, counter: (along) => new THREE.Vector3(along, 0.855, 0.26) };
}

export function clipboardForm(): { group: THREE.Group; setSigned(signed: boolean): void } {
  const group = new THREE.Group();
  group.add(at(box(0.2, 0.008, 0.28, '#a77d52'), 0, 0.004, 0));
  group.add(at(box(0.08, 0.02, 0.03, METAL), 0, 0.014, -0.125));
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const setSigned = (signed: boolean) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 120, 160);
    ctx.fillStyle = '#4f9a94';
    ctx.fillRect(10, 10, 100, 12);
    ctx.fillStyle = '#c7ccd1';
    for (let y = 36; y < 120; y += 12) ctx.fillRect(12, y, 70 + ((y * 7) % 25), 4);
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(12, 142, 96, 2);
    if (signed) {
      ctx.strokeStyle = '#2b3a67';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(18, 138);
      ctx.bezierCurveTo(30, 118, 38, 146, 50, 130);
      ctx.bezierCurveTo(58, 120, 64, 144, 78, 128);
      ctx.lineTo(96, 134);
      ctx.stroke();
    }
    texture.needsUpdate = true;
  };
  setSigned(false);
  const paper = mesh(new THREE.PlaneGeometry(0.18, 0.24), new THREE.MeshBasicMaterial({ map: texture }), { castShadow: false });
  paper.rotation.x = -Math.PI / 2;
  group.add(at(paper, 0, 0.0095, 0.01));
  return { group, setSigned };
}

export function pen(): THREE.Group {
  const penGroup = new THREE.Group();
  const body = cylinder(0.007, 0.007, 0.14, '#2b5fa8', 8);
  body.rotation.z = Math.PI / 2;
  penGroup.add(at(body, 0, 0.008, 0));
  const tip = mesh(new THREE.ConeGeometry(0.007, 0.02, 8), toon('#d9d9d9'));
  tip.rotation.z = Math.PI / 2;
  penGroup.add(at(tip, 0.08, 0.008, 0));
  return penGroup;
}

export function insuranceCard(): THREE.Group {
  const card = new THREE.Group();
  const face = textTexture((ctx, w, h) => {
    ctx.fillStyle = '#eaf3fb';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3a78c2';
    ctx.fillRect(0, 0, w, h * 0.3);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('HEALTH PLAN', 8, 18);
    ctx.fillStyle = '#8aa1b8';
    ctx.fillRect(8, h * 0.5, w * 0.6, 6);
    ctx.fillRect(8, h * 0.7, w * 0.45, 6);
  }, 128, 80);
  card.add(at(box(0.1, 0.003, 0.064, '#eaf3fb'), 0, 0.0015, 0));
  const top = mesh(new THREE.PlaneGeometry(0.1, 0.064), new THREE.MeshBasicMaterial({ map: face }), { castShadow: false });
  top.rotation.x = -Math.PI / 2;
  card.add(at(top, 0, 0.0032, 0));
  return card;
}

/** A hospital ID bracelet: a white band with a label (laid flat, or worn). */
export function idBracelet(): THREE.Group {
  const band = new THREE.Group();
  const loop = mesh(new THREE.TorusGeometry(0.045, 0.009, 6, 18), toon('#fafafa'));
  loop.rotation.x = Math.PI / 2;
  loop.scale.set(1, 1, 1.8);
  band.add(at(loop, 0, 0.01, 0));
  band.add(at(box(0.04, 0.016, 0.022, '#9fd0e8'), 0, 0.012, 0.045));
  return band;
}

export function vendingMachine(): THREE.Group {
  const machine = new THREE.Group();
  machine.add(at(box(0.95, 1.85, 0.75, '#d65f4f'), 0, 0.925, 0));
  const shelves = textTexture((ctx, w, h) => {
    ctx.fillStyle = '#cfe7f2';
    ctx.fillRect(0, 0, w, h);
    const colours = ['#f2c94c', '#6fcf97', '#eb5757', '#56ccf2', '#bb6bd9', '#f2994a'];
    for (let row = 0; row < 5; row++) {
      ctx.fillStyle = '#9fb4be';
      ctx.fillRect(0, row * (h / 5) + h / 5 - 6, w, 6);
      for (let col = 0; col < 5; col++) {
        ctx.fillStyle = colours[(row * 2 + col) % colours.length];
        ctx.fillRect(10 + col * (w / 5), row * (h / 5) + 14, w / 5 - 20, h / 5 - 24);
      }
    }
  }, 160, 220);
  machine.add(at(mesh(new THREE.PlaneGeometry(0.6, 1.2), new THREE.MeshBasicMaterial({ map: shelves }), { castShadow: false }), -0.1, 1.15, 0.376));
  machine.add(at(box(0.16, 0.5, 0.02, '#3a3f45'), 0.35, 1.3, 0.38));
  for (let i = 0; i < 6; i++) machine.add(at(box(0.035, 0.035, 0.02, '#e0e0e0'), 0.31 + (i % 2) * 0.07, 1.42 - Math.floor(i / 2) * 0.07, 0.39));
  machine.add(at(box(0.6, 0.14, 0.02, '#2a2e33'), -0.1, 0.3, 0.38));
  return machine;
}

/** A sign with words on both faces, to stand on a post. Its front faces +z. */
export function signPlate(text: string, width = 0.9, colour = '#4f9a94'): THREE.Group {
  const plate = new THREE.Group();
  const height = width * 0.24;
  plate.add(box(width + 0.04, height + 0.04, 0.03, '#e8ecee'));
  const face = textTexture((ctx, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(h * 0.52)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  }, 384, Math.round(384 * 0.24));
  const front = mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: face }), { castShadow: false });
  // Lettered on both sides: it stands in the open, and the camera can come round either way.
  const back = front.clone();
  back.rotation.y = Math.PI;
  plate.add(at(front, 0, 0, 0.016), at(back, 0, 0, -0.016));
  return plate;
}

/** The big sign over the entrance: a red cross and HOSPITAL, on two posts. */
export function hospitalSign(): THREE.Group {
  const sign = new THREE.Group();
  const face = textTexture((ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e0483e';
    ctx.fillRect(28, h / 2 - 12, 56, 24);
    ctx.fillRect(44, h / 2 - 28, 24, 56);
    ctx.fillStyle = '#2f5d8a';
    ctx.font = 'bold 60px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOSPITAL', 108, h / 2 + 4);
  }, 420, 100);
  sign.add(at(box(3.0, 0.72, 0.12, '#dfe6ea'), 0, 0, 0));
  sign.add(at(mesh(new THREE.PlaneGeometry(2.9, 0.69), new THREE.MeshBasicMaterial({ map: face }), { castShadow: false }), 0, 0, 0.061));
  return sign;
}

export interface Ambulance {
  group: THREE.Group;
}

/** An ambulance, its length along x, nose toward +x; the light bar flashes now and then. */
export function ambulance(): Ambulance {
  const group = new THREE.Group();
  group.add(at(box(3.0, 2.0, 1.9, '#fbfbf8'), -0.55, 1.35, 0));
  group.add(at(box(1.2, 1.35, 1.85, '#fbfbf8'), 1.55, 1.03, 0));
  const hood = box(0.5, 0.5, 1.84, '#fbfbf8');
  group.add(at(hood, 2.35, 0.76, 0));
  group.add(at(box(4.6, 0.18, 1.94, '#e0483e'), 0.2, 1.0, 0));
  // Windscreen and side windows.
  const glass = toon('#5f7f9c');
  const screen = mesh(new THREE.BoxGeometry(0.04, 0.6, 1.6), glass);
  screen.rotation.z = -0.35;
  group.add(at(screen, 2.12, 1.38, 0));
  for (const side of [-1, 1]) group.add(at(mesh(new THREE.BoxGeometry(0.7, 0.45, 0.02), glass), 1.55, 1.45, side * 0.94));
  const label = textTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#e0483e';
    ctx.font = 'bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AMBULANCE', w / 2, h / 2);
  }, 420, 80);
  for (const side of [-1, 1]) {
    const text = mesh(new THREE.PlaneGeometry(2.2, 0.42), new THREE.MeshBasicMaterial({ map: label, transparent: true }), { castShadow: false });
    if (side < 0) text.rotation.y = Math.PI;
    group.add(at(text, -0.55, 1.65, side * 0.955));
  }
  // The star of life, on each side.
  const star = textTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#2f6db5';
    ctx.translate(w / 2, h / 2);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.fillRect(-9, -30, 18, 60);
    }
  }, 64, 64);
  for (const side of [-1, 1]) {
    const emblem = mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: star, transparent: true }), { castShadow: false });
    if (side < 0) emblem.rotation.y = Math.PI;
    group.add(at(emblem, -1.6, 1.15, side * 0.956));
  }
  for (const [x, z] of [[1.5, 1], [1.5, -1], [-1.3, 1], [-1.3, -1]]) {
    const tyre = cylinder(0.38, 0.38, 0.28, '#2b2e33', 16);
    tyre.rotation.x = Math.PI / 2;
    group.add(at(tyre, x, 0.38, z * 0.86));
    const hub = cylinder(0.18, 0.18, 0.3, '#b9c0c7', 12);
    hub.rotation.x = Math.PI / 2;
    group.add(at(hub, x, 0.38, z * 0.86));
  }
  const red = new THREE.MeshBasicMaterial({ color: '#ff5a4f' });
  const blue = new THREE.MeshBasicMaterial({ color: '#5aa0ff' });
  const left = mesh(new THREE.BoxGeometry(0.25, 0.14, 0.5), red, { castShadow: false });
  const right = mesh(new THREE.BoxGeometry(0.25, 0.14, 0.5), blue, { castShadow: false });
  group.add(at(left, 1.6, 1.78, -0.45), at(right, 1.6, 1.78, 0.45));
  onFrame((time) => {
    // Parked: a slow, gentle alternation rather than a full emergency flash.
    const phase = Math.sin(time * 2.4) > 0;
    red.color.set(phase ? '#ff5a4f' : '#8a3a35');
    blue.color.set(phase ? '#3a5a8a' : '#5aa0ff');
  });
  return { group };
}
