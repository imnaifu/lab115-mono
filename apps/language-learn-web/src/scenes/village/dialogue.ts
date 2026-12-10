// The fruit-stall conversation. Each fruit is a task of its own ("Buy apples"); each run picks
// the count and price at random, so replaying it is a fresh listening exercise rather than
// memorising button positions.
// The learner's shopping list is shown as pictures only — never as English text — so
// choosing the right line means connecting the picture to the word they hear/read.

import type { TaskInfo } from '../../engine/content';
import { getWord } from '../../data/words';
import { cap, shuffle, stepLines, wrongPickReply, type Choice, type Step } from '../../engine/dialogue';

export interface Run {
  fruitId: string;
  count: number;
  price: number;
  steps: Step[];
}

export const VENDOR_ID = 'rosie';
export const VENDOR_NAME = 'Rosie';

// Only fruit that is naturally counted one by one, so "three bananas" etc. sounds right.
const COUNTABLE_FRUIT = ['apple', 'banana', 'orange', 'lemon', 'pear'];

/** One task per fruit, all from Rosie. (Every plural here is just the word plus "s".) */
export const TASKS: TaskInfo[] = COUNTABLE_FRUIT.map((fruitId) => ({
  id: `buy-${fruitId}s`,
  title: `Buy ${fruitId}s`,
  npc: VENDOR_ID,
  where: `${VENDOR_NAME} · fruit stall`,
}));

/** The fruit a task is about ("buy-pears" → "pear"). */
export function taskFruit(taskId: string): string | undefined {
  return COUNTABLE_FRUIT.find((fruitId) => taskId === `buy-${fruitId}s`);
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const TEENS: Record<number, string> = { 2: 'twelve', 3: 'thirteen', 4: 'fourteen', 5: 'fifteen' };
const TENS: Record<number, string> = { 2: 'twenty', 3: 'thirty', 4: 'forty', 5: 'fifty' };

/** A trip to the stall for `fruitId` (a random fruit if none is given). */
export function createRun(fruitId: string = COUNTABLE_FRUIT[Math.floor(Math.random() * COUNTABLE_FRUIT.length)], random: () => number = Math.random): Run {
  const count = 2 + Math.floor(random() * 4); // 2–5
  // The stall's price tags say "$1 each", so the total is the count. Keeping it in 2–5
  // means the "-teen" / "-ty" distractors (three / thirteen / thirty) always exist.
  const price = count;

  const otherFruit = shuffle(
    COUNTABLE_FRUIT.filter((id) => id !== fruitId),
    random,
  ).slice(0, 2);

  const otherCounts = shuffle(
    OTHER_COUNTS.filter((n) => n !== count),
    random,
  ).slice(0, 2);

  return { fruitId, count, price, steps: buildSteps(fruitId, count, otherFruit, otherCounts, random) };
}

// Wrong answers for "how many" come from here.
const OTHER_COUNTS = [1, 2, 3, 4, 5, 6];

function buildSteps(fruitId: string, count: number, otherFruit: string[], otherCounts: number[], random: () => number): Step[] {
  const fruit = getWord(fruitId);
  const plural = fruit.plural ?? fruit.en;
  const price = count;
  const countTo = (n: number) => ONES.slice(1, n + 1).join(', ');

  const steps: Step[] = [
    {
      kind: 'talk',
      line: { en: `Good morning! Welcome to my fruit stall.` },
      choices: shuffle(
        [
          { en: 'Good morning!', correct: true },
          {
            en: 'Good night!',
            correct: false,
            reply: { en: "Good night? It's only morning! Ha ha." },
          },
          {
            en: 'See you later!',
            correct: false,
            reply: { en: 'Wait, you just got here!' },
          },
        ],
        random,
      ),
    },
    {
      kind: 'talk',
      line: { en: 'What would you like today?' },
      choices: shuffle(
        [fruitId, ...otherFruit].map((id): Choice => {
          const word = getWord(id);
          const name = word.plural ?? word.en;
          return {
            en: `I'd like some ${name}, please.`,
            correct: id === fruitId,
            bounceWordId: id,
            reply:
              id === fruitId
                ? undefined
                : {
                    en: `${cap(name)}? Sure, they're right here. Are they on your list?`,
                  },
          };
        }),
        random,
      ),
    },
    {
      kind: 'talk',
      line: { en: `How many ${plural} would you like?` },
      choices: shuffle(
        [count, ...otherCounts].map(
          (n): Choice => ({
            en: `${cap(ONES[n])}, please.`,
            correct: n === count,
            reply:
              n === count
                ? undefined
                : {
                    en: `${cap(ONES[n])}? Let me count... ${countTo(n)}. Is that what you need?`,
                  },
          }),
        ),
        random,
      ),
    },
    {
      kind: 'pick',
      line: {
        en: "Oh! Could you pass me a paper bag? They're next to the scale.",
      },
      targetId: 'paper-bag',
      hint: 'Tap the thing Rosie asks for on the stall',
      after: { en: `Thank you! ${cap(ONES[count])} ${plural}, here you go.` },
      effect: 'fill-bag',
    },
    {
      kind: 'talk',
      line: { en: `That's ${ONES[price]} dollars, please.` },
      choices: shuffle(
        [
          { en: `Here's ${ONES[price]} dollars.`, correct: true },
          {
            en: `Here's ${TEENS[price]} dollars.`,
            correct: false,
            reply: {
              en: `${cap(TEENS[price])} dollars? That's too much! I said ${ONES[price]}.`,
            },
          },
          {
            en: `Here's ${TENS[price]} dollars.`,
            correct: false,
            reply: {
              en: `${cap(TENS[price])} dollars? Oh no, just ${ONES[price]}!`,
            },
          },
        ],
        random,
      ),
      effect: 'pay',
    },
    {
      kind: 'talk',
      line: { en: 'Thank you! Have a nice day!' },
      choices: shuffle(
        [
          { en: 'You too. Bye!', correct: true },
          {
            en: 'Good morning!',
            correct: false,
            reply: { en: "Ha ha, good morning again! It's time to say goodbye." },
          },
          {
            en: 'How much is it?',
            correct: false,
            reply: { en: 'You already paid. Thank you!' },
          },
        ],
        random,
      ),
    },
  ];
  return steps;
}

/**
 * Every line the conversation can ever say, by speaker, so tools/voice can record all of them
 * ahead of time. Builds each fruit × count run with every possible wrong answer, using the
 * same templates as createRun.
 */
export function allConversationLines(wordIds: string[]): Map<string, Set<string>> {
  const lines = new Map<string, Set<string>>();
  for (const fruitId of COUNTABLE_FRUIT) {
    for (let count = 2; count <= 5; count++) {
      const steps = buildSteps(
        fruitId,
        count,
        COUNTABLE_FRUIT.filter((id) => id !== fruitId),
        OTHER_COUNTS.filter((n) => n !== count),
        () => 0,
      );
      stepLines(steps, VENDOR_ID, lines);
    }
  }
  // Rosie naming a wrong thing handed to her (conversation.ts handlePick): any word, and
  // the paper bag is the only thing she ever asks for.
  for (const wordId of wordIds) lines.get(VENDOR_ID)!.add(wrongPickReply(wordId, 'paper-bag').en);
  return lines;
}

// ── Tap-a-word glossary for subtitles ──────────────────────────────────
// Lower-case surface form → short meaning in simple English, for words in the lines above
// that aren't common (engine/glossary.ts) or scene words (which gloss themselves).
export const GLOSSARY: [string, string][] = [
  ['morning', 'the early part of the day'], ['night', 'the dark time between evening and morning'],
  ['welcome', 'glad you came'], ['fruit', 'food like apples and bananas'], ['ha', 'the sound of a laugh'],
  ['got', 'past of get; got here: arrived'], ['list', 'things written one under another'], ['many', 'a lot of'],
  ['count', 'to say numbers in order, to find how many'], ['pass', 'to hand something to someone'],
  ['paper', 'thin material for writing on'], ['bag', 'a container for carrying things'], ['next', 'next to: beside'],
  ['much', 'a lot'], ['said', 'past of say'], ['say', 'to speak words'], ['dollars', 'money used in the U.S.'],
  ['later', 'after now'], ['paid', 'past of pay: gave money'], ['price', 'how much something costs'], ['tag', 'a small label'],
  ['twelve', '12'], ['thirteen', '13'], ['fourteen', '14'], ['fifteen', '15'],
  ['twenty', '20'], ['thirty', '30'], ['forty', '40'], ['fifty', '50'],
];
