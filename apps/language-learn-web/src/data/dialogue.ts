// The fruit-stall conversation. Each run picks a fruit, a count and a price at random, so
// replaying it is a fresh listening exercise rather than memorising button positions.
// The learner's shopping list is shown as pictures only — never as English text — so
// choosing the right line means connecting the picture to the word they hear/read.

import { WORDS, getWord } from './words';

export interface Line {
  en: string;
  zh: string;
}

export interface Choice extends Line {
  correct: boolean;
  /** What Rosie answers to a wrong choice; the step is then asked again. */
  reply?: Line;
  /** A prop to bounce in the scene when this choice is picked (world feedback). */
  bounceWordId?: string;
}

export type Effect = 'fill-bag' | 'pay';

export type Step =
  | { kind: 'talk'; line: Line; choices: Choice[]; after?: Line; effect?: Effect }
  | {
      kind: 'pick';
      line: Line;
      targetId: string;
      hint: string;
      after: Line;
      effect?: Effect;
    };

export interface Run {
  fruitId: string;
  count: number;
  price: number;
  steps: Step[];
}

export const VENDOR_NAME = 'Rosie';

// Only fruit that is naturally counted one by one, so "three bananas" etc. sounds right.
const COUNTABLE_FRUIT = ['apple', 'banana', 'orange', 'lemon', 'pear'];

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const TEENS: Record<number, string> = { 2: 'twelve', 3: 'thirteen', 4: 'fourteen', 5: 'fifteen' };
const TENS: Record<number, string> = { 2: 'twenty', 3: 'thirty', 4: 'forty', 5: 'fifty' };
const ZH_COUNT = ['零', '一', '两', '三', '四', '五', '六'];
const ZH_TEENS: Record<number, string> = { 2: '十二', 3: '十三', 4: '十四', 5: '十五' };
const ZH_TENS: Record<number, string> = { 2: '二十', 3: '三十', 4: '四十', 5: '五十' };

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** "That's an apple." — what Rosie says when the learner taps the wrong thing. */
export function namingLine(wordId: string): Line {
  const word = getWord(wordId);
  if (wordId === 'grass') return { en: "That's grass.", zh: '那是草。' };
  if (wordId === 'grapes') return { en: 'Those are grapes.', zh: '那是葡萄。' };
  if (wordId === 'path' || wordId === 'roof' || wordId === 'stall') {
    return { en: `That's the ${word.en}.`, zh: `那是${word.zh.split('；')[0]}。` };
  }
  const article = /^[aeiou]/.test(word.en) ? 'an' : 'a';
  return { en: `That's ${article} ${word.en}.`, zh: `那是${word.zh.split('；')[0]}。` };
}

export function createRun(random: () => number = Math.random): Run {
  const fruitId = COUNTABLE_FRUIT[Math.floor(random() * COUNTABLE_FRUIT.length)];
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
      line: { en: `Good morning! Welcome to my fruit stall.`, zh: '早上好！欢迎来到我的水果摊。' },
      choices: shuffle(
        [
          { en: 'Good morning!', zh: '早上好！', correct: true },
          {
            en: 'Good night!',
            zh: '晚安！',
            correct: false,
            reply: { en: "Good night? It's only morning! Ha ha.", zh: '晚安？现在才早上呢！哈哈。' },
          },
          {
            en: 'See you later!',
            zh: '回头见！',
            correct: false,
            reply: { en: 'Wait, you just got here!', zh: '等等，你才刚到呀！' },
          },
        ],
        random,
      ),
    },
    {
      kind: 'talk',
      line: { en: 'What would you like today?', zh: '你今天想要点什么？' },
      choices: shuffle(
        [fruitId, ...otherFruit].map((id): Choice => {
          const word = getWord(id);
          const name = word.plural ?? word.en;
          return {
            en: `I'd like some ${name}, please.`,
            zh: `我想要一些${word.zh}。`,
            correct: id === fruitId,
            bounceWordId: id,
            reply:
              id === fruitId
                ? undefined
                : {
                    en: `${cap(name)}? Sure, they're right here. Are they on your list?`,
                    zh: `${word.zh}？好呀，就在这儿。你的清单上有吗？`,
                  },
          };
        }),
        random,
      ),
    },
    {
      kind: 'talk',
      line: { en: `How many ${plural} would you like?`, zh: `你要几个${fruit.zh}？` },
      choices: shuffle(
        [count, ...otherCounts].map(
          (n): Choice => ({
            en: `${cap(ONES[n])}, please.`,
            zh: `${ZH_COUNT[n]}个。`,
            correct: n === count,
            reply:
              n === count
                ? undefined
                : {
                    en: `${cap(ONES[n])}? Let me count... ${countTo(n)}. Is that what you need?`,
                    zh: `${ZH_COUNT[n]}个？我数一下……这是你要的数量吗？`,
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
        zh: '哦！能帮我递一个纸袋吗？就在秤旁边。',
      },
      targetId: 'paper-bag',
      hint: '在摊上点出 Rosie 要的东西',
      after: { en: `Thank you! ${cap(ONES[count])} ${plural}, here you go.`, zh: `谢谢！${ZH_COUNT[count]}个${fruit.zh}，给你。` },
      effect: 'fill-bag',
    },
    {
      kind: 'talk',
      line: { en: `That's ${ONES[price]} dollars, please.`, zh: `一共${ZH_COUNT[price]}美元。` },
      choices: shuffle(
        [
          { en: `Here's ${ONES[price]} dollars.`, zh: `给你${ZH_COUNT[price]}美元。`, correct: true },
          {
            en: `Here's ${TEENS[price]} dollars.`,
            zh: `给你${ZH_TEENS[price]}美元。`,
            correct: false,
            reply: {
              en: `${cap(TEENS[price])} dollars? That's too much! I said ${ONES[price]}.`,
              zh: `${ZH_TEENS[price]}美元？太多啦！我说的是${ZH_COUNT[price]}。`,
            },
          },
          {
            en: `Here's ${TENS[price]} dollars.`,
            zh: `给你${ZH_TENS[price]}美元。`,
            correct: false,
            reply: {
              en: `${cap(TENS[price])} dollars? Oh no, just ${ONES[price]}!`,
              zh: `${ZH_TENS[price]}美元？不不，只要${ZH_COUNT[price]}美元！`,
            },
          },
        ],
        random,
      ),
      effect: 'pay',
    },
    {
      kind: 'talk',
      line: { en: 'Thank you! Have a nice day!', zh: '谢谢！祝你今天愉快！' },
      choices: shuffle(
        [
          { en: 'You too. Bye!', zh: '你也是。再见！', correct: true },
          {
            en: 'Good morning!',
            zh: '早上好！',
            correct: false,
            reply: { en: "Ha ha, good morning again! It's time to say goodbye.", zh: '哈哈，又说早上好！现在该说再见啦。' },
          },
          {
            en: 'How much is it?',
            zh: '多少钱？',
            correct: false,
            reply: { en: 'You already paid. Thank you!', zh: '你已经付过钱啦，谢谢！' },
          },
        ],
        random,
      ),
    },
  ];
  return steps;
}

/**
 * Every line the conversation can ever say, split by speaker, so tools/voice can record
 * all of them ahead of time. Builds each fruit × count run with every possible wrong
 * answer, using the same templates as createRun.
 */
export function allConversationLines(): { vendor: string[]; learner: string[] } {
  const vendor = new Set<string>();
  const learner = new Set<string>();
  for (const fruitId of COUNTABLE_FRUIT) {
    for (let count = 2; count <= 5; count++) {
      const steps = buildSteps(
        fruitId,
        count,
        COUNTABLE_FRUIT.filter((id) => id !== fruitId),
        OTHER_COUNTS.filter((n) => n !== count),
        () => 0,
      );
      for (const step of steps) {
        vendor.add(step.line.en);
        if (step.kind === 'pick') {
          vendor.add(step.after.en);
          continue;
        }
        for (const choice of step.choices) {
          learner.add(choice.en);
          if (choice.reply) vendor.add(choice.reply.en);
        }
      }
    }
  }
  // Rosie naming a wrong thing handed to her (conversation.ts handlePick): any word, and
  // the paper bag is the only thing she ever asks for.
  for (const word of WORDS) vendor.add(wrongPickReply(word.id, 'paper-bag').en);
  return { vendor: [...vendor], learner: [...learner] };
}

/** "That's an apple. I need a paper bag." */
export function wrongPickReply(wordId: string, targetId: string): Line {
  const naming = namingLine(wordId);
  const target = getWord(targetId);
  return { en: `${naming.en} I need a ${target.en}.`, zh: `${naming.zh}我要的是${target.zh}。` };
}

// ── Tap-a-word glossary for subtitles ──────────────────────────────────
// Lower-case surface form → short Chinese gloss. Scene words and their plurals come
// from WORDS; everything else that can appear in a line above is listed by hand.
const GLOSSARY = new Map<string, string>([
  ['good', '好的'], ['morning', '早上'], ['night', '夜晚'], ['welcome', '欢迎'], ['to', '到；向'],
  ['my', '我的'], ['fruit', '水果'], ["it's", '它是（it is）'], ['only', '只；才'], ['ha', '哈'],
  ['wait', '等等'], ['you', '你'], ['just', '刚刚；只'], ['got', '到达（get 的过去式）'], ['here', '这里'],
  ['what', '什么'], ['would', '会；想（委婉）'], ['like', '想要；喜欢'], ['today', '今天'], ['sure', '当然'],
  ["they're", '它们是（they are）'], ['right', '正好；就'], ['are', '是'], ['they', '它们；他们'],
  ['on', '在……上'], ['your', '你的'], ['list', '清单'], ['how', '怎样；多么'], ['many', '许多'],
  ['let', '让'], ['me', '我'], ['count', '数数'], ['is', '是'], ['that', '那；那个'], ['need', '需要'],
  ['oh', '哦'], ['could', '能（委婉请求）'], ['pass', '递给'], ['a', '一个'], ['an', '一个'],
  ['paper', '纸'], ['bag', '袋子'], ['next', '旁边（next to）'], ['the', '这个；那个'],
  ["that's", '那是（that is）'], ['those', '那些'], ['thank', '感谢'], ['too', '太；也'], ['much', '多'],
  ['i', '我'], ['said', '说过（say 的过去式）'], ['no', '不'], ['dollars', '美元'], ['please', '请'],
  ['have', '有；度过'], ['nice', '美好的'], ['day', '一天'], ['again', '再；又'], ['time', '时间'],
  ['say', '说'], ['goodbye', '再见'], ['already', '已经'], ['paid', '付过钱（pay 的过去式）'],
  ['bye', '再见'], ['see', '看见'], ['later', '以后；回头'], ["i'd", '我想（I would）'], ['some', '一些'],
  ["here's", '这是（here is）'], ['go', '去'], ['price', '价格'], ['tag', '标签'],
  ['one', '一'], ['two', '二'], ['three', '三'], ['four', '四'], ['five', '五'], ['six', '六'],
  ['twelve', '十二'], ['thirteen', '十三'], ['fourteen', '十四'], ['fifteen', '十五'],
  ['twenty', '二十'], ['thirty', '三十'], ['forty', '四十'], ['fifty', '五十'],
]);

for (const word of WORDS) {
  const short = word.zh.split('；')[0];
  if (!word.en.includes(' ')) GLOSSARY.set(word.en, short);
  if (word.plural) GLOSSARY.set(word.plural, short);
}

export function gloss(token: string): string | undefined {
  return GLOSSARY.get(token.toLowerCase());
}
