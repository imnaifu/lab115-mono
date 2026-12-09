// Runs one shopping conversation with Rosie: speaks lines, handles answers and taps in the
// scene, and triggers the world reactions (fruit into the bag, coins on the counter).

import * as THREE from 'three';
import { createRun, wrongPickReply, type Line, type Run, type Step } from './data/dialogue';
import { getWord } from './data/words';
import { prefetch, speak, stopSpeaking, type Speed } from './speech';
import { arc, bounce, tween } from './world/anim';
import type { Player } from './world/player';
import { makeFruit, type Stall } from './world/stall';
import type { Vendor } from './world/vendor';
import type { ChoiceState, DialoguePanel } from './ui/dialoguePanel';

export interface ConversationHost {
  panel: DialoguePanel;
  stall: Stall;
  vendor: Vendor;
  player: Player;
  scene: THREE.Scene;
  fruitIcons: Map<string, string>;
  shoppingList: HTMLElement;
  /** Find the scene object tagged with a word id (to bounce it as feedback). */
  findProp: (wordId: string) => THREE.Object3D | undefined;
  onEnd: () => void;
}

export class Conversation {
  private run: Run = createRun();
  private stepIndex = 0;
  private states = new Map<number, ChoiceState>();
  private lastVendorLine: Line | null = null;
  private busy = false;
  private wrongPicks = 0;
  private active = false;
  /** Bumped on every (re)start/stop so async steps from an old run stop early. */
  private generation = 0;
  private spawned: THREE.Object3D[] = [];

  constructor(private readonly host: ConversationHost) {}

  get isActive(): boolean {
    return this.active;
  }

  get isWaitingForPick(): boolean {
    return this.active && !this.busy && this.currentStep?.kind === 'pick';
  }

  private get currentStep(): Step | undefined {
    return this.run.steps[this.stepIndex];
  }

  start(): void {
    this.cleanup();
    this.generation++;
    this.run = createRun();
    // Fetch this run's recordings now so each line starts the moment it is due.
    prefetch(
      this.run.steps.flatMap((step) =>
        step.kind === 'pick'
          ? [{ text: step.line.en, who: 'vendor' as const }, { text: step.after.en, who: 'vendor' as const }]
          : [
              { text: step.line.en, who: 'vendor' as const },
              ...step.choices.flatMap((choice) => [
                { text: choice.en, who: 'learner' as const },
                ...(choice.reply ? [{ text: choice.reply.en, who: 'vendor' as const }] : []),
              ]),
            ],
      ),
    );
    this.stepIndex = 0;
    this.states = new Map();
    this.active = true;
    this.host.panel.resetLine();
    this.host.panel.open();
    this.renderShoppingList(false);
    this.host.vendor.wave();
    void this.presentStep();
  }

  stop(): void {
    this.generation++;
    this.active = false;
    stopSpeaking();
    this.host.vendor.setTalking(false);
    this.host.player.setTalking(false);
    this.host.panel.close();
    this.host.shoppingList.hidden = true;
    this.cleanup();
    this.host.onEnd();
  }

  replay(speed: Speed = 'normal'): void {
    if (this.lastVendorLine) void this.vendorSays(this.lastVendorLine, speed);
  }

  /** A prop was tapped while Rosie is waiting for the learner to hand her something. */
  handlePick(wordId: string): void {
    const step = this.currentStep;
    if (!step || step.kind !== 'pick' || this.busy) return;
    const generation = this.generation;
    if (wordId === step.targetId) {
      void this.advanceAfterPick(step, generation);
      return;
    }
    this.wrongPicks++;
    const reply = wrongPickReply(wordId, step.targetId);
    this.host.vendor.shake();
    this.host.panel.setLine(reply, true);
    void this.vendorSays(reply).then(() => {
      // After two misses, nudge: the right thing hops.
      if (generation === this.generation && this.wrongPicks >= 2) {
        const prop = this.host.findProp(step.targetId);
        if (prop) bounce(prop);
      }
    });
  }

  private async presentStep(): Promise<void> {
    const step = this.currentStep;
    if (!step) return;
    this.states = new Map();
    this.wrongPicks = 0;
    this.host.panel.setLine(step.line);
    if (step.kind === 'talk') this.renderChoices(step);
    else this.host.panel.setPickHint(step.hint);
    await this.vendorSays(step.line);
  }

  private renderChoices(step: Extract<Step, { kind: 'talk' }>): void {
    this.host.panel.setChoices(step.choices, this.states, (index) => void this.choose(index), this.busy);
  }

  private async choose(index: number): Promise<void> {
    const step = this.currentStep;
    if (!step || step.kind !== 'talk' || this.busy) return;
    const generation = this.generation;
    const choice = step.choices[index];
    this.busy = true;
    this.states.set(index, choice.correct ? 'right' : 'wrong');
    this.renderChoices(step);

    if (choice.bounceWordId) {
      const prop = this.host.findProp(choice.bounceWordId);
      if (prop) bounce(prop);
    }
    this.host.player.setTalking(true);
    await speak(choice.en, { who: 'learner' });
    this.host.player.setTalking(false);
    if (generation !== this.generation) return;

    if (!choice.correct) {
      this.host.vendor.shake();
      if (choice.reply) {
        this.host.panel.setLine(choice.reply, true);
        await this.vendorSays(choice.reply);
      }
      if (generation !== this.generation) return;
      this.busy = false;
      this.renderChoices(step);
      return;
    }

    this.host.vendor.nod();
    if (step.effect === 'pay') await this.payCoins(generation);
    if (generation !== this.generation) return;
    this.busy = false;
    await this.next(generation);
  }

  private async advanceAfterPick(step: Extract<Step, { kind: 'pick' }>, generation: number): Promise<void> {
    this.busy = true;
    this.host.vendor.nod();
    this.host.player.nod();
    this.host.panel.setLine(step.after);
    this.host.panel.clearBody();
    const speaking = this.vendorSays(step.after);
    if (step.effect === 'fill-bag') await this.fillBag(generation);
    await speaking;
    if (generation !== this.generation) return;
    this.busy = false;
    await this.next(generation);
  }

  private async next(generation: number): Promise<void> {
    this.stepIndex++;
    if (this.stepIndex >= this.run.steps.length) {
      this.finish();
      return;
    }
    if (generation !== this.generation) return;
    await this.presentStep();
  }

  private finish(): void {
    this.host.vendor.wave();
    this.renderShoppingList(true);
    const fruit = getWord(this.run.fruitId);
    this.host.panel.setDone(
      '买到了！',
      `你用英语买了 ${this.run.count} 个${fruit.zh}（${this.run.count} ${fruit.plural}），付了 ${this.run.price} 美元。再买一次会换一种水果、数量和价钱。`,
      () => this.start(),
      () => this.stop(),
    );
  }

  private async vendorSays(line: Line, speed: Speed = 'normal'): Promise<void> {
    this.lastVendorLine = line;
    this.host.vendor.setTalking(true);
    await speak(line.en, { speed, who: 'vendor' });
    this.host.vendor.setTalking(false);
  }

  private renderShoppingList(done: boolean): void {
    const icon = this.host.fruitIcons.get(this.run.fruitId) ?? '';
    const list = this.host.shoppingList;
    const items = list.querySelector('.shopping__items') as HTMLElement;
    items.replaceChildren(
      ...Array.from({ length: this.run.count }, () => {
        const image = document.createElement('img');
        image.src = icon;
        image.alt = '';
        return image;
      }),
    );
    items.classList.toggle('is-done', done);
    list.hidden = false;
  }

  // ── World effects ──────────────────────────────────────────────────

  private track<T extends THREE.Object3D>(object: T): T {
    this.spawned.push(object);
    this.host.scene.add(object);
    return object;
  }

  private cleanup(): void {
    for (const object of this.spawned) object.removeFromParent();
    this.spawned = [];
  }

  private async fillBag(generation: number): Promise<void> {
    const { stall } = this.host;
    const bag = this.track(stall.makeBag());
    stall.paperBags.getWorldPosition(bag.position);
    await arc(bag, stall.bagSpot, 0.35, 0.6);
    if (generation !== this.generation) return;
    const source = stall.fruitSources.get(this.run.fruitId);
    const start = new THREE.Vector3();
    source?.getWorldPosition(start);
    for (let i = 0; i < this.run.count; i++) {
      const fruit = this.track(makeFruit(this.run.fruitId));
      fruit.position.copy(start).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.1, (Math.random() - 0.5) * 0.1));
      const into = stall.bagSpot.clone().add(new THREE.Vector3(0, 0.22, 0));
      await arc(fruit, into, 0.45, 0.42);
      if (generation !== this.generation) return;
      // Sink it into the bag, then hide it.
      await tween(0.12, (t) => fruit.scale.setScalar(1 - t * 0.7));
      fruit.visible = false;
      bounce(bag);
    }
  }

  private async payCoins(generation: number): Promise<void> {
    const { player, stall } = this.host;
    // The player holds out a hand; the coins leave from it and land on the counter.
    await player.reach();
    if (generation !== this.generation) return;
    const from = player.handPosition(new THREE.Vector3());
    const flights: Promise<void>[] = [];
    for (let i = 0; i < this.run.price; i++) {
      const coin = this.track(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16), (stall.coins.children[0] as THREE.Mesh).material));
      coin.position.copy(from);
      // Small stacks of up to three along the counter's front-right edge, clear of the basket.
      const landing = new THREE.Vector3(1.62 - (i % 3) * 0.09, stall.coinSpot.y - 0.074 + Math.floor(i / 3) * 0.013, 0.53);
      flights.push(
        new Promise((resolve) => setTimeout(resolve, i * 140)).then(() => arc(coin, landing, 0.4, 0.55)),
      );
    }
    await Promise.all(flights);
    if (generation !== this.generation) return;
    bounce(stall.coins);
  }
}
