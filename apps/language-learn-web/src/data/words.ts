// Every object in the village that can be tapped. The id is what the 3D props carry in
// userData.wordId, and what the review deck stores, so ids must never be renamed once
// people have saved cards (localStorage keys on them).

export interface Word {
  id: string;
  en: string;
  ipa: string;
  pos: 'n.';
  zh: string;
  example: string;
  exampleZh: string;
  /** Plural used by the shop dialogue ("some apples"). */
  plural?: string;
  /** Short Chinese note shown under the meaning, e.g. a usage hint. */
  note?: string;
}

export const WORDS: Word[] = [
  // ── Fruit on the stall ──────────────────────────────────────────────
  { id: 'apple', en: 'apple', ipa: '/ˈæpəl/', pos: 'n.', zh: '苹果', plural: 'apples',
    example: 'I eat an apple every morning.', exampleZh: '我每天早上吃一个苹果。' },
  { id: 'banana', en: 'banana', ipa: '/bəˈnænə/', pos: 'n.', zh: '香蕉', plural: 'bananas',
    example: 'This banana is yellow and sweet.', exampleZh: '这根香蕉又黄又甜。' },
  { id: 'orange', en: 'orange', ipa: '/ˈɔːrɪndʒ/', pos: 'n.', zh: '橙子', plural: 'oranges',
    example: 'She is peeling an orange.', exampleZh: '她正在剥橙子。' },
  { id: 'lemon', en: 'lemon', ipa: '/ˈlemən/', pos: 'n.', zh: '柠檬', plural: 'lemons',
    example: 'Lemons taste sour.', exampleZh: '柠檬尝起来是酸的。' },
  { id: 'pear', en: 'pear', ipa: '/per/', pos: 'n.', zh: '梨', plural: 'pears',
    example: 'This pear is very juicy.', exampleZh: '这个梨水分很多。' },
  { id: 'grapes', en: 'grapes', ipa: '/ɡreɪps/', pos: 'n.', zh: '葡萄',
    note: '一颗葡萄是 a grape，一串是 a bunch of grapes',
    example: 'We bought a bunch of grapes.', exampleZh: '我们买了一串葡萄。' },
  { id: 'watermelon', en: 'watermelon', ipa: '/ˈwɔːtərˌmelən/', pos: 'n.', zh: '西瓜', plural: 'watermelons',
    example: 'A watermelon is big and heavy.', exampleZh: '西瓜又大又重。' },
  { id: 'strawberry', en: 'strawberry', ipa: '/ˈstrɔːˌberi/', pos: 'n.', zh: '草莓', plural: 'strawberries',
    example: 'I love strawberries with cream.', exampleZh: '我喜欢草莓配奶油。' },

  // ── Things on and around the stall ──────────────────────────────────
  { id: 'stall', en: 'stall', ipa: '/stɔːl/', pos: 'n.', zh: '货摊；摊位',
    example: 'The fruit stall opens at eight.', exampleZh: '水果摊八点开门。' },
  { id: 'scale', en: 'scale', ipa: '/skeɪl/', pos: 'n.', zh: '秤',
    example: 'Put the apples on the scale.', exampleZh: '把苹果放到秤上。' },
  { id: 'basket', en: 'basket', ipa: '/ˈbæskɪt/', pos: 'n.', zh: '篮子',
    example: 'The basket is full of lemons.', exampleZh: '篮子里装满了柠檬。' },
  { id: 'crate', en: 'crate', ipa: '/kreɪt/', pos: 'n.', zh: '木箱；板条箱',
    example: 'The apples are in a wooden crate.', exampleZh: '苹果装在一个木箱里。' },
  { id: 'sign', en: 'sign', ipa: '/saɪn/', pos: 'n.', zh: '招牌；牌子',
    example: 'The sign says "Fresh Fruit".', exampleZh: '招牌上写着"新鲜水果"。' },
  { id: 'price-tag', en: 'price tag', ipa: '/ˈpraɪs ˌtæɡ/', pos: 'n.', zh: '价签',
    example: 'The price tag says one dollar.', exampleZh: '价签上写着一美元。' },
  { id: 'coin', en: 'coin', ipa: '/kɔɪn/', pos: 'n.', zh: '硬币',
    example: 'I have three coins in my pocket.', exampleZh: '我口袋里有三枚硬币。' },
  { id: 'paper-bag', en: 'paper bag', ipa: '/ˈpeɪpər ˌbæɡ/', pos: 'n.', zh: '纸袋',
    example: 'Can I have a paper bag, please?', exampleZh: '可以给我一个纸袋吗？' },
  { id: 'lantern', en: 'lantern', ipa: '/ˈlæntərn/', pos: 'n.', zh: '提灯；灯笼',
    example: 'The lantern gives a warm light.', exampleZh: '提灯发出温暖的光。' },

  // ── The village ─────────────────────────────────────────────────────
  { id: 'tree', en: 'tree', ipa: '/triː/', pos: 'n.', zh: '树',
    example: 'A bird is singing in the tree.', exampleZh: '一只鸟在树上唱歌。' },
  { id: 'flower', en: 'flower', ipa: '/ˈflaʊər/', pos: 'n.', zh: '花',
    example: 'She picked a red flower.', exampleZh: '她摘了一朵红花。' },
  { id: 'bench', en: 'bench', ipa: '/bentʃ/', pos: 'n.', zh: '长椅',
    example: "Let's sit on the bench.", exampleZh: '我们坐到长椅上吧。' },
  { id: 'well', en: 'well', ipa: '/wel/', pos: 'n.', zh: '井',
    note: 'well 也常作副词"好"，这里是名词"井"',
    example: 'They get water from the well.', exampleZh: '他们从井里打水。' },
  { id: 'bucket', en: 'bucket', ipa: '/ˈbʌkɪt/', pos: 'n.', zh: '水桶',
    example: 'The bucket is full of water.', exampleZh: '水桶里装满了水。' },
  { id: 'barrel', en: 'barrel', ipa: '/ˈbærəl/', pos: 'n.', zh: '（大）木桶',
    example: 'There is an old barrel next to the stall.', exampleZh: '摊位旁边有一个旧木桶。' },
  { id: 'fence', en: 'fence', ipa: '/fens/', pos: 'n.', zh: '栅栏；篱笆',
    example: 'There is a fence around the garden.', exampleZh: '花园周围有一道篱笆。' },
  { id: 'cart', en: 'cart', ipa: '/kɑːrt/', pos: 'n.', zh: '手推车',
    example: 'He pushes the cart to the market.', exampleZh: '他把手推车推到集市。' },
  { id: 'bicycle', en: 'bicycle', ipa: '/ˈbaɪsɪkəl/', pos: 'n.', zh: '自行车',
    note: '口语里常说 bike',
    example: 'She rides her bicycle to work.', exampleZh: '她骑自行车上班。' },
  { id: 'bird', en: 'bird', ipa: '/bɜːrd/', pos: 'n.', zh: '鸟',
    example: 'The bird is sitting on the fence.', exampleZh: '这只鸟停在篱笆上。' },
  { id: 'cat', en: 'cat', ipa: '/kæt/', pos: 'n.', zh: '猫',
    example: 'The cat is sleeping on the bench.', exampleZh: '猫在长椅上睡觉。' },
  { id: 'butterfly', en: 'butterfly', ipa: '/ˈbʌtərflaɪ/', pos: 'n.', zh: '蝴蝶',
    example: 'A butterfly landed on the flower.', exampleZh: '一只蝴蝶落在了花上。' },
  { id: 'house', en: 'house', ipa: '/haʊs/', pos: 'n.', zh: '房子',
    example: 'They live in a small house.', exampleZh: '他们住在一栋小房子里。' },
  { id: 'door', en: 'door', ipa: '/dɔːr/', pos: 'n.', zh: '门',
    example: 'Please close the door.', exampleZh: '请把门关上。' },
  { id: 'window', en: 'window', ipa: '/ˈwɪndoʊ/', pos: 'n.', zh: '窗户',
    example: 'Open the window, please.', exampleZh: '请把窗户打开。' },
  { id: 'roof', en: 'roof', ipa: '/ruːf/', pos: 'n.', zh: '屋顶',
    example: 'The roof is red.', exampleZh: '屋顶是红色的。' },
  { id: 'chimney', en: 'chimney', ipa: '/ˈtʃɪmni/', pos: 'n.', zh: '烟囱',
    example: 'Smoke is coming out of the chimney.', exampleZh: '烟正从烟囱里冒出来。' },
  { id: 'rock', en: 'rock', ipa: '/rɑːk/', pos: 'n.', zh: '石头；岩石',
    example: 'He sat on a big rock.', exampleZh: '他坐在一块大石头上。' },
  { id: 'path', en: 'path', ipa: '/pæθ/', pos: 'n.', zh: '小路',
    example: 'Follow the path to the village.', exampleZh: '沿着小路走就到村子了。' },
  { id: 'grass', en: 'grass', ipa: '/ɡræs/', pos: 'n.', zh: '草；草地',
    example: 'The grass is soft and green.', exampleZh: '草地又软又绿。' },
  { id: 'cloud', en: 'cloud', ipa: '/klaʊd/', pos: 'n.', zh: '云',
    example: 'That cloud looks like a sheep.', exampleZh: '那朵云看起来像一只羊。' },
  { id: 'mountain', en: 'mountain', ipa: '/ˈmaʊntən/', pos: 'n.', zh: '山',
    example: 'The mountain is far away.', exampleZh: '那座山离这里很远。' },
  { id: 'hill', en: 'hill', ipa: '/hɪl/', pos: 'n.', zh: '小山；山丘',
    example: 'We walked up the hill.', exampleZh: '我们走上了那座小山。',
    note: 'hill 比 mountain 矮、坡缓' },
  { id: 'cliff', en: 'cliff', ipa: '/klɪf/', pos: 'n.', zh: '悬崖；峭壁',
    example: 'Don\'t stand too close to the cliff.', exampleZh: '别站得离悬崖太近。' },
];

export const WORD_BY_ID: ReadonlyMap<string, Word> = new Map(WORDS.map((w) => [w.id, w]));

export function getWord(id: string): Word {
  const word = WORD_BY_ID.get(id);
  if (!word) throw new Error(`Unknown word id: ${id}`);
  return word;
}
