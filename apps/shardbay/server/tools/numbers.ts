// Writes every base number of the game into the design documents, straight from src/rules.ts.
//   npm run numbers      (test/numbers.test.ts fails when they are out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import {
  EVENTS, THEMES, HOMES, REGIONS, costOf, DEPTH, buySlots, CRATE, crateBoxes, CRAFTS, CRAFT_IDS, CUSTOMS, GOOD_IDS, GOODS, LEAST_HOLD, INPUT_EFFECT, INPUT_WORTH, MOST_LUCK, MOST_OF_STOCK, MOST_WORK,
  BATTERY, DEAREST, PRICE_POWER, PULL, FIRST_TRIP_LEAST, FLIGHT, flightCost, FUNDS, LAWLESS, ROBBED, robberyChance, searchChance, TRADE_IN, purseOf, perMinute, PLANET_COUNT, STATION, WEALTH, PLANET_NAMES, PLANET_SIZES, PLANET_TRADE, RECIPES, LOAN, ROUTES, RUSH, rushBoxes, saleOf, START_CASH, UPGRADE_COST, STEP_MS, STOCK_HALF_LIFE_H, taxOf, TRADE_TAX, usualMake, usualNeed, workShare, YIELD_HALF_LIFE_H, YIELD_SIGMA, type GoodId, type Kind, type Craft, MARKET,
} from '../src/rules.ts';
import { BOT_FLOOR, BOT_PACE, BOT_SLEEP_H, BOT_VIEW, CREW, PLANS, TRADERS } from '../src/world.ts';

/** From the safest to the roughest. */
const LANE_ENDS = Object.keys(LAWLESS).sort((a, b) => LAWLESS[a] - LAWLESS[b]);
const laneName = (id: string) => PLANET_NAMES[id] ?? STATION.name;
export const MARKDOWN = new URL('../../design/基础数值.md', import.meta.url);
export const PLAN = new URL('../../design/第一版方案.html', import.meta.url);

const KINDS: Record<Kind, string> = { raw: '原料', need: '生存必需品', arms: '武器装备', luxury: '奢侈品' };
const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;
const round = (value: number) => Math.round(value * 100) / 100;
const money = (value: number) => Math.round(value).toLocaleString('en-US');
const names = (goods: GoodId[]) => goods.map((good) => GOODS[good].name).join('、');
const CRAFT_NAMES: Record<Craft, string> = { freighter: '货船', smuggler: '走私船', pirate: '海盗船' };
type Section = { title: string; head: string[]; rows: (string | number)[][]; note?: string };
const sections: Section[] = [
  {
    title: '开局和赛季', head: ['项目', '数值'], rows: [
      ['赛季', '1 周，UTC 周日 14:00（北京周日 22:00）全球同时换新星系，没卖掉的货不算'],
      ['开局资金', money(START_CASH)],
      ['飞行成本', `每次 ${flightCost(ROUTES.shortest)} 到 ${flightCost(ROUTES.longest)}，只看远近，算进货物成本，付给当地国库`],
      ['开局飞船', `1 条，${LEAST_HOLD} 格，没有种类`],
      ['新人第一趟', `就在本赛季星系里，引导推荐预计至少赚 ${money(FIRST_TRIP_LEAST)} 的航线里最短的一条，航程和行情都是真的`],
      ['没钱时借钱', `现金低于 ${LOAN.below}、停在港口且船上没货时，每次借 ${LOAN.amount}，不收利息；每次卖货拿出 ${LOAN.share * 100}% 还债，不算进榜单`],
      ['自动卖出', '「自动出货」开关，每趟默认关闭'],
    ],
  },
  {
    title: `货物：共 ${GOOD_IDS.length} 种，每赛季全部开放`, head: ['货物', '类别', '基准价', '占格', '每格价值', '数量', '货物税', '卖出总税率'],
    rows: GOOD_IDS.map((id) => { const good = GOODS[id]; return [good.name, KINDS[good.kind], good.base, good.size, Math.round(good.base / good.size), `× ${good.volume}`, percent(good.tax), percent(taxOf(id))]; }),
    note: '数量：这种货的标准库存、生产、需求都乘这个数，净水是 1。便宜货多，贵货少。',
  },
  {
    title: '星球大小', head: ['大小', '库存、生产、需求', '国库（深度 1000 时）'], rows: [
      ['最小', `× ${PLANET_SIZES.least}`, money(purseOf(1000 * PLANET_SIZES.least))], ['最大', `× ${PLANET_SIZES.most}`, money(purseOf(1000 * PLANET_SIZES.most))], ['空间站', `× ${STATION.size}`, money(purseOf(1000 * STATION.size))],
    ], note: `每颗星球每赛季在最小和最大之间随机，每季都有大有小。${PLANET_SIZES.big} 以上算大星球，${PLANET_SIZES.small} 以下算小星球。开局随机分到停船最少的星球之一，避开海盗。`,
  },
  {
    title: '每分钟生产和需求（中等星球的净水，D = 1000，单位：箱）', head: ['星球的平时价', '每分钟生产', '每分钟需求', '平时库存'],
    rows: [0.5, 0.7, 1, 1.4, 2].map((coef) => [`基准价 × ${coef}`, (perMinute('water', 1000) * usualMake(coef)).toFixed(1), (perMinute('water', 1000) * usualNeed(coef)).toFixed(1), money(1000 / coef)]),
    note: '实际消耗 = 需求 × 当前库存 ÷ 标准库存：库存少时省着用，多时用得快。其他货乘“数量”，大小星球再乘体量。',
  },
  {
    title: '每个星球交易什么', head: ['项目', '数值'],
    rows: [['可交易的货', `${MARKET.goods} 种，都能买也能卖`], ['标「生产」', `${HOMES.each} 种，它自己产的；别的一概不产`], ['标「需求」', `${MARKET.goods - HOMES.each} 种，它不产、要靠船送的`], ['每种货至少', '有 1 个不产它的星球收，外加空间站'], ['空间站', `${GOOD_IDS.length} 种全都交易，平时价等于全星系的中间价`], ['空间站手续费', `每笔卖出另收成交额的 ${percent(STATION.fee)}`]],
  },
  {
    title: '哪种星球产什么、缺什么', head: ['星球', '盛产', '缺'],
    rows: Object.entries(PLANET_TRADE).map(([id, trade]) => [PLANET_NAMES[id], names(trade.makes), names(trade.lacks)]),
    note: '这是倾向，不是每赛季都一样：每赛季会随机，游戏里以市场页标出的「生产」「需求」为准。',
  },
  {
    title: '原料', head: ['成品', '原料', '占当地原料平时消耗的'], rows: GOOD_IDS.flatMap((made) => (RECIPES[made] ? [[GOODS[made].name, RECIPES[made]!.map((input) => GOODS[input].name).join(' + '), RECIPES[made]!.map((input) => percent(Math.round(workShare(input, made) * 100) / 100)).join('、')]] : [])),
    note: `产量 × (原料库存 ÷ 当地平时库存)^${INPUT_EFFECT.power}，最低 ${percent(INPUT_EFFECT.least ** INPUT_EFFECT.power)}，最高 ${percent(INPUT_EFFECT.most ** INPUT_EFFECT.power)}。两种原料时看更缺的那种。原料用量按成品价值的 ${percent(INPUT_WORTH)} 折算，两种原料各一半；造得比平时多多少，这部分消耗就多多少，最多按 ${MOST_WORK} 倍算。`,
  },
  {
    title: '价格', head: ['参数', '数值', '作用'], rows: [
      ['公式', `价格 = 基准价 × (标准库存 D × 供需系数 ÷ 当前库存)^${round(PRICE_POWER)}`, `库存少一半，价格变成 ${round(2 ** PRICE_POWER)} 倍`],
      ['供需系数', `平时 1；消耗 ${THEMES.war.times} 倍或产量剩 ${percent(THEMES.strike.times)} 时 ${round(THEMES.war.times ** PULL.up)}，消耗剩 ${percent(THEMES.truce.times)} 时 ${round(THEMES.truce.times ** PULL.down)}，产量 ${THEMES.harvest.times} 倍时 ${round(THEMES.harvest.times ** -PULL.down)}`, '大事一开始就生效，结束就回到 1'],
      ['标准库存 D', `max(${DEPTH.least}, ${DEPTH.perTrader} × 活跃人数) × 星球大小 × 货物数量`, '人越多，市场越厚，越难推动价格'],
['产地', `每颗星球产 ${HOMES.each} 种，每种货 1 到 2 个产地`, '挑适合产它的星球，尽量不和原料同在一处'],
      ['非产地', `产量为 0，没人送货时库存约 ${HOMES.lastsH} 小时少一半，价格最高到基准价的 ${round(DEAREST)} 倍`, '全靠船送；平时越贵的地方用得越慢'],
      ['开局价', `离产地越远越贵，按航程均匀上涨，${REGIONS.full} 小时外约是产地的 ${round(Math.exp(REGIONS.spread * PRICE_POWER))} 倍`, '远途的利润来自这里；之后看有没有人送'],
      ['产地库存恢复', `半衰期约 ${STOCK_HALF_LIFE_H} 小时`, '买卖造成的涨跌，约 3 小时消退一半'],
      ['产量起伏', `标准差 ${YIELD_SIGMA}，最多偏离 ${MOST_LUCK} 倍标准差，半衰期 ${YIELD_HALF_LIFE_H} 小时，每 ${STEP_MS / 3_600_000} 小时变一次，每颗星球各变各的、时间点错开`, '价格平时也有点活气；大涨大跌来自大事'],
      ['一次最多买', `当时库存的 ${percent(MOST_OF_STOCK)}`, '不会被一个人买光'],
      ['交易税', `每笔卖出收成交额的 ${percent(TRADE_TAX)}，另加货物税`, '跑一趟收一次，差价小的短途最不划算'],
    ],
    note: `例：D = 1000、净水 60 一箱时，买 100 箱花 ${money(costOf('water', 60, 100, 1000))}，卖 100 箱到手 ${money(saleOf('water', 60, 100, 1000, 1).revenue)}（已扣税）。`,
  },
  {
    title: '星系和航程', head: ['项目', '数值'], rows: [
      ['星球', `每赛季 ${PLANET_COUNT} 个，从 ${Object.keys(PLANET_NAMES).length} 个里随机开放，位置固定；正中另有 1 个空间站，每赛季都在`],
      ['最长航程', `不超过 ${ROUTES.longest} 小时`],
    ], note: '这是货船和开局船的时间，走私船和海盗船更快。',
  },
  {
    title: '三种船', head: ['', ...CRAFT_IDS.map((craft) => CRAFT_NAMES[craft])], rows: [
      ['飞行时间', ...CRAFT_IDS.map((craft) => percent(CRAFTS[craft].time))],
      ...UPGRADE_COST.map((cost, i) => [`${i + 1} 级货舱，${money(cost)}`, ...CRAFT_IDS.map((craft) => `${CRAFTS[craft].holds[i + 1]} 格${craft === 'pirate' ? `，最多买 ${buySlots({ craft, hold: i + 1 })} 格` : ''}`)]),
      ['税和手续费', '照交', '全免', '照交'],
      ['碰到一艘海盗船时被抢的概率', ...CRAFT_IDS.map((craft) => (CRAFTS[craft].robbed ? `平均约 ${percent(CRAFTS[craft].robbed)}` : '不会'))],
    ],
    note: `开局的船没有种类，${LEAST_HOLD} 格，不会被抢，其他和货船一样；第一次升级时选。想换方向先退回普通船，退花费的 ${percent(TRADE_IN)}，再重新选。升级只在本赛季有效，花掉的钱不影响利润榜。`,
  },
  {
    title: '每次飞行的成本', head: ['航程', '飞行成本'],
    rows: [0.5, 1, 2, 3, ROUTES.longest].map((way) => [`${way} 小时`, `${flightCost(way)}`]),
    note: `每次 ${FLIGHT.base}，再加每小时 ${FLIGHT.perHour}。只看远近，和船的种类、大小没关系。电量也按航程算，船快不省电。电量充满能飞 ${BATTERY.hours} 小时，停港 1 小时充回 ${BATTERY.perHour} 小时。`,
  },
  {
    title: '星球国库', head: ['项目', '数值', '说明'], rows: [
      ['平时', `${FUNDS.perDepth} × D，中等星球 D = 1000 时 ${money(purseOf(1000))}`, '收购货物的钱从这里出'],
      ['收入', '卖货款、税、飞行成本、升级费', '玩家付的每一分钱都进当地国库'],
      ['居民收支', `差额每 ${FUNDS.halfLifeH} 小时消退一半`, '钱少了居民慢慢补上，多了慢慢花掉'],
      ['繁荣度', `平时 100，在 ${WEALTH.least * 100} 到 ${WEALTH.most * 100} 之间`, `看最近 ${WEALTH.window} 小时送来的货比全星系平均多还是少，每 ${WEALTH.halfLifeH} 小时走一半；库存、生产、需求、国库都跟着变`],
      ['收购价', `低于平时的 ${percent(FUNDS.ample)} 开始打折，见底时 ${percent(FUNDS.least)}`, '可以欠债，永远收货'],
    ],
  },
  {
    title: '抢劫和海关', head: ['遭遇', '概率', '结果'], rows: [
      ['海盗船', '只抢货船和走私船；同一条航线上每碰到一艘算一次，见下表；一趟最多被抢一次', `被抢走 ${percent(ROBBED)} 的货，直到海盗船装满；先拿每格最贵的`],
      ['海关', `只查走私船，到港时查一次：${percent(CUSTOMS.least)} 到 ${percent(CUSTOMS.most)}，治安越高越严`, `没收 ${percent(CUSTOMS.share)} 的货`],
    ], note: '按箱数四舍五入，每种货至少留 1 箱。',
  },
  {
    title: '盲盒', head: ['货', '一个盲盒里有', '按基准价值'],
    rows: (Object.keys(GOODS) as GoodId[]).map((good) => [GOODS[good].name, `${crateBoxes(good)} 箱`, money(crateBoxes(good) * GOODS[good].base)]),
    note: `海关没收的货装进盲盒，在空间站卖，${money(CRATE.price)} 一个，占 ${CRATE.slots} 格，里面是同一种货，付了钱才知道是什么。凑不满一个的先留着。只有玩家能买，bot 不买。开出来的货要运到别处才能卖。`,
  },
  {
    title: '碰到一艘海盗船时，被抢的概率', head: ['', ...LANE_ENDS.map((id) => laneName(id).slice(-2))],
    rows: LANE_ENDS.map((from) => [laneName(from), ...LANE_ENDS.map((to) => (from === to ? '—' : percent(robberyChance(from, to, 'freighter'))))]),
    note: `按两头的治安算，来回一样。货船和走私船都一样，开局的船和海盗船不会被抢。列名是星球名的后两个字。`,
  },
  {
    title: '走私船到港被查的概率', head: ['星球', '概率'],
    rows: LANE_ENDS.map((id) => [laneName(id), percent(searchChance(id, 'smuggler'))]),
  },
  {
    title: '星际情报', head: ['项目', '数值'], rows: [
      ['同时几件', `最多 ${EVENTS.atOnce} 件；一颗星球同时一件，同一种大事同时一件`],
      ['持续', `${EVENTS.lasts} 小时；大批到货和仓库失火是一下子的事，情报也挂 ${EVENTS.lasts} 小时。一件结束后 ${EVENTS.pause.join(' 到 ')} 小时出下一件`],
      ['预告', `备战和庆典提前 ${EVENTS.ahead} 小时，其他突发；开季后 ${EVENTS.opening.join(' 到 ')} 小时才开始第一批`],
      ['库存', `大批到货变成 ${THEMES.lode.times} 倍，仓库失火剩 ${percent(THEMES.storm.times)}，马上生效`],
      ['产量', `产量暴增到平时的 ${THEMES.harvest.times} 倍，全员罢工剩 ${percent(THEMES.strike.times)}`],
      ['消耗', `备战、庆典、疫情到平时的 ${THEMES.war.times} 倍，停战剩 ${percent(THEMES.truce.times)}`],
      ['在哪', '体量越大的星球越常有；空间站没有'],
    ],
  },
  {
    title: '悬赏', head: ['项目', '数值'], rows: [
      ['多久一张', `每 ${RUSH.every} 小时，${RUSH.lasts} 小时内有效，同时只有一张；提前交满的话，${RUSH.again} 小时后贴下一张`],
      ['贴什么', '全场库存最低的货（和标准库存比），不连着贴同一张'],
      ['价格', `比贴单时的当地价高 ${percent(RUSH.premium)}`],
      ['大小', `${RUSH.slots[0]} 到 ${RUSH.slots[1]} 格的货，总价最多是当地平时国库的 ${percent(RUSH.purse)}`],
      ['箱数', GOOD_IDS.map((good) => `${GOODS[good].name} ${[0, 1].map((roll) => rushBoxes(good, 0.01, 1e6, roll)).join('–')}`).join('、')],
    ],
  },
  {
    title: '玩家 bot', head: ['项目', '数值'], rows: [
      ...Object.entries(PLANS).map(([id, { label }]) => [label, `每 ${CREW.length} 个里 ${CREW.filter((each) => each === id).length} 个`]),
      ['节奏', `有电就跑，最多每天飞 ${BATTERY.hours} 小时；醒着时到港马上卖货，电够就接着飞；电不够或没值得跑的，过 ${BOT_PACE.retry[0] * 60} 到 ${BOT_PACE.retry[1] * 60} 分钟再看`],
      ['睡觉', `每天 ${BOT_SLEEP_H} 小时，睡觉时间平均错开，睡着时到港的货等醒了再卖`],
      ['眼界', `每次出发前只看随机 ${BOT_VIEW} 颗星球；不看、不估、不记别处的价格，只按生产、需求、悬赏和情报选`],
      ['数量', `${TRADERS} − 24 小时内来过、卖出过货的真人数，最少 0`],
      ['规则', '和真人一样：花自己的本金，看同样的价格，付同样的税，会亏钱'],
      ['破产', `没货又没钱时补到 ${BOT_FLOOR}`],
    ],
  },
];

export function markdown(): string {
  const table = ({ title, head, rows, note }: Section) => [`## ${title}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`), ...(note ? ['', note] : [])].join('\n');
  return `# 星际跑商：基础数值\n\n这份文件由 \`server/src/rules.ts\` 生成，不要手改。改数值：先改 \`rules.ts\`，再在 \`server/\` 里运行 \`npm run numbers\`。\n\n${sections.map(table).join('\n\n')}\n`;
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
