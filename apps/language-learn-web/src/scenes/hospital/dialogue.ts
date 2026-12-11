// The hospital's six tasks, one conversation each: check in at the front desk, the labor room,
// the epidural, the delivery, the newborn checkup in the nursery, questions before going home.
// They don't depend on each other: any can be done first, and none sends the learner on to
// another. No one tells the learner who they are (no "you're the mom"): only what the task
// asks. Each run draws a few facts at random (weeks pregnant,
// how far apart the contractions are, the pain, a girl or a boy, the weight and length), so
// answers come from the notes card and from listening, not from remembering which button
// was right.

import type { TaskInfo } from '../../engine/content';
import { cap, shuffle, stepLines, type Choice, type Line, type Step } from '../../engine/dialogue';

export type Sex = 'girl' | 'boy';

export interface Run {
  sex: Sex;
  weeks: number;
  interval: number;
  pain: number;
  /** Index into WEIGHTS. */
  weight: number;
  /** Inches. */
  length: number;
}

export const STAGES = ['check-in', 'labor', 'epidural', 'delivery', 'nursery', 'recovery'] as const;
export type Stage = (typeof STAGES)[number];

export interface Person {
  id: string;
  name: string;
  /** Kokoro voice (tools/voice records their lines with it). */
  voice: string;
}

// Voices picked to sound unlike each other and unlike the learner's (af_bella) and the
// narrator's (af_heart); swap any after listening.
export const PEOPLE = {
  linda: { id: 'linda', name: 'Linda', voice: 'af_sarah' },
  maya: { id: 'maya', name: 'Maya', voice: 'af_kore' },
  lee: { id: 'lee', name: 'Dr. Lee', voice: 'am_fenrir' },
  grace: { id: 'grace', name: 'Grace', voice: 'bf_emma' },
  patel: { id: 'patel', name: 'Dr. Patel', voice: 'am_michael' },
  brown: { id: 'brown', name: 'Dr. Brown', voice: 'bm_george' },
} satisfies Record<string, Person>;

/** Who each stage's conversation is with. */
export const STAGE_PERSON: Record<Stage, keyof typeof PEOPLE> = {
  'check-in': 'linda',
  labor: 'maya',
  epidural: 'lee',
  delivery: 'grace',
  nursery: 'brown',
  recovery: 'maya',
};

/** The task list: each stage is a task of its own, in the order the list shows them. */
export const TASKS: TaskInfo[] = [
  { id: 'check-in', title: 'Check in', npc: PEOPLE.linda.id, where: 'Linda · front desk' },
  { id: 'labor', title: 'Tell the nurse about your contractions', npc: PEOPLE.maya.id, where: 'Maya · labor room' },
  { id: 'epidural', title: 'Get an epidural', npc: PEOPLE.lee.id, where: 'Dr. Lee · labor room' },
  { id: 'delivery', title: 'Have the baby', npc: PEOPLE.grace.id, where: 'Grace · delivery room' },
  { id: 'nursery', title: 'The newborn checkup', npc: PEOPLE.brown.id, where: 'Dr. Brown · nursery' },
  { id: 'recovery', title: 'Before going home', npc: PEOPLE.maya.id, where: 'Maya · recovery room' },
];

export function isStage(id: string): id is Stage {
  return (STAGES as readonly string[]).includes(id);
}

/** The learner's voice in this scene, whichever character they picked. */
export const LEARNER_VOICE = 'af_bella';

const NUMBER: Record<number, string> = {
  4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight',
  19: 'nineteen', 20: 'twenty', 21: 'twenty-one',
  38: 'thirty-eight', 39: 'thirty-nine', 40: 'forty',
};
const WEEKS = [38, 39, 40];
const INTERVALS = [4, 5, 6];
const PAINS = [6, 7, 8];
const LENGTHS = [19, 20, 21];
/** Length in inches → about how many centimetres, said aloud. */
const CENTIMETERS: Record<number, string> = { 19: 'forty-eight', 20: 'fifty-one', 21: 'fifty-three' };
export const WEIGHTS: { en: string; display: string }[] = [
  { en: 'six pounds, eight ounces', display: '6 lb 8 oz' },
  { en: 'seven pounds, two ounces', display: '7 lb 2 oz' },
  { en: 'eight pounds', display: '8 lb 0 oz' },
];
export const NAMES: Record<Sex, string[]> = { girl: ['Lily', 'Emma', 'Mia'], boy: ['Leo', 'Noah', 'Max'] };

export function createRun(random: () => number = Math.random): Run {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  return {
    sex: random() < 0.5 ? 'girl' : 'boy',
    weeks: pick(WEEKS),
    interval: pick(INTERVALS),
    pain: pick(PAINS),
    weight: Math.floor(random() * WEIGHTS.length),
    length: pick(LENGTHS),
  };
}

/** Pronouns and words for the baby. */
export function babyWords(sex: Sex) {
  return sex === 'girl'
    ? { she: 'she', She: 'She', her: 'her', His: 'Her', his: 'her', shes: "she's", Shes: "She's", kid: 'girl', its: "It's a girl!", other: "It's a boy?" }
    : { she: 'he', She: 'He', her: 'him', His: 'His', his: 'his', shes: "he's", Shes: "He's", kid: 'boy', its: "It's a boy!", other: "It's a girl?" };
}

const talk = (who: string | undefined, line: Line, choices: Choice[], random: () => number, extra: { effect?: string; enter?: string } = {}): Step => ({
  kind: 'talk',
  who,
  line,
  choices: shuffle(choices, random),
  ...extra,
});

const right = (en: string, after?: Line): Choice => ({ en, correct: true, after });
const wrong = (en: string, reply: Line): Choice => ({ en, correct: false, reply });
const aside = (en: string, reply: Line, bounceWordId?: string): Choice => ({ en, correct: false, aside: true, reply, bounceWordId });

export function stageSteps(stage: Stage, run: Run, random: () => number = Math.random): Step[] {
  const baby = babyWords(run.sex);
  const notesAgain = (en: string): Line => ({ en: `${en} Hmm, check your notes again.` });

  switch (stage) {
    case 'check-in':
      return [
        talk(undefined, { en: 'Hi there! Welcome to Maple Hospital. How can I help you?' }, [
          right("I think I'm in labor. My water broke!"),
          wrong("I'd like some apples, please.", { en: 'Apples? This is a hospital, not a fruit stall!' }),
          wrong("I'm just looking around.", { en: "Just looking? You look like you're about to have a baby!" }),
        ], random),
        talk(undefined, { en: "Your water broke? Okay, let's get you checked in. How many weeks pregnant are you?" },
          WEEKS.map((weeks) => {
            const en = NUMBER[weeks];
            return weeks === run.weeks
              ? right(`I'm ${en} weeks pregnant.`)
              : wrong(`I'm ${en} weeks pregnant.`, notesAgain(`${cap(en)} weeks?`));
          }), random),
        {
          kind: 'pick',
          line: { en: 'Can I see your insurance card, please?' },
          enter: 'show-card',
          targetId: 'insurance-card',
          hint: 'Give Linda your insurance card: tap it on the counter',
          after: { en: 'Thank you. Now please fill out this form and sign at the bottom.' },
          effect: 'card-to-desk',
        },
        {
          kind: 'pick',
          line: { en: "Here's a pen." },
          targetId: 'pen',
          hint: 'Tap the pen on the counter to sign',
          after: { en: 'Perfect. And this is your ID bracelet.' },
          effect: 'sign-form',
        },
        talk(undefined, { en: "Please keep it on the whole time you're here. It has your name on it." }, [
          right('Okay, I will. Thank you.'),
          aside('Can I take it off at night?', { en: 'Sorry, no. Please keep it on, day and night.' }, 'id-bracelet'),
          wrong('Is it a present?', { en: "Ha ha, no! It's so we know who you are." }),
        ], random, { enter: 'bracelet-on' }),
        talk(undefined, { en: 'Do you want a wheelchair, or can you walk?' }, [
          right('I can walk, thanks.', { en: 'Okay. A nurse will come and take you to your room.' }),
          wrong('I can fly, thanks.', { en: 'Ha ha! Walking is fine, I think.' }),
          aside("What's a wheelchair?", { en: "It's a chair with wheels, like that one by the door." }, 'wheelchair'),
        ], random),
      ];

    case 'labor':
      return [
        talk(undefined, { en: "Hi, I'm Maya. I'll be your nurse today. How are you feeling?" }, [
          right("A little scared, but okay.", { en: "That's normal. I'm right here with you." }),
          right('Excited! The baby is coming!', { en: "Yes, the baby is coming! Let's get you ready." }),
          wrong('Hi, Rosie!', { en: "Rosie? No, I'm Maya. Rosie sells fruit in the village!" }),
        ], random),
        {
          kind: 'pick',
          line: { en: "First, please change into this hospital gown. It's on the bed." },
          targetId: 'hospital-gown',
          hint: 'Tap the hospital gown on the bed',
          after: { en: 'Great. Now get into bed and lie back.' },
          effect: 'change-gown',
        },
        talk(undefined, { en: "I'm turning on the monitor. It shows your contractions and the baby's heartbeat." }, [
          right('Is the baby okay?', { en: 'The heartbeat is strong. Your baby is doing great.' }),
          wrong('Can I watch TV?', { en: "Maybe later. Let's look at the monitor first." }),
          aside("What's that beeping?", { en: "That's your baby's heartbeat on the monitor." }, 'monitor'),
        ], random, { enter: 'monitor-on' }),
        talk(undefined, { en: 'How far apart are your contractions?' },
          INTERVALS.map((minutes) => {
            const en = NUMBER[minutes];
            return minutes === run.interval
              ? right(`They're ${en} minutes apart.`)
              : wrong(`They're ${en} minutes apart.`, notesAgain(`${cap(en)} minutes?`));
          }), random),
        talk(undefined, { en: 'On a scale of one to ten, how bad is the pain?' },
          PAINS.map((pain) => {
            const en = NUMBER[pain];
            // "an eight", "a seven".
            const article = /^[aeiou]/.test(en) ? 'an' : 'a';
            return pain === run.pain
              ? right(`It's about ${article} ${en}.`)
              : wrong(`It's about ${article} ${en}.`, notesAgain(`${cap(article)} ${en}?`));
          }), random),
        talk(undefined, { en: "Okay. Breathe slowly through each contraction. I'm going to put in an IV." }, [
          right('Okay. Will it hurt?', { en: 'Just a little pinch... All done!' }),
          wrong('Can I have a pizza?', { en: 'Sorry, no food right now. Maybe some ice chips later.' }),
          aside("What's an IV for?", { en: 'It gives you water and medicine through a small tube.' }, 'iv'),
        ], random, { effect: 'iv-in' }),
        talk(undefined, { en: "You're five centimeters dilated. You're doing great!" }, [
          right('Can I have some ice chips?', { en: 'Of course. Here you go.' }),
          right('How much longer?', { en: 'Maybe a few more hours. Every baby is different.' }),
          wrong('Can I go home now?', { en: 'Not yet! Your baby is coming today.' }),
        ], random, { enter: 'contraction', effect: 'ice-chips' }),
        talk(undefined, { en: 'The contractions will get stronger. Do you want an epidural?' }, [
          right('Yes, please. Can I get an epidural?', { en: "Sure. I'll call the anesthesiologist." }),
          aside("What's an epidural?", { en: "It's medicine for the pain. It goes in your lower back." }),
          wrong('No, I want to go to sleep.', { en: 'You can rest, but the pain will get stronger. Think about it.' }),
        ], random),
      ];

    case 'epidural':
      return [
        talk(undefined, { en: "Hi, I'm Dr. Lee, the anesthesiologist. I'm here for your epidural." }, [
          right('Hi, Dr. Lee. Thank you for coming.'),
          wrong('Are you the pizza guy?', { en: "Ha ha, no. I'm a doctor!" }),
          wrong("I don't need a doctor.", { en: 'You asked for an epidural, right? I can help with the pain.' }),
        ], random, { enter: 'sit-on-bed' }),
        talk(undefined, { en: 'Sit on the edge of the bed and curl your back, like a cat.' }, [
          right('Like this?', { en: 'Perfect. Now hold still.' }),
          wrong('Like a dog?', { en: 'No, like a cat. Make your back round.' }),
          wrong('Can I lie on my back?', { en: 'Not yet. Sit up for a minute, please.' }),
        ], random, { effect: 'curl' }),
        talk(undefined, { en: "You'll feel a little pinch, and then some pressure." }, [
          right("Okay. I'm ready.", { en: 'Good. Hold still... and done.' }),
          aside('Is it a big needle?', { en: "Don't worry about it. Just breathe slowly." }),
          wrong('Ouch! Stop!', { en: "I haven't started yet! Just relax." }),
        ], random, { effect: 'epidural' }),
        talk(undefined, { en: 'In about fifteen minutes, your legs will feel warm and numb.' }, [
          right('Numb? Is that normal?', { en: 'Yes, totally normal. It means the epidural is working.' }),
          right('Okay. The pain is already better.', { en: 'Great. It will get even better.' }),
          wrong('Can I go for a run?', { en: 'Ha ha! Not today. Your legs will be numb.' }),
        ], random),
        {
          kind: 'pick',
          line: { en: 'If you need anything, press the call button. Can you find it?' },
          targetId: 'call-button',
          hint: 'Tap the call button next to the bed',
          after: { en: "That's it. Now get some rest." },
          effect: 'press-call',
        },
      ];

    case 'delivery':
      return [
        talk(undefined, { en: "Hello, love. I'm Grace, your midwife. You're ten centimeters now. It's time to have this baby!" }, [
          right("I'm ready!", { en: "That's the spirit!" }),
          right("I'm nervous, but I'm ready.", { en: "You'll be brilliant. We're all here with you." }),
          wrong('Can we do it tomorrow?', { en: "Ha! Babies don't wait, love." }),
        ], random, { enter: 'sit-delivery' }),
        talk(PEOPLE.patel.id, { en: "Hi, I'm Dr. Patel. When the next contraction comes, take a deep breath and push." }, [
          right('Okay. Breathe, then push.'),
          aside('Do I need a C-section?', { en: "No, you're doing great. You can push this baby out." }),
          wrong('Push the bed?', { en: 'No, no. Push with your body, not the bed!' }),
        ], random),
        talk(undefined, { en: 'Here comes a contraction. Push! Push! Push!' }, [
          right("I'm pushing!", { en: 'Brilliant! Now rest, and breathe.' }),
          wrong("I'm pulling!", { en: 'Not pull, love. Push!' }),
          wrong("I'm sleeping!", { en: 'No sleeping yet! Push!' }),
        ], random, { enter: 'push' }),
        talk(PEOPLE.patel.id, { en: 'Great job! I can see the head. One more big push!' }, [
          right('One more push. Here we go!'),
          wrong('Can I have a break?', { en: 'Just one more, I promise!' }),
          aside('Is it the head?', { en: "Yes, it's the head. Your baby is almost here!" }),
        ], random, { enter: 'push', effect: 'birth' }),
        talk(PEOPLE.patel.id, { en: `${baby.its} Congratulations!` }, [
          right(`Is ${baby.she} okay?`, { en: `${baby.Shes} perfect. Listen to that cry!` }),
          right('Hello, baby! Hello!', { en: `${baby.She} knows your voice already.` }),
          wrong(baby.other, { en: `No, ${baby.its.charAt(0).toLowerCase()}${baby.its.slice(1)} A beautiful baby ${baby.kid}.` }),
        ], random, { enter: 'baby-cry' }),
        talk(PEOPLE.patel.id, { en: "Now I'll clamp and cut the umbilical cord." }, [
          right('Okay. Thank you, doctor.', { en: 'Clamp... and cut. All done.' }),
          wrong(`Can you cut ${baby.his} hair too?`, { en: 'Ha ha! No haircuts today.' }),
          aside('Does it hurt the baby?', { en: `No, it doesn't hurt ${baby.her} at all.` }),
        ], random),
        talk(undefined, { en: `I'll dry ${baby.her} off and keep ${baby.her} warm in the baby warmer.` }, [
          right(`Thank you, Grace. ${baby.Shes} so tiny!`),
          wrong(`Can ${baby.she} sleep in my bag?`, { en: 'Ha! No, love. The warmer is much better.' }),
          aside("What's a baby warmer?", { en: "It's a little bed with a warm light above it." }, 'baby-warmer'),
        ], random, { effect: 'baby-to-warmer' }),
        talk(undefined, { en: 'One last small push for the placenta, and then you can rest.' }, [
          right('Okay. One last push.', { en: 'Perfect. You did it!' }),
          aside("What's a placenta?", { en: 'It fed your baby inside you. It comes out after the baby.' }),
          wrong('No more pushing!', { en: 'Just a small one, love. Nearly done.' }),
        ], random),
        talk(PEOPLE.patel.id, { en: 'Everything looks good. You did a wonderful job.' }, [
          right('Thank you so much, Dr. Patel and Grace!'),
          wrong('Can I go home now?', { en: 'Not yet. You need to rest first.' }),
        ], random),
      ];

    case 'nursery': {
      const weight = WEIGHTS[run.weight];
      const lengthEn = NUMBER[run.length];
      const cmEn = CENTIMETERS[run.length];
      return [
        talk(undefined, { en: `Hello! I'm Dr. Brown, the pediatrician. What a beautiful baby ${baby.kid}!` }, [
          right(`Thank you! Is ${baby.she} healthy?`, { en: `Let's find out. I'll check ${baby.her} from head to toe.` }),
          aside('Are you an animal doctor?', { en: "Ha! No, I'm a children's doctor. A pediatrician." }),
          wrong('Bye, Dr. Brown!', { en: "Wait, we haven't started yet!" }),
        ], random),
        {
          kind: 'pick',
          line: { en: `First, let's weigh ${baby.her}. Can you lay ${baby.her} on the scale?` },
          targetId: 'scale',
          hint: 'Tap the scale to put the baby on it',
          after: { en: `${baby.She} weighs ${weight.en}.` },
          effect: 'baby-to-scale',
        },
        talk(undefined, { en: `So, how much does ${baby.she} weigh?` },
          WEIGHTS.map((option, index) =>
            index === run.weight
              ? right(`${baby.She} weighs ${option.en}.`)
              : wrong(`${baby.She} weighs ${option.en}.`, { en: 'Not quite. Look at the scale again.' }),
          ), random),
        {
          kind: 'pick',
          line: { en: `Next, let's measure ${baby.her}. Can you pass me the measuring tape?` },
          targetId: 'measuring-tape',
          hint: 'Tap the measuring tape to pass it to Dr. Brown',
          after: { en: `${baby.Shes} ${lengthEn} inches long. That's about ${cmEn} centimeters.` },
          effect: 'measure',
        },
        talk(undefined, { en: `How long is ${baby.she}?` },
          LENGTHS.map((inches) => {
            const en = NUMBER[inches];
            return inches === run.length
              ? right(`${baby.Shes} ${en} inches long.`)
              : wrong(`${baby.Shes} ${en} inches long.`, { en: 'Not quite. Look at the measuring tape.' });
          }), random),
        {
          kind: 'pick',
          line: { en: `Now ${baby.his} footprints. Can you find the ink pad?` },
          targetId: 'ink-pad',
          hint: 'Tap the ink pad on the counter',
          after: { en: 'Press gently... Look at those tiny footprints!' },
          effect: 'footprints',
        },
        talk(undefined, { en: `${baby.His} temperature is normal, and ${baby.his} heartbeat is strong. ${baby.Shes} very healthy.` }, [
          right("That's wonderful. Thank you!"),
          aside(`Is ${baby.she} hungry?`, { en: 'Probably! Newborns eat every two or three hours.' }),
          wrong(`Is ${baby.she} sick?`, { en: `No, not at all. ${baby.Shes} very healthy!` }),
        ], random, { enter: 'thermometer' }),
        talk(undefined, { en: 'Are you going to breastfeed, or use formula?' }, [
          right("I'd like to breastfeed.", { en: 'Great. A nurse can help you with that.' }),
          right("I'll use formula.", { en: 'Sure. We have bottles of formula ready.' }),
          right('Maybe both.', { en: 'That works too. Lots of moms do both.' }),
        ], random),
        {
          kind: 'pick',
          line: { en: `Let's change ${baby.his} diaper. Can you get me a diaper?` },
          targetId: 'diaper',
          hint: 'Tap the diaper on the changing table',
          after: { en: 'Thank you. Clean and dry!' },
          effect: 'diaper',
        },
        talk(undefined, { en: `Now I'll swaddle ${baby.her} in this blanket, nice and snug.` }, [
          right('Can you show me how to swaddle?', { en: 'Sure. Fold, tuck, and wrap. Like a little burrito!' }),
          wrong(`Can ${baby.she} wear my gown?`, { en: 'Ha! A blanket is better for babies.' }),
          aside(`Why swaddle ${baby.her}?`, { en: `It keeps ${baby.her} warm, and ${baby.she} feels safe.` }),
        ], random, { enter: 'swaddle' }),
        talk(undefined, { en: `All done. ${baby.She} can sleep in the bassinet now.` }, [
          right('Thank you, Dr. Brown!'),
          aside(`Can I hold ${baby.her} later?`, { en: `Of course. You can hold ${baby.her} any time.` }),
          wrong(`Can ${baby.she} sleep on the floor?`, { en: 'Ha! No. Babies sleep on their backs, in a bassinet.' }),
        ], random, { effect: 'baby-to-bassinet' }),
      ];
    }

    case 'recovery':
      return [
        talk(undefined, { en: 'Welcome to your room! Look, your friends sent flowers and a balloon.' }, [
          right("They're beautiful!"),
          aside('Are the flowers from Rosie?', { en: "Maybe! There's a teddy bear too." }, 'teddy-bear'),
          wrong('Is it my birthday?', { en: "No, it's your baby's birthday!" }),
        ], random),
        talk(undefined, { en: 'How are you feeling?' }, [
          right('Tired, but very happy.', { en: 'That makes sense. You worked so hard today!' }),
          right('A little sore, but okay.', { en: "That's normal. Rest as much as you can." }),
          wrong('I want to run a marathon!', { en: 'Ha! Maybe next year. Rest first.' }),
        ], random),
        talk(undefined, { en: `Have you picked a name for ${baby.her}?` },
          NAMES[run.sex].map((name) => right(`${baby.His} name is ${name}.`, { en: `${name}! What a lovely name.` })),
          random, { effect: 'name' }),
        {
          kind: 'pick',
          line: { en: `Please fill out the birth certificate. Write ${baby.his} name right here.` },
          targetId: 'birth-certificate',
          hint: 'Tap the birth certificate on the table',
          after: { en: "Perfect. We'll send it to the city office." },
          effect: 'certificate',
        },
        talk(undefined, { en: "You'll go home tomorrow. Do you have any questions?" }, [
          aside('How often should I feed the baby?', { en: 'Every two or three hours, day and night.' }),
          aside("When is the baby's first checkup?", { en: 'In three to five days. Your doctor will see the baby then.' }),
          right("No, I think I'm ready. Thank you!", { en: 'Great. Enjoy every moment with your baby.' }),
        ], random),
        {
          kind: 'pick',
          line: { en: 'Remember to drink lots of water. Can you find the water pitcher?' },
          targetId: 'water-pitcher',
          hint: 'Tap the water pitcher by the bed',
          after: { en: "That's it. Drink up!" },
          effect: 'water',
        },
        talk(undefined, { en: 'Congratulations! You did an amazing job.' }, [
          right('Thank you for everything, Maya!'),
          wrong('See you next week!', { en: 'Ha ha! Not that soon, I hope.' }),
          wrong('Can I keep the hospital gown?', { en: 'Ha ha, sorry. That stays here.' }),
        ], random),
      ];
  }
}

/** The end card of each task: its name and what was done in it, and nothing about what comes
 *  "next" (any task can be done in any order). */
/** The task's name from the list, ticked: the end card says which task is done. */
function taskTitle(stage: Stage): string {
  return `${TASKS.find((task) => task.id === stage)!.title} ✓`;
}

export function stageDone(stage: Stage, run: Run): { title: string; text: string; leave: string; again: string; onward: true } {
  const baby = babyWords(run.sex);
  const buttons = { leave: 'Back to the hospital', again: 'Do it again', onward: true } as const;
  switch (stage) {
    case 'check-in':
      return { title: taskTitle(stage), text: 'At the front desk you said your water broke and how many weeks pregnant you are, handed over your insurance card, signed the form and put on your ID bracelet.', ...buttons };
    case 'labor':
      return { title: taskTitle(stage), text: `You changed into a hospital gown, said how far apart your contractions are (${NUMBER[run.interval]} minutes apart) and how bad the pain is, and asked for an epidural.`, ...buttons };
    case 'epidural':
      return { title: taskTitle(stage), text: 'You understood the anesthesiologist: sit on the edge of the bed, curl your back, hold still. And you found the call button.', ...buttons };
    case 'delivery':
      return { title: taskTitle(stage), text: `${baby.its} You understood push and breathe, all the way to the end.`, ...buttons };
    case 'nursery':
      return { title: taskTitle(stage), text: `You weighed the baby (${WEIGHTS[run.weight].en}), measured ${baby.her} (${NUMBER[run.length]} inches), made footprints, changed a diaper and swaddled ${baby.her}.`, ...buttons };
    case 'recovery':
      return { title: taskTitle(stage), text: 'You named your baby, filled out the birth certificate, and asked about feeding and the first checkup.', ...buttons };
  }
}

/** Every line anyone can say in any playthrough, by speaker, for recording. */
export function allConversationLines(): Map<string, Set<string>> {
  const lines = new Map<string, Set<string>>();
  for (const sex of ['girl', 'boy'] as const) {
    for (const weeks of WEEKS) {
      for (const interval of INTERVALS) {
        for (const pain of PAINS) {
          for (let weight = 0; weight < WEIGHTS.length; weight++) {
            for (const length of LENGTHS) {
              const run: Run = { sex, weeks, interval, pain, weight, length };
              for (const stage of STAGES) stepLines(stageSteps(stage, run, () => 0.5), PEOPLE[STAGE_PERSON[stage]].id, lines);
            }
          }
        }
      }
    }
  }
  return lines;
}

/** Glosses, in simple English, for words the lines use beyond the common ones and the
 *  scene's own words. */
export const GLOSSARY: [string, string][] = [
  ['welcome', 'glad you came'], ['maple', "a kind of tree; here, part of the hospital's name"],
  ['help', 'to make things easier for someone'], ['think', 'to believe; to have an idea'],
  ['water', 'clear liquid; here, the liquid around the baby'], ['broke', 'past of break'], ['many', 'a lot of'], ['week', 'seven days'],
  ['weeks', 'seven days each'], ['thirty', '30'], ['forty', '40'], ['eight', '8'], ['nine', '9'], ['nineteen', '19'], ['twenty', '20'],
  ['fifteen', '15'], ['fifty', '50'], ['forty-eight', '48'], ['fill', 'to put something in; fill out: write in a form'],
  ['out', 'away from the inside'], ['bottom', 'the lowest part'], ['perfect', 'as good as it can be'],
  ['keep', 'to go on having or wearing something'], ['on', 'here: being worn'], ['whole', 'all of something'],
  ['night', 'the dark time between evening and morning'], ['present', 'a gift'], ['know', 'to have something in your mind'],
  ['waiting', 'staying until someone comes'], ['walk', 'to move on foot'], ['fly', 'to move through the air'],
  ['fine', 'all right; good enough'], ['straight', 'without turning'], ['ahead', 'in front'], ['across', 'on the other side of'],
  ['wheels', 'round things that turn so something can roll'], ['by', 'next to'], ['feeling', 'how your body or mind is'],
  ['scared', 'afraid'], ['normal', 'usual; what you would expect'], ['excited', 'very happy about something that is coming'],
  ['coming', 'moving toward here; arriving'], ['ready', 'prepared'], ['first', 'before anything else'],
  ['change', 'to put on different clothes'], ['lie', 'to rest flat, like on a bed'], ['back', 'the part of your body behind you'],
  ['turning', 'turning on: making a machine start'], ['shows', 'lets you see'], ['strong', 'having a lot of power'],
  ['doing', 'how someone is doing: how they are'], ['watch', 'to look at something for a while'], ['maybe', 'perhaps'],
  ['later', 'after now'], ['beeping', 'short, high sounds a machine makes'], ['far', 'a long way'], ['bad', 'not good; strong (pain)'],
  ['slowly', 'not fast'], ['each', 'every one'], ['going', 'going to: will'], ['put', 'to move something to a place'],
  ['hurt', 'to cause pain'], ['done', 'finished'], ['pizza', 'a flat, round bread baked with cheese and tomato on top'],
  ['food', 'things you eat'], ['gives', 'hands something to someone'], ['medicine', 'something you take to get better'],
  ['through', 'from one side to the other of'], ['small', 'little; not big'], ['tube', 'a long, thin pipe'],
  ['course', 'of course: yes, surely'], ['longer', 'more time'], ['few', 'a small number of'], ['more', 'a bigger amount'],
  ['hours', '60 minutes each'], ['every', 'each one'], ['different', 'not the same'], ['home', 'the place where you live'],
  ['yet', 'until now'], ['stronger', 'with more power'], ['call', 'to ask someone to come; to phone'], ['lower', 'nearer the bottom'],
  ['sleep', 'to rest with your eyes closed'], ['rest', 'to relax and stop working'], ['about', 'around; a little more or less than'],
  ['dr', 'short for doctor'], ['guy', 'a man (informal)'], ['said', 'past of say'], ['asked', 'past of ask'],
  ['sit', 'to rest on a chair or on your bottom'], ['edge', 'the outside line of something'], ['cat', 'a small, furry pet'],
  ['dog', 'a pet animal that barks'], ['round', 'shaped like a circle or a ball'], ['minute', '60 seconds'],
  ['feel', 'to notice something with your body'], ['little', 'small; a bit'], ['pressure', 'the feeling of something pressing on you'],
  ['big', 'large'], ['needle', 'a thin, sharp piece of metal, for giving shots'], ['worry', 'to think about problems and feel afraid'],
  ['ouch', 'what you say when something hurts'], ['stop', 'to not go on'], ['started', 'past of start: began'],
  ['relax', 'to become calm and loose'], ['legs', 'the parts of your body you walk with'], ['warm', 'a little hot'],
  ['totally', 'completely'], ['means', 'shows that something is true'], ['working', 'doing what it should'],
  ['better', 'more good; less sick'], ['even', 'more than you expect'], ['run', 'to move fast on foot'], ['anything', 'any thing at all'],
  ['press', 'to push with your finger'], ['find', 'to see something after looking'],
  ['love', 'here: a friendly way to talk to someone (British)'], ['spirit', "that's the spirit: that's a good way to think"],
  ['nervous', 'a little afraid and worried'], ['brilliant', 'great (British)'], ['tomorrow', 'the day after today'],
  ['next', 'the one after this'], ['comes', 'moves toward here'], ['take', 'take a breath: breathe in'],
  ['deep', 'going far down; a deep breath is a big one'], ['breath', 'the air you take in and let out'],
  ['body', 'all of you, from your head to your feet'], ['pulling', 'moving something toward you'],
  ['pull', 'to move something toward you'], ['sleeping', 'resting with your eyes closed'], ['job', 'work; good job: you did well'],
  ['break', 'a short rest'], ['promise', 'to say you will surely do something'], ['almost', 'nearly'],
  ['listen', 'to pay attention to a sound'], ['cry', "to have tears and make sad sounds; a baby's loud sound"], ['knows', 'has in mind'],
  ['voice', 'the sound you make when you talk'], ['beautiful', 'very pretty'], ['babies', 'more than one baby'],
  ['yours', 'belonging to you'], ['close', 'near'], ['chest', 'the front of your body, below your neck'],
  ['cut', 'to open or divide with scissors or a knife'], ['hair', 'what grows on your head'], ['haircuts', 'cutting of hair'],
  ['last', 'final; the one at the end'], ['fed', 'past of feed: gave food'], ['inside', 'in'], ['after', 'later than'],
  ['nearly', 'almost'], ['everything', 'all things'], ['looks', 'seems'], ['check', 'to look at something to make sure it is fine'],
  ['much', 'a lot'], ['children', 'more than one child'], ['animal', 'a living thing like a cat or a bird'],
  ['toe', 'one of the five parts at the end of your foot'], ['lay', 'to put down flat'], ['quite', 'very; completely'],
  ['measure', 'to find out the size of something'], ['pass', 'to hand something to someone'], ['long', 'big from one end to the other'],
  ['tiny', 'very small'], ['gently', 'softly; with care'], ['wonderful', 'very good'], ['hungry', 'wanting food'],
  ['probably', 'almost surely'], ['eat', 'to put food in your mouth'], ['sick', 'not well'], ['use', 'to do something with a thing'],
  ['works', 'is fine; does what you need'], ['lots', 'a lot'], ['moms', 'mothers'], ['both', 'the two'], ['clean', 'not dirty'],
  ['dry', 'not wet'], ['snug', 'warm, safe and tight'], ['show', 'to let someone see how'],
  ['fold', 'to bend something so one part lies on another'], ['tuck', 'to push the edge of something in'],
  ['wrap', 'to put cloth all around something'], ['burrito', 'a Mexican food rolled up in a soft, flat bread'],
  ['safe', 'not in danger'], ['room', 'a space in a building, with walls'],
  ['stay', 'to not leave'], ['best', 'better than all others'], ['friends', 'people you like and know well'], ['sent', 'past of send'],
  ['birthday', 'the day you were born'], ['makes', 'makes sense: is easy to understand'], ['sense', 'makes sense: is easy to understand'],
  ['worked', 'past of work'], ['hard', 'with a lot of effort'], ['sore', 'hurting, especially after hard work'],
  ['marathon', 'a very long race, about 42 kilometers'], ['year', '12 months'], ['picked', 'past of pick: chose'], ['lovely', 'very nice'],
  ['write', 'to put words on paper'], ['send', 'to make something go to a place'], ['city', 'a big town'],
  ['office', 'a room or building where people work'], ['must', 'to have to'], ['ride', 'to travel in a car or on a bike'],
  ['law', 'a rule everyone must follow'], ['special', 'not usual; important'],
  ['practice', 'to do something again and again to get better'], ['buckle', 'to close a belt or a strap'], ['well', 'in a good way'],
  ['enjoy', 'to like doing something'], ['moment', 'a very short time'], ['amazing', 'very surprising and good'], ['soon', 'in a short time'], ['hope', 'to want something to happen'],
  ['stays', 'does not leave'], ['apples', 'round fruits with red or green skin'], ['fruit', 'food like apples and bananas'],
  ['stall', 'a small stand where someone sells things'], ['looking', 'looking around: seeing what there is'],
  ['around', 'in different places'], ['sells', 'gives things for money'], ['village', 'a very small town'],
  ['rosie', 'a name: the fruit seller in the village'], ['lily', "a girl's name"], ['emma', "a girl's name"], ['mia', "a girl's name"],
  ['leo', "a boy's name"], ['noah', "a boy's name"], ['max', "a boy's name"], ['girl', 'a female child'], ['boy', 'a male child'],
];
