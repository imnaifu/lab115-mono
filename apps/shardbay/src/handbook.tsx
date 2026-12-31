// The handbook: how the game works, for whoever wants to look it up. Its numbers come from the rules.
import { useRef, type ReactNode } from 'react';
import {
  BATTERY, EVENTS, HOMES, DEAREST, feeAt, flightCost, GOOD_IDS, GOODS, CRAFT_IDS, CRAFTS, CRATE, CUSTOMS, LEVELS, RECIPES, LOAN, PIRATE_BUYS, ROBBED, ROUTES, RUSH, START_CASH, STATION, TRADE_TAX, TRADE_IN, UPGRADE_COST, type GoodId, type Kind,
  THEMES,
} from '../server/src/rules.ts';
import { GoodIcon } from './art.tsx';
import { EmblemIcon } from './ship.tsx';
import { openBox } from './box.ts';
import { goodName, say } from './lang.ts';
import { CRAFT_TEXT, KIND_TEXT, money } from './text.ts';

const percent = (share: number) => `${Math.round(share * 100)}%`;
const KINDS: Kind[] = ['raw', 'need', 'arms', 'luxury'];
const ofKind = (kind: Kind) => GOOD_IDS.filter((good) => GOODS[good].kind === kind);
const made = GOOD_IDS.filter((good) => RECIPES[good]);
const Good = ({ good }: { good: GoodId }) => <span className="with-icon"><GoodIcon good={good} plain size={24} />{goodName(good)}</span>;
const Lines = ({ lines }: { lines: ReactNode[] }) => <ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>;

function chapters(): { title: string; body: ReactNode }[] {
  const cheapest = flightCost(ROUTES.shortest);
  const dearest = flightCost(ROUTES.longest);
  return [
    { title: say('怎么赚钱', 'Making money'), body: <Lines lines={[
      say('在便宜的地方买，运到贵的地方卖，差价就是你的。', 'Buy where it is cheap, sell where it is dear, keep the difference.'),
      say(`每颗星球只产 ${HOMES.each} 种货，市场里标「生产」，在那里买最便宜。别的货它一概不产，全靠船送。`, `Each planet makes only ${HOMES.each} goods, marked 'Made here' in the market: buy them there. Everything else has to be shipped in.`),
      say('价格看库存够用多久：库存少、抢着要，就贵；库存多、没人要，就便宜。大事一来，价格马上跳。', 'A price goes by how long the stock will last: little left and much wanted is dear, plenty and unwanted is cheap. An event moves it at once.'),
      say(`没人送的货会越来越少，价格慢慢涨，最高到基准价的 ${DEAREST.toFixed(1)} 倍。标「需求」的，这里不产，只能靠船送。`, `What nobody brings runs low and gets dearer, up to ${DEAREST.toFixed(1)} times the base price. 'Needed' goods aren't made here: only ships bring them.`),
      say('手上没有值得带的货，可以空船飞去别处买，飞行成本照付。', 'Nothing worth carrying? Fly empty and buy elsewhere. The flight still costs money.'),
      say('停靠的星球看到的是现在的价格。别处的是旧价格：飞过去要多久，看到的就是多久以前的。', 'Where your ship is docked you see prices as they are now. Elsewhere they are as old as the flight there is long.'),
      say('一条船可以混装几种货。榜单只看利润，卖出去才算数。', 'One ship can carry several goods. Ranks go by profit, and only sold cargo counts.'),
    ]} /> },
    { title: say('商品关系', 'What is made of what'), body: <>
      <table><tbody>{made.map((good) => <tr key={good}><th><Good good={good} /></th><td>{RECIPES[good]!.map((input) => <Good key={input} good={input} />)}</td></tr>)}</tbody></table>
      <Lines lines={[
        say('左边是成品，右边是它的原料。', 'Goods on the left are made from those on the right.'),
        say('原料缺了，成品产得少，过一阵就会涨价。', 'Short of inputs, a planet makes less, and the price rises after a while.'),
        say(`${ofKind('luxury').map(goodName).join('、')}没有原料，税也最高。`, `Luxuries (${ofKind('luxury').map(goodName).join(' and ')}) need no inputs, and are taxed the most.`),
      ]} />
    </> },
    { title: say('税怎么收', 'Taxes'), body: <>
      <table><tbody>{KINDS.map((kind) => <tr key={kind}><th>{KIND_TEXT[kind]()}<small>{ofKind(kind).map(goodName).join(say('、', ', '))}</small></th><td className="number">{percent(GOODS[ofKind(kind)[0]].tax)}</td></tr>)}</tbody></table>
      <Lines lines={[
        say('只在卖出时收，按卖价算；买货不收税。', 'Taken from the sale price when you sell. Buying is free of tax.'),
        say(`另外每笔卖出都收 ${percent(TRADE_TAX)} 交易税。`, `Every sale also pays a ${percent(TRADE_TAX)} trade tax.`),
        say(`在空间站卖，再加 ${percent(feeAt(STATION.id))} 手续费。`, `Selling at the station adds a ${percent(feeAt(STATION.id))} fee.`),
        say('走私船什么税都不交，手续费也免。', 'Smugglers pay none of these, the fee included.'),
        say('起飞前能看到税率，卸货时能看到每一项扣了多少。', 'You see the rates before takeoff, and what each one took when you unload.'),
      ]} />
    </> },
    { title: say('电量和飞行成本', 'Battery and flight cost'), body: <Lines lines={[
      say(`充满电能飞 ${BATTERY.hours} 小时航程。`, `A full battery covers ${BATTERY.hours} hours of route.`),
      say('耗电：1 小时航程用 1 小时的电，只看远近。走私船和海盗船飞得快，同一条航线耗电也一样。', 'Use: 1 hour of route takes 1 hour of battery, by distance only. Smugglers and pirates fly faster, but use the same on the same route.'),
      say(`充电：停在港口自动充，1 小时充 ${BATTERY.perHour} 小时的电，从空到满要 ${BATTERY.hours / BATTERY.perHour} 小时。飞行中不充电。`, `Charging: automatic in port, ${BATTERY.perHour} hour of battery per hour, ${BATTERY.hours / BATTERY.perHour} hours from empty to full. Never in flight.`),
      say('电不够飞这一趟就不能起飞：换个近的，或者等充够。', 'Without enough for the whole trip you cannot take off: pick somewhere nearer, or wait.'),
      say(`每趟飞行成本 ${money(cheapest)} 到 ${money(dearest)}，越远越贵，和船多大没关系。`, `A flight costs ${money(cheapest)} to ${money(dearest)}: more for a longer way, the same for any ship.`),
    ]} /> },
    { title: say('价格为什么会变', 'Why prices move'), body: <Lines lines={[
      say('库存少就贵，库存多就便宜。你买走一批，那里会涨；卖出一批，那里会跌。', 'Low stock is dear, full stock is cheap. Buying pushes the price up, selling pushes it down.'),
      say('一次买卖越多，价格动得越厉害。小星球动得更快。', 'The more you trade at once, the further it moves, and small planets move faster.'),
      say('每颗星球每小时换一次产量，时间各不相同，点开星球参数能看到下次几点。', "Each planet's output changes once an hour, each at its own minute. Open its figures to see when."),
      say('平时起伏很小。真正的大涨大跌，都是因为哪里出了大事。', 'On an ordinary day little moves. The big swings come from events.'),
      say('星球的国库空了，会压低收购价。', 'A planet with a low treasury pays less.'),
    ]} /> },
    { title: say('情报和悬赏', 'Intel and bounties'), body: <Lines lines={[
      say(`全星系同时最多有 ${EVENTS.atOnce} 件大事，每件 ${EVENTS.lasts} 小时。备战和庆典提前 1 小时预告，别的说来就来。`, `At most ${EVENTS.atOnce} events are on at a time, ${EVENTS.lasts} hours each. War prep and festivals are announced an hour ahead; the rest just happens.`),
      say('涨价：备战抢武器，庆典抢奢侈品和口粮，疫情抢净水和再生凝胶；仓库失火烧掉一半库存；全员罢工几乎停产。', 'Dearer: war prep (arms), a festival (luxuries, rations), an outbreak (water, gel); a fire burns half the stock; a strike all but stops output.'),
      say(`跌价：大批到货让需要这种货的地方库存变成 ${THEMES.lode.times} 倍，运过去可能亏钱；停战没人要武器，运过去也可能亏钱；产量暴增让产地更便宜。`, `Cheaper: a big delivery makes the stock ×${THEMES.lode.times} where the goods are needed, so bringing more may lose money; a truce does the same to arms; a boom makes goods cheaper where they are made.`),
      say('大事一来，价格马上跳。到货和失火之后，价格要很久才回到平时；别的到点就结束，涨价的和产量暴增在那之前会越来越明显。星图上实心图标是正在发生，虚线是预告。', 'Every event moves prices at once. After a delivery or a fire they take many hours to come back; the rest end on time, and those that raise prices, and booms, keep growing until then. On the map a full badge is on now, a dashed one is announced.'),
      say(`悬赏：比贴出时的市价高 ${percent(RUSH.premium)}，先到先得，可以只交一部分，照常收税。`, `A bounty pays ${percent(RUSH.premium)} over the price when it was posted. First come, first served; part of it is fine; taxed as usual.`),
      say(`同时只有一张，每 ${RUSH.every} 小时换一次，交满了 ${RUSH.again} 小时后就有下一张，专挑最缺的货。`, `One at a time, a new one every ${RUSH.every} hours or ${RUSH.again} hour after the last was filled, for whatever is scarcest.`),
    ]} /> },
    { title: say('三种船', 'Three kinds of ship'), body: <>
      <table><tbody>{CRAFT_IDS.map((craft) => <tr key={craft}><th><span className="with-icon"><EmblemIcon craft={craft} size={24} />{CRAFT_TEXT[craft].name()}</span><small>{CRAFT_TEXT[craft].does()}</small></th><td className="number">{CRAFTS[craft].holds.slice(1).join(' / ')}<small>{say(`格，飞行时间 ${percent(CRAFTS[craft].time)}`, `slots, flight time ${percent(CRAFTS[craft].time)}`)}</small></td></tr>)}</tbody></table>
      <Lines lines={[
        say(`开局都是一样的船，${CRAFTS.freighter.holds[0]} 格。第一次升级时选一种，船身上的圆标就会画上它的图案。`, `All start with the same ship of ${CRAFTS.freighter.holds[0]} slots. The first upgrade picks a kind, and its emblem appears on the hull.`),
        say(`升 ${LEVELS} 级，分别要 ${UPGRADE_COST.map(money).join('、')}。升级只加大货舱。`, `${LEVELS} levels cost ${UPGRADE_COST.map(money).join(', ')}. They only make the hold bigger.`),
        say(`想换方向，先退回普通船，花的钱退 ${percent(TRADE_IN)}，再重新三选一。`, `To change kinds, go back to the starter ship for ${percent(TRADE_IN)} of the cost, then choose again.`),
        say('升级花的钱不影响榜单，只在本赛季有效。', "What upgrades cost doesn't count in the ranks. They last for the season."),
      ]} />
    </> },
    { title: say('抢劫、海关和治安', 'Robbery, customs and safety'), body: <Lines lines={[
      say('海盗船会抢同一条航线上的船，迎面来的也抢。星图上骷髅旁的数字，是这条航线上正在飞的海盗船。', 'Pirate ships rob others on the same lane, either way. The number by a skull on the map is how many are flying that lane.'),
      say(`被抢一次大约丢 ${percent(ROBBED)} 的货，一趟最多被抢一次，到港才知道结果。货船和走私船一样容易被抢，还没升级的普通船和海盗船不会被抢。`, `A robbery takes about ${percent(ROBBED)} of the cargo, once a trip at most; you learn of it on landing. Freighters and smugglers are equally easy to rob; starter ships and pirates are never robbed.`),
      say(`海盗船买的货最多装到货舱的 ${percent(PIRATE_BUYS)}，剩下的只能装抢来的货。`, `A pirate ship can fill only ${percent(PIRATE_BUYS)} of its hold by buying. The rest is for what it robs.`),
      say('海盗船一趟可以抢好几艘，装满为止，先起飞的先被抢。空船出门就是去抢货。', 'A pirate can rob several ships on one trip until its hold is full, starting with whoever left first. Leaving empty, it goes robbing.'),
      say(`走私船到港时可能被海关查到，没收大约 ${percent(CUSTOMS.share)} 的货。`, `Customs may search a smuggler on landing and take about ${percent(CUSTOMS.share)} of the cargo.`),
      say(`治安越低越容易被抢；治安越高海关越严，被查的概率在 ${percent(CUSTOMS.least)} 到 ${percent(CUSTOMS.most)} 之间。`, `Low safety means more robberies. High safety means stricter customs: a search is ${percent(CUSTOMS.least)} to ${percent(CUSTOMS.most)} likely.`),
    ]} /> },
    { title: say('空间站', 'The station'), body: <Lines lines={[
      say(`空间站什么货都收，离哪都近，但差价小，还多收 ${percent(feeAt(STATION.id))}。`, `The station trades everything and is close to all, but the gaps are small and it takes ${percent(feeAt(STATION.id))} more.`),
      say(`海关没收的货，会装进盲盒放在空间站卖，${money(CRATE.price)} 一个。每个占 ${CRATE.slots} 格，里面是同一种货，买了才知道是什么。`, `What customs takes is sold at the station in mystery crates, ${money(CRATE.price)} each. A crate holds ${CRATE.slots} slots of one good, and you learn which only after paying.`),
      say('开出来的货不能当场卖，要先运到别处。没人被没收，就没有盲盒。', 'What comes out must be sold somewhere else. When customs takes nothing, there are no crates.'),
    ]} /> },
    { title: say('没钱了、换赛季', 'Going broke, new seasons'), body: <Lines lines={[
      say(`现金不到 ${money(LOAN.below)}、空船停在港口时，可以借 ${money(LOAN.amount)}，不收利息。`, `With under ${money(LOAN.below)} and an empty ship in port, you can borrow ${money(LOAN.amount)}, interest-free.`),
      say(`之后每次卖货，到手的钱拿 ${percent(LOAN.share)} 还债，还清为止；没还清不能升级或退船。借钱还钱都不算利润。`, `After that ${percent(LOAN.share)} of each sale repays it. No upgrades or new ships until it is paid. Loans never count as profit.`),
      say(`每赛季大家都从 ${money(START_CASH)} 重新开始，星球也会换。`, `Every season all start again with ${money(START_CASH)}, among other planets.`),
      say('赛季结束时没卖掉的货不算。前三名下赛季的船带金银铜背景，空间站用第一名的船名。', "Cargo unsold at the end doesn't count. The top three fly with a gold, silver or bronze backdrop next season, and the station takes the winner's ship name."),
    ]} /> },
    { title: say('账号和数据', 'Account and stats'), body: <Lines lines={[
      say('不登录也能玩，进度只在这个浏览器里。登录后存进账号，换手机也能接着玩，几台设备可以用同一条船。', 'You can play without signing in, but your ship lives only in this browser. Signed in, it is in your account, and several devices can share it.'),
      say('页面会记下打开、起飞、卖货等次数，用来改进，不记船名和账号。', 'The page counts visits, takeoffs, sales and the like, anonymously, to improve the game. Never your ship name or account.'),
    ]} /> },
  ];
}

export function Handbook() {
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="headlines" onClick={() => openBox(box.current)}>{say('手册', 'Guide')}</button>
      {/* A tap on the dimmed page around it closes it. */}
      <dialog tabIndex={-1} ref={box} className="settings news handbook" aria-label={say('手册', 'Handbook')} onClick={(event) => { if (event.target === box.current) box.current.close(); }}>
        <div>
          <h2>{say('跑商手册', "Trader's handbook")}</h2>
          <div className="chapters">{chapters().map(({ title, body }, i) => <details key={i} name="handbook"><summary>{title}</summary>{body}</details>)}</div>
          <button className="main" onClick={() => box.current?.close()}>{say('关闭', 'Close')}</button>
        </div>
      </dialog>
    </>
  );
}
