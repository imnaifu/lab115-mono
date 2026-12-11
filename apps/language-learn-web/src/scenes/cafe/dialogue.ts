// The café's five tasks, one conversation each: order a drink and order something to eat
// from Sam at the counter, pick up a drink and get a wrong one fixed with Jo at the pickup
// counter, and ask Alex if a seat is free. They don't depend on each other, and nothing says
// who the learner is: only what each task asks. Each run draws its order at random (the
// drink, size, hot or iced, the milk, for here or to go, card or cash, the order number…),
// shown as pictures on the order card, so the answers come from the card and from
// listening, not from remembering which button was right.

import type { TaskInfo } from '../../engine/content';
import { cap, shuffle, stepLines, type Choice, type Line, type Step } from '../../engine/dialogue';

export const DRINKS = ['latte', 'cappuccino', 'americano', 'mocha', 'tea'] as const;
export type DrinkId = (typeof DRINKS)[number];
/** Drinks made with milk: only these are asked "what kind of milk?". */
export const MILK_DRINKS: readonly DrinkId[] = ['latte', 'cappuccino', 'mocha'];
export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];
export const TEMPS = ['hot', 'iced'] as const;
export type Temp = (typeof TEMPS)[number];
export const MILKS = ['whole-milk', 'oat-milk', 'almond-milk'] as const;
export type Milk = (typeof MILKS)[number];
export const PASTRIES = ['croissant', 'muffin', 'bagel', 'cookie'] as const;
export type Pastry = (typeof PASTRIES)[number];
export const EXTRAS = ['lid', 'sleeve', 'straw', 'napkin'] as const;
export type Extra = (typeof EXTRAS)[number];
export type Pay = 'card' | 'cash';
export type Mistake = 'size' | 'temp' | 'milk';

export interface Drink {
  id: DrinkId;
  size: Size;
  temp: Temp;
  /** Null for drinks without milk (americano, tea). */
  milk: Milk | null;
}

export interface Run {
  /** Ordered and picked up. */
  drink: Drink;
  here: boolean;
  pay: Pay;
  number: number;
  /** Numbers Jo calls before the learner's, at the pickup counter. */
  calls: number[];
  pastry: Pastry;
  warm: boolean;
  /** What the learner asks for at the pickup counter (and takes from the counter by the window). */
  extra: Extra;
  /** The order Jo gets wrong (always a drink with milk), what's wrong, and what Jo made. */
  fixDrink: Drink;
  mistake: Mistake;
  wrongDrink: Drink;
  seatTaken: boolean;
}

export const TASK_IDS = ['order-drink', 'order-food', 'pick-up', 'fix-order', 'find-seat'] as const;
export type TaskId = (typeof TASK_IDS)[number];

export interface Person {
  id: string;
  name: string;
  /** Kokoro voice (tools/voice records their lines with it). */
  voice: string;
}

// Voices picked to sound unlike each other and unlike the narrator's (af_heart).
export const PEOPLE = {
  sam: { id: 'sam', name: 'Sam', voice: 'af_aoede' },
  jo: { id: 'jo', name: 'Jo', voice: 'bm_fable' },
  alex: { id: 'alex', name: 'Alex', voice: 'am_michael' },
} satisfies Record<string, Person>;

export const TASK_PERSON: Record<TaskId, keyof typeof PEOPLE> = {
  'order-drink': 'sam',
  'order-food': 'sam',
  'pick-up': 'jo',
  'fix-order': 'jo',
  'find-seat': 'alex',
};

export const TASKS: TaskInfo[] = [
  { id: 'order-drink', title: 'Order a drink', npc: PEOPLE.sam.id, where: 'Sam · counter' },
  { id: 'order-food', title: 'Order something to eat', npc: PEOPLE.sam.id, where: 'Sam · counter' },
  { id: 'pick-up', title: 'Pick up your drink', npc: PEOPLE.jo.id, where: 'Jo · pickup counter' },
  { id: 'fix-order', title: 'Fix a wrong order', npc: PEOPLE.jo.id, where: 'Jo · pickup counter' },
  { id: 'find-seat', title: 'Find a seat', npc: PEOPLE.alex.id, where: 'Alex · by the window' },
];

export function isTask(id: string): id is TaskId {
  return (TASK_IDS as readonly string[]).includes(id);
}

// ── Words for the facts ─────────────────────────────────────────────────

const AN: Record<DrinkId | Pastry, string> = {
  latte: 'a latte', cappuccino: 'a cappuccino', americano: 'an americano', mocha: 'a mocha', tea: 'a tea',
  croissant: 'a croissant', muffin: 'a muffin', bagel: 'a bagel', cookie: 'a cookie',
};
export const MILK_NAME: Record<Milk, string> = { 'whole-milk': 'whole milk', 'oat-milk': 'oat milk', 'almond-milk': 'almond milk' };
/** What is asked for at the pickup counter, and where it is on the counter by the window. */
const EXTRA_ASK: Record<Extra, string> = { lid: 'a lid', sleeve: 'a sleeve', straw: 'a straw', napkin: 'some napkins' };
const EXTRA_WHERE: Record<Extra, string> = { lid: 'The lids are', sleeve: 'The sleeves are', straw: 'The straws are', napkin: 'The napkins are' };
/** A sleeve is for a hot cup and a straw for an iced one. */
const EXTRAS_FOR: Record<Temp, Extra[]> = { hot: ['lid', 'sleeve', 'napkin'], iced: ['lid', 'straw', 'napkin'] };

// Order numbers come in pairs that sound alike (fourteen / forty), and Jo calls the other one
// of the pair first.
const NUMBER_WORD: Record<number, string> = {
  13: 'thirteen', 14: 'fourteen', 15: 'fifteen', 16: 'sixteen', 17: 'seventeen', 18: 'eighteen', 19: 'nineteen',
  30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety',
};
export const NUMBERS = Object.keys(NUMBER_WORD).map(Number);
const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** The number that sounds like `number`: 14 ↔ 40. */
export function soundsLike(number: number): number {
  return number < 20 ? (number - 10) * 10 : number / 10 + 10;
}
const spelled = (number: number) => `${DIGIT[Math.floor(number / 10)]}, ${DIGIT[number % 10]}`;

// Prices in cents, said the way a barista says them, and the change from a five.
export const DRINK_PRICE: Record<Size, number> = { small: 350, medium: 425, large: 475 };
export const PASTRY_PRICE: Record<Pastry, number> = { croissant: 325, muffin: 275, bagel: 250, cookie: 200 };
const PRICE_WORDS: Record<number, string> = {
  350: 'three fifty', 425: 'four twenty-five', 475: 'four seventy-five',
  325: 'three twenty-five', 275: 'two seventy-five', 250: 'two fifty', 200: 'two dollars',
};
const CHANGE_WORDS: Record<number, string> = {
  150: 'a dollar fifty', 75: 'seventy-five cents', 25: 'twenty-five cents',
  175: 'a dollar seventy-five', 225: 'two twenty-five', 250: 'two fifty', 300: 'three dollars',
};
/** "$4.25", for the done card. */
export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** "a medium iced latte with oat milk". */
export function describe(drink: Drink): string {
  return `a ${drink.size} ${drink.temp} ${drink.id}${drink.milk ? ` with ${MILK_NAME[drink.milk]}` : ''}`;
}

// ── A run ───────────────────────────────────────────────────────────────

export function createRun(random: () => number = Math.random): Run {
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const makeDrink = (ids: readonly DrinkId[]): Drink => {
    const id = pick(ids);
    return { id, size: pick(SIZES), temp: pick(TEMPS), milk: MILK_DRINKS.includes(id) ? pick(MILKS) : null };
  };
  const drink = makeDrink(DRINKS);
  const number = pick(NUMBERS);
  // Sometimes someone else's order first, then the one that sounds like the learner's.
  const others = NUMBERS.filter((other) => other !== number && other !== soundsLike(number));
  const calls = random() < 0.5 ? [soundsLike(number)] : [pick(others), soundsLike(number)];
  const fixDrink = makeDrink(MILK_DRINKS);
  const mistake = pick(['size', 'temp', 'milk'] as const);
  return {
    drink,
    here: random() < 0.5,
    pay: random() < 0.5 ? 'card' : 'cash',
    number,
    calls,
    pastry: pick(PASTRIES),
    warm: random() < 0.5,
    extra: pick(EXTRAS_FOR[drink.temp]),
    fixDrink,
    mistake,
    wrongDrink: wrongVersion(fixDrink, mistake, random),
    seatTaken: random() < 0.5,
  };
}

/** The drink with one thing changed. */
function wrongVersion(drink: Drink, mistake: Mistake, random: () => number): Drink {
  const other = <T>(items: readonly T[], not: T) => shuffle(items.filter((item) => item !== not), random)[0];
  if (mistake === 'size') return { ...drink, size: other(SIZES, drink.size) };
  if (mistake === 'temp') return { ...drink, temp: other(TEMPS, drink.temp) };
  return { ...drink, milk: other(MILKS, drink.milk!) };
}

// ── The conversations ───────────────────────────────────────────────────

const right = (en: string, after?: Line): Choice => ({ en, correct: true, after });
const wrong = (en: string, reply: Line): Choice => ({ en, correct: false, reply });
const aside = (en: string, reply: Line): Choice => ({ en, correct: false, aside: true, reply });
const talk = (line: string, choices: Choice[], random: () => number, extra: { effect?: string; enter?: string; who?: string } = {}): Step => ({
  kind: 'talk',
  line: { en: line },
  choices: shuffle(choices, random),
  ...extra,
});
/** What the learner hears when the answer isn't what the order card shows. */
const lookAgain = (said: string): Line => ({ en: `${cap(said)}? Hmm, look at your order again.` });

/** The choices this run doesn't need: the rest of each list, or (for recording) all of it. */
export interface Distractors {
  drinks: DrinkId[];
  pastries: Pastry[];
  extras: Extra[];
  /** Fix-order: the other value each complaint that isn't right claims ("a large, not a medium"). */
  claims: { size: Size; temp: Temp; milk: Milk };
}

export function pickDistractors(run: Run, random: () => number): Distractors {
  const two = <T>(items: readonly T[], not: T) => shuffle(items.filter((item) => item !== not), random).slice(0, 2);
  const otherThan = <T>(items: readonly T[], not: T) => shuffle(items.filter((item) => item !== not), random)[0];
  const shown = run.wrongDrink;
  return {
    drinks: two(DRINKS, run.drink.id),
    pastries: two(PASTRIES, run.pastry),
    extras: two(EXTRAS, run.extra),
    claims: { size: otherThan(SIZES, shown.size), temp: otherThan(TEMPS, shown.temp), milk: otherThan(MILKS, shown.milk!) },
  };
}

export function taskSteps(task: TaskId, run: Run, distractors: Distractors, random: () => number = Math.random): Step[] {
  switch (task) {
    case 'order-drink':
      return orderDrink(run, distractors, random);
    case 'order-food':
      return orderFood(run, distractors, random);
    case 'pick-up':
      return pickUp(run, distractors, random);
    case 'fix-order':
      return fixOrder(run, distractors, random);
    case 'find-seat':
      return findSeat(run, random);
  }
}

function forHereOrToGo(here: boolean, effect: string, random: () => number): Step {
  return talk('For here or to go?', [
    here ? right('For here, please.') : wrong('For here, please.', lookAgain('for here')),
    here ? wrong('To go, please.', lookAgain('to go')) : right('To go, please.'),
    aside("What does 'to go' mean?", { en: 'To go means you take it with you. For here means you stay and have it here.' }),
  ], random, { effect });
}

/** Card or cash, then the card reader or the five-dollar bill. */
function payment(pay: Pay, price: number, random: () => number): Step[] {
  const steps: Step[] = [
    talk(`That's ${PRICE_WORDS[price]}. Card or cash?`, [
      pay === 'card' ? right('Card, please.') : wrong('Card, please.', lookAgain('card')),
      pay === 'cash' ? right('Cash, please.') : wrong('Cash, please.', lookAgain('cash')),
    ], random),
  ];
  if (pay === 'card') {
    steps.push({
      kind: 'pick',
      line: { en: 'Great. Just tap your card on the card reader.' },
      targetId: 'card-reader',
      hint: 'Tap the thing Sam asks for, on the counter',
      after: { en: 'Perfect, thank you!' },
      effect: 'tap-card',
    });
  } else {
    steps.push(talk(`Sure. That's ${PRICE_WORDS[price]}.`, [
      right("Here's five dollars.", { en: `Thanks! And here's your change: ${CHANGE_WORDS[500 - price]}.` }),
      wrong("Here's one dollar.", { en: `One dollar? That's not enough. It's ${PRICE_WORDS[price]}.` }),
      wrong("Here's fifty dollars.", { en: "Fifty? Oh, I don't have change for that! Do you have a five?" }),
    ], random, { effect: 'pay-cash' }));
  }
  return steps;
}

function orderDrink(run: Run, distractors: Distractors, random: () => number): Step[] {
  const { drink } = run;
  const steps: Step[] = [
    talk('Hi there! Welcome to Corner Café. What can I get for you?', [
      ...[drink.id, ...distractors.drinks].map((id) =>
        id === drink.id
          ? right(`Can I get ${AN[id]}, please?`)
          : wrong(`Can I get ${AN[id]}, please?`, { en: `${cap(AN[id])}? Sure, we have that. But is it the one you want?` }),
      ),
      aside("What's the difference between a latte and a cappuccino?", { en: 'A cappuccino has more foam on top. A latte has more milk.' }),
    ], random),
    talk('Sure! What size?', SIZES.map((size) => (size === drink.size ? right(`${cap(size)}, please.`) : wrong(`${cap(size)}, please.`, lookAgain(`a ${size}`)))), random),
    talk('Hot or iced?', [
      ...TEMPS.map((temp) => (temp === drink.temp ? right(`${cap(temp)}, please.`) : wrong(`${cap(temp)}, please.`, lookAgain(temp)))),
      wrong('Warm, please.', { en: "Warm? Ha ha, it's hot or iced!" }),
    ], random),
  ];
  if (drink.milk) {
    steps.push(talk('And what kind of milk? We have whole, oat and almond.', MILKS.map((milk) =>
      milk === drink.milk ? right(`${cap(MILK_NAME[milk])}, please.`) : wrong(`${cap(MILK_NAME[milk])}, please.`, lookAgain(MILK_NAME[milk])),
    ), random));
  }
  steps.push(forHereOrToGo(run.here, 'set-cup', random));
  steps.push(...payment(run.pay, DRINK_PRICE[drink.size], random));
  const number = NUMBER_WORD[run.number];
  steps.push(talk(`Your order number is ${number}. We'll call it at the pickup counter.`, [
    right(`${cap(number)}. Got it, thanks!`),
    wrong(`${cap(NUMBER_WORD[soundsLike(run.number)])}. Got it, thanks!`, { en: `No, ${number}: ${spelled(run.number)}.` }),
  ], random, { effect: 'number' }));
  steps.push(talk('Have a great day!', [
    right('Thanks, you too!'),
    wrong("You're welcome!", { en: "Ha ha! I think you mean 'thanks'." }),
    wrong('Me too!', { en: "Ha ha, you mean 'you too'!" }),
  ], random));
  return steps;
}

function orderFood(run: Run, distractors: Distractors, random: () => number): Step[] {
  const { pastry } = run;
  return [
    talk('Hi! What can I get for you?', [
      ...[pastry, ...distractors.pastries].map((id) =>
        id === pastry
          ? right(`Can I get ${AN[id]}, please?`)
          : wrong(`Can I get ${AN[id]}, please?`, { en: `${cap(AN[id])}? Sure, we have those. But is it the one you want?` }),
      ),
      aside("What's good today?", { en: "The croissants just came out of the oven. They're still warm!" }),
    ], random),
    {
      kind: 'pick',
      line: { en: 'Sure! Which one would you like? Show me in the pastry case.' },
      targetId: pastry,
      hint: 'Tap it in the pastry case',
      after: { en: `This ${pastry}? Good choice!` },
      effect: 'take-pastry',
    },
    talk('Do you want it warmed up?', [
      run.warm ? right('Yes, please.') : wrong('Yes, please.', { en: 'Are you sure? Look at your order again.' }),
      run.warm ? wrong('No, thanks.', { en: 'Are you sure? Look at your order again.' }) : right('No, thanks.'),
    ], random, { effect: 'warm' }),
    forHereOrToGo(run.here, 'set-pastry', random),
    ...payment(run.pay, PASTRY_PRICE[pastry], random),
    talk('Here you go. Enjoy!', [
      right('Thank you!'),
      wrong('You too!', { en: "Ha ha, I'm not eating it. I'm working!" }),
      wrong('Enjoy!', { en: "Ha ha, thanks. But it's for you!" }),
    ], random),
  ];
}

function pickUp(run: Run, distractors: Distractors, random: () => number): Step[] {
  const notYours = (number: number): Step =>
    talk(`Order number ${NUMBER_WORD[number]}!`, [
      wrong("That's mine!", { en: 'Are you sure? Look at your receipt again.' }),
      right("That's not mine.", { en: 'Okay!' }),
    ], random, { enter: 'call', effect: 'call-gone' });
  return [
    ...run.calls.map(notYours),
    talk(`Order number ${NUMBER_WORD[run.number]}!`, [
      right("That's mine!", { en: `Here you go: ${describe(run.drink)}.` }),
      wrong("That's not mine.", { en: 'Hmm, are you sure? Look at your receipt again.' }),
    ], random, { enter: 'call', effect: 'hand-drink' }),
    talk('Do you need anything else?', [run.extra, ...distractors.extras].map((extra) =>
      extra === run.extra
        ? right(`Could I get ${EXTRA_ASK[extra]}, please?`)
        : wrong(`Could I get ${EXTRA_ASK[extra]}, please?`, lookAgain(EXTRA_ASK[extra])),
    ), random),
    {
      kind: 'pick',
      line: { en: `Sure. ${EXTRA_WHERE[run.extra]} on the counter by the window.` },
      targetId: run.extra,
      hint: 'Tap it on the counter by the window',
      after: { en: 'Got it? Great.' },
      effect: 'take-extra',
    },
    talk('Enjoy your drink!', [
      right('Thanks, I will!'),
      wrong('You too!', { en: "Ha ha, it's your drink, not mine!" }),
    ], random),
  ];
}

function fixOrder(run: Run, distractors: Distractors, random: () => number): Step[] {
  const ordered = run.fixDrink;
  const shown = run.wrongDrink;
  const { claims } = distractors;
  // One complaint per thing that could be wrong; only the real mistake's is right. The others
  // claim something the order card doesn't say.
  const sizeLine = (said: Size) => `Sorry, I asked for a ${said}, not a ${shown.size}.`;
  const tempLine = (said: Temp) => `Sorry, I asked for it ${said}, not ${shown.temp}.`;
  const milkLine = (said: Milk) => `Sorry, I asked for ${MILK_NAME[said]}, not ${MILK_NAME[shown.milk!]}.`;
  return [
    talk(`Here you go: ${describe(shown)}.`, [
      run.mistake === 'size' ? right(sizeLine(ordered.size)) : wrong(sizeLine(claims.size), lookAgain(`a ${claims.size}`)),
      run.mistake === 'temp' ? right(tempLine(ordered.temp)) : wrong(tempLine(claims.temp), lookAgain(claims.temp)),
      run.mistake === 'milk' ? right(milkLine(ordered.milk!)) : wrong(milkLine(claims.milk), lookAgain(MILK_NAME[claims.milk])),
      wrong('Thanks!', { en: 'Wait, is everything right? Look at your order again.' }),
    ], random, { enter: 'wrong-drink' }),
    talk("Oh, I'm so sorry! I'll make you a new one. It'll just be a minute.", [
      right('No problem. Thanks!'),
      wrong('Hurry up!', { en: "Oh... okay. I'm going as fast as I can!" }),
    ], random, { effect: 'remake' }),
    talk(`Here you go: ${describe(ordered)}.`, [
      right("That's perfect. Thank you!"),
      wrong("That's not mine.", { en: 'It is! Look, just like your order.' }),
    ], random, { effect: 'hand-drink' }),
    talk('Sorry about that. Enjoy!', [
      right('Thanks, have a good day!'),
      wrong('Sorry!', { en: "Ha ha, you don't need to say sorry. It was my mistake!" }),
    ], random),
  ];
}

function findSeat(run: Run, random: () => number): Step[] {
  const steps: Step[] = [
    talk('Oh, hi!', [
      right('Excuse me, is this seat taken?'),
      wrong('Can I have your coffee?', { en: 'Ha ha, no! Get your own!' }),
      aside("Excuse me, where's the restroom?", { en: "It's in the back, next to the bookshelf." }),
    ], random),
  ];
  if (run.seatTaken) {
    steps.push(
      talk("Sorry, my friend is sitting there. They're getting a coffee.", [
        right('Oh, okay. No problem!'),
        wrong('Great, thanks!', { en: 'Um... my friend is sitting there.' }),
      ], random),
      {
        kind: 'pick',
        line: { en: 'The stools by the window are free.' },
        targetId: 'stool',
        hint: 'Tap one of them',
        after: { en: 'There you go.' },
        effect: 'sit-stool',
      },
    );
  } else {
    steps.push(talk("No, it's free. Go ahead!", [
      right('Thanks!'),
      wrong("Oh, sorry. I'll find another seat.", { en: "No, really, it's free. Have a seat!" }),
    ], random, { effect: 'sit-chair' }));
  }
  steps.push(talk('Have a nice day!', [
    right('Thanks, you too!'),
    wrong('Me too!', { en: "Ha ha, you mean 'you too'!" }),
  ], random));
  return steps;
}

// ── The end card ────────────────────────────────────────────────────────

function taskTitle(task: TaskId): string {
  return `${TASKS.find((info) => info.id === task)!.title} ✓`;
}

export function taskDone(task: TaskId, run: Run): { title: string; text: string; leave: string; again: string; onward: true } {
  const buttons = { leave: 'Back to the café', again: 'Do it again', onward: true } as const;
  const where = run.here ? 'for here' : 'to go';
  const paid = run.pay === 'card' ? 'paid by card' : 'paid in cash';
  switch (task) {
    case 'order-drink':
      return { title: taskTitle(task), text: `You ordered ${describe(run.drink)}, ${where}, ${paid} (${dollars(DRINK_PRICE[run.drink.size])}) and caught your order number: ${run.number}.`, ...buttons };
    case 'order-food':
      return { title: taskTitle(task), text: `You ordered ${AN[run.pastry]}${run.warm ? ', warmed up,' : ''} ${where} and ${paid} (${dollars(PASTRY_PRICE[run.pastry])}).`, ...buttons };
    case 'pick-up':
      return { title: taskTitle(task), text: `You listened for number ${run.number} (not ${soundsLike(run.number)}), picked up ${describe(run.drink)} and got ${EXTRA_ASK[run.extra]} from the counter by the window.`, ...buttons };
    case 'fix-order': {
      const what = run.mistake === 'temp' ? 'hot or iced' : run.mistake === 'size' ? 'size' : 'milk';
      return { title: taskTitle(task), text: `Your drink came with the wrong ${what}. You said so politely and got ${describe(run.fixDrink)}.`, ...buttons };
    }
    case 'find-seat':
      return {
        title: taskTitle(task),
        text: run.seatTaken
          ? 'You asked if the seat was taken. It was, so you sat on a stool by the window.'
          : 'You asked if the seat was taken. It was free, so you sat down.',
        ...buttons,
      };
  }
}

// ── Recording ───────────────────────────────────────────────────────────

/** Every drink that can be ordered. */
function allDrinks(ids: readonly DrinkId[]): Drink[] {
  const drinks: Drink[] = [];
  for (const id of ids) for (const size of SIZES) for (const temp of TEMPS) {
    for (const milk of MILK_DRINKS.includes(id) ? MILKS : [null]) drinks.push({ id, size, temp, milk });
  }
  return drinks;
}

/** Every line anyone can say in any run, by speaker, for recording. */
export function allConversationLines(): Map<string, Set<string>> {
  const lines = new Map<string, Set<string>>();
  const fixed = () => 0.5;
  const base = createRun(fixed);
  const everything: Distractors = { drinks: [...DRINKS], pastries: [...PASTRIES], extras: [...EXTRAS], claims: { size: 'small', temp: 'hot', milk: 'whole-milk' } };
  const add = (task: TaskId, run: Run, distractors: Distractors = everything) => stepLines(taskSteps(task, run, distractors, fixed), PEOPLE[TASK_PERSON[task]].id, lines);
  for (const drink of allDrinks(DRINKS)) {
    for (const here of [true, false]) for (const pay of ['card', 'cash'] as const) for (const number of NUMBERS) {
      add('order-drink', { ...base, drink, here, pay, number });
    }
    for (const number of NUMBERS) for (const extra of EXTRAS_FOR[drink.temp]) {
      // Every number called before the learner's.
      add('pick-up', { ...base, drink, number, extra, calls: NUMBERS.filter((other) => other !== number) });
    }
  }
  for (const pastry of PASTRIES) for (const warm of [true, false]) for (const here of [true, false]) for (const pay of ['card', 'cash'] as const) {
    add('order-food', { ...base, pastry, warm, here, pay });
  }
  for (const fixDrink of allDrinks(MILK_DRINKS)) {
    for (const mistake of ['size', 'temp', 'milk'] as const) {
      const wrongs: Drink[] =
        mistake === 'size' ? SIZES.filter((size) => size !== fixDrink.size).map((size) => ({ ...fixDrink, size }))
        : mistake === 'temp' ? TEMPS.filter((temp) => temp !== fixDrink.temp).map((temp) => ({ ...fixDrink, temp }))
        : MILKS.filter((milk) => milk !== fixDrink.milk).map((milk) => ({ ...fixDrink, milk }));
      for (const wrongDrink of wrongs) {
        // Every claim the complaints that aren't right can make about what was shown.
        for (const size of SIZES.filter((size) => size !== wrongDrink.size)) for (const temp of TEMPS.filter((temp) => temp !== wrongDrink.temp)) {
          for (const milk of MILKS.filter((milk) => milk !== wrongDrink.milk)) {
            add('fix-order', { ...base, fixDrink, mistake, wrongDrink }, { ...everything, claims: { size, temp, milk } });
          }
        }
      }
    }
  }
  for (const seatTaken of [true, false]) add('find-seat', { ...base, seatTaken });
  return lines;
}

// ── Tap-a-word glossary for subtitles ──────────────────────────────────
// Lower-case surface form → short meaning in simple English, for words in the lines above
// that aren't common (engine/glossary.ts) or the scene's own words (which gloss themselves).
export const GLOSSARY: [string, string][] = [
  ['welcome', "glad you came; you're welcome: what you say when someone thanks you"], ['corner', 'the place where two streets meet'],
  ['difference', 'the way two things are not the same'], ['between', 'of the two'], ['more', 'a bigger amount'],
  ['top', 'the highest part'], ['kind', 'a type; what kind: which one'], ['whole', 'all of something'], ['oat', 'a grain used in food'],
  ['almond', 'a kind of nut'], ['warm', 'a little hot'], ['ha', 'the sound of a laugh'], ['hmm', 'a sound you make while you think'],
  ['um', 'a sound you make when you are not sure what to say'], ['means', 'has the meaning'], ['mean', 'to want to say'],
  ['does', 'do (with he, she, it)'], ['say', 'to speak words'], ['stay', 'to not leave'], ['take', 'to carry away'],
  ['tap', 'to touch lightly and quickly'], ['perfect', 'as good as it can be'], ['enough', 'as much as you need'],
  ['fifty', '50'], ['twenty', '20'], ['number', 'a word like one, two or three; here, the number of your order'],
  ['call', 'to say a name or number out loud'], ['got', 'got it: I understand'], ['think', 'to believe; to have an idea'],
  ['oven', 'a hot box for baking food'], ['came', 'past of come'], ['out', 'away from the inside'], ['still', 'even now'],
  ['show', 'to let someone see'], ['choice', 'what you pick'], ['eating', 'putting food in your mouth'],
  ['working', 'doing your job'], ['mine', 'belonging to me'], ['else', 'more; other'], ['anything', 'any thing at all'],
  ['drink', 'something you drink, like coffee or tea'], ['enjoy', 'to like having something'], ['asked', 'past of ask'],
  ['everything', 'all things'], ['problem', 'something wrong; no problem: it is fine'], ['hurry', 'to go fast'],
  ['make', 'to put together'], ['new', 'just made'], ['minute', '60 seconds; a short time'], ['going', 'moving'],
  ['fast', 'quickly'], ['about', 'about that: for that'], ['mistake', 'something done wrong'],
  ['excuse', 'excuse me: a polite way to start talking to someone'], ['free', 'not used by anyone'],
  ['friend', 'a person you like and know well'], ['sitting', 'resting on a seat'], ['getting', 'buying; going to get'],
  ['find', 'to see something after looking'], ['another', 'one more; a different one'], ['really', 'truly'],
  ['ahead', 'go ahead: yes, do it'], ['back', 'the part farthest from the front'], ['next', 'next to: beside'],
  ['own', 'belonging to you'], ["what's", 'what is'], ["where's", 'where is'], ['zero', '0'],
  ['thirteen', '13'], ['fourteen', '14'], ['fifteen', '15'], ['sixteen', '16'], ['seventeen', '17'], ['eighteen', '18'],
  ['nineteen', '19'], ['thirty', '30'], ['forty', '40'], ['sixty', '60'], ['seventy', '70'], ['eighty', '80'], ['ninety', '90'],
  ['sam', 'a name: a barista at the café'], ['jo', 'a name: a barista at the café'], ['alex', 'a name: a customer at the café'],
];
