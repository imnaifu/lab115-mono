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
  小七: 'Seven', 大熊: 'Bear', 阿北: 'North', 豆包: 'Bun', 二饼: 'Specs', 老猫: 'Tomcat', 南瓜: 'Pumpkin', 十三: 'Thirteen', 阿蓝: 'Blue', 土豆: 'Potato',
  石头: 'Rocky', 海带: 'Kelp', 麻薯: 'Mochi', 拖鞋: 'Slippers', 阿布: 'Abu', 小满: 'Max', 橘子: 'Tangerine', 山药: 'Yam', 木木: 'Woody', 可乐: 'Cola',
  咸鱼: 'Salty', 年糕: 'Ricecake', 阿灰: 'Gray', 西瓜: 'Melon', 大白: 'Snowy', 板栗: 'Chestnut', 六月: 'June', 铃铛: 'Bell', 阿树: 'Ash', 毛豆: 'Edamame',
  花卷: 'Twist', 小鹿: 'Fawn', 河马: 'Hippo', 月饼: 'Mooncake', 阿呆: 'Goofy', 芝麻: 'Sesame', 泡面: 'Noodles', 小寒: 'Frosty', 蘑菇: 'Mushroom', 老铁: 'Buddy',
};
