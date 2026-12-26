// The handbook: how the game works, for whoever wants to look it up. Its numbers come from the rules.
import { useRef, type ReactNode } from 'react';
import {
  BATTERY, feeAt, flightCost, GOOD_IDS, GOODS, HOLDS, RECIPES, RELIEF, robbedShare, ROUTES, RUSH, safetyOf, START_CASH, STATION, TRADE_TAX, WEAPON_LOSS, type GoodId, type Kind,
} from '../server/src/rules.ts';
import { GoodIcon } from './art.tsx';
import { openBox } from './box.ts';
import { goodName, say } from './lang.ts';
import { KIND_TEXT, money } from './text.ts';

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
      say('市场里标「产出」的货，这里通常便宜；标「需求」的，这里通常贵。', "In the market, 'Made here' is usually cheap and 'Needed' is usually dear."),
      say('百分比是和现在各地均价比：蓝色便宜，橙色贵。', 'The percentage compares with the average price everywhere now: blue is cheap, orange is dear.'),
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
        say('起飞前和卸货时，都能看到每一项扣了多少。', 'Each one is listed before takeoff and when you unload.'),
      ]} />
    </> },
    { title: say('电量和飞行成本', 'Battery and flight cost'), body: <Lines lines={[
      say(`充满电能飞 ${BATTERY.hours} 小时，停港 ${BATTERY.hours / BATTERY.perHour} 小时充满。在飞的时候不充电。`, `A full battery flies ${BATTERY.hours} hours and takes ${BATTERY.hours / BATTERY.perHour} hours in port to fill. It doesn't charge in flight.`),
      say('飞多久就用多少电，引擎越快越省电。', 'A flight uses as much as it lasts, so a faster engine saves battery.'),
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
      say('碎星湾通常有两三颗星球正在出大事，每件持续 8 到 16 小时，多半提前 1 小时预告，风暴和罢工说来就来。', 'Two or three planets usually have an event on, for 8 to 16 hours. Most are announced an hour ahead; storms and strikes just happen.'),
      say('涨价：备战抢武器，庆典抢奢侈品和口粮，疫病抢净水和再生凝胶；风暴和罢工让当地减产。', 'Dearer: war prep (arms), a festival (luxuries, rations), an outbreak (water, gel); storms and strikes cut output.'),
      say('跌价：停战没人要武器，富矿和丰收让货多得卖不掉。', 'Cheaper: a truce (arms), a rich vein or a harvest (raw goods, food).'),
      say('价格几小时里慢慢到位，有人送货就会回落。星图上实心图标是正在发生，虚线是预告。', 'Prices take hours to get there, and deliveries bring them back. On the map a full badge is on now, a dashed one is announced.'),
      say(`悬赏：比贴出时的市价高 ${percent(RUSH.premium)}，先到先得，可以只交一部分，照常收税。`, `A bounty pays ${percent(RUSH.premium)} over the price when it was posted. First come, first served; part of it is fine; taxed as usual.`),
      say(`同时只有一张，每 ${RUSH.every} 小时换一次，专挑最缺的货。`, `There is one at a time, a new one every ${RUSH.every} hours, for whatever is scarcest.`),
    ]} /> },
    { title: say('海盗和治安', 'Pirates and safety'), body: <>
      <Lines lines={[
        say('海盗在哪，看星图上的骷髅。', 'The skull on the map shows where the pirates are.'),
        say(`治安越低越容易被抢。海盗在的星球，治安会少 ${safetyOf('moon', null) - safetyOf('moon', { planet: 'moon', since: 0, sold: 0 })} 分。`, `The lower the safety, the likelier a robbery. Pirates take ${safetyOf('moon', null) - safetyOf('moon', { planet: 'moon', since: 0, sold: 0 })} points off the planet they are at.`),
        say('起点和终点的治安都算，和飞多久没关系。', 'Both ends of the trip count, however long it is.'),
        say('爆能炮不能避开海盗，只让你少丢货：', "Blasters don't keep pirates away, they save cargo:"),
      ]} />
      <table><tbody>{WEAPON_LOSS.map((_, level) => <tr key={level}><th>{level ? say(`爆能炮 ${level} 级`, `Blasters, level ${level}`) : say('没有爆能炮', 'No blasters')}</th><td>{say('丢 ', 'lose ')}<b className="number">{percent(robbedShare(level))}</b></td></tr>)}</tbody></table>
    </> },
    { title: say('空间站和升级', 'The station and upgrades'), body: <Lines lines={[
      say(`空间站什么货都收，离哪都近，但差价小，还多收 ${percent(feeAt(STATION.id))}。`, `The station trades everything and is close to all, but the gaps are small and it takes ${percent(feeAt(STATION.id))} more.`),
      say(`货舱：${HOLDS.join(' → ')} 格，一趟带得更多。`, `Hold: ${HOLDS.join(' → ')} slots, for more on each trip.`),
      say('引擎：飞得更快，也更省电。', 'Engine: faster flights on less battery.'),
      say('升级花的钱不影响榜单，只在本赛季有效。', "What upgrades cost doesn't count in the ranks. They last for the season."),
    ]} /> },
    { title: say('没钱了、换赛季', 'Going broke, new seasons'), body: <Lines lines={[
      say(`现金不到 ${money(RELIEF.below)}、船也空着时，可以帮话痨机器人送水，得 ${money(RELIEF.pay)}。`, `With under ${money(RELIEF.below)} and an empty ship, deliver water for the chatty robot and get ${money(RELIEF.pay)}.`),
      say(`每赛季大家都从 ${money(START_CASH)} 重新开始，星球也会换。`, `Every season all start again with ${money(START_CASH)}, among other planets.`),
      say('赛季结束时没卖掉的货不算。前三名下赛季的船有特效，第一名能给空间站起名。', "Cargo unsold at the end doesn't count. The top three get special ships next season, and the winner names the station."),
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
