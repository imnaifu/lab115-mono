// English for the names the server hands out in Chinese (rules.ts, world.ts). server/test/names.test.ts
// fails when one is missing.
import type { GoodId } from '../server/src/rules.ts';

export const GOODS_EN: Record<GoodId, string> = {
  rime: 'ice ore', algae: 'blue algae', scrap: 'ship scrap', steel: 'armour steel', gem: 'energy crystals', water: 'clean water', ration: 'field rations', gel: 'healing gel',
  armour: 'body armour', blaster: 'blasters', sword: 'energy swords', droid: 'battle robots',
  spice: 'smuggled spice', relic: 'ancient relics',
};
/** Who posts a planet's bounties; the good's name follows. */
export const BUYERS: Record<string, [zh: string, en: string]> = {
  bay: ['码头工头', 'The dock boss wants'], forge: ['矿工们', 'The miners want'], ring: ['议员', 'A senator wants'], frost: ['反抗军', 'The rebels want'], vine: ['森林部落', 'The forest tribe wants'],
  dune: ['走私贩', 'A smuggler wants'], rose: ['赌场老板', 'The casino boss wants'], moon: ['帝国军', 'The Empire wants'], rust: ['拾荒者', 'The scavengers want'], dusk: ['教团长老', 'The old order wants'],
};
export const NAMES_EN: Record<string, string> = {
  暴雨海港: 'Storm Harbour', 熔岩矿星: 'Lava Mines', 银河都会: 'Metropolis', 冰封基地: 'Ice Base', 巨树森林: 'Giant Forest',
  双日沙漠: 'Twin Suns', 云上赌城: 'Cloud Casino', 帝国要塞: 'Imperial Fort', 飞船坟场: 'Ship Graveyard', 古老圣殿: 'Old Temple',
  中转空间站: 'Waystation',
  流星: 'Meteor', 夜莺: 'Nightingale', 北极星: 'Polaris', 萤火虫: 'Firefly', 信天翁: 'Albatross', 海妖: 'Siren', 雷鸟: 'Thunderbird', 银狐: 'Silver Fox', 游隼: 'Peregrine', 蜂鸟: 'Hummingbird',
  独角鲸: 'Narwhal', 曙光: 'Daybreak', 回声: 'Echo', 长尾鲨: 'Thresher', 火花: 'Spark', 漫游者: 'Rover', 白矮星: 'White Dwarf', 彗尾: 'Comet Tail', 黑曜石: 'Obsidian', 极光: 'Aurora',
  旅鸫: 'Robin', 灯塔: 'Lighthouse', 逆风: 'Headwind', 水母: 'Jellyfish', 猎户: 'Orion', 天鹅座: 'Cygnus', 铁砧: 'Anvil', 月影: 'Moonshade', 渡鸦: 'Raven', 蓝鲸: 'Blue Whale',
  指南针: 'Compass', 金雀: 'Goldfinch', 风暴眼: 'Eye of Storm', 碎冰: 'Icebreaker', 孤星: 'Lone Star', 红矮星: 'Red Dwarf', 飞鱼: 'Flying Fish', 彼岸: 'Far Shore', 光子: 'Photon', 远航: 'Long Haul',
  白鲸: 'Beluga', 沙狐: 'Desert Fox', 流沙: 'Quicksand', 月光: 'Moonlight', 海风: 'Sea Breeze', 红月: 'Red Moon', 北风: 'North Wind', 白夜: 'White Night', 雷光: 'Lightning', 黑星: 'Black Star',
  日出: 'Sunrise', 飞火: 'Wildfire', 银鱼: 'Silverfish', 天火: 'Skyfire', 海星: 'Starfish', 星云: 'Nebula', 飞鸟: 'Free Bird', 火鸟: 'Firebird', 云雀: 'Skylark', 双子星: 'Gemini',
};
