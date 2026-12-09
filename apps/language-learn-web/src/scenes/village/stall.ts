// Rosie's fruit stall: counter, striped awning, sign, the fruit displays and the small
// things the dialogue refers to (scale, paper bags next to it, coins, price tags).

import * as THREE from 'three';
import { onFrame } from '../../world/anim';
import { at, box, cylinder, glow, mesh, seededRandom, sphere, tag, textTexture, toon } from '../../world/toon';

const WOOD = '#a8703f';
const WOOD_DARK = '#7f5230';
const WOOD_LIGHT = '#d39b62';
const CRATE = '#c9965f';
const COUNTER_TOP = 1.03;
const RISER_TOP = COUNTER_TOP + 0.16;

// ── Single fruit (also used for thumbnails and the "into the bag" animation) ──

export function makeFruit(id: string): THREE.Group {
  const fruit = new THREE.Group();
  switch (id) {
    case 'apple': {
      const body = sphere(0.085, '#d8343c');
      body.scale.y = 0.9;
      fruit.add(body);
      fruit.add(at(cylinder(0.007, 0.009, 0.05, '#6b4423', 5), 0, 0.085, 0));
      const leaf = sphere(0.025, '#5f9e3c', 6, 4);
      leaf.scale.set(1.4, 0.3, 0.8);
      fruit.add(at(leaf, 0.025, 0.095, 0));
      break;
    }
    case 'orange': {
      fruit.add(sphere(0.085, '#f28a26'));
      fruit.add(at(sphere(0.012, '#5b8a2e', 5, 4), 0, 0.083, 0));
      break;
    }
    case 'lemon': {
      const body = sphere(0.07, '#f5d93a');
      body.scale.set(1.3, 0.85, 0.85);
      fruit.add(body);
      fruit.add(at(sphere(0.018, '#e9c82a', 6, 4), 0.09, 0, 0));
      fruit.add(at(sphere(0.016, '#e9c82a', 6, 4), -0.088, 0, 0));
      break;
    }
    case 'pear': {
      const profile = [
        [0, 0], [0.055, 0.006], [0.082, 0.04], [0.08, 0.085], [0.055, 0.125],
        [0.038, 0.16], [0.024, 0.186], [0, 0.192],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      const body = mesh(new THREE.LatheGeometry(profile, 14), toon('#b8cd45'));
      fruit.add(at(body, 0, -0.085, 0));
      fruit.add(at(cylinder(0.006, 0.008, 0.05, '#6b4423', 5), 0.004, 0.125, 0));
      break;
    }
    case 'banana': {
      // A banana is a slice of a torus: curved, thick in the middle, with a dark tip.
      const curve = mesh(new THREE.TorusGeometry(0.15, 0.032, 6, 12, 1.55), toon('#f2cf3a'));
      curve.rotation.z = -0.78 - Math.PI / 2;
      fruit.add(at(curve, 0, 0.15, 0));
      fruit.add(at(box(0.03, 0.03, 0.03, '#5a4320'), 0.106, 0.044, 0));
      fruit.add(at(box(0.025, 0.04, 0.025, '#8a7a33'), -0.104, 0.05, 0));
      break;
    }
    default:
      throw new Error(`No model for fruit ${id}`);
  }
  // Fruit is what the learner looks for, so it stays in the light even under the awning
  // (blue-tinted shade would turn lemons olive).
  fruit.traverse((child) => {
    if (child instanceof THREE.Mesh) child.receiveShadow = false;
  });
  return fruit;
}

// ── Containers ───────────────────────────────────────────────────────

function crate(width: number, height: number, depth: number, color = CRATE): THREE.Group {
  const group = new THREE.Group();
  group.add(at(box(width, 0.03, depth, color), 0, 0.015, 0));
  const slat = 0.025;
  // Two horizontal slats per side leave the gaps that read as "wooden crate".
  for (const y of [height * 0.3, height * 0.78]) {
    group.add(at(box(width, height * 0.36, slat, color), 0, y, depth / 2 - slat / 2));
    group.add(at(box(width, height * 0.36, slat, color), 0, y, -depth / 2 + slat / 2));
    group.add(at(box(slat, height * 0.36, depth, color), width / 2 - slat / 2, y, 0));
    group.add(at(box(slat, height * 0.36, depth, color), -width / 2 + slat / 2, y, 0));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    group.add(at(box(0.04, height, 0.04, WOOD_DARK), (x * (width - 0.04)) / 2, height / 2, (z * (depth - 0.04)) / 2));
  }
  return group;
}

/** Fill a rectangle with fruit in a loose grid, plus a few on top. */
function pile(id: string, columns: number, rows: number, spacing: number, top: number, random: () => number): THREE.Group {
  const group = new THREE.Group();
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const fruit = makeFruit(id);
      fruit.position.set((c - (columns - 1) / 2) * spacing, 0, (r - (rows - 1) / 2) * spacing);
      fruit.rotation.y = random() * Math.PI * 2;
      group.add(fruit);
    }
  }
  for (let i = 0; i < top; i++) {
    const fruit = makeFruit(id);
    fruit.position.set((random() - 0.5) * spacing * (columns - 1), spacing * 0.75, (random() - 0.5) * spacing * (rows - 1));
    fruit.rotation.set(random() * 0.6, random() * Math.PI * 2, random() * 0.6);
    group.add(fruit);
  }
  return group;
}

function priceTag(text: string): THREE.Group {
  const group = new THREE.Group();
  const texture = textTexture((ctx, width, height) => {
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#2f3542';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, width - 12, height - 12);
    ctx.fillStyle = '#2f3542';
    ctx.font = '800 54px Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2 + 2);
  }, 256, 128);
  const side = toon('#fffaf0');
  const card = mesh(new THREE.BoxGeometry(0.2, 0.1, 0.008), [side, side, side, side, toon('#ffffff', { map: texture }), side]);
  group.add(at(card, 0, 0.2, 0));
  group.add(at(cylinder(0.006, 0.006, 0.2, '#8a6a45', 5), 0, 0.1, -0.006));
  return group;
}

function stripedTexture(base: string, stripe: string, count: number): THREE.CanvasTexture {
  return textTexture((ctx, width, height) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = stripe;
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5) * (width / count);
      ctx.beginPath();
      // Slightly wavy stripes, like a real watermelon rind.
      ctx.moveTo(x - 6, 0);
      for (let y = 0; y <= height; y += 16) ctx.lineTo(x + Math.sin(y * 0.08 + i) * 5 - 6, y);
      for (let y = height; y >= 0; y -= 16) ctx.lineTo(x + Math.sin(y * 0.08 + i) * 5 + 6, y);
      ctx.fill();
    }
  }, 256, 128);
}

// ── The stall ────────────────────────────────────────────────────────

export interface Stall {
  group: THREE.Group;
  /** Where the filled bag sits on the counter (world space). */
  bagSpot: THREE.Vector3;
  /** Where paid coins land (world space). */
  coinSpot: THREE.Vector3;
  /** Display container per fruit id, used as the start point of fly-in animations. */
  fruitSources: Map<string, THREE.Object3D>;
  paperBags: THREE.Object3D;
  coins: THREE.Object3D;
  /** A loose bag model to animate during the dialogue. */
  makeBag: () => THREE.Group;
}

function makeBag(): THREE.Group {
  const bag = new THREE.Group();
  bag.add(at(box(0.2, 0.26, 0.13, '#d8b98c'), 0, 0.13, 0));
  bag.add(at(box(0.205, 0.035, 0.135, '#c9a676'), 0, 0.245, 0));
  return bag;
}

export function buildStall(): Stall {
  const random = seededRandom(31);
  const group = new THREE.Group();
  const fruitSources = new Map<string, THREE.Object3D>();

  // Counter, riser, posts and awning all answer to "stall".
  const frame = new THREE.Group();
  frame.add(at(box(3.2, 0.95, 1.0, WOOD), 0, 0.475, 0));
  for (const y of [0.3, 0.62]) frame.add(at(box(3.22, 0.035, 1.02, WOOD_DARK), 0, y, 0));
  frame.add(at(box(3.4, 0.08, 1.15, WOOD_LIGHT), 0, 0.99, 0));
  frame.add(at(box(3.2, 0.16, 0.44, '#b9824e'), 0, COUNTER_TOP + 0.08, -0.32));
  for (const x of [-1.62, 1.62]) {
    for (const z of [-0.5, 0.5]) frame.add(at(cylinder(0.06, 0.07, 2.75, WOOD_DARK, 8), x, 1.375, z));
  }

  const awning = new THREE.Group();
  const stripes = 7;
  const stripeWidth = 3.7 / stripes;
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 === 0 ? '#c9614c' : '#efe6d3';
    awning.add(at(box(stripeWidth, 0.04, 1.75, color), (i - (stripes - 1) / 2) * stripeWidth, 0, 0));
    // Scalloped valance hanging from the front edge.
    const scallop = mesh(new THREE.CircleGeometry(stripeWidth / 2, 12, Math.PI, Math.PI), toon(color, { side: THREE.DoubleSide }));
    awning.add(at(scallop, (i - (stripes - 1) / 2) * stripeWidth, -0.01, 0.875));
  }
  awning.rotation.x = 0.24;
  frame.add(at(awning, 0, 2.78, 0.05));
  group.add(tag(frame, 'stall', 2.9));

  // Sign on top of the awning.
  const signTexture = textTexture((ctx, width, height) => {
    ctx.fillStyle = '#fff6e0';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#7f5230';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.fillStyle = '#3d5a2a';
    ctx.font = '800 118px Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Fresh Fruit', width / 2, height / 2 + 6);
  }, 1024, 256);
  const sign = new THREE.Group();
  const signWood = toon('#c58a52');
  const board = mesh(new THREE.BoxGeometry(2.0, 0.5, 0.06), [signWood, signWood, signWood, signWood, toon('#ffffff', { map: signTexture }), signWood]);
  sign.add(at(board, 0, 0.42, 0));
  for (const x of [-0.75, 0.75]) sign.add(at(box(0.05, 0.3, 0.05, WOOD_DARK), x, 0.1, 0));
  group.add(tag(at(sign, 0, 2.93, -0.42), 'sign', 0.75));

  // ── Front row on the counter ──
  const appleCrate = at(crate(0.62, 0.2, 0.44), -1.12, COUNTER_TOP, 0.2);
  group.add(tag(appleCrate, 'crate', 0.35));
  const apples = at(pile('apple', 3, 2, 0.17, 3, random), -1.12, COUNTER_TOP + 0.13, 0.2);
  group.add(tag(apples, 'apple', 0.25));
  fruitSources.set('apple', apples);

  const bananas = new THREE.Group();
  for (let bunch = 0; bunch < 2; bunch++) {
    const cluster = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const banana = makeFruit('banana');
      banana.rotation.set(Math.PI / 2, 0, (i - 1.5) * 0.22);
      banana.position.set((i - 1.5) * 0.045, 0.035 + i * 0.012, 0);
      cluster.add(banana);
    }
    cluster.rotation.y = bunch === 0 ? 0.35 : -0.25;
    cluster.position.set(bunch === 0 ? -0.08 : 0.1, bunch * 0.05, bunch === 0 ? 0.04 : -0.06);
    bananas.add(cluster);
  }
  group.add(tag(at(bananas, -0.48, COUNTER_TOP, 0.2), 'banana', 0.3));
  fruitSources.set('banana', bananas);

  const scale = new THREE.Group();
  scale.add(at(box(0.32, 0.07, 0.26, '#5f8fa8'), 0, 0.035, 0));
  scale.add(at(box(0.16, 0.2, 0.12, '#5f8fa8'), 0, 0.17, -0.02));
  const dialTexture = textTexture((ctx, width, height) => {
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2f3542';
    ctx.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(width / 2 + Math.cos(angle) * width * 0.36, height / 2 + Math.sin(angle) * height * 0.36);
      ctx.lineTo(width / 2 + Math.cos(angle) * width * 0.44, height / 2 + Math.sin(angle) * height * 0.44);
      ctx.stroke();
    }
    ctx.strokeStyle = '#d8343c';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(width / 2, height / 2);
    ctx.lineTo(width / 2 + width * 0.22, height / 2 - height * 0.28);
    ctx.stroke();
  }, 128, 128);
  const metal = toon('#5f8fa8');
  const dial = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 20), [metal, toon('#ffffff', { map: dialTexture }), metal]);
  dial.rotation.x = Math.PI / 2;
  scale.add(at(dial, 0, 0.19, 0.06));
  scale.add(at(cylinder(0.18, 0.16, 0.025, '#c9d3d8', 20), 0, 0.29, -0.02));
  group.add(tag(at(scale, 0.18, COUNTER_TOP, 0.22), 'scale', 0.45));

  // Paper bags stand right next to the scale — the dialogue says so.
  const paperBags = new THREE.Group();
  paperBags.add(at(makeBag(), -0.06, 0, 0.02));
  const second = makeBag();
  second.rotation.y = 0.3;
  paperBags.add(at(second, 0.13, 0, -0.03));
  const folded = box(0.22, 0.02, 0.15, '#cfae7f');
  paperBags.add(at(folded, 0.03, 0.01, 0.16));
  group.add(tag(at(paperBags, 0.6, COUNTER_TOP, 0.18), 'paper-bag', 0.4));

  const basket = new THREE.Group();
  const weave = toon('#c58a45', { side: THREE.DoubleSide });
  basket.add(at(mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.2, 16, 1, true), weave), 0, 0.1, 0));
  basket.add(at(cylinder(0.2, 0.2, 0.02, '#b07a3a', 16), 0, 0.01, 0));
  const rim = mesh(new THREE.TorusGeometry(0.27, 0.018, 6, 24), toon('#a9733a'));
  rim.rotation.x = Math.PI / 2;
  basket.add(at(rim, 0, 0.2, 0));
  const handle = mesh(new THREE.TorusGeometry(0.24, 0.016, 6, 16, Math.PI), toon('#a9733a'));
  basket.add(at(handle, 0, 0.2, 0));
  group.add(tag(at(basket, 1.13, COUNTER_TOP, 0.2), 'basket', 0.55));
  const lemons = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const lemon = makeFruit('lemon');
    const angle = (i / 8) * Math.PI * 2;
    const radius = i < 6 ? 0.13 : 0.03;
    lemon.position.set(Math.cos(angle) * radius, i < 6 ? 0 : 0.07, Math.sin(angle) * radius);
    lemon.rotation.y = random() * Math.PI;
    lemons.add(lemon);
  }
  group.add(tag(at(lemons, 1.13, COUNTER_TOP + 0.17, 0.2), 'lemon', 0.2));
  fruitSources.set('lemon', lemons);

  const coins = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const coin = cylinder(0.045, 0.045, 0.012, '#e8b931', 16);
    coin.position.set((random() - 0.5) * 0.015, 0.006 + i * 0.013, (random() - 0.5) * 0.015);
    coins.add(coin);
  }
  for (let i = 0; i < 3; i++) {
    const coin = cylinder(0.045, 0.045, 0.012, '#e8b931', 16);
    coin.position.set(0.08 + i * 0.05, 0.006, 0.05 - i * 0.04);
    coins.add(coin);
  }
  group.add(tag(at(coins, 1.52, COUNTER_TOP, 0.42), 'coin', 0.2));

  // ── Back row, on the riser ──
  const orangeCrate = at(crate(0.6, 0.18, 0.38), -1.02, RISER_TOP, -0.32);
  group.add(tag(orangeCrate, 'crate', 0.35));
  const oranges = at(pile('orange', 3, 2, 0.17, 2, random), -1.02, RISER_TOP + 0.12, -0.32);
  group.add(tag(oranges, 'orange', 0.25));
  fruitSources.set('orange', oranges);

  const pearCrate = at(crate(0.52, 0.12, 0.38), -0.38, RISER_TOP, -0.32);
  group.add(tag(pearCrate, 'crate', 0.3));
  const pears = at(pile('pear', 3, 2, 0.15, 1, random), -0.38, RISER_TOP + 0.1, -0.32);
  group.add(tag(pears, 'pear', 0.3));
  fruitSources.set('pear', pears);

  const grapes = new THREE.Group();
  grapes.add(at(cylinder(0.22, 0.18, 0.025, '#eae3d2', 20), 0, 0.012, 0));
  for (let bunch = 0; bunch < 2; bunch++) {
    const cluster = new THREE.Group();
    // Rows of berries shrinking towards the tip make the classic bunch shape.
    const rows = [[0, 5], [0.05, 4], [0.1, 3], [0.145, 2], [0.18, 1]];
    for (const [offset, countInRow] of rows) {
      for (let i = 0; i < countInRow; i++) {
        const angle = (i / countInRow) * Math.PI * 2 + offset * 10;
        const radius = countInRow === 1 ? 0 : 0.012 * countInRow;
        cluster.add(at(sphere(0.032, '#7b3f8f', 8, 6), Math.cos(angle) * radius, 0.05, offset - 0.07 + Math.sin(angle) * radius * 0.4));
      }
    }
    cluster.add(at(cylinder(0.006, 0.006, 0.06, '#6b4423', 4), 0, 0.06, -0.1));
    cluster.rotation.y = bunch === 0 ? 0.5 : -0.6;
    cluster.position.set(bunch === 0 ? -0.07 : 0.08, 0, bunch === 0 ? 0.02 : -0.03);
    grapes.add(cluster);
  }
  group.add(tag(at(grapes, 0.28, RISER_TOP, -0.32), 'grapes', 0.25));

  const strawberries = new THREE.Group();
  strawberries.add(at(box(0.42, 0.08, 0.3, '#86b85a'), 0, 0.04, 0));
  for (let i = 0; i < 12; i++) {
    const berry = new THREE.Group();
    const body = mesh(new THREE.ConeGeometry(0.03, 0.06, 8), toon('#e23d4a'));
    body.rotation.x = Math.PI;
    berry.add(body);
    berry.add(at(cylinder(0.028, 0.02, 0.01, '#4f8a35', 6), 0, 0.033, 0));
    berry.position.set(((i % 4) - 1.5) * 0.085, 0.11, (Math.floor(i / 4) - 1) * 0.075);
    berry.rotation.set(random() * 0.6 - 0.3, random() * Math.PI, random() * 0.6 - 0.3);
    strawberries.add(berry);
  }
  group.add(tag(at(strawberries, 0.9, RISER_TOP, -0.3), 'strawberry', 0.25));

  // Price tags poke out of the displays. $1 each for the countable fruit, so the total
  // Rosie asks for in the dialogue matches what the learner can read on the stall.
  const tags: [string, number, number, number][] = [
    ['$1 each', -1.36, COUNTER_TOP + 0.05, 0.42],
    ['$1 each', -0.2, COUNTER_TOP, 0.45],
    ['$1 each', 1.4, COUNTER_TOP + 0.05, 0.05],
    ['$1 each', -1.3, RISER_TOP + 0.05, -0.15],
    ['$1 each', -0.6, RISER_TOP + 0.03, -0.15],
    ['$3', 0.5, RISER_TOP, -0.14],
  ];
  for (const [text, x, y, z] of tags) {
    group.add(tag(at(priceTag(text), x, y, z), 'price-tag', 0.32));
  }

  // Watermelons in a low crate on the ground, left of the counter.
  const melonCrate = at(crate(0.95, 0.24, 0.7, '#b98652'), -2.25, 0, 0.65);
  melonCrate.rotation.y = 0.25;
  group.add(tag(melonCrate, 'crate', 0.4));
  const melons = new THREE.Group();
  const rind = toon('#ffffff', { map: stripedTexture('#7fb84a', '#2f6b2c', 9) });
  for (let i = 0; i < 2; i++) {
    const melon = mesh(new THREE.SphereGeometry(0.25, 18, 12), rind);
    melon.scale.set(1.2, 0.92, 0.95);
    melon.rotation.set(0, i * 1.2 + 0.4, Math.PI / 2);
    melon.position.set(i === 0 ? -0.2 : 0.22, 0.25, i === 0 ? 0.02 : -0.05);
    melons.add(melon);
  }
  melons.rotation.y = 0.25;
  group.add(tag(at(melons, -2.25, 0.02, 0.65), 'watermelon', 0.6));

  // Lantern hanging from the front-right post, swaying a little.
  const lantern = new THREE.Group();
  lantern.add(at(box(0.3, 0.04, 0.04, WOOD_DARK), -0.15, 0.32, 0));
  lantern.add(at(cylinder(0.006, 0.006, 0.1, '#3a3a3a', 4), 0, 0.26, 0));
  const lamp = new THREE.Group();
  lamp.add(at(mesh(new THREE.ConeGeometry(0.11, 0.08, 4), toon('#3f4a52')), 0, 0.17, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) lamp.add(at(box(0.016, 0.2, 0.016, '#3f4a52'), x * 0.06, 0.04, z * 0.06));
  lamp.add(at(mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), glow('#ffd56b')), 0, 0.04, 0));
  lamp.add(at(box(0.14, 0.02, 0.14, '#3f4a52'), 0, -0.065, 0));
  lamp.children.forEach((child) => (child.castShadow = false));
  lantern.add(at(lamp, 0, 0.0, 0));
  group.add(tag(at(lantern, 1.62 + 0.3, 2.0, 0.5), 'lantern', 0.35));
  onFrame((time) => {
    lamp.rotation.z = Math.sin(time * 1.3) * 0.06;
  });

  group.updateMatrixWorld(true);
  return {
    group,
    bagSpot: new THREE.Vector3(-0.15, COUNTER_TOP, 0.32),
    coinSpot: new THREE.Vector3(1.52, COUNTER_TOP + 0.08, 0.42),
    fruitSources,
    paperBags,
    coins,
    makeBag,
  };
}
