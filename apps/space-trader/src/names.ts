// English for the names the server hands out in Chinese (rules.ts, world.ts). server/test/names.test.ts
// fails when one is missing.
import type { GoodId } from '../server/src/rules.ts';

export const GOODS_EN: Record<GoodId, string> = {
  ice: 'comet ice', grain: 'synth-grain', cloth: 'nanoweave', med: 'gene serum', polymer: 'bioplastic', iron: 'meteor iron', fuel: 'helium-3', conductor: 'superconductor',
  battery: 'fusion cells', part: 'jump parts', chip: 'quantum chips', drone: 'mining drones', spice: 'stardust spice', wine: 'nebula wine', crystal: 'void crystals', relic: 'alien relics',
};
export const NAMES_EN: Record<string, string> = {
  曙光港: 'Dawnport', 鲁布拉: 'Rubra',
  阿祖拉: 'Azura', 塔洛斯: 'Thalos', 涅里昂: 'Nerion', 伊格纳: 'Ignar', 安伯隆: 'Emberon', 卡尔德拉: 'Kaldera',
  奥比斯: 'Orbis', 安努拉: 'Annula', 泽科尼斯: 'Zirconis', 格拉西亚: 'Glacia', 博雷利斯: 'Borealis', 尼瓦拉: 'Nivara',
  维尔丹: 'Verdane', 希尔瓦: 'Sylvar', 弗洛林: 'Florin', 萨哈里斯: 'Saharis', 安布拉: 'Ambra', 卡罗斯: 'Kharos',
  罗萨利亚: 'Rosalia', 卡迈恩: 'Carmine', 奥拉利斯: 'Auralis', 杰米纳: 'Gemina', 赛尔沃斯: 'Selvos', 迪奥玛: 'Dioma',
  费洛克斯: 'Ferrox', 奥西顿: 'Oxidon', 科尔文: 'Corvane', 诺克特恩: 'Nocturne', 安布雷尔: 'Umbrel', 维斯佩拉: 'Vespera',
  流星: 'Meteor', 夜莺: 'Nightingale', 北极星: 'Polaris', 萤火虫: 'Firefly', 信天翁: 'Albatross', 海妖: 'Siren', 雷鸟: 'Thunderbird', 银狐: 'Silver Fox', 游隼: 'Peregrine', 蜂鸟: 'Hummingbird',
  独角鲸: 'Narwhal', 曙光: 'Daybreak', 回声: 'Echo', 长尾鲨: 'Thresher', 火花: 'Spark', 漫游者: 'Rover', 白矮星: 'White Dwarf', 彗尾: 'Comet Tail', 黑曜石: 'Obsidian', 极光: 'Aurora',
  旅鸫: 'Robin', 灯塔: 'Lighthouse', 逆风: 'Headwind', 水母: 'Jellyfish', 猎户: 'Orion', 天鹅座: 'Cygnus', 铁砧: 'Anvil', 月影: 'Moonshade', 渡鸦: 'Raven', 蓝鲸: 'Blue Whale',
  指南针: 'Compass', 金雀: 'Goldfinch', 风暴眼: 'Eye of Storm', 碎冰: 'Icebreaker', 孤星: 'Lone Star', 红矮星: 'Red Dwarf', 飞鱼: 'Flying Fish', 彼岸: 'Far Shore', 光子: 'Photon', 远航: 'Long Haul',
};
