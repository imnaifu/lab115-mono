// Is the game fair? Plays whole weeks on the real server code (same moves, taxes, pirates and
// bots as people get) with the clock sped up, and compares pretend people who differ in one thing.
// What it can't tell: whether real people play like these, or enjoy it.
//
//   npm run fairness [weeks] [seed]          eight weeks, needs npm run dev:db
import pg from 'pg';
import { connect, migrate, transaction } from '../src/db.ts';
import { currentSeason, depthIn, enterSeason, marketsOf, Refused, type Player } from '../src/game.ts';
import { GOODS, purseOf, seeded, stockOf, type GoodId } from '../src/rules.ts';
import { ensureSeason, PLANS, tick, visit, type Style } from '../src/world.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://shardbay:shardbay-dev@127.0.0.1:55442/shardbay';
const HOUR = 3_600_000;
const STEP_MIN = 10;
const WEEKS = Number(process.argv[2] ?? 8);
const FIRST_SEED = Number(process.argv[3] ?? 1000); // another number plays other galaxies
const START = Date.UTC(2026, 11, 20, 14, 0, 1); // the moment a week begins

type Persona = { label: string; style: Style; every: number; /** Local hour minus UTC. */ zone?: number; joinsAt?: number; sleeps?: boolean };
const PERSONAS: Persona[] = [
  { label: '每天约3次 · 会判断', style: 'careful', every: 6 },
  { label: '每天约3次 · 只看现价', style: 'greedy', every: 6 },
  { label: '每天约3次 · 乱选', style: 'reckless', every: 6 },
  { label: '每2小时 · 会判断', style: 'careful', every: 2 },
  { label: '每半小时 · 会判断', style: 'careful', every: 0.5 },
  { label: '脚本不睡觉 · 会判断', style: 'careful', every: 0.34, sleeps: false },
  { label: '每天约3次 · 美国时区', style: 'careful', every: 6, zone: -8 },
  { label: '每天约3次 · 欧洲时区', style: 'careful', every: 6, zone: 1 },
  { label: '每天约3次 · 第4天才来', style: 'careful', every: 6, joinsAt: 72 },
];
const print = console.log;
console.log = () => undefined; // the migrations' notices
/** FEW=1: only two people, the rest bots, as in a week when hardly anyone plays. */
if (process.env.FEW) PERSONAS.splice(2);
const PER_WEEK = process.env.FEW ? 1 : 2; // of each persona

/** All the money there is: in players' pockets, planets' purses and pirates' dens; and the goods in stock at base prices. */
const ledger: string[] = [];
async function count(pool: pg.Pool, now: Date): Promise<{ players: number; planets: number; pirates: number; goods: number }> {
  const season = (await currentSeason(pool, now))!;
  const { funds, prices } = await marketsOf(pool, { season, now, random: Math.random });
  const sum = async (table: string) => Number((await pool.query<{ sum: string }>(`SELECT coalesce(sum(cash), 0) AS sum FROM ${table} WHERE season_id = $1`, [season.id])).rows[0].sum);
  const goods = Object.entries(prices).reduce((total, [id, planet]) => total + Object.entries(planet).reduce((worth, [good, price]) => worth + stockOf(good as GoodId, price, depthIn(season, id)) * GOODS[good as GoodId].base, 0), 0);
  return { players: await sum('entries'), planets: Object.entries(funds).reduce((total, [id, each]) => total + each * purseOf(depthIn(season, id)), 0), pirates: await sum('pirates'), goods };
}
async function playWeek(week: number): Promise<{ label: string; profit: number; tax: number; trips: number; style: Style }[]> {
  const admin = new pg.Client(ADMIN_URL);
  await admin.connect();
  const database = `shardbay_fairness_${process.pid}_${week}`;
  await admin.query(`CREATE DATABASE ${database}`);
  // A throwaway database needn't wait for the disk after every move; that wait was most of the run.
  await admin.query(`ALTER DATABASE ${database} SET synchronous_commit = off`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${database}`;
  const pool = connect(url.href);
  try {
    await migrate(pool);
    const random = seeded(FIRST_SEED + week);
    const season = await ensureSeason(pool, new Date(START), random);
    const people: { player: Player; persona: Persona; next: number }[] = [];
    for (const persona of PERSONAS) for (let i = 0; i < PER_WEEK; i++) {
      const { rows } = await pool.query<Player>("INSERT INTO players (kind, name, tutorial) VALUES ('human', $1, 'done') RETURNING id, kind, name, look, tutorial", [persona.label]);
      people.push({ player: rows[0], persona, next: (persona.joinsAt ?? 0) + random() * Math.min(persona.every, 3) });
    }
    let opening: Awaited<ReturnType<typeof count>> | undefined;
    for (let now = START; now < season.ends_at.getTime(); now += STEP_MIN * 60_000) {
      await pool.query("UPDATE players SET seen_at = $1 WHERE kind = 'human'", [new Date(now)]);
      await tick(pool, new Date(now), random);
      const current = await ensureSeason(pool, new Date(now), random);
      const hours = (now - START) / HOUR;
      if (!opening && hours >= 1) opening = await count(pool, new Date(now));
      for (const person of people) {
        const { persona } = person;
        const localHour = (new Date(now).getUTCHours() + (persona.zone ?? 8) + 24) % 24;
        if (hours < person.next || (persona.sleeps !== false && localHour < 8)) continue;
        await transaction(pool, (client) => enterSeason(client, person.player, { season: current, now: new Date(now), random }));
        await visit(pool, { season: current, now: new Date(now), random }, person.player, persona.style, persona.every).catch((error: unknown) => { if (!(error instanceof Refused)) throw error; });
        person.next = hours + persona.every * (0.8 + 0.4 * random());
      }
    }
    const closing = await count(pool, new Date(season.ends_at.getTime() - 60_000));
    const show = (each: typeof closing) => `玩家和 bot ${Math.round(each.players)}，国库 ${Math.round(each.planets)}，海盗 ${Math.round(each.pirates)}；库存按基准价 ${Math.round(each.goods)}`;
    ledger[week] = `第 ${week + 1} 局\n  开局后一小时 ${show(opening!)}\n  结束时 ${show(closing)}`;
    // How the pretend people do among the bots, and who gets the rush orders.
    const { rows: ranks } = await pool.query<{ name: string; kind: string; plan: keyof typeof PLANS; profit: number; trips: number; place: number }>(
      "SELECT name, kind, bot->>'plan' AS plan, profit, trips, rank() OVER (ORDER BY profit DESC)::integer AS place FROM entries JOIN players ON players.id = player_id");
    const bots = ranks.filter((row) => row.kind === 'bot');
    const { rows: [rushes] } = await pool.query<{ posted: number; filled: number }>('SELECT count(*)::integer AS posted, count(filled_at)::integer AS filled FROM rushes');
    const { rows: takers } = await pool.query<{ who: string; count: number }>("SELECT CASE WHEN kind = 'bot' THEN 'bot' ELSE filled_name END AS who, count(*)::integer AS count FROM rushes JOIN players ON players.id = filled_by GROUP BY 1 ORDER BY 2 DESC");
    ledger[week] += `\n  bot ${bots.length} 个：${(Object.keys(PLANS) as (keyof typeof PLANS)[]).map((plan) => { const rows = bots.filter((row) => row.plan === plan); return rows.length ? `${PLANS[plan].label} ${rows.map((row) => `${row.profit}/${row.trips}趟`).join('、')}` : ''; }).filter(Boolean).join('；')}\n  名次（共 ${ranks.length}）${PERSONAS.slice(0, 3).map(({ label }) => `${label} ${ranks.filter((row) => row.name === label).map((row) => row.place).join('、')}`).join('；')}\n  悬赏 ${rushes.posted} 张，交满 ${rushes.filled}：${takers.map((row) => `${row.who} ${row.count}`).join('；')}`;
    const { rows } = await pool.query<{ name: string; profit: number; tax: number; trips: number }>("SELECT name, profit, tax, trips FROM entries JOIN players ON players.id = player_id WHERE kind = 'human'");
    return rows.map((row) => ({ ...row, label: row.name, style: PERSONAS.find((persona) => persona.label === row.name)!.style }));
  } finally {
    await pool.end();
    await admin.query(`DROP DATABASE ${database}`);
    await admin.end();
  }
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const weeks = await Promise.all(Array.from({ length: WEEKS }, (_, week) => playWeek(week)));
const all = weeks.flat();
const base = median(all.filter((row) => row.label === PERSONAS[0].label).map((row) => row.profit));
for (const { label } of PERSONAS) {
  const rows = all.filter((row) => row.label === label);
  const profits = rows.map((row) => row.profit);
  print(`${label}\t利润中位 ${median(profits)}（${(median(profits) / base).toFixed(2)} 倍）\t最低 ${Math.min(...profits)} 最高 ${Math.max(...profits)}\t亏损 ${profits.filter((profit) => profit < 0).length}/${rows.length}\t交税 ${median(rows.map((row) => row.tax))}\t航行 ${median(rows.map((row) => row.trips))}`);
}
const winners = (by: 'profit') => weeks.map((rows) => rows.reduce((best, row) => (row[by] > best[by] ? row : best)).label).join('；');
print('每周利润榜第一：', winners('profit'));
print('总账：');
for (const line of ledger) print(line);
