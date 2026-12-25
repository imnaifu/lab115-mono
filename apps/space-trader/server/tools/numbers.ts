// Writes every base number of the game into the design documents, straight from src/rules.ts.
//   npm run numbers      (test/numbers.test.ts fails when they are out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import {
  ALIKE_HOURS, REGIONS, costOf, DEPTH, ENGINE_TIME, GOOD_IDS, GOODS, HOLDS, INPUT_EFFECT, INPUT_WORTH, levelAfter, LUXURY_SIGMA, MOST_LUCK, MOST_OF_STOCK, MOST_WORK, NEWS,
  FIRST_TRIP_LEAST, FLIGHT, flightCost, FUNDS, PIRATES, purseOf, perMinute, pirateRisk, PLANET_COUNT, STATION, WEALTH, PLANET_NAMES, PLANET_SIZES, PLANET_TRADE, RECIPES, RELIEF, robbedShare, ROUTES, RUSH, saleOf, START_CASH, UPGRADE_COST, STEP_MS, STOCK_HALF_LIFE_H, taxOf, TRADE_TAX, TROUBLE, usualMake, usualNeed, WEAPON_LOSS, workShare, YIELD_HALF_LIFE_H, YIELD_SIGMA, type GoodId, type Kind, type Part, MARKET,
} from '../src/rules.ts';
import { BOT_FLOOR, BOT_VISITS, TRADERS } from '../src/world.ts';

export const MARKDOWN = new URL('../../design/基础数值.md', import.meta.url);
export const PLAN = new URL('../../design/第一版方案.html', import.meta.url);

const KINDS: Partial<Record<Kind, string>> = { raw: '原料', need: '生存必需品', arms: '武器装备', luxury: '奢侈品' };
const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;
const round = (value: number) => Math.round(value * 100) / 100;
const money = (value: number) => Math.round(value).toLocaleString('en-US');
const range = ([low, high]: readonly number[], unit: string) => `${Math.round(low * 100) / 100} 到 ${Math.round(high * 100) / 100} ${unit}`;
const moved = (shift: number) => percent(Math.exp(shift) - 1);
const names = (goods: GoodId[]) => goods.map((good) => GOODS[good].name).join('、');
/** How far news has moved a price that was at rest, after some hours. */
const priceMove = (kind: 'demand' | 'glut', shift: number, hours: number) =>
  Math.round((1 / levelAfter(1, 1, 1, [{ kind, planet: '', good: 'water', shift, announceAt: 0, startAt: 0, endAt: Infinity }], '', 'water', 0, hours * 3_600_000) - 1) * 100);

const part = (what: Part, level: number) => (level ? money(UPGRADE_COST[what][level - 1]) : '—');
type Section = { title: string; head: string[]; rows: (string | number)[][]; note?: string };
const sections: Section[] = [
  {
    title: '开局和赛季', head: ['项目', '数值'], rows: [
      ['赛季', '1 周，UTC 周日 14:00（北京周日 22:00）全球同时换新星系，没卖掉的货不算'],
      ['开局资金', money(START_CASH)],
      ['飞行成本', `开局小船每次起飞 ${flightCost({ hold: 0, engine: 0 })}，算进货物成本，付给当地国库`],
      ['开局飞船', `1 条，${HOLDS[0]} 格`],
      ['新人第一趟', `就在本赛季星系里，引导推荐预计至少赚 ${money(FIRST_TRIP_LEAST)} 的航线里最短的一条，航程和行情都是真的`],
      ['没钱时的运单', `现金低于 ${RELIEF.below} 且船上没货时可接，得 ${RELIEF.pay}，不算进榜单`],
      ['自动卖出', '「自动出货」开关，每趟默认关闭'],
    ],
  },
  {
    title: `货物：共 ${GOOD_IDS.length} 种，每赛季全部开放`, head: ['货物', '类别', '基准价', '占格', '每格价值', '数量', '货物税', '卖出总税率', '每小时损耗'],
    rows: GOOD_IDS.map((id) => { const good = GOODS[id]; return [good.name, KINDS[good.kind]!, good.base, good.size, Math.round(good.base / good.size), `× ${good.volume}`, percent(good.tax), percent(taxOf(id)), good.rot ? percent(good.rot) : '无']; }),
    note: '数量：这种货的标准库存、产出、需求都乘这个数，净水是 1。便宜货多，贵货少。',
  },
  {
    title: '星球大小', head: ['大小', '库存、产出、需求', '国库（深度 1000 时）'], rows: [
      ['最小', `× ${PLANET_SIZES.least}`, money(purseOf(1000 * PLANET_SIZES.least))], ['最大', `× ${PLANET_SIZES.most}`, money(purseOf(1000 * PLANET_SIZES.most))], ['空间站', `× ${STATION.size}`, money(purseOf(1000 * STATION.size))],
    ], note: `每颗星球每赛季在最小和最大之间随机，每季都有大有小。${PLANET_SIZES.big} 以上算大星球，${PLANET_SIZES.small} 以下算小星球。开局随机分到停船最少的星球之一，避开赏金猎人。`,
  },
  {
    title: '每分钟产出和需求（中等星球的净水，D = 1000，单位：箱）', head: ['星球的平时价', '每分钟产出', '每分钟需求', '平时库存'],
    rows: [0.65, 0.8, 1, 1.25, 1.55].map((coef) => [`基准价 × ${coef}`, (perMinute('water', 1000) * usualMake(coef)).toFixed(1), (perMinute('water', 1000) * usualNeed(coef)).toFixed(1), money(1000 / coef)]),
    note: '实际消耗 = 需求 × 当前库存 ÷ 标准库存：库存少时省着用，多时用得快。其他货乘“数量”，大小星球再乘体量。',
  },
  {
    title: '每个星球交易什么', head: ['项目', '数值'],
    rows: [['可交易的货', `${MARKET.goods} 种，都能买也能卖`], ['标「产出」', `${MARKET.known} 种，当地最便宜的`], ['标「需求」', `${MARKET.known} 种，当地最贵的`], ['每种货至少', `${MARKET.leastPlanets} 个星球交易，外加空间站`], ['空间站', `${GOOD_IDS.length} 种全都交易，平时价等于全星系的中间价`], ['空间站手续费', `每笔卖出另收成交额的 ${percent(STATION.fee)}`]],
  },
  {
    title: '哪种星球产什么、缺什么', head: ['星球', '盛产', '缺'],
    rows: Object.entries(PLANET_TRADE).map(([id, trade]) => [PLANET_NAMES[id], names(trade.makes), names(trade.lacks)]),
    note: '这是倾向，不是每赛季都一样：每赛季会随机，游戏里以市场页标出的「产出」「需求」为准。',
  },
  {
    title: '原料', head: ['成品', '原料', '占当地原料平时消耗的'], rows: GOOD_IDS.flatMap((made) => (RECIPES[made] ? [[GOODS[made].name, RECIPES[made]!.map((input) => GOODS[input].name).join(' + '), RECIPES[made]!.map((input) => percent(Math.round(workShare(input, made) * 100) / 100)).join('、')]] : [])),
    note: `产量 × (原料库存 ÷ 当地平时库存)^${INPUT_EFFECT.power}，最低 ${percent(INPUT_EFFECT.least ** INPUT_EFFECT.power)}，最高 ${percent(INPUT_EFFECT.most ** INPUT_EFFECT.power)}。两种原料时看更缺的那种。原料用量按成品价值的 ${percent(INPUT_WORTH)} 折算，两种原料各一半；工厂比平时忙多少，这部分消耗就多多少，最多按 ${MOST_WORK} 倍算。`,
  },
  {
    title: '价格', head: ['参数', '数值', '作用'], rows: [
      ['公式', '价格 = 基准价 × 标准库存 D ÷ 当前库存', '库存少一半，价格翻倍'],
      ['标准库存 D', `max(${DEPTH.least}, ${DEPTH.perTrader} × 活跃人数) × 星球大小 × 货物数量`, '人越多，市场越厚，越难推动价格'],
['产区', `每种货 1 个产区，有时 2 个`, '挑适合产它的星球'],
      ['平时价', `离产区越远越贵，按航程均匀上涨，${REGIONS.full} 小时外约是产区的 ${round(Math.exp(REGIONS.spread))} 倍`, '远途的利润来自这里；整个赛季不变'],
      ['库存恢复', `半衰期约 ${STOCK_HALF_LIFE_H} 小时`, '买卖造成的涨跌，约 3 小时消退一半'],
      ['产量起伏', `标准差 ${YIELD_SIGMA}，奢侈品 ${LUXURY_SIGMA}，最多偏离 ${MOST_LUCK} 倍标准差，半衰期 ${YIELD_HALF_LIFE_H} 小时，每 ${STEP_MS / 60_000} 分钟动一次`, '价格随之波动，几小时的航程有悬念'],
      ['一次最多买', `当时库存的 ${percent(MOST_OF_STOCK)}`, '不会被一个人买光'],
      ['邻近相似', `星球越近行情越像，相距 ${ALIKE_HOURS} 小时仍有不少关联`, '临时的涨跌附近一起动，差价要飞得远才大'],
      ['交易税', `每笔卖出收成交额的 ${percent(TRADE_TAX)}，另加货物税`, '跑一趟收一次，差价小的短途最不划算'],
    ],
    note: `例：D = 1000、净水 60 一箱时，买 100 箱花 ${money(costOf('water', 60, 100, 1000))}，卖 100 箱到手 ${money(saleOf('water', 60, 100, 1000, 1).revenue)}（已扣税）。`,
  },
  {
    title: '星系和航程', head: ['项目', '数值'], rows: [
      ['星球', `每赛季 ${PLANET_COUNT.least} 到 ${PLANET_COUNT.most} 个，从 ${Object.keys(PLANET_NAMES).length} 个里随机开放，位置固定；正中另有 1 个空间站，每赛季都在`],
      ['最长航程', `不超过 ${ROUTES.longest} 小时`],
    ], note: '这是没升级引擎时的时间。',
  },
  {
    title: '飞船升级', head: ['等级', '货舱', '价格', '引擎', '价格', '爆能炮', '价格'],
    rows: HOLDS.map((hold, level) => [level, `${hold} 格`, part('hold', level), level ? `航程 −${percent(1 - ENGINE_TIME[level])}` : '标准', part('engine', level),
      level ? `被抢时少丢 ${percent(1 - WEAPON_LOSS[level])}` : '无', part('weapon', level)]),
    note: `只花钱，在哪个星球升级都一个价。每人只有 1 条船。升级只在本赛季有效，花掉的钱不影响利润榜。`,
  },
  {
    title: '每次起飞的成本', head: ['货舱', ...FLIGHT.byEngine.map((_, level) => (level ? `引擎 ${level} 级` : '没升引擎'))],
    rows: HOLDS.map((slots, hold) => [`${slots} 格`, ...FLIGHT.byEngine.map((_, engine) => flightCost({ hold, engine }))]),
    note: `货舱每格 ${FLIGHT.perSlot} 信用点，再乘引擎系数 ${FLIGHT.byEngine.join('、')}。远近一样，爆能炮不加钱。`,
  },
  {
    title: '星球国库', head: ['项目', '数值', '说明'], rows: [
      ['平时', `${FUNDS.perDepth} × D，中等星球 D = 1000 时 ${money(purseOf(1000))}`, '收购货物的钱从这里出'],
      ['收入', '卖货款、税、飞行成本、升级费', '玩家付的每一分钱都进当地国库'],
      ['居民收支', `差额每 ${FUNDS.halfLifeH} 小时消退一半`, '钱少了居民慢慢补上，多了慢慢花掉'],
      ['繁荣度', `平时 100，在 ${WEALTH.least * 100} 到 ${WEALTH.most * 100} 之间`, `看最近 ${WEALTH.window} 小时送来的货比全星系平均多还是少，每 ${WEALTH.halfLifeH} 小时走一半；库存、产出、需求、国库都跟着变`],
      ['收购价', `低于平时的 ${percent(FUNDS.ample)} 开始打折，见底时 ${percent(FUNDS.least)}`, '可以欠债，永远收货'],
    ],
  },
  {
    title: '路上遭遇：一趟最多一件', head: ['遭遇', '概率', '结果'], rows: [
      ['赏金猎人', `(${percent(TROUBLE.base)} + 每小时 ${percent(TROUBLE.perHour)}) × 航线危险度，最高 ${percent(TROUBLE.pirateMost)}`, `自动结算：抢走 ${percent(TROUBLE.robbed)} 的货，有爆能炮丢得更少`],
    ], note: `航线危险度：全星系只有一伙赏金猎人，进出它所在的星球约 × ${PIRATES.worst}，离得远 × ${PIRATES.safest}，再看赏金猎人强弱。爆能炮不改变遇到赏金猎人的概率，只减少被抢走的货。`,
  },
  {
    title: '被抢劫的概率', head: ['航程', '远离赏金猎人', '从旁边经过', '进出赏金猎人所在的星球'],
    rows: [1 / 3, 1, 2, 3, 4].map((hours) => [hours < 1 ? `${Math.round(hours * 60)} 分钟` : `${hours} 小时`, ...[PIRATES.safest, 1, PIRATES.worst].map((danger) => percent(pirateRisk(hours, danger)))]),
  },
  {
    title: '被抢时丢多少货', head: ['爆能炮', '被抢走'],
    rows: WEAPON_LOSS.map((_, level) => [level ? `${level} 级` : '没有爆能炮', percent(robbedShare(level))]),
    note: '按箱数四舍五入，每种货至少留 1 箱。',
  },
  {
    title: '赏金猎人的买卖', head: ['项目', '数值'], rows: [
      ['流窜', `全星系一伙，每个星球待 ${range(PIRATES.stays, '小时')}，再随机去下一个`],
      ['销赃', '抢到的货一分钟内卖给它所在的星球，不交税'],
      ['买补给', `卖的钱平均买${PIRATES.buys.filter((good) => GOOD_IDS.includes(good)).map((good) => GOODS[good].name).join('、')}`],
      ['强弱', `航线危险度 × ${PIRATES.least} 到 × ${PIRATES.most}，补给越多越强，每 ${PIRATES.halfLifeH} 小时用掉一半`],
    ],
  },
  {
    title: '星系新闻', head: ['项目', '数值'], rows: [
      ['随机事件', `同一时刻只有一个，每 ${range(NEWS.every, '小时')}换下一个；发生时才播报，不预告`],
      [`急缺某种货（${percent(NEWS.odds.demand)}）`, `需求 +${moved(NEWS.demand[0])} 到 +${moved(NEWS.demand[1])}；4 小时后价格约涨 ${priceMove('demand', NEWS.demand[0], 4)}% 到 ${priceMove('demand', NEWS.demand[1], 4)}%`],
      [`大丰收（${percent(NEWS.odds.glut)}）`, `产量 +${moved(NEWS.glut[0])} 到 +${moved(NEWS.glut[1])}；4 小时后价格约跌 ${-priceMove('glut', NEWS.glut[0], 4)}% 到 ${-priceMove('glut', NEWS.glut[1], 4)}%`],
    ],
  },
  {
    title: '急单', head: ['项目', '数值'], rows: [
      ['多久一张', `每 ${RUSH.every} 小时，${RUSH.lasts} 小时内有效`],
      ['价格', `比贴单时的当地价高 ${percent(RUSH.premium)}`],
      ['大小', `总价约 $${RUSH.worth[0]} 到 $${RUSH.worth[1]}，至少 ${RUSH.leastBoxes} 箱，最多占 ${RUSH.mostSlots} 格`],
    ],
  },
  {
    title: '玩家 bot', head: ['项目', '数值'], rows: [
      ['来的次数', `每 ${range(BOT_VISITS, '小时')}一次`],
      ['数量', `${TRADERS} − 24 小时内的真人数，最少 0`],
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
