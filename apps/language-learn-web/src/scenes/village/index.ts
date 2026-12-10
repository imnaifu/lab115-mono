// The village: a painted green with a fruit stall, where Rosie sells fruit. Builds the world
// and hands the engine its ground, colliders, camera and Rosie's conversation.

import * as THREE from 'three';
import type { ConversationScript, EffectContext } from '../../engine/conversation';
import type { BuildContext, BuiltScene, SceneDefinition } from '../../engine/scene';
import { getWord } from '../../data/words';
import { arc, bounce, tween } from '../../world/anim';
import type { BoxCollider, CircleCollider, Ground } from '../../world/player';
import { h } from '../../ui/dom';
import { content } from './content';
import { createRun, taskFruit, VENDOR_ID, VENDOR_NAME, type Run } from './dialogue';
import { buildEnvironment, PATH_HALF_WIDTH, pathZ } from './environment';
import { buildGrass } from './grass';
import { renderFruitIcons } from './icons';
import { makeFruit, buildStall, type Stall } from './stall';
import { isWalkable, terrainHeight, terrainWordAt, VILLAGE_CENTER, WALK_RADIUS } from './terrain';
import { buildForest } from './trees';
import { buildVendor } from './vendor';
import { buildVillage } from './village';

const ROSIE_POSITION = new THREE.Vector3(0, 0, -0.95);
// Where the player stands to talk: in front of the counter, a little to the left, so the
// camera can look over their shoulder at Rosie and still see the whole counter.
const TALK_SPOT = new THREE.Vector3(-0.95, 0, 1.4);

const ground: Ground = {
  heightAt: terrainHeight,
  isWalkable,
  wordAt: terrainWordAt,
  // A soft edge to the world: the village green and the near hills.
  confine(position) {
    const fromCenterX = position.x - VILLAGE_CENTER.x;
    const fromCenterZ = position.z - VILLAGE_CENTER.y;
    const fromCenter = Math.hypot(fromCenterX, fromCenterZ);
    if (fromCenter > WALK_RADIUS) {
      position.x = VILLAGE_CENTER.x + (fromCenterX / fromCenter) * WALK_RADIUS;
      position.z = VILLAGE_CENTER.y + (fromCenterZ / fromCenter) * WALK_RADIUS;
    }
  },
};

function build(context: BuildContext): BuiltScene {
  const { quality, scene, overlay, player, camera } = context;
  const grassRadius = quality === 'high' ? 30 : 24;
  const environment = buildEnvironment(scene, quality, grassRadius);
  scene.add(buildForest(quality));
  const stall = buildStall();
  scene.add(stall.group);
  const village = buildVillage();
  scene.add(village.group);

  const circles: CircleCollider[] = [...village.colliders, { x: -2.25, z: 0.65, radius: 0.6 }];
  // The counter, with Rosie's space behind it.
  const boxes: BoxCollider[] = [{ minX: -1.78, maxX: 1.78, minZ: -1.35, maxZ: 0.6 }];

  const playerHead = new THREE.Vector3();
  const vendor = buildVendor(() => {
    // Rosie looks at the player when they are close or talking to her, else at the camera.
    playerHead.copy(player.position).setY(player.position.y + player.eyeHeight);
    return context.isTalking() || playerHead.distanceTo(ROSIE_POSITION) < 6 ? playerHead : camera.position;
  });
  vendor.group.position.copy(ROSIE_POSITION);
  scene.add(vendor.group);

  overlay.fog = scene.fog;
  const grass = buildGrass(quality, {
    radius: grassRadius,
    isBlocked: (x, z) =>
      Math.abs(z - pathZ(x)) < PATH_HALF_WIDTH * 1.15 ||
      village.obstacles.some((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius),
  });
  overlay.add(grass.mesh);

  const shopping = new ShoppingList(context.ui);

  return {
    ground,
    circles,
    boxes,
    spawn: { x: 1.6, z: 7.4, facing: Math.PI + 0.2 },
    // High above the village; the camera flies down behind the player on entering.
    startCamera: new THREE.Vector3(16, 13, 26),
    camera: {
      back: 5.2,
      up: 1.6,
      side: 1.0,
      minDistance: 2.5,
      maxDistance: 14,
      minPolarAngle: 0.25,
      maxPolarAngle: 1.5,
      // Narrow (portrait) screens get a wider view so the stall still fits.
      fov: { landscape: 42, portrait: 58 },
    },
    labelAtHit: new Map([
      ['grass', 0.35], ['path', 0.35], ['stall', 0.35], ['house', 0.35], ['roof', 0.35], ['fence', 0.35], ['tree', 0.35],
      ['mountain', 2], ['cloud', 2], ['hill', 1.5], ['cliff', 1.5],
    ]),
    noBounce: new Set(['grass', 'path', 'mountain', 'cloud', 'hill', 'cliff', 'stall', 'house', 'roof', 'well', 'fence', 'tree']),
    groundWords: new Set(['grass', 'path']),
    npcs: [
      {
        id: VENDOR_ID,
        rig: vendor,
        position: ROSIE_POSITION,
        talkSpot: TALK_SPOT,
        route: ({ x, z }) =>
          // From behind or beside the stall, go round its corner first instead of into it.
          z < 0.95 && Math.abs(x) < 2.8 ? [new THREE.Vector3(x >= 0 ? 2.5 : -2.5, 0, 1.5)] : [],
        talkCamera: (portrait) =>
          // Portrait screens are narrow: come round further behind the player so both fit.
          // Kept low: the player is a small animal, and the dialogue panel covers the bottom.
          portrait
            ? { position: new THREE.Vector3(0.1, 2.6, 6.4), target: new THREE.Vector3(-0.15, 0.3, -0.2) }
            : { position: new THREE.Vector3(1.45, 1.95, 4.9), target: new THREE.Vector3(-0.3, 0.85, -0.35) },
        bubble: `Talk to ${VENDOR_NAME}`,
        conversation: (task) => shoppingTrip(createRun(task && taskFruit(task.id)), stall, shopping),
      },
    ],
    update: () => {
      environment.followShadow(player.position);
      grass.setPusher(player.position);
    },
  };
}

/** The shopping list in the corner: the fruit to buy, as pictures only. */
class ShoppingList {
  private readonly element: HTMLElement;
  private readonly items: HTMLElement;
  private icons: Map<string, string> | null = null;

  constructor(ui: HTMLElement) {
    this.items = h('div', { class: 'shopping__items' });
    this.element = h(
      'aside',
      { class: 'shopping', hidden: true, 'aria-label': 'Shopping list' },
      h('p', { class: 'shopping__title' }, 'Shopping list'),
      this.items,
      h('div', { class: 'shopping__check' }, '✓ Got it all'),
    );
    ui.append(this.element);
  }

  show(run: Run, done: boolean): void {
    // Rendered on first use: it needs a WebGL context of its own for a moment.
    this.icons ??= renderFruitIcons(['apple', 'banana', 'orange', 'lemon', 'pear']);
    const icon = this.icons.get(run.fruitId) ?? '';
    this.items.replaceChildren(...Array.from({ length: run.count }, () => h('img', { src: icon, alt: '' })));
    this.items.classList.toggle('is-done', done);
    this.element.hidden = false;
  }

  hide(): void {
    this.element.hidden = true;
  }
}

function shoppingTrip(run: Run, stall: Stall, shopping: ShoppingList): ConversationScript {
  const fruit = getWord(run.fruitId);
  return {
    steps: run.steps,
    effects: {
      'fill-bag': (effect) => fillBag(effect, run, stall),
      pay: (effect) => payCoins(effect, run, stall),
    },
    done: {
      title: 'You got it!',
      text: `You bought ${run.count} ${fruit.plural} in English and paid ${run.price} dollars. Do it again and the number and price change.`,
      leave: 'Back to the village',
      again: 'Do it again',
      onward: true,
    },
    taskDetail: { fruit: run.fruitId, count: run.count, price: run.price },
    onStart: () => shopping.show(run, false),
    onFinish: () => shopping.show(run, true),
    onStop: () => shopping.hide(),
  };
}

async function fillBag({ current, track }: EffectContext, run: Run, stall: Stall): Promise<void> {
  const bag = track(stall.makeBag());
  stall.paperBags.getWorldPosition(bag.position);
  await arc(bag, stall.bagSpot, 0.35, 0.6);
  if (!current()) return;
  const source = stall.fruitSources.get(run.fruitId);
  const start = new THREE.Vector3();
  source?.getWorldPosition(start);
  for (let i = 0; i < run.count; i++) {
    const fruit = track(makeFruit(run.fruitId));
    fruit.position.copy(start).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.1, (Math.random() - 0.5) * 0.1));
    const into = stall.bagSpot.clone().add(new THREE.Vector3(0, 0.22, 0));
    await arc(fruit, into, 0.45, 0.42);
    if (!current()) return;
    // Sink it into the bag, then hide it.
    await tween(0.12, (t) => fruit.scale.setScalar(1 - t * 0.7));
    fruit.visible = false;
    bounce(bag);
  }
}

async function payCoins({ current, track, player }: EffectContext, run: Run, stall: Stall): Promise<void> {
  // The player holds out a hand; the coins leave from it and land on the counter.
  await player.reach();
  if (!current()) return;
  const from = player.handPosition(new THREE.Vector3());
  const flights: Promise<void>[] = [];
  for (let i = 0; i < run.price; i++) {
    const coin = track(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16), (stall.coins.children[0] as THREE.Mesh).material));
    coin.position.copy(from);
    // Small stacks of up to three along the counter's front-right edge, clear of the basket.
    const landing = new THREE.Vector3(1.62 - (i % 3) * 0.09, stall.coinSpot.y - 0.074 + Math.floor(i / 3) * 0.013, 0.53);
    flights.push(new Promise((resolve) => setTimeout(resolve, i * 140)).then(() => arc(coin, landing, 0.4, 0.55)));
  }
  await Promise.all(flights);
  if (!current()) return;
  bounce(stall.coins);
}

const village: SceneDefinition = {
  content,
  intro: {
    title: ['English', ' Village'],
    sub: 'Learn English in a little village. No lessons: just tap whatever you see.',
    steps: [
      'Tap the ground to walk there (or use WASD on a computer); drag, or swipe with two fingers on a trackpad, to look around',
      'Tap anything to hear its English name, see what it means, and save it as a card',
      `Pick a task in the list at the top left, then tap ${VENDOR_NAME} at the stall and buy that fruit in English`,
    ],
    enter: 'Enter the village',
  },
  canvasLabel: '3D village: tap the ground to walk, tap anything to hear its English name',
  build,
};

export default village;
