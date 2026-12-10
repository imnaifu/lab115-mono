// Plays one conversation with someone in the scene: speaks lines, handles answers and taps in
// the scene, and runs the scene's world reactions (fruit into a bag, coins on the counter).
// The lines and reactions come from the scene (a ConversationScript); this is the same for all.

import * as THREE from 'three';
import { prefetch, speak, stopSpeaking, type Speed } from '../speech';
import { bounce } from '../world/anim';
import type { Player } from '../world/player';
import type { ChoiceState, DialoguePanel } from '../ui/dialoguePanel';
import { wrongPickReply, type Choice, type Line, type Step } from './dialogue';
import type { NpcRig } from './scene';

export interface EffectContext {
  /** False once the conversation was left or restarted: stop animating then. */
  current(): boolean;
  /** Add a temporary object to the scene; it is removed when the conversation ends. */
  track<T extends THREE.Object3D>(object: T): T;
  player: Player;
  /** The answer that led here, for a talk step's effect (which name was picked). */
  choice?: Choice;
}

export interface ConversationScript {
  steps: Step[];
  /** World reactions the steps name in `effect`. */
  effects?: Record<string, (context: EffectContext) => Promise<void>>;
  /** The end card. `again` is the label of a button to have the conversation once more;
   *  `onward` makes leaving the main button (the story goes on) rather than `again`. */
  done: { title: string; text: string; leave: string; again?: string; onward?: boolean };
  /** What this run asked for (which fruit, how many…), stored with the task's completion. */
  taskDetail?: unknown;
  onStart?(): void;
  onFinish?(): void;
  /** The learner left (finished or not). */
  onStop?(): void;
}

export interface Speaker {
  rig: NpcRig;
  name: string;
  voice: string;
}

export interface ConversationHost {
  panel: DialoguePanel;
  player: Player;
  scene: THREE.Scene;
  /** An NPC in the scene by id. */
  speaker(id: string): Speaker | undefined;
  /** Find the scene object tagged with a word id (to bounce it as feedback). */
  findProp: (wordId: string) => THREE.Object3D | undefined;
  onEnd: () => void;
}

export class Conversation {
  private npcId = '';
  private makeScript: (() => ConversationScript) | null = null;
  private script: ConversationScript | null = null;
  private stepIndex = 0;
  private states = new Map<number, ChoiceState>();
  private lastLine: { line: Line; who: string } | null = null;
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

  /** Who the learner is talking to, while a conversation is on. */
  get partner(): string | null {
    return this.active ? this.npcId : null;
  }

  get isWaitingForPick(): boolean {
    return this.active && !this.busy && this.currentStep?.kind === 'pick';
  }

  private get currentStep(): Step | undefined {
    return this.script?.steps[this.stepIndex];
  }

  /** Talk to an NPC; `makeScript` gives a fresh run (also for "once more"). */
  start(npcId: string, makeScript: () => ConversationScript): void {
    this.cleanup();
    this.generation++;
    this.npcId = npcId;
    this.makeScript = makeScript;
    const script = makeScript();
    this.script = script;
    // Fetch this run's recordings now so each line starts the moment it is due.
    prefetch(
      script.steps.flatMap((step) => {
        const voice = this.voiceOf(step.who);
        return step.kind === 'pick'
          ? [{ text: step.line.en, who: voice }, { text: step.after.en, who: voice }]
          : [
              { text: step.line.en, who: voice },
              ...step.choices.flatMap((choice) => [
                { text: choice.en, who: 'learner' },
                ...(choice.reply ? [{ text: choice.reply.en, who: voice }] : []),
                ...(choice.after ? [{ text: choice.after.en, who: voice }] : []),
              ]),
            ];
      }),
    );
    this.stepIndex = 0;
    this.states = new Map();
    this.active = true;
    this.host.panel.resetLine();
    this.host.panel.open();
    script.onStart?.();
    this.host.speaker(npcId)?.rig.wave();
    void this.presentStep();
  }

  stop(): void {
    this.generation++;
    this.active = false;
    stopSpeaking();
    for (const id of this.speakersInScript()) this.host.speaker(id)?.rig.setTalking(false);
    this.host.player.setTalking(false);
    this.host.panel.close();
    this.script?.onStop?.();
    this.cleanup();
    this.host.onEnd();
  }

  replay(speed: Speed = 'normal'): void {
    if (this.lastLine) void this.say(this.lastLine.line, this.lastLine.who, speed);
  }

  /** A prop was tapped while the NPC is waiting for the learner to hand them something. */
  handlePick(wordId: string): void {
    const step = this.currentStep;
    if (!step || step.kind !== 'pick' || this.busy) return;
    const generation = this.generation;
    if (wordId === step.targetId) {
      void this.advanceAfterPick(step, generation);
      return;
    }
    this.wrongPicks++;
    const who = step.who ?? this.npcId;
    const reply = wrongPickReply(wordId, step.targetId);
    this.host.speaker(who)?.rig.shake();
    this.host.panel.setLine(reply, true);
    void this.say(reply, who).then(() => {
      // After two misses, nudge: the right thing hops.
      if (generation === this.generation && this.wrongPicks >= 2) {
        const prop = this.host.findProp(step.targetId);
        if (prop) bounce(prop);
      }
    });
  }

  private voiceOf(who: string | undefined): string {
    return this.host.speaker(who ?? this.npcId)?.voice ?? '';
  }

  private speakersInScript(): Set<string> {
    const ids = new Set([this.npcId]);
    for (const step of this.script?.steps ?? []) if (step.who) ids.add(step.who);
    return ids;
  }

  private async presentStep(): Promise<void> {
    const step = this.currentStep;
    if (!step) return;
    this.states = new Map();
    this.wrongPicks = 0;
    const who = step.who ?? this.npcId;
    this.host.panel.setSpeaker(this.host.speaker(who)?.name ?? '');
    this.host.panel.setLine(step.line);
    if (step.kind === 'talk') this.renderChoices(step);
    else this.host.panel.setPickHint(step.hint);
    const entering = step.enter ? this.runEffect(step.enter, this.generation) : Promise.resolve();
    await Promise.all([this.say(step.line, who), entering]);
  }

  private renderChoices(step: Extract<Step, { kind: 'talk' }>): void {
    this.host.panel.setChoices(step.choices, this.states, (index) => void this.choose(index), this.busy);
  }

  private async choose(index: number): Promise<void> {
    const step = this.currentStep;
    if (!step || step.kind !== 'talk' || this.busy) return;
    const generation = this.generation;
    const choice = step.choices[index];
    const speaker = this.host.speaker(step.who ?? this.npcId);
    this.busy = true;
    this.states.set(index, choice.correct ? 'right' : choice.aside ? 'asked' : 'wrong');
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
      if (choice.aside) speaker?.rig.nod();
      else speaker?.rig.shake();
      if (choice.reply) {
        this.host.panel.setLine(choice.reply, true);
        await this.say(choice.reply, step.who ?? this.npcId);
      }
      if (generation !== this.generation) return;
      this.busy = false;
      this.renderChoices(step);
      return;
    }

    speaker?.rig.nod();
    const effect = step.effect ? this.runEffect(step.effect, generation, choice) : Promise.resolve();
    if (choice.after) {
      this.host.panel.setLine(choice.after);
      this.host.panel.clearBody();
      await this.say(choice.after, step.who ?? this.npcId);
    }
    await effect;
    if (generation !== this.generation) return;
    this.busy = false;
    await this.next(generation);
  }

  private async advanceAfterPick(step: Extract<Step, { kind: 'pick' }>, generation: number): Promise<void> {
    this.busy = true;
    const who = step.who ?? this.npcId;
    this.host.speaker(who)?.rig.nod();
    this.host.player.nod();
    this.host.panel.setLine(step.after);
    this.host.panel.clearBody();
    const speaking = this.say(step.after, who);
    if (step.effect) await this.runEffect(step.effect, generation);
    await speaking;
    if (generation !== this.generation) return;
    this.busy = false;
    await this.next(generation);
  }

  private async runEffect(name: string, generation: number, choice?: Choice): Promise<void> {
    const effect = this.script?.effects?.[name];
    if (!effect) return;
    await effect({
      current: () => generation === this.generation,
      track: (object) => this.track(object),
      player: this.host.player,
      choice,
    });
  }

  private async next(generation: number): Promise<void> {
    this.stepIndex++;
    if (this.stepIndex >= (this.script?.steps.length ?? 0)) {
      this.finish();
      return;
    }
    if (generation !== this.generation) return;
    await this.presentStep();
  }

  private finish(): void {
    const script = this.script;
    if (!script) return;
    this.host.speaker(this.npcId)?.rig.wave();
    script.onFinish?.();
    const { done } = script;
    const makeScript = this.makeScript;
    this.host.panel.setDone(
      done.title,
      done.text,
      { label: done.leave, onClick: () => this.stop(), main: done.onward },
      done.again && makeScript ? { label: done.again, onClick: () => this.start(this.npcId, makeScript) } : undefined,
    );
  }

  private async say(line: Line, who: string, speed: Speed = 'normal'): Promise<void> {
    this.lastLine = { line, who };
    const speaker = this.host.speaker(who);
    speaker?.rig.setTalking(true);
    await speak(line.en, { speed, who: speaker?.voice });
    speaker?.rig.setTalking(false);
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
}
