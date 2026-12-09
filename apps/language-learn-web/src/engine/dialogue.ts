// The shape of a conversation, shared by every scene: an NPC says a line, then the learner
// either picks what to answer or taps the thing asked for in the scene. Scenes write the
// lines (scenes/<id>/dialogue.ts); engine/conversation.ts plays them.

import { getWord, indefinite, shortZh } from '../data/words';

export interface Line {
  en: string;
  zh: string;
}

export interface Choice extends Line {
  correct: boolean;
  /** What the NPC answers to a wrong choice; the step is then asked again. */
  reply?: Line;
  /** A prop to bounce in the scene when this choice is picked (world feedback). */
  bounceWordId?: string;
  /** What the NPC answers to this choice when it is right (a right answer can lead
   *  different ways: "Yes, an epidural" / "No, I'll try without"). */
  after?: Line;
  /** A question on the side ("What's an epidural?"): not wrong, so no head-shake and no
   *  red; the NPC answers with `reply` and asks the step's question again. */
  aside?: boolean;
}

export type Step =
  | {
      kind: 'talk';
      /** Who says the line: an NPC id from the scene. Defaults to the one being talked to. */
      who?: string;
      line: Line;
      choices: Choice[];
      /** Runs after the right answer, before the next step (a scene effect's name). */
      effect?: string;
      /** Runs as the step begins, while its line is said (the monitor jumps, a baby cries). */
      enter?: string;
    }
  | {
      kind: 'pick';
      who?: string;
      line: Line;
      /** The word id of the thing to tap. */
      targetId: string;
      /** Shown in the panel, in Chinese: what to do. */
      hint: string;
      /** Said once the right thing is tapped. */
      after: Line;
      /** Runs while `after` is said. */
      effect?: string;
      enter?: string;
    };

export function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "That's an apple." — what an NPC says when handed the wrong thing. */
export function namingLine(wordId: string): Line {
  const word = getWord(wordId);
  const zh = `那是${shortZh(word)}。`;
  switch (word.article) {
    case 'none':
      return { en: `That's ${word.en}.`, zh };
    case 'plural':
      return { en: `Those are ${word.en}.`, zh };
    case 'the':
      return { en: `That's the ${word.en}.`, zh };
    default:
      return { en: `That's ${indefinite(word)} ${word.en}.`, zh };
  }
}

/** "That's an apple. I need a paper bag." */
export function wrongPickReply(wordId: string, targetId: string): Line {
  const naming = namingLine(wordId);
  const target = getWord(targetId);
  const article = target.article === 'the' ? 'the' : target.article === 'none' || target.article === 'plural' ? 'some' : indefinite(target);
  return { en: `${naming.en} I need ${article} ${target.en}.`, zh: `${naming.zh}我要的是${shortZh(target)}。` };
}

/** Every line a set of steps can say, by speaker (NPC id, or "learner"), for recording. */
export function stepLines(steps: Step[], defaultSpeaker: string, into: Map<string, Set<string>>): void {
  const add = (who: string, text: string) => {
    if (!into.has(who)) into.set(who, new Set());
    into.get(who)!.add(text);
  };
  for (const step of steps) {
    const speaker = step.who ?? defaultSpeaker;
    add(speaker, step.line.en);
    if (step.kind === 'pick') {
      add(speaker, step.after.en);
      continue;
    }
    for (const choice of step.choices) {
      add('learner', choice.en);
      if (choice.reply) add(speaker, choice.reply.en);
      if (choice.after) add(speaker, choice.after.en);
    }
  }
}
