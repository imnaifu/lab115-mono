// The hospital's story, in six conversations, one per stage: check in at the front desk,
// the labor room, the epidural, the delivery, the nursery, the recovery room. The learner is
// the mother. Each playthrough draws a few facts at random (weeks pregnant, how far apart the
// contractions are, the pain, a girl or a boy, the weight and length), so answers come from
// the notes card and from listening, not from remembering which button was right.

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

/** The mother's voice, whichever animal she is. */
export const LEARNER_VOICE = 'af_bella';

const NUMBER: Record<number, [en: string, zh: string]> = {
  4: ['four', '四'], 5: ['five', '五'], 6: ['six', '六'], 7: ['seven', '七'], 8: ['eight', '八'],
  19: ['nineteen', '十九'], 20: ['twenty', '二十'], 21: ['twenty-one', '二十一'],
  38: ['thirty-eight', '三十八'], 39: ['thirty-nine', '三十九'], 40: ['forty', '四十'],
};
const WEEKS = [38, 39, 40];
const INTERVALS = [4, 5, 6];
const PAINS = [6, 7, 8];
const LENGTHS = [19, 20, 21];
/** Length in inches → about how many centimetres, said aloud. */
const CENTIMETERS: Record<number, [en: string, zh: string]> = { 19: ['forty-eight', '四十八'], 20: ['fifty-one', '五十一'], 21: ['fifty-three', '五十三'] };
export const WEIGHTS: { en: string; zh: string; display: string }[] = [
  { en: 'six pounds, eight ounces', zh: '六磅八盎司', display: '6 lb 8 oz' },
  { en: 'seven pounds, two ounces', zh: '七磅二盎司', display: '7 lb 2 oz' },
  { en: 'eight pounds', zh: '八磅', display: '8 lb 0 oz' },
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

/** Pronouns and words for the baby, in English and Chinese. */
export function babyWords(sex: Sex) {
  return sex === 'girl'
    ? { she: 'she', She: 'She', her: 'her', His: 'Her', his: 'her', shes: "she's", Shes: "She's", kid: 'girl', zh: '她', kidZh: '女孩', its: "It's a girl!", other: "It's a boy?" }
    : { she: 'he', She: 'He', her: 'him', His: 'His', his: 'his', shes: "he's", Shes: "He's", kid: 'boy', zh: '他', kidZh: '男孩', its: "It's a boy!", other: "It's a girl?" };
}

const talk = (who: string | undefined, line: Line, choices: Choice[], random: () => number, extra: { effect?: string; enter?: string } = {}): Step => ({
  kind: 'talk',
  who,
  line,
  choices: shuffle(choices, random),
  ...extra,
});

const right = (en: string, zh: string, after?: Line): Choice => ({ en, zh, correct: true, after });
const wrong = (en: string, zh: string, reply: Line): Choice => ({ en, zh, correct: false, reply });
const aside = (en: string, zh: string, reply: Line, bounceWordId?: string): Choice => ({ en, zh, correct: false, aside: true, reply, bounceWordId });

export function stageSteps(stage: Stage, run: Run, random: () => number = Math.random): Step[] {
  const baby = babyWords(run.sex);
  const notesAgain = (en: string, zh: string): Line => ({ en: `${en} Hmm, check your notes again.`, zh: `${zh}嗯，再看看你的待产卡。` });

  switch (stage) {
    case 'check-in':
      return [
        talk(undefined, { en: 'Hi there! Welcome to Maple Hospital. How can I help you?', zh: '你好！欢迎来到枫叶医院。有什么可以帮你的？' }, [
          right("I think I'm in labor. My water broke!", '我好像要生了，羊水破了！'),
          wrong("I'd like some apples, please.", '我想买些苹果。', { en: 'Apples? This is a hospital, not a fruit stall!', zh: '苹果？这里是医院，不是水果摊！' }),
          wrong("I'm just looking around.", '我就随便看看。', { en: "Just looking? You look like you're about to have a baby!", zh: '随便看看？你看起来马上就要生了！' }),
        ], random),
        talk(undefined, { en: "Your water broke? Okay, let's get you checked in. How many weeks pregnant are you?", zh: '羊水破了？好，我们马上给你办入院。你怀孕几周了？' },
          WEEKS.map((weeks) => {
            const [en, zh] = NUMBER[weeks];
            return weeks === run.weeks
              ? right(`I'm ${en} weeks pregnant.`, `我怀孕${zh}周了。`)
              : wrong(`I'm ${en} weeks pregnant.`, `我怀孕${zh}周了。`, notesAgain(`${cap(en)} weeks?`, `${zh}周？`));
          }), random),
        {
          kind: 'pick',
          line: { en: 'Can I see your insurance card, please?', zh: '能看一下你的保险卡吗？' },
          enter: 'show-card',
          targetId: 'insurance-card',
          hint: '把保险卡递给 Linda：点柜台上的保险卡',
          after: { en: 'Thank you. Now please fill out this form and sign at the bottom.', zh: '谢谢。现在请填一下这张表，在最下面签字。' },
          effect: 'card-to-desk',
        },
        {
          kind: 'pick',
          line: { en: "Here's a pen.", zh: '给你一支笔。' },
          targetId: 'pen',
          hint: '点柜台上的笔，签字',
          after: { en: 'Perfect. And this is your ID bracelet.', zh: '好了。这是你的身份腕带。' },
          effect: 'sign-form',
        },
        talk(undefined, { en: "Please keep it on the whole time you're here. It has your name on it.", zh: '住院期间请一直戴着，上面有你的名字。' }, [
          right('Okay, I will. Thank you.', '好的，我会的。谢谢。'),
          aside('Can I take it off at night?', '晚上能摘下来吗？', { en: 'Sorry, no. Please keep it on, day and night.', zh: '抱歉，不行。白天晚上都要戴着。' }, 'id-bracelet'),
          wrong('Is it a present?', '这是礼物吗？', { en: "Ha ha, no! It's so we know who you are.", zh: '哈哈，不是！这是为了确认你的身份。' }),
        ], random, { enter: 'bracelet-on' }),
        talk(undefined, { en: 'Your nurse, Maya, is waiting in the labor room. Do you want a wheelchair, or can you walk?', zh: '你的护士 Maya 在待产室等你。你需要轮椅，还是能自己走？' }, [
          right('I can walk, thanks.', '我能走，谢谢。', { en: "Okay. The labor room is straight ahead, across the hallway.", zh: '好的。待产室就在正前方，穿过走廊就是。' }),
          wrong('I can fly, thanks.', '我能飞，谢谢。', { en: 'Ha ha! Walking is fine, I think.', zh: '哈哈！我觉得走路就行了。' }),
          aside("What's a wheelchair?", '轮椅是什么？', { en: "It's a chair with wheels, like that one by the door.", zh: '就是带轮子的椅子，像门边那个。' }, 'wheelchair'),
        ], random),
      ];

    case 'labor':
      return [
        talk(undefined, { en: "Hi, I'm Maya. I'll be your nurse today. How are you feeling?", zh: '你好，我是 Maya，今天由我照顾你。你感觉怎么样？' }, [
          right("A little scared, but okay.", '有点害怕，不过还好。', { en: "That's normal. I'm right here with you.", zh: '这很正常。我会一直陪着你。' }),
          right('Excited! The baby is coming!', '好激动！宝宝要来了！', { en: "Yes, the baby is coming! Let's get you ready.", zh: '是呀，宝宝要来了！我们准备一下吧。' }),
          wrong('Hi, Rosie!', '你好，Rosie！', { en: "Rosie? No, I'm Maya. Rosie sells fruit in the village!", zh: 'Rosie？不，我是 Maya。Rosie 在村子里卖水果呢！' }),
        ], random),
        {
          kind: 'pick',
          line: { en: "First, please change into this hospital gown. It's on the bed.", zh: '先换上这件病号服，就在床上。' },
          targetId: 'hospital-gown',
          hint: '点床上的病号服',
          after: { en: 'Great. Now get into bed and lie back.', zh: '很好。现在上床躺好。' },
          effect: 'change-gown',
        },
        talk(undefined, { en: "I'm turning on the monitor. It shows your contractions and the baby's heartbeat.", zh: '我把监护仪打开，它会显示你的宫缩和宝宝的心跳。' }, [
          right('Is the baby okay?', '宝宝还好吗？', { en: 'The heartbeat is strong. Your baby is doing great.', zh: '心跳很有力，宝宝很好。' }),
          wrong('Can I watch TV?', '我能看电视吗？', { en: "Maybe later. Let's look at the monitor first.", zh: '等会儿吧，我们先看监护仪。' }),
          aside("What's that beeping?", '那个嘀嘀声是什么？', { en: "That's your baby's heartbeat on the monitor.", zh: '那是监护仪上宝宝的心跳。' }, 'monitor'),
        ], random, { enter: 'monitor-on' }),
        talk(undefined, { en: 'How far apart are your contractions?', zh: '你的宫缩间隔多久？' },
          INTERVALS.map((minutes) => {
            const [en, zh] = NUMBER[minutes];
            return minutes === run.interval
              ? right(`They're ${en} minutes apart.`, `每${zh}分钟一次。`)
              : wrong(`They're ${en} minutes apart.`, `每${zh}分钟一次。`, notesAgain(`${cap(en)} minutes?`, `${zh}分钟？`));
          }), random),
        talk(undefined, { en: 'On a scale of one to ten, how bad is the pain?', zh: '从一到十打分，有多疼？' },
          PAINS.map((pain) => {
            const [en, zh] = NUMBER[pain];
            // "an eight", "a seven".
            const article = /^[aeiou]/.test(en) ? 'an' : 'a';
            return pain === run.pain
              ? right(`It's about ${article} ${en}.`, `大概${zh}分。`)
              : wrong(`It's about ${article} ${en}.`, `大概${zh}分。`, notesAgain(`${cap(article)} ${en}?`, `${zh}分？`));
          }), random),
        talk(undefined, { en: "Okay. Breathe slowly through each contraction. I'm going to put in an IV.", zh: '好的。每次宫缩时慢慢呼吸。我要给你打个点滴。' }, [
          right('Okay. Will it hurt?', '好的。会疼吗？', { en: 'Just a little pinch... All done!', zh: '就轻轻刺一下……好了！' }),
          wrong('Can I have a pizza?', '我能吃个披萨吗？', { en: 'Sorry, no food right now. Maybe some ice chips later.', zh: '抱歉，现在不能吃东西。等会儿可以含点碎冰。' }),
          aside("What's an IV for?", '打点滴是干什么用的？', { en: 'It gives you water and medicine through a small tube.', zh: '通过一根小管子给你补水和用药。' }, 'iv'),
        ], random, { effect: 'iv-in' }),
        talk(undefined, { en: "You're five centimeters dilated. You're doing great!", zh: '你宫口开了五厘米，做得很好！' }, [
          right('Can I have some ice chips?', '能给我一点碎冰吗？', { en: 'Of course. Here you go.', zh: '当然，给你。' }),
          right('How much longer?', '还要多久？', { en: 'Maybe a few more hours. Every baby is different.', zh: '可能还要几个小时，每个宝宝都不一样。' }),
          wrong('Can I go home now?', '我现在能回家吗？', { en: 'Not yet! Your baby is coming today.', zh: '还不行！宝宝今天就要出生了。' }),
        ], random, { enter: 'contraction', effect: 'ice-chips' }),
        talk(undefined, { en: 'The contractions will get stronger. Do you want an epidural?', zh: '宫缩会越来越强。你想打无痛吗？' }, [
          right('Yes, please. Can I get an epidural?', '好的，麻烦了。我能打无痛吗？', { en: "Sure. I'll call the anesthesiologist, Dr. Lee.", zh: '当然。我去叫麻醉医生 Dr. Lee。' }),
          aside("What's an epidural?", '什么是 epidural？', { en: "It's medicine for the pain. It goes in your lower back.", zh: '是止疼的药，打在后腰上。' }),
          wrong('No, I want to go to sleep.', '不用，我想睡觉。', { en: 'You can rest, but the pain will get stronger. Think about it.', zh: '你可以休息，不过会越来越疼哦。再想想吧。' }),
        ], random),
      ];

    case 'epidural':
      return [
        talk(undefined, { en: "Hi, I'm Dr. Lee, the anesthesiologist. I'm here for your epidural.", zh: '你好，我是麻醉医生 Dr. Lee，来给你打无痛。' }, [
          right('Hi, Dr. Lee. Thank you for coming.', '你好，Dr. Lee。谢谢你过来。'),
          wrong('Are you the pizza guy?', '你是送披萨的吗？', { en: "Ha ha, no. I'm a doctor!", zh: '哈哈，不是，我是医生！' }),
          wrong("I don't need a doctor.", '我不需要医生。', { en: 'Maya said you asked for an epidural. I can help with the pain.', zh: 'Maya 说你想打无痛。我可以帮你止疼。' }),
        ], random, { enter: 'sit-on-bed' }),
        talk(undefined, { en: 'Sit on the edge of the bed and curl your back, like a cat.', zh: '坐在床边，像猫一样把背弓起来。' }, [
          right('Like this?', '这样吗？', { en: 'Perfect. Now hold still.', zh: '很好。现在别动。' }),
          wrong('Like a dog?', '像狗一样？', { en: 'No, like a cat. Make your back round.', zh: '不，像猫一样，把背弓圆。' }),
          wrong('Can I lie on my back?', '我能平躺吗？', { en: 'Not yet. Sit up for a minute, please.', zh: '还不行，请先坐起来一会儿。' }),
        ], random, { effect: 'curl' }),
        talk(undefined, { en: "You'll feel a little pinch, and then some pressure.", zh: '你会觉得轻轻刺一下，然后有点胀。' }, [
          right("Okay. I'm ready.", '好的，我准备好了。', { en: 'Good. Hold still... and done.', zh: '很好。别动……好了。' }),
          aside('Is it a big needle?', '针很大吗？', { en: "Don't worry about it. Just breathe slowly.", zh: '别担心，慢慢呼吸就好。' }),
          wrong('Ouch! Stop!', '哎哟！停！', { en: "I haven't started yet! Just relax.", zh: '我还没开始呢！放松。' }),
        ], random, { effect: 'epidural' }),
        talk(undefined, { en: 'In about fifteen minutes, your legs will feel warm and numb.', zh: '大约十五分钟后，你的腿会觉得发热发麻。' }, [
          right('Numb? Is that normal?', '发麻？这正常吗？', { en: 'Yes, totally normal. It means the epidural is working.', zh: '对，完全正常。说明无痛起效了。' }),
          right('Okay. The pain is already better.', '好的，已经没那么疼了。', { en: 'Great. It will get even better.', zh: '很好，还会更舒服的。' }),
          wrong('Can I go for a run?', '我能去跑个步吗？', { en: 'Ha ha! Not today. Your legs will be numb.', zh: '哈哈！今天不行，你的腿会发麻的。' }),
        ], random),
        {
          kind: 'pick',
          line: { en: 'If you need anything, press the call button. Can you find it?', zh: '需要什么就按呼叫按钮。你能找到它吗？' },
          targetId: 'call-button',
          hint: '点床边的呼叫按钮',
          after: { en: "That's it. Now get some rest.", zh: '就是它。现在好好休息吧。' },
          effect: 'press-call',
        },
      ];

    case 'delivery':
      return [
        talk(undefined, { en: "Hello, love. I'm Grace, your midwife. You're ten centimeters now. It's time to have this baby!", zh: '你好呀，我是你的助产士 Grace。宫口开到十厘米了，宝宝要出生啦！' }, [
          right("I'm ready!", '我准备好了！', { en: "That's the spirit!", zh: '就是这股劲儿！' }),
          right("I'm nervous, but I'm ready.", '我有点紧张，但我准备好了。', { en: "You'll be brilliant. We're all here with you.", zh: '你会做得很棒的，我们都在。' }),
          wrong('Can we do it tomorrow?', '能明天再生吗？', { en: "Ha! Babies don't wait, love.", zh: '哈！宝宝可不等人。' }),
        ], random, { enter: 'sit-delivery' }),
        talk(PEOPLE.patel.id, { en: "Hi, I'm Dr. Patel. When the next contraction comes, take a deep breath and push.", zh: '你好，我是 Dr. Patel。下次宫缩来的时候，深吸一口气，然后用力。' }, [
          right('Okay. Breathe, then push.', '好的。先吸气，再用力。'),
          aside('Do I need a C-section?', '我需要剖腹产吗？', { en: "No, you're doing great. You can push this baby out.", zh: '不用，你做得很好，可以自己生出来。' }),
          wrong('Push the bed?', '推床？', { en: 'No, no. Push with your body, not the bed!', zh: '不不，是身体用力，不是推床！' }),
        ], random),
        talk(undefined, { en: 'Here comes a contraction. Push! Push! Push!', zh: '宫缩来了。用力！用力！用力！' }, [
          right("I'm pushing!", '我在用力！', { en: 'Brilliant! Now rest, and breathe.', zh: '太棒了！现在休息一下，呼吸。' }),
          wrong("I'm pulling!", '我在拉！', { en: 'Not pull, love. Push!', zh: '不是拉，是推，用力！' }),
          wrong("I'm sleeping!", '我在睡觉！', { en: 'No sleeping yet! Push!', zh: '还不能睡！用力！' }),
        ], random, { enter: 'push' }),
        talk(PEOPLE.patel.id, { en: 'Great job! I can see the head. One more big push!', zh: '太棒了！我看到头了。再使劲用力一次！' }, [
          right('One more push. Here we go!', '再用力一次。来了！'),
          wrong('Can I have a break?', '能歇会儿吗？', { en: 'Just one more, I promise!', zh: '就最后一次，我保证！' }),
          aside('Is it the head?', '是头吗？', { en: "Yes, it's the head. Your baby is almost here!", zh: '对，是头。宝宝马上就出来了！' }),
        ], random, { enter: 'push', effect: 'birth' }),
        talk(PEOPLE.patel.id, { en: `${baby.its} Congratulations!`, zh: `是个${baby.kidZh}！恭喜你！` }, [
          right(`Is ${baby.she} okay?`, `${baby.zh}还好吗？`, { en: `${baby.Shes} perfect. Listen to that cry!`, zh: `${baby.zh}非常好。听听这哭声！` }),
          right('Hello, baby! Hello!', '你好，宝宝！你好！', { en: `${baby.She} knows your voice already.`, zh: `${baby.zh}已经认得你的声音了。` }),
          wrong(baby.other, `是个${run.sex === 'girl' ? '男孩' : '女孩'}？`, { en: `No, ${baby.its.charAt(0).toLowerCase()}${baby.its.slice(1)} A beautiful baby ${baby.kid}.`, zh: `不，是个${baby.kidZh}！一个漂亮的${baby.kidZh === '女孩' ? '女' : '男'}宝宝。` }),
        ], random, { enter: 'baby-cry' }),
        talk(undefined, { en: `Do you want to hold ${baby.her}? Skin-to-skin is good for babies.`, zh: `你想抱抱${baby.zh}吗？肌肤接触对宝宝很好。` }, [
          right(`Yes, please! Let me hold ${baby.her}.`, `要！让我抱抱${baby.zh}。`),
          wrong(`Can the doctor keep ${baby.her}?`, `能让医生抱着${baby.zh}吗？`, { en: `Ha! No, love. ${baby.Shes} all yours.`, zh: `哈！不行哦，${baby.zh}是你的。` }),
          aside(`Is ${baby.she} too small to hold?`, `${baby.zh}太小了，能抱吗？`, { en: `Not at all. Just hold ${baby.her} close to your chest.`, zh: `当然能，把${baby.zh}贴着你的胸口抱就好。` }),
        ], random, { effect: 'hand-baby' }),
        talk(PEOPLE.patel.id, { en: "Now I'll clamp and cut the umbilical cord.", zh: '现在我来夹住并剪断脐带。' }, [
          right('Okay. Thank you, doctor.', '好的，谢谢医生。', { en: 'Clamp... and cut. All done.', zh: '夹住……剪断。好了。' }),
          wrong(`Can you cut ${baby.his} hair too?`, `能顺便给${baby.zh}剪个头发吗？`, { en: 'Ha ha! No haircuts today.', zh: '哈哈！今天不剪头发。' }),
          aside('Does it hurt the baby?', '宝宝会疼吗？', { en: `No, it doesn't hurt ${baby.her} at all.`, zh: `不会，${baby.zh}一点都不疼。` }),
        ], random),
        talk(undefined, { en: 'One last small push for the placenta, and then you can rest.', zh: '最后再轻轻用力一下把胎盘娩出，然后你就可以休息了。' }, [
          right('Okay. One last push.', '好的，最后一次。', { en: 'Perfect. You did it!', zh: '非常好。你做到了！' }),
          aside("What's a placenta?", '胎盘是什么？', { en: 'It fed your baby inside you. It comes out after the baby.', zh: '它在你肚子里给宝宝提供营养，宝宝出生后它也会出来。' }),
          wrong('No more pushing!', '我不要再用力了！', { en: 'Just a small one, love. Nearly done.', zh: '就轻轻一下，快好了。' }),
        ], random),
        talk(PEOPLE.patel.id, { en: `Everything looks good. Take ${baby.her} to the nursery. Dr. Brown will check ${baby.her}.`, zh: `一切都很好。带${baby.zh}去新生儿室，Dr. Brown 会给${baby.zh}做检查。` }, [
          right('Thank you so much, Dr. Patel and Grace!', '太谢谢你们了，Dr. Patel 和 Grace！'),
          wrong('Can I go home now?', '我现在能回家吗？', { en: 'Not yet. Dr. Brown needs to check the baby first.', zh: '还不行，Dr. Brown 要先给宝宝做检查。' }),
        ], random),
      ];

    case 'nursery': {
      const weight = WEIGHTS[run.weight];
      const [lengthEn, lengthZh] = NUMBER[run.length];
      const [cmEn, cmZh] = CENTIMETERS[run.length];
      return [
        talk(undefined, { en: `Hello! I'm Dr. Brown, the pediatrician. What a beautiful baby ${baby.kid}!`, zh: `你好！我是儿科医生 Dr. Brown。多漂亮的${baby.kidZh === '女孩' ? '女' : '男'}宝宝啊！` }, [
          right(`Thank you! Is ${baby.she} healthy?`, `谢谢！${baby.zh}健康吗？`, { en: `Let's find out. I'll check ${baby.her} from head to toe.`, zh: `我们来看看。我给${baby.zh}从头到脚检查一遍。` }),
          aside('Are you an animal doctor?', '你是兽医吗？', { en: "Ha! No, I'm a children's doctor. A pediatrician.", zh: '哈！不是，我是给小孩看病的医生，儿科医生。' }),
          wrong('Bye, Dr. Brown!', '再见，Dr. Brown！', { en: "Wait, we haven't started yet!", zh: '等等，我们还没开始呢！' }),
        ], random),
        {
          kind: 'pick',
          line: { en: `First, let's weigh ${baby.her}. Can you lay ${baby.her} on the scale?`, zh: `首先，给${baby.zh}称个体重。你能把${baby.zh}放到秤上吗？` },
          targetId: 'scale',
          hint: '点秤，把宝宝放上去',
          after: { en: `${baby.She} weighs ${weight.en}.`, zh: `${baby.zh}重${weight.zh}。` },
          effect: 'baby-to-scale',
        },
        talk(undefined, { en: `So, how much does ${baby.she} weigh?`, zh: `那么，${baby.zh}有多重？` },
          WEIGHTS.map((option, index) =>
            index === run.weight
              ? right(`${baby.She} weighs ${option.en}.`, `${baby.zh}重${option.zh}。`)
              : wrong(`${baby.She} weighs ${option.en}.`, `${baby.zh}重${option.zh}。`, { en: 'Not quite. Look at the scale again.', zh: '不太对，再看看秤上的数。' }),
          ), random),
        {
          kind: 'pick',
          line: { en: `Next, let's measure ${baby.her}. Can you pass me the measuring tape?`, zh: `接下来，给${baby.zh}量个身长。能把软尺递给我吗？` },
          targetId: 'measuring-tape',
          hint: '点软尺，递给 Dr. Brown',
          after: { en: `${baby.Shes} ${lengthEn} inches long. That's about ${cmEn} centimeters.`, zh: `${baby.zh}身长${lengthZh}英寸，大约${cmZh}厘米。` },
          effect: 'measure',
        },
        talk(undefined, { en: `How long is ${baby.she}?`, zh: `${baby.zh}身长多少？` },
          LENGTHS.map((inches) => {
            const [en, zh] = NUMBER[inches];
            return inches === run.length
              ? right(`${baby.Shes} ${en} inches long.`, `${baby.zh}身长${zh}英寸。`)
              : wrong(`${baby.Shes} ${en} inches long.`, `${baby.zh}身长${zh}英寸。`, { en: 'Not quite. Look at the measuring tape.', zh: '不太对，看看软尺上的数。' });
          }), random),
        {
          kind: 'pick',
          line: { en: `Now ${baby.his} footprints. Can you find the ink pad?`, zh: `现在印${baby.zh}的小脚印。你能找到印台吗？` },
          targetId: 'ink-pad',
          hint: '点柜台上的印台',
          after: { en: 'Press gently... Look at those tiny footprints!', zh: '轻轻按一下……看这小小的脚印！' },
          effect: 'footprints',
        },
        talk(undefined, { en: `${baby.His} temperature is normal, and ${baby.his} heartbeat is strong. ${baby.Shes} very healthy.`, zh: `${baby.zh}体温正常，心跳有力，非常健康。` }, [
          right("That's wonderful. Thank you!", '太好了，谢谢！'),
          aside(`Is ${baby.she} hungry?`, `${baby.zh}饿了吗？`, { en: 'Probably! Newborns eat every two or three hours.', zh: '可能吧！新生儿每两三个小时就要吃一次。' }),
          wrong(`Is ${baby.she} sick?`, `${baby.zh}生病了吗？`, { en: `No, not at all. ${baby.Shes} very healthy!`, zh: `没有没有，${baby.zh}非常健康！` }),
        ], random, { enter: 'thermometer' }),
        talk(undefined, { en: 'Are you going to breastfeed, or use formula?', zh: '你打算母乳喂养，还是用配方奶？' }, [
          right("I'd like to breastfeed.", '我想母乳喂养。', { en: 'Great. A nurse can help you with that.', zh: '很好，护士可以帮你。' }),
          right("I'll use formula.", '我用配方奶。', { en: 'Sure. We have bottles of formula ready.', zh: '好的，我们准备好了配方奶。' }),
          right('Maybe both.', '可能两种都用。', { en: 'That works too. Lots of moms do both.', zh: '也可以，很多妈妈两种都用。' }),
        ], random),
        {
          kind: 'pick',
          line: { en: `Let's change ${baby.his} diaper. Can you get me a diaper?`, zh: `给${baby.zh}换个尿布吧。你能拿个尿布给我吗？` },
          targetId: 'diaper',
          hint: '点尿布台上的尿布',
          after: { en: 'Thank you. Clean and dry!', zh: '谢谢。干干净净！' },
          effect: 'diaper',
        },
        talk(undefined, { en: `Now I'll swaddle ${baby.her} in this blanket, nice and snug.`, zh: `现在我用这条毯子把${baby.zh}包起来，包得暖暖和和的。` }, [
          right('Can you show me how to swaddle?', '能教我怎么包吗？', { en: 'Sure. Fold, tuck, and wrap. Like a little burrito!', zh: '当然。折、塞、裹，像个小卷饼！' }),
          wrong(`Can ${baby.she} wear my scarf?`, `${baby.zh}能围我的围巾吗？`, { en: 'Ha! A blanket is better for babies.', zh: '哈！宝宝还是用毯子好。' }),
          aside(`Why swaddle ${baby.her}?`, `为什么要把${baby.zh}包起来？`, { en: `It keeps ${baby.her} warm, and ${baby.she} feels safe.`, zh: `能给${baby.zh}保暖，${baby.zh}也会觉得安心。` }),
        ], random, { enter: 'swaddle' }),
        talk(undefined, { en: `All done. Here you go. Take ${baby.her} to your room and get some rest.`, zh: `好了，给你。带${baby.zh}回病房好好休息吧。` }, [
          right('Thank you, Dr. Brown!', '谢谢你，Dr. Brown！'),
          aside('Where is my room?', '我的病房在哪？', { en: 'The recovery room is across the hallway. Maya is waiting for you there.', zh: '产后病房在走廊对面，Maya 在那儿等你。' }),
          wrong(`Can ${baby.she} stay here?`, `${baby.zh}能留在这里吗？`, { en: `${baby.She} can stay with you in your room. That's best for babies.`, zh: `${baby.zh}可以跟你待在病房里，这对宝宝最好。` }),
        ], random, { effect: 'baby-to-arms' }),
      ];
    }

    case 'recovery':
      return [
        talk(undefined, { en: 'Welcome to your room! Look, your friends sent flowers and a balloon.', zh: '欢迎来到你的病房！看，朋友们送来了花和气球。' }, [
          right("They're beautiful!", '好漂亮！'),
          aside('Are the flowers from Rosie?', '花是 Rosie 送的吗？', { en: "Maybe! There's a teddy bear too.", zh: '说不定呢！还有一只泰迪熊哦。' }, 'teddy-bear'),
          wrong('Is it my birthday?', '今天是我生日吗？', { en: "No, it's your baby's birthday!", zh: '不是，今天是你宝宝的生日！' }),
        ], random),
        talk(undefined, { en: 'How are you feeling?', zh: '你感觉怎么样？' }, [
          right('Tired, but very happy.', '很累，但很开心。', { en: 'That makes sense. You worked so hard today!', zh: '可以理解，你今天太辛苦了！' }),
          right('A little sore, but okay.', '有点疼，不过还好。', { en: "That's normal. Rest as much as you can.", zh: '很正常，尽量多休息。' }),
          wrong('I want to run a marathon!', '我想去跑马拉松！', { en: 'Ha! Maybe next year. Rest first.', zh: '哈！明年吧，先休息。' }),
        ], random),
        talk(undefined, { en: `Have you picked a name for ${baby.her}?`, zh: `你给${baby.zh}起好名字了吗？` },
          NAMES[run.sex].map((name) => right(`${baby.His} name is ${name}.`, `${baby.zh}叫 ${name}。`, { en: `${name}! What a lovely name.`, zh: `${name}！好好听的名字。` })),
          random, { effect: 'name' }),
        {
          kind: 'pick',
          line: { en: `Please fill out the birth certificate. Write ${baby.his} name right here.`, zh: `请填一下出生证明，在这里写上${baby.zh}的名字。` },
          targetId: 'birth-certificate',
          hint: '点桌上的出生证明',
          after: { en: "Perfect. We'll send it to the city office.", zh: '好了。我们会把它交到市政府。' },
          effect: 'certificate',
        },
        talk(undefined, { en: "You'll be discharged tomorrow. Do you have a car seat for the baby?", zh: '你明天就可以出院了。你给宝宝准备好安全座椅了吗？' }, [
          { ...right("Yes, it's right here.", '准备好了，就在这儿。'), bounceWordId: 'car-seat' },
          wrong(`No, I'll just hold ${baby.her} in the car.`, `没有，我在车里抱着${baby.zh}就行。`, { en: "Sorry, babies must ride in a car seat. It's the law.", zh: '抱歉，宝宝必须坐安全座椅，这是法律规定的。' }),
          aside("What's a car seat?", '安全座椅是什么？', { en: "It's a special seat that keeps babies safe in the car.", zh: '是一种让宝宝在车里更安全的专用座椅。' }, 'car-seat'),
        ], random),
        {
          kind: 'pick',
          line: { en: `Let's practice. Put ${baby.her} in the car seat.`, zh: `我们练习一下，把${baby.zh}放进安全座椅。` },
          targetId: 'car-seat',
          hint: '点安全座椅，把宝宝放进去',
          after: { en: 'Buckle up... Snug and safe. Well done!', zh: '扣好安全带……又稳又安全。做得好！' },
          effect: 'baby-to-car-seat',
        },
        talk(undefined, { en: 'Congratulations, Mom. You did an amazing job.', zh: '恭喜你，妈妈。你做得太棒了。' }, [
          right('Thank you for everything, Maya!', '谢谢你做的一切，Maya！'),
          wrong('See you next week!', '下周见！', { en: 'Ha ha! Not that soon, I hope.', zh: '哈哈！希望没那么快再见。' }),
          wrong('Can I keep the hospital gown?', '病号服能带走吗？', { en: 'Ha ha, sorry. That stays here.', zh: '哈哈，抱歉，那个要留下。' }),
        ], random),
      ];
  }
}

/** The end card of each stage. */
export function stageDone(stage: Stage, run: Run): { title: string; text: string; leave: string; again?: string; onward: true } {
  const baby = babyWords(run.sex);
  switch (stage) {
    case 'check-in':
      return { title: '入院登记好了', text: '你在前台说了羊水破了、怀孕几周，交了保险卡、签了表，戴上了身份腕带。下一步：穿过走廊，去待产室找护士 Maya。', leave: '去待产室', again: '再练一遍', onward: true };
    case 'labor':
      return { title: '宫口开了五厘米', text: `你换了病号服，用英语说了宫缩间隔（${NUMBER[run.interval][0]} minutes apart）和疼痛分数，还要了无痛。麻醉医生 Dr. Lee 来了，就在床边。`, leave: '继续', again: '再练一遍', onward: true };
    case 'epidural':
      return { title: '打完无痛了', text: '你听懂了麻醉医生的话：坐在床边、弓背（curl your back）、别动（hold still）。接下来，几个小时过去了……', leave: '几个小时后', again: '再练一遍', onward: true };
    case 'delivery':
      return { title: '宝宝出生了！', text: `${baby.its} 你听懂了 push 和 breathe，抱到了刚出生的宝宝。抱着${baby.zh}去新生儿室，找儿科医生 Dr. Brown。`, leave: '抱着宝宝出发', again: '再练一遍', onward: true };
    case 'nursery':
      return { title: '宝宝很健康', text: `称了体重（${WEIGHTS[run.weight].en}），量了身长（${NUMBER[run.length][0]} inches），印了小脚印，换了尿布，包好了襁褓。抱宝宝去走廊对面的产后病房找护士 Maya。`, leave: '去产后病房', again: '再练一遍', onward: true };
    case 'recovery':
      return { title: '恭喜，当妈妈了！', text: '从前台登记到准备出院，你用英语走完了生宝宝的全过程。词卡里的单词记得回来复习。', leave: '两天后，出院回家', onward: true };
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

/** Glosses for words the lines use beyond the common ones and the scene's own words. */
export const GLOSSARY: [string, string][] = [
  ['hi', '你好'], ['hello', '你好'], ['there', '那里'], ['welcome', '欢迎'], ['maple', '枫树'], ['help', '帮助'],
  ['think', '想；觉得'], ['in', '在…里'], ['water', '水'], ['broke', '破了（break 的过去式）'], ['okay', '好的'],
  ['how', '怎么；多么'], ['many', '多少'], ['weeks', '周'], ['week', '周'], ['thirty', '三十'], ['forty', '四十'],
  ['eight', '八'], ['nine', '九'], ['nineteen', '十九'], ['twenty', '二十'], ['fifteen', '十五'], ['fifty', '五十'], ['forty-eight', '四十八'],
  ['can', '能；可以'], ['see', '看'], ['please', '请'], ['thank', '谢谢'], ['thanks', '谢谢'], ['fill', '填'], ['out', '出来；完'],
  ['this', '这个'], ['at', '在'], ['bottom', '底部'], ['perfect', '完美；很好'], ['keep', '保持；留着'], ['on', '在…上；开着'],
  ['whole', '整个'], ['here', '这里'], ['has', '有'], ['night', '夜晚'], ['day', '白天'], ['present', '礼物'], ['know', '知道'], ['who', '谁'],
  ['waiting', '等待'], ['walk', '走路'], ['fly', '飞'], ['fine', '好的'], ['straight', '直'], ['ahead', '向前'], ['across', '穿过；对面'],
  ['wheels', '轮子'], ['by', '在…旁边'], ['nurse', '护士'], ['feeling', '感觉'], ['scared', '害怕的'], ['normal', '正常的'], ['with', '和…一起'],
  ['excited', '激动的'], ['coming', '来'], ['ready', '准备好的'], ['first', '首先'], ['change', '换'], ['into', '进入；换成'],
  ['lie', '躺'], ['back', '后背；向后'], ['turning', '转动；打开'], ['shows', '显示'], ['strong', '强壮的；有力的'], ['doing', '做'],
  ['great', '很好'], ['watch', '看'], ['maybe', '也许'], ['later', '以后'], ['beeping', '嘀嘀声'], ['far', '远'], ['bad', '糟糕的；严重的'],
  ['slowly', '慢慢地'], ['each', '每个'], ['going', '将要'], ['put', '放'], ['will', '会'], ['hurt', '疼；伤害'], ['done', '做完了'],
  ['pizza', '披萨'], ['food', '食物'], ['now', '现在'], ['gives', '给'], ['medicine', '药'], ['through', '通过'], ['small', '小的'], ['tube', '管子'],
  ['course', '当然（of course）'], ['longer', '更久'], ['few', '几个'], ['more', '更多'], ['hours', '小时'], ['every', '每个'], ['different', '不同的'],
  ['home', '家'], ['yet', '还（没）'], ['stronger', '更强'], ['call', '叫；打电话'], ['lower', '下面的'], ['sleep', '睡觉'], ['rest', '休息'],
  ['about', '关于；大约'], ['dr', '医生（doctor 的缩写）'], ['guy', '家伙；人'], ['said', '说（say 的过去式）'], ['asked', '要求；问'],
  ['sit', '坐'], ['edge', '边缘'], ['cat', '猫'], ['dog', '狗'], ['round', '圆的'], ['minute', '分钟'], ['feel', '感觉'], ['little', '小的；一点'],
  ['pressure', '压力；胀的感觉'], ['big', '大的'], ['needle', '针'], ['worry', '担心'], ['ouch', '哎哟'], ['stop', '停'], ['started', '开始'],
  ['relax', '放松'], ['legs', '腿'], ['warm', '温暖的'], ['totally', '完全'], ['means', '意味着'], ['working', '起作用'], ['already', '已经'],
  ['better', '更好'], ['even', '甚至；更'], ['run', '跑步'], ['anything', '任何东西'], ['press', '按'], ['find', '找到'], ['some', '一些'],
  ['love', '亲爱的（英式称呼）'], ['time', '时候'], ['spirit', '精神'], ['nervous', '紧张的'], ['brilliant', '太棒了（英式）'],
  ['tomorrow', '明天'], ['wait', '等'], ['next', '下一个'], ['comes', '来'], ['take', '做；带'], ['deep', '深的'], ['breath', '呼吸（名词）'],
  ['body', '身体'], ['pulling', '拉'], ['pull', '拉'], ['sleeping', '睡觉'], ['job', '工作'], ['break', '休息'], ['promise', '保证'],
  ['almost', '几乎'], ['listen', '听'], ['cry', '哭声；哭'], ['knows', '知道'], ['voice', '声音'], ['beautiful', '漂亮的'],
  ['want', '想要'], ['good', '好的'], ['babies', '宝宝们'], ['yes', '是的'], ['let', '让'], ['keep', '留着'], ['yours', '你的'],
  ['close', '靠近'], ['chest', '胸口'], ['cut', '剪'], ['hair', '头发'], ['too', '也'], ['haircuts', '理发'], ['last', '最后的'],
  ['fed', '喂养（feed 的过去式）'], ['inside', '在…里面'], ['after', '在…之后'], ['nearly', '几乎'], ['everything', '一切'],
  ['looks', '看起来'], ['check', '检查'], ['so', '非常'], ['much', '很多'], ['children', '孩子们'], ['animal', '动物'], ['bye', '再见'],
  ['toe', '脚趾'], ['lay', '放；平放'], ['quite', '完全'], ['measure', '测量'], ['pass', '递'], ['long', '长的'], ['tiny', '小小的'],
  ['gently', '轻轻地'], ['wonderful', '太好了'], ['hungry', '饿的'], ['probably', '可能'], ['eat', '吃'], ['sick', '生病的'],
  ['going', '打算'], ['use', '使用'], ['or', '或者'], ['works', '行得通'], ['lots', '很多'], ['moms', '妈妈们'], ['both', '两个都'],
  ['clean', '干净的'], ['dry', '干的'], ['snug', '包得紧紧的、暖和的'], ['show', '教；给…看'], ['fold', '折'], ['tuck', '塞'], ['wrap', '裹'],
  ['burrito', '墨西哥卷饼'], ['scarf', '围巾'], ['why', '为什么'], ['safe', '安全的'], ['room', '房间'], ['stay', '待'], ['best', '最好的'],
  ['friends', '朋友们'], ['sent', '送（send 的过去式）'], ['birthday', '生日'], ['makes', '使'], ['sense', '道理'], ['worked', '干活；努力'],
  ['hard', '努力地'], ['sore', '酸痛的'], ['marathon', '马拉松'], ['year', '年'], ['picked', '挑选'], ['lovely', '可爱的'], ['write', '写'],
  ['send', '寄；送'], ['city', '城市'], ['office', '办公室'], ['must', '必须'], ['ride', '乘坐'], ['law', '法律'], ['special', '特别的'],
  ['practice', '练习'], ['buckle', '扣上'], ['well', '好'], ['mom', '妈妈'], ['amazing', '了不起的'], ['soon', '很快'], ['hope', '希望'],
  ['stays', '留下'], ['apples', '苹果'], ['fruit', '水果'], ['stall', '摊子'], ['looking', '看'], ['around', '四处'], ['look', '看'],
  ['sells', '卖'], ['village', '村子'], ['rosie', 'Rosie（村里卖水果的人）'], ['lily', 'Lily（名字）'], ['emma', 'Emma（名字）'],
  ['mia', 'Mia（名字）'], ['leo', 'Leo（名字）'], ['noah', 'Noah（名字）'], ['max', 'Max（名字）'], ['girl', '女孩'], ['boy', '男孩'],
];
