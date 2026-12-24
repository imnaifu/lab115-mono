// Writes every base number of the game into the design documents, straight from src/rules.ts.
//   npm run numbers      (test/numbers.test.ts fails when they are out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import {
  ALIKE_HOURS, AUTO_SELL_MARGIN, REGIONS, costOf, DEPTH, ENGINE_TIME, GOOD_IDS, GOODS, GOODS_PER_KIND, HOLDS, INPUT_EFFECT, levelAfter, MOST_OF_STOCK, NEWS,
  BUILD, buildCost, FLIGHT, flightCost, FUNDS, PIRATES, purseOf, perMinute, pirateRisk, PLANET_COUNT, PLANET_NAMES, PLANET_SIZES, PLANET_TRADE, RECIPES, RELIEF, robbedShare, ROUTES, saleOf, START_CASH, STEP_MS, STOCK_HALF_LIFE_H, taxOf, TRADE_TAX, TROUBLE, TUTORIAL, usualMake, usualNeed, WEAPON_LOSS, YIELD_HALF_LIFE_H, YIELD_SIGMA, type GoodId, type Kind, type Part,
} from '../src/rules.ts';
import { BOT_FLOOR, BOTS_PER_PLANET } from '../src/world.ts';

export const MARKDOWN = new URL('../../design/基础数值.md', import.meta.url);
export const PLAN = new URL('../../design/第一版方案.html', import.meta.url);

const KINDS: Record<Kind, string> = { daily: '民生', industry: '工业', tech: '高科技', luxury: '奢侈品' };
const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;
const round = (value: number) => Math.round(value * 100) / 100;
const money = (value: number) => Math.round(value).toLocaleString('en-US');
const range = ([low, high]: readonly number[], unit: string) => `${Math.round(low * 100) / 100} 到 ${Math.round(high * 100) / 100} ${unit}`;
const moved = (shift: number) => percent(Math.exp(shift) - 1);
const names = (goods: GoodId[]) => goods.map((good) => GOODS[good].name).join('、');
/** How far news has moved a price that was at rest, after some hours. */
const priceMove = (kind: 'demand' | 'glut', shift: number, hours: number) =>
  Math.round((1 / levelAfter(1, 1, 1, [{ kind, planet: '', good: 'ice', shift, announceAt: 0, startAt: 0, endAt: Infinity }], '', 'ice', 0, hours * 3_600_000) - 1) * 100);

const part = (what: Part, level: number) => (level ? `${money(buildCost(what, level - 1, GOODS[BUILD[what].good].base, 1000))}（${GOODS[BUILD[what].good].name} ${BUILD[what].qty[level - 1]} 箱 + 工钱 ${money(BUILD[what].labour[level - 1])}）` : '—');
type Section = { title: string; head: string[]; rows: (string | number)[][]; note?: string };
const sections: Section[] = [
  {
    title: '开局和赛季', head: ['项目', '数值'], rows: [
      ['赛季', '1 周，UTC 周日 14:00（北京周日 22:00）全球同时换新星系，没卖掉的货不算'],
      ['开局资金', money(START_CASH)],
      ['飞行成本', `开局小船每次起飞 ${flightCost({ hold: 0, engine: 0 })}，算进货物成本，付给当地国库`],
      ['开局飞船', `1 条，${HOLDS[0]} 格`],
      ['新人第一趟', `单独的新手地图：两个固定星球，${TUTORIAL.seconds} 秒，${TUTORIAL.qty} 箱${GOODS[TUTORIAL.good].name}，固定赚 ${START_CASH}，不算进榜单`],
      ['没钱时的运单', `现金低于 ${RELIEF.below} 且船上没货时可接，得 ${RELIEF.pay}，不算进榜单`],
      ['自动卖出', `可选“赚到成本的 ${percent(AUTO_SELL_MARGIN)} 以上才卖”或“到港就卖”`],
    ],
  },
  {
    title: `货物：共 ${GOOD_IDS.length} 种，每周每类抽 ${GOODS_PER_KIND} 种`, head: ['货物', '类别', '基准价', '占格', '每格价值', '数量', '货物税', '卖出总税率', '每小时损耗'],
    rows: GOOD_IDS.map((id) => { const good = GOODS[id]; return [good.name, KINDS[good.kind], good.base, good.size, Math.round(good.base / good.size), `× ${good.volume}`, percent(good.tax), percent(taxOf(id)), good.rot ? percent(good.rot) : '无']; }),
    note: '数量：以陨铁为 1，这种货的标准库存、产出、需求都乘这个数。便宜货多，贵货少。',
  },
  {
    title: '星球大小', head: ['大小', '每周几个', '库存、产出、需求、国库'], rows: [
      ['大', PLANET_SIZES.bigOnes, `× ${PLANET_SIZES.big}`], ['中', '其余', '× 1'], ['小', PLANET_SIZES.smallOnes, `× ${PLANET_SIZES.small}`],
    ], note: '每周随机，起始星球不会是小的。',
  },
  {
    title: '每分钟产出和需求（中等星球的陨铁，D = 1000，单位：箱）', head: ['星球的平时价', '每分钟产出', '每分钟需求', '平时库存'],
    rows: [0.65, 0.8, 1, 1.25, 1.55].map((coef) => [`基准价 × ${coef}`, (perMinute('iron', 1000) * usualMake(coef)).toFixed(1), (perMinute('iron', 1000) * usualNeed(coef)).toFixed(1), money(1000 / coef)]),
    note: '实际消耗 = 需求 × 当前库存 ÷ 标准库存：库存少时省着用，多时用得快。其他货乘“数量”，大小星球再乘体量。',
  },
  {
    title: '哪种星球产什么、缺什么', head: ['星球（名字三选一）', '盛产', '缺'],
    rows: Object.entries(PLANET_TRADE).map(([id, trade]) => [PLANET_NAMES[id].join('、'), names(trade.makes), names(trade.lacks)]),
    note: '这是倾向，不是每周都一样：每周会随机，游戏里以市场页标出的「特产」「紧缺」为准。',
  },
  {
    title: '原料', head: ['产品', '原料'], rows: (Object.entries(RECIPES) as [GoodId, GoodId][]).map(([made, input]) => [GOODS[made].name, GOODS[input].name]),
    note: `产量 × (原料库存 ÷ 当地平时库存)^${INPUT_EFFECT.power}，最低 ${percent(INPUT_EFFECT.least ** INPUT_EFFECT.power)}，最高 ${percent(INPUT_EFFECT.most ** INPUT_EFFECT.power)}。原料这周没开放时不受影响。`,
  },
  {
    title: '价格', head: ['参数', '数值', '作用'], rows: [
      ['公式', '价格 = 基准价 × 标准库存 D ÷ 当前库存', '库存少一半，价格翻倍'],
      ['标准库存 D', `max(${DEPTH.least}, ${DEPTH.perTrader} × 活跃人数) × 星球大小 × 货物数量`, '人越多，市场越厚，越难推动价格'],
['产区', `每种货 1 个产区，有时 2 个`, '挑适合产它的星球'],
      ['平时价', `离产区越远越贵，按航程均匀上涨，${REGIONS.full} 小时外约是产区的 ${round(Math.exp(REGIONS.spread))} 倍`, '远途的利润来自这里；整周不变'],
      ['库存恢复', `半衰期约 ${STOCK_HALF_LIFE_H} 小时`, '买卖造成的涨跌，约 3 小时消退一半'],
      ['产量起伏', `标准差 ${YIELD_SIGMA}，半衰期 ${YIELD_HALF_LIFE_H} 小时，每 ${STEP_MS / 60_000} 分钟动一次`, '价格随之波动，几小时的航程有悬念'],
      ['一次最多买', `当时库存的 ${percent(MOST_OF_STOCK)}`, '不会被一个人买光'],
      ['邻近相似', `星球越近行情越像，相距 ${ALIKE_HOURS} 小时仍有不少关联`, '临时的涨跌附近一起动，差价要飞得远才大'],
      ['交易税', `每笔卖出收成交额的 ${percent(TRADE_TAX)}，另加货物税`, '跑一趟收一次，差价小的短途最不划算；算进纳税榜'],
    ],
    note: `例：D = 1000、陨铁 50 一箱时，买 100 箱花 ${money(costOf('iron', 50, 100, 1000))}，卖 100 箱到手 ${money(saleOf('iron', 50, 100, 1000, 1).revenue)}（已扣税）。`,
  },
  {
    title: '星系和航程', head: ['项目', '数值'], rows: [
      ['星球', `每周 ${PLANET_COUNT.least} 到 ${PLANET_COUNT.most} 个`],
      ['全图最短航程', range(ROUTES.shortest.map((hours) => hours * 60), '分钟')],
      ['全图最长航程', range(ROUTES.longest, '小时')],
    ], note: '这是没升级引擎时的时间。',
  },
  {
    title: '飞船升级', head: ['等级', '货舱', '价格', '引擎', '价格', '武器', '价格'],
    rows: HOLDS.map((hold, level) => [level, `${hold} 格`, part('hold', level), level ? `航程 −${percent(1 - ENGINE_TIME[level])}` : '标准', part('engine', level),
      level ? `被抢时少丢 ${percent(1 - WEAPON_LOSS[level])}` : '无', part('weapon', level)]),
    note: `价格按材料的基准价算，实际用船停靠星球的现价，材料从那里的库存里扣。每人只有 1 条船。升级只在本周有效，花掉的钱不影响利润榜。`,
  },
  {
    title: '每次起飞的成本', head: ['货舱', ...FLIGHT.byEngine.map((_, level) => (level ? `引擎 ${level} 级` : '没升引擎'))],
    rows: HOLDS.map((slots, hold) => [`${slots} 格`, ...FLIGHT.byEngine.map((_, engine) => flightCost({ hold, engine }))]),
    note: `货舱每格 ${FLIGHT.perSlot} 信用点，再乘引擎系数 ${FLIGHT.byEngine.join('、')}。远近一样，武器不加钱。`,
  },
  {
    title: '星球国库', head: ['项目', '数值', '说明'], rows: [
      ['平时', `${FUNDS.perDepth} × D，中等星球 D = 1000 时 ${money(purseOf(1000))}`, '收购货物的钱从这里出'],
      ['收入', '卖货款、税、飞行成本、材料费、工钱', '玩家付的每一分钱都进当地国库'],
      ['居民收支', `差额每 ${FUNDS.halfLifeH} 小时消退一半`, '钱少了居民慢慢补上，多了慢慢花掉'],
      ['收购价', `低于平时的 ${percent(FUNDS.ample)} 开始打折，见底时 ${percent(FUNDS.least)}`, '可以欠债，永远收货'],
    ],
  },
  {
    title: '路上遭遇：一趟最多一件', head: ['遭遇', '概率', '结果'], rows: [
      ['海盗', `(${percent(TROUBLE.base)} + 每小时 ${percent(TROUBLE.perHour)}) × 航线危险度，最高 ${percent(TROUBLE.pirateMost)}`, `交 ${percent(TROUBLE.toll)} 的货；或逃跑，${percent(TROUBLE.fleeSuccess)} 没事，否则丢 ${percent(TROUBLE.plunder)}。没选就自动交。有武器丢得更少`],
      ['太空风暴', `(${percent(TROUBLE.base)} + 每小时 ${percent(TROUBLE.perHour)}) 的一半，最高 ${percent(TROUBLE.most * TROUBLE.stormShare)}`, `损失 ${percent(TROUBLE.storm)} 的货`],
      ['漂流货箱', '和风暴一样', `多得 ${percent(TROUBLE.crate)} 的货`],
    ], note: `航线危险度：全星系只有一伙海盗，进出它所在的星球约 × ${PIRATES.worst}，离得远 × ${PIRATES.safest}，再看海盗强弱。武器不改变遇到海盗的概率，只减少被抢走的货；对风暴没用。`,
  },
  {
    title: '被抢劫的概率', head: ['航程', '远离海盗', '从旁边经过', '进出海盗所在的星球'],
    rows: [1 / 3, 1, 2, 4, 8].map((hours) => [hours < 1 ? `${Math.round(hours * 60)} 分钟` : `${hours} 小时`, ...[PIRATES.safest, 1, PIRATES.worst].map((danger) => percent(pirateRisk(hours, danger)))]),
  },
  {
    title: '被抢时丢多少货', head: ['武器', '交过路费或没选', '逃跑失败'],
    rows: WEAPON_LOSS.map((_, level) => [level ? `${level} 级` : '没有武器', percent(robbedShare('toll', level)), percent(robbedShare('plunder', level))]),
    note: '按箱数四舍五入，每种货至少留 1 箱。',
  },
  {
    title: '海盗的买卖', head: ['项目', '数值'], rows: [
      ['流窜', `全星系一伙，每个星球待 ${range(PIRATES.stays, '小时')}，再随机去下一个；不去起始星球`],
      ['销赃', '抢到的货一分钟内卖给它所在的星球，不交税'],
      ['买补给', `卖的钱平均买${PIRATES.buys.map((good) => GOODS[good].name).join('、')}，本周没开放的跳过`],
      ['强弱', `航线危险度 × ${PIRATES.least} 到 × ${PIRATES.most}，补给越多越强，每 ${PIRATES.halfLifeH} 小时用掉一半`],
    ],
  },
  {
    title: '星系新闻', head: ['项目', '数值'], rows: [
      ['多久一条', range(NEWS.every, '小时')], ['提前预告', range(NEWS.lead, '小时')], ['持续', range(NEWS.lasts, '小时')],
      [`急缺某种货（${percent(NEWS.odds.demand)}）`, `需求 +${moved(NEWS.demand[0])} 到 +${moved(NEWS.demand[1])}；4 小时后价格约涨 ${priceMove('demand', NEWS.demand[0], 4)}% 到 ${priceMove('demand', NEWS.demand[1], 4)}%`],
      [`大丰收（${percent(NEWS.odds.glut)}）`, `产量 +${moved(NEWS.glut[0])} 到 +${moved(NEWS.glut[1])}；4 小时后价格约跌 ${-priceMove('glut', NEWS.glut[0], 4)}% 到 ${-priceMove('glut', NEWS.glut[1], 4)}%`],
      ['海盗流窜', '不算在上面的频率里：海盗每到一个星球就播报一次，不预告，也不说会待多久'],
    ],
  },
  {
    title: '玩家 bot', head: ['项目', '数值'], rows: [
      ['数量', `星球数 × ${BOTS_PER_PLANET} − 24 小时内的真人数，最少 0`],
      ['规则', '和真人一样：花自己的本金，看同样的价格，付同样的税，会亏钱'],
      ['破产', `没货又没钱时补到 ${BOT_FLOOR}`],
    ],
  },
];

export function markdown(): string {
  const table = ({ title, head, rows, note }: Section) => [`## ${title}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`), ...(note ? ['', note] : [])].join('\n');
  return `# 曲速商人：基础数值\n\n这份文件由 \`server/src/rules.ts\` 生成，不要手改。改数值：先改 \`rules.ts\`，再在 \`server/\` 里运行 \`npm run numbers\`。\n\n${sections.map(table).join('\n\n')}\n`;
}
/** The plan page with its own copy of the tables, between the two markers. */
export function planWithNumbers(page: string): string {
  const html = sections.map(({ title, head, rows, note }) => `<h3>${title}</h3>\n<div class="scroll"><table><tr>${head.map((cell) => `<th>${cell}</th>`).join('')}</tr>\n${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('\n')}</table></div>${note ? `\n<p>${note}</p>` : ''}`).join('\n');
  const [before, rest] = page.split('<!--numbers-->');
  const after = rest?.split('<!--/numbers-->')[1];
  if (after === undefined) throw new Error('the plan has lost its <!--numbers--> markers');
  return `${before}<!--numbers-->\n${html}\n<!--/numbers-->${after}`;
}

if (import.meta.main) {
  writeFileSync(MARKDOWN, markdown());
  writeFileSync(PLAN, planWithNumbers(readFileSync(PLAN, 'utf8')));
  console.log('design/基础数值.md 和 design/第一版方案.html 已更新');
}
