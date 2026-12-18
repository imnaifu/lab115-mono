class_name Spawner
extends RefCounted
## Decides what spawns and when: a steady trickle whose mix shifts over the run, plus
## scripted events at fixed times: enemy rings closing in, the map's weather, and a boss every
## BOSS_EVERY from 2:00, singles but for the 8:00 one (BossKits.DOUBLE_ORDER) and those in 加班.

## The most enemies out at once; past it the trickle waits (the scripted rings still come). The
## same on every device from 66 (the user: 手机电脑都最多 200); until then a computer allowed 260
## and phones 200 (WebAssembly on a phone's slower CPU needs the smaller crowd).
const MAX_ALIVE := 200
const RING_RADIUS := 210.0
## Spawns a second, a staircase on a straight line (0.3.23, the user: 怪数量也改成线性增长，阶梯线性 →
## 每 30 秒一档): SPAWN_START, and SPAWN_STEP more every SPAWN_STEP_SECONDS: 1.5 to start, 1.95 at
## 1:00, 2.85 at 3:00, 3.75 at 5:00, 6.0 at 10:00, on and on in 无尽模式 (10.5 at 20:00), times the
## map's. Up to 0.3.22 it was held at 1.5 until the curve 0.8 + 0.55 a minute passed it (about
## 1:16), 0.45 a minute from 5:00 (5.8 at 10:00); the same from 5:00 within 0.25, a fifth more in
## minutes 1–4. (66–0.2.1 it eased in from 60%, 0.2.2–0.3.1 from 90%; 66 floored it at 1 a second.)
const SPAWN_START := 1.5
const SPAWN_STEP := 0.225
const SPAWN_STEP_SECONDS := 30.0
## From LATE_SPAWN_FROM on, each step adds LATE_SPAWN_STEP instead of SPAWN_STEP (0.4.6, the user picked
## 8:00 起涨得快一倍多 so that no moment stands out, 10:00 above all): 5.1 a second at 8:00, 7.1 at 10:00,
## 9.1 at 12:00, 12.1 at 15:00, 17.1 at 20:00, MAX_ALIVE unchanged. Before 8:00 nothing changed: most
## runs end before it. 0.3.29–0.4.5 the curve went on at 1.5 times past 10:00 instead (the user: 十分钟后
## 怪继续刷 → 跳一档再加 → 只留一个模式): 5.8 a second just before 10:00, 9.0 at it, 12.4 at 15:00,
## 15.75 at 20:00; until then nothing came after 10:00 but in 无尽模式, whose curve simply went on.
const LATE_SPAWN_FROM := 480.0
const LATE_SPAWN_STEP := 0.5
## How much tougher every enemy gets a minute (.40: 0.2 until then; the user wanted it harder
## after .39 made it much easier). The first minute's Bug still takes two of a job weapon's 7s.
const HP_PER_MINUTE := 0.25
## A boss comes every this many seconds from the first of BossKits.SLOT_AT, as long as the run lasts:
## at 2:00, 4:00, 6:00 and 8:00, as strong as their place in the run (BossKits.strength) times the
## health of the moment, as every enemy, and on in 加班 (0.12.0), all doubles there (10:00, 12:00…).
## 0.11.0 ended the run at 10:00 (Game.SHIFT_SECONDS) after those four. 0.3.29–0.10.11 they went on to
## the full hour, and enemies' health climbed faster past 10:00, 20:00 and 30:00 (ENDLESS_HP_STEPS,
## 无尽模式's from 0.3.0).
const BOSS_EVERY := 120.0
## 加班 (0.12.0, the user: 十分钟后也不结束游戏，而是直接加大难度，很大的那种; picked B of three: ×1.5 then
## +10% every 30 s, this, ×2 then +25% and 1.5 times the crowd): from Game.SHIFT_SECONDS every enemy's
## health (hp_scale_at, bosses too) and every hit on the player (Game.hurt_player) at once
## OVERTIME_JUMP times, and OVERTIME_GROWTH times more every OVERTIME_STEP_SECONDS, compounding
## (overtime_times): ×2 at 10:00, ×2.6 at 11:00, ×3.5 at 12:00, ×4.6 at 13:00, ×33 at 20:00; the crowd OVERTIME_SPAWN
## times as many (rate_at; MAX_ALIVE unchanged). By DESIGN.md 2.8's formula, set against 0.10.11's
## 加班 (+25% health a minute on top from 10:00): −5.4 at 11:00, −8.1 at 12:00, far past what it was
## fitted on, so it only says how much harder it is than A (−2.7, −4.3). No test bot run.
const OVERTIME_JUMP := 2.0
const OVERTIME_GROWTH := 1.15
const OVERTIME_STEP_SECONDS := 30.0
const OVERTIME_SPAWN := 1.25
## What killing one is worth (points_of, Game.score, 0.11.0): a regular enemy its `xp` times
## POINTS_PER_XP, so the harder to kill the more (10 for a 消息红点, 100 for a 周报), a boss by its kind.
## Not a point a kill (what 击杀 counts): a boss would be worth as much as a 消息红点, and the best
## way to a high score would be walking away from it.
const POINTS_PER_XP := 10
const BOSS_POINTS := 1000
const DOUBLE_BOSS_POINTS := 2000

## `size` is the art's frame height in logical pixels, `radius` the body used for hits and
## crowd spacing, `color` the puff left behind on death. Radii are smaller than the art on
## purpose: they are the balance the game was tuned with, and crowds overlapping a little reads
## fine with these drawings. `elite` marks bosses (health bar, the boss bar at the top of the
## screen, a year-end bonus opening when killed; what each does is BossKits').
## Radii stay at or under Game.MAX_ENEMY_RADIUS. Regular enemies walk about 5% slower since .65 (the
## user: 小怪的移速慢一点点): 50 / 46 / 44 / 40 / 38 / 34 / 30 / 26 became 48 / 44 / 42 / 38 / 36 /
## 32 / 29 / 25; bosses kept theirs.
## .97 (the user: 游戏整体怪血量加多，移动速度变慢，营造一种一直有怪追的感觉; boss 不用): every regular
## enemy's `hp` ×1.3 and `speed` ×0.8, rounded (红点 4 → 5 / 48 → 38, 未读邮件 14 → 18 / 42 → 34,
## 宕机服务器 140 → 182 / 25 → 20); the bosses (`elite`) as they were. By the balance formula
## (DESIGN.md 2.8) the health alone takes a fresh player's 硅谷 clear from about 50% to 24%; the
## slower crowd gives some back, by how much the formula can't say (no term for enemy speed).
const ENEMY_TYPES := {
	"ping": {"name": "消息红点", "art": "ping", "size": 22.0, "color": Color("ff5d5d"),
		"hp": 5.0, "speed": 38.0, "damage": 5.0, "xp": 1, "radius": 5.0, "wobble": 30.0},
	"bug": {"name": "Bug", "art": "bug", "size": 24.0, "color": Color("ff5d5d"),
		"hp": 10.0, "speed": 29.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	"mail": {"name": "未读邮件", "art": "mail", "size": 24.0, "color": Color("fff7e0"),
		"hp": 18.0, "speed": 34.0, "damage": 8.0, "xp": 2, "radius": 6.0},
	"meeting": {"name": "会议邀请", "art": "meeting", "size": 26.0, "color": Color("5b9cff"),
		"hp": 34.0, "speed": 23.0, "damage": 9.0, "xp": 3, "radius": 6.0},
	"ghost": {"name": "404 幽灵", "art": "ghost404", "lettered": true, "size": 26.0, "color": Color("eef1f6"),
		"hp": 23.0, "speed": 30.0, "damage": 10.0, "xp": 3, "radius": 6.0, "ghostly": true},
	# 屎山代码 since 0.8.15 (技术债 before) and DDoS 攻击 (流量洪峰 before), the user's own picks (屎山代码呢 →
	# 技术改成屎，流量这个改成 ddos 攻击). Ids and numbers stay.
	"techdebt": {"name": "屎山代码", "art": "legacy_code", "size": 28.0, "color": Color("b98a4e"),
		"hp": 58.0, "speed": 26.0, "damage": 12.0, "xp": 4, "radius": 6.0, "knockback_resist": 0.5},
	# 周报 since 0.8.15 (宕机服务器 before; the user: 流量洪峰、宕机服务器看着挺奇怪 → 周报替换宕机服务器吧):
	# everyone in the office writes one, only on-call meets a crashed server. The id and the numbers stay.
	"server": {"name": "周报", "art": "weekly_report", "lettered": true, "size": 38.0, "color": Color("fff7e0"),
		"hp": 182.0, "speed": 20.0, "damage": 18.0, "xp": 10, "radius": 10.0, "knockback_resist": 0.8},
	# 西二旗's rush hour (Beijing.RING_SWAPS): a crowd of commuters in place of the Bug outbreak,
	# a little quicker than bugs and as frail.
	"commuter": {"name": "早高峰打工人", "art": "commuter", "size": 24.0, "color": Color("9aa5b8"),
		"hp": 10.0, "speed": 34.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	# Same-day delivery (Seattle.RING_SWAPS): a ring of parcels in place of the Bug outbreak, as frail.
	"parcel": {"name": "Prime 包裹", "art": "parcel", "size": 24.0, "color": Color("d4b483"),
		"hp": 10.0, "speed": 34.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	# Each map's own crowd (the map's MOB_SWAPS, .36, the user's call): the seven regular enemies
	# redrawn for the map, built and as strong as the ones they stand in for (Game.spawn_enemy
	# swaps them in, so waves and rings use them). Since .41 every map has 硅谷's crowd again (the
	# user's call: the crowd is the same everywhere, only the bosses are the map's own); these stay
	# in the table, unused.
	# 北京.
	# 工作群消息 since 0.8.8 (盯盯消息 before, a DingTalk joke only China gets: the user: 大厂梗找那种通用的).
	# Three of the old local crowd back in every map's mix from .57 (the user: 加更多小怪类型，不用技能，
	# 只要数值), each with numbers of its own between the seven's: 小需求 quick fodder (a bug's
	# health and damage, a ping's speed), KPI quick and sturdy mid-run, 流量洪峰 a heavy between 技术债
	# and 宕机服务器. (Until .40 they were Beijing's stand-ins, the numbers of the ones they replaced.)
	"small_req": {"name": "小需求", "art": "small_req", "size": 24.0, "color": Color("ffd25e"),
		"hp": 13.0, "speed": 38.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	# 进度汇报 since 0.8.8 (日报 before: daily reports are a China thing; status updates are everywhere).
	# OKR since 0.8.17 (the user: kpi 小怪改成 okr 吧; KPI until then: the id and the picture's file keep it).
	"kpi": {"name": "OKR", "art": "kpi", "lettered": true, "size": 28.0, "color": Color("ff5d5d"),
		"hp": 39.0, "speed": 35.0, "damage": 10.0, "xp": 3, "radius": 6.0, "knockback_resist": 0.5},
	# 线上故障 (0.8.17, the user: 加个名字类似叫 outage 的小怪，7:30 后出现): quick for its weight, from
	# 7:30. Its health is the 7:30 mix's average (69), so adding it leaves the health coming in as it was.
	"outage": {"name": "线上故障", "art": "outage", "lettered": true, "size": 32.0, "color": Color("ff5d5d"),
		"hp": 70.0, "speed": 40.0, "damage": 14.0, "xp": 5, "radius": 8.0, "knockback_resist": 0.5},
	"traffic_flood": {"name": "DDoS 攻击", "art": "ddos", "lettered": true, "size": 38.0, "color": Color("4a3f6b"),
		"hp": 117.0, "speed": 26.0, "damage": 15.0, "xp": 6, "radius": 9.0, "knockback_resist": 0.6},
	# 伦敦 (.37): its crowd and its queue ring.
	"pigeon": {"name": "鸽子", "art": "pigeon", "size": 22.0, "color": Color("a9b3c4"),
		"hp": 5.0, "speed": 38.0, "damage": 5.0, "xp": 1, "radius": 5.0, "wobble": 30.0},
	"teabag": {"name": "茶包", "art": "teabag", "size": 24.0, "color": Color("c98d5a"),
		"hp": 10.0, "speed": 29.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	"visa_form": {"name": "签证材料", "art": "visa_form", "size": 24.0, "color": Color("fff7e0"),
		"hp": 18.0, "speed": 34.0, "damage": 8.0, "xp": 2, "radius": 6.0},
	"pub_invite": {"name": "Pub 社交局", "art": "pub_invite", "size": 26.0, "color": Color("ffd25e"),
		"hp": 34.0, "speed": 23.0, "damage": 9.0, "xp": 3, "radius": 6.0},
	"tower_ghost": {"name": "伦敦塔幽灵", "art": "tower_ghost", "size": 26.0, "color": Color("eef1f6"),
		"hp": 23.0, "speed": 30.0, "damage": 10.0, "xp": 3, "radius": 6.0, "ghostly": true},
	"compliance": {"name": "合规流程", "art": "compliance", "size": 28.0, "color": Color("d6d9de"),
		"hp": 58.0, "speed": 26.0, "damage": 12.0, "xp": 4, "radius": 6.0, "knockback_resist": 0.5},
	"double_decker": {"name": "双层巴士", "art": "double_decker", "size": 38.0, "color": Color("d94b5c"),
		"hp": 182.0, "speed": 20.0, "damage": 18.0, "xp": 10, "radius": 10.0, "knockback_resist": 0.8},
	# The queue (London.RING_SWAPS): a ring of Britons in place of the Bug outbreak, as frail.
	"queue_brit": {"name": "排队的英国人", "art": "queue_brit", "size": 24.0, "color": Color("8a909c"),
		"hp": 10.0, "speed": 34.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	# 新加坡 (.38): its crowd and its tissue ring.
	"mosquito": {"name": "蚊子", "art": "mosquito", "size": 22.0, "color": Color("8a909c"),
		"hp": 5.0, "speed": 38.0, "damage": 5.0, "xp": 1, "radius": 5.0, "wobble": 30.0},
	"gecko": {"name": "壁虎", "art": "gecko", "size": 24.0, "color": Color("c9d6a3"),
		"hp": 10.0, "speed": 29.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	"grub_order": {"name": "Grub 外卖单", "art": "grub_order", "size": 24.0, "color": Color("6cc25a"),
		"hp": 18.0, "speed": 34.0, "damage": 8.0, "xp": 2, "radius": 6.0},
	"align_call": {"name": "跨时区对齐会", "art": "align_call", "size": 26.0, "color": Color("bcdcf2"),
		"hp": 34.0, "speed": 23.0, "damage": 9.0, "xp": 3, "radius": 6.0},
	"hungry_ghost": {"name": "中元节饿鬼", "art": "hungry_ghost", "size": 26.0, "color": Color("eef1f6"),
		"hp": 23.0, "speed": 30.0, "damage": 10.0, "xp": 3, "radius": 6.0, "ghostly": true},
	"coe": {"name": "COE 拥车证", "art": "coe", "size": 28.0, "color": Color("fff7e0"),
		"hp": 58.0, "speed": 26.0, "damage": 12.0, "xp": 4, "radius": 6.0, "knockback_resist": 0.5},
	"durian": {"name": "榴莲", "art": "durian", "size": 38.0, "color": Color("c6d94a"),
		"hp": 182.0, "speed": 20.0, "damage": 18.0, "xp": 10, "radius": 10.0, "knockback_resist": 0.8},
	# The hawker centre at lunch (Singapore.RING_SWAPS): a ring of tissue packets, as frail as bugs.
	"tissue_chope": {"name": "纸巾占座", "art": "tissue_chope", "size": 24.0, "color": Color("faf7f0"),
		"hp": 10.0, "speed": 34.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	# The bosses (.45, BossKits: their attacks and lines): the eight singles, then the eight doubles
	# (BossKits.SINGLES / DOUBLES, 0.8.9). A boss is as strong as when it comes (BossKits.strength,
	# 0.8.9: Spawner._plan_events puts that on its event, so these numbers are only met by one called
	# up by hand, the smoke test's --boss): a single as the first single (2:00), a double as the
	# 8:00 one (4:00's until 0.11.0), the smoke test checks. Health before the minute's and the map's
	# multipliers, contact damage before the map's. Until 0.8.9 they came in five maps' line-ups of
	# four, each as strong as its slot; the four that went (末位淘汰, 连环会, 亚太区优化, 全员大会) only
	# repeated another's attack shapes. 0.8.6 (the user: 大厂梗去重 → go) turned the deleted maps'
	# local bosses into big-tech ones, ids kept (saves, telemetry): 委员会 → 审批流, GDPR 合规官 →
	# 法务审核, 老板递司康 → HR 约谈, 老板画咖椰吐司 → N+1 大礼包 (组织架构调整 since 0.8.8: N+1 is
	# China's severance formula and reads as nothing in English, the user: n+1 就是中国才有的).
	"deadline": {"name": "小组长", "art": "boss_team_lead", "size": 50.0, "color": Color("ff5d5d"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"monolith": {"name": "CTO", "art": "boss_cto", "size": 60.0, "color": Color("8a909c"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"redundancy": {"name": "CFO", "art": "boss_cfo", "size": 54.0, "color": Color("d4b483"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"committee": {"name": "部门总监", "art": "boss_director", "size": 60.0, "color": Color("e8504a"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"pip": {"name": "直属主管", "art": "boss_line_manager", "size": 54.0, "color": Color("ffc2cf"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"forms": {"name": "行政主管", "art": "boss_office_manager", "size": 60.0, "color": Color("fff7e0"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"ai": {"name": "首席 AI 官", "art": "boss_chief_ai", "size": 64.0, "color": Color("8c7cf0"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 16.0, "knockback_resist": 1.0, "elite": true},
	"gdpr": {"name": "法务总监", "art": "boss_legal", "size": 58.0, "color": Color("c98a4b"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"pie_boss": {"name": "老板画饼", "art": "boss_pie", "size": 58.0, "color": Color("f2c46b"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"scone_boss": {"name": "HRBP", "art": "boss_hrbp", "size": 58.0, "color": Color("a9b3c4"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"kaya_boss": {"name": "事业群总裁", "art": "boss_bu_president", "size": 58.0, "color": Color("e8504a"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	# CEO 演讲 since 0.8.8 (年会讲话 before: the year-end party speech is an East Asian thing).
	"annual_party": {"name": "CEO", "art": "boss_ceo", "size": 58.0, "color": Color("ff5d5d"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"juanwang": {"name": "卷王经理", "art": "boss_grind_manager", "size": 58.0, "color": Color("ffd36b"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"parachute_boss": {"name": "空降高管", "art": "parachute_boss", "size": 52.0, "color": Color("d9d1f2"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	# 季度汇报 PPT since 0.8.8 (述职 PPT before: 述职 is China's; a quarterly review deck is everyone's).
	"ppt": {"name": "战略总监", "art": "boss_strategy", "size": 54.0, "color": Color("f0a35e"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"server_elite": {"name": "技术 VP", "art": "boss_vp_eng", "size": 54.0, "color": Color("a9b3c4"),
		"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100, "radius": 13.0, "knockback_resist": 1.0, "elite": true},
}

## What a regular enemy says as it goes down (0.5.11, the user: 游戏能多一些梗), now and then
## (Game.QUIP_GAP): the ten in every map's mix. Kept out of ENEMY_TYPES so the numbers stay a table
## of numbers.
const QUIPS := {
	"ping": ["已读", "99+", "收到"],
	"bug": ["wontfix", "无法复现", "已知问题"],
	"mail": ["Re: Re: Fw:", "已归档", "已转发"],
	"meeting": ["已拒绝", "这个会我就不去了", "能发邮件吗"],
	"ghost": ["200 OK", "页面已恢复"],
	"techdebt": ["TODO: 下个迭代重构", "能跑就别动"],
	"server": ["已提交", "下周再写"],
	"outage": ["已回滚", "复盘会见"],
	"small_req": ["已排期", "就改一行"],
	"kpi": ["超额完成", "明年翻倍"],
	"traffic_flood": ["IP 已封", "限流成功"],
}

## 0.8.6–0.8.14 six of the crowd had a look-alike that walked in for them half the time (the deleted
## maps' own enemies with the same stats: @here, Sev-3 工单, CR 请求, 1:1, 半夜 Page, AWS 账单; five
## more until 0.8.11). 0.8.15 (the user: 小怪整理合并下 → 先去掉换皮) took them out: one enemy, one
## picture, so its look tells its strength. They were picked from a stream of their own, so the
## spawns' draws (spawn_rng), and with them the day's run, are what they were.

## Mix of the steady trickle by run time; each entry applies until its `until` second.
## The opening is pings only since .57 (the user: 刚开始出来的应该是红点，因为他血量最少): one hit
## of the starting weapons kills one (4 health; a bug's 8 takes two), so the first star comes
## sooner, and though they weave they are still slower than any job. Bugs join at 0:30 and take
## over. (Until .56 it was bugs only, pings joining at 0:30, for being fast and weaving.)
## .57 added 小需求 (from 1:00), KPI (2:30) and 流量洪峰 (5:30), weighted so each stretch's average
## health per enemy stays within 6% of what it was (and its stars about the same): more kinds,
## about the same difficulty.
## 0.5.7 (the user: 六七分钟后有点难了) split 5:30–7:30 into four steps. 5:30 used to bring 流量洪峰
## and 服务器 together, the average health per enemy going 34 → 63 and the health coming in each
## second doubling at once (it grows about 10% every 30 s otherwise), so whoever killed slowly fell
## behind from there and the crowd hit MAX_ALIVE by 6:30. Now the heavy ones come one step at a time
## (38, 46, 55, then 63 at 7:00, each step +25–32%); from 7:00 on it is as before.
const WAVES := [
	{"until": 30.0, "mix": {"ping": 1}},
	{"until": 60.0, "mix": {"bug": 3, "ping": 2}},
	{"until": 150.0, "mix": {"ping": 2, "small_req": 2, "bug": 3, "mail": 2}},
	{"until": 240.0, "mix": {"bug": 1, "small_req": 1, "mail": 3, "meeting": 2, "kpi": 1, "ghost": 1}},
	{"until": 330.0, "mix": {"mail": 2, "meeting": 2, "kpi": 2, "ghost": 2, "techdebt": 2}},
	{"until": 360.0, "mix": {"mail": 1, "meeting": 2, "kpi": 2, "ghost": 2, "techdebt": 3}},
	{"until": 390.0, "mix": {"mail": 1, "meeting": 2, "kpi": 2, "ghost": 2, "techdebt": 3, "traffic_flood": 1}},
	{"until": 420.0, "mix": {"meeting": 2, "kpi": 2, "ghost": 2, "techdebt": 3, "traffic_flood": 2}},
	{"until": 450.0, "mix": {"meeting": 2, "kpi": 1, "ghost": 2, "techdebt": 3, "traffic_flood": 1, "server": 1}},
	{"until": 600.0, "mix": {"mail": 2, "kpi": 2, "ghost": 2, "techdebt": 2, "traffic_flood": 1, "server": 2, "outage": 1}},
]

## The rings of regular enemies, sorted by time (each map may swap in its own, RING_SWAPS). The
## bosses (the map's BOSSES at BossKits.SLOT_AT) and the weather (MAP_EVENT) join them per run.
const EVENTS := [
	{"at": 90.0, "kind": "ring", "type": "ping", "count": 16, "text": "消息轰炸！"},
	{"at": 210.0, "kind": "ring", "type": "bug", "count": 30, "text": "Bug 大爆发！"},
	{"at": 390.0, "kind": "ring", "type": "ghost", "count": 30, "text": "404 幽灵合围！"},
	{"at": 510.0, "kind": "ring", "type": "ping", "count": 48, "text": "消息轰炸 ×2！"},
]

var _game: Game
var _spawn_budget := 0.0
var _next_event := 0
## This run's schedule, in time order. Since .99 the weather and the bosses are drawn per run
## (weather, the boss at each slot), the rings stay where they are.
var _events: Array[Dictionary] = []
## This run's weather (.99, the user picked 天气随机): one of every map's MAP_EVENT, drawn evenly,
## at the time and for as long as its map has it (5:00, 20 seconds on all of them).
var weather: Dictionary = {}


func _init(game: Game) -> void:
	_game = game
	weather = _draw_weather()
	_events = _plan_events()


## The 出发 page's 普通 / 无尽 switch flipped (Game.set_endless, on the title screen, nothing run yet):
## the schedule again for the mode.
func replan() -> void:
	_events = _plan_events()
	_next_event = 0


## Every map's weather, 硅谷's and the deleted maps' (Maps.weathers()), one drawn at random: 硅谷
## alone is on offer since .99 (the only map since 0.8.4), and the other four maps' weathers come
## to it this way.
func _draw_weather() -> Dictionary:
	var pool: Array[Dictionary] = []
	for weather: Dictionary in Maps.weathers():
		pool.append(weather)
	return pool[_game.spawn_rng.randi() % pool.size()]


## The run's `count` bosses in the order they come, drawn with the day's seed: singles, and a double
## at BossKits.DOUBLE_ORDER (0.11.0, the user: 只有八分钟是双技能; a single and a double in turn from
## 0.8.9, 2:00 出单技能 boss，4:00 出双，6:00 出单，随机) and for every one in 加班 (is_double_at, 0.12.0). Neither kind comes
## again till all eight of it have (nor the last of one round first in the next), and two singles
## in a row are never of the same attack kind (近战 / 定点 / 远程), so a run's singles differ. Until
## 0.8.9 (.99, the user picked boss 随机) each of the four slots drew from the five maps' line-ups,
## and every boss past 8:00 from all twenty, repeats and all.
## 加班's (0.12.0) come from a stream of their own (Daily.stream), so the ten minutes' bosses and every
## draw after them on spawn_rng (the crowd's mix) are what they were in 0.11.0, on any day.
func _draw_bosses(count: int) -> Array[String]:
	var overtime_rng := Daily.stream("overtime_bosses")
	var bosses: Array[String] = []
	var singles_left: Array = []
	var doubles_left: Array = []
	var last_single := ""
	var last_double := ""
	for order in count:
		var double := is_double_at(order)
		var left: Array = doubles_left if double else singles_left
		if left.is_empty():
			left.append_array(BossKits.DOUBLES if double else BossKits.SINGLES)
		var last := last_double if double else last_single
		var pool := left.filter(func(id: String) -> bool:
			return id != last and (double or last == "" or BossKits.kind_of(id) != BossKits.kind_of(last)))
		# The rule gives way rather than leave nothing to draw (the round's last one or two).
		if pool.is_empty():
			pool = left.filter(func(id: String) -> bool: return id != last)
		if pool.is_empty():
			pool = left
		var rng := overtime_rng if boss_time(order) >= Game.SHIFT_SECONDS else _game.spawn_rng
		var pick: String = pool[rng.randi() % pool.size()]
		left.erase(pick)
		if double:
			last_double = pick
		else:
			last_single = pick
		bosses.append(pick)
	return bosses


## Spawns per second: the staircase of SPAWN_START (0.3.23), steeper from LATE_SPAWN_FROM (0.4.6). Kept lower
## than the crowd the game first had (9 a second by the end), since the bosses carry more of the pressure. .53–.58
## spawned more on top from 5:00 on (+19% a minute, 12.3 a second by 10:00); .59 took that out
## (the user: 这个逻辑去掉), partly because MAX_ALIVE likely cut much of it off late in a run anyway.
func spawn_rate() -> float:
	# 0.4.5–0.12.1 the day's rule could add to it (内卷, ×1.3).
	return rate_at(_game.elapsed, Maps.difficulty("spawn"))


## spawn_rate() `seconds` into a run on a map spawning `map_spawn` times as many (static so the
## 官网 can chart it). OVERTIME_SPAWN times as many in 加班 (0.12.0).
static func rate_at(seconds: float, map_spawn: float) -> float:
	var steps := floorf(seconds / SPAWN_STEP_SECONDS)
	var late_steps := maxf(0.0, steps - LATE_SPAWN_FROM / SPAWN_STEP_SECONDS)
	var rate := (SPAWN_START + SPAWN_STEP * (steps - late_steps) + LATE_SPAWN_STEP * late_steps) * map_spawn
	return rate * OVERTIME_SPAWN if seconds >= Game.SHIFT_SECONDS else rate


## Enemy HP multiplier so late enemies keep up with upgraded weapons: 1 + HP_PER_MINUTE a minute
## (3.5x by the ten-minute mark), times the map's (Maps: longer working weeks are harder).
func hp_scale() -> float:
	# The 加班申请 signed so far went on top .99–0.3.38.
	return hp_scale_at(_game.elapsed, Maps.difficulty("hp"))


## hp_scale() `seconds` into a run on a map whose enemies have `map_hp` times the health, times
## 加班's (overtime_times, 0.12.0).
static func hp_scale_at(seconds: float, map_hp: float) -> float:
	return (1.0 + seconds / 60.0 * HP_PER_MINUTE) * map_hp * overtime_times(seconds)


## How much tougher 加班 makes every enemy and every hit on the player `seconds` into a run: 1 before
## the ten minutes are over, then OVERTIME_JUMP, OVERTIME_GROWTH times more each OVERTIME_STEP_SECONDS.
static func overtime_times(seconds: float) -> float:
	if seconds < Game.SHIFT_SECONDS:
		return 1.0
	return OVERTIME_JUMP * pow(OVERTIME_GROWTH, floorf((seconds - Game.SHIFT_SECONDS) / OVERTIME_STEP_SECONDS))


## The points for killing a `type_name` (Game.score): see POINTS_PER_XP.
static func points_of(type_name: String) -> int:
	if BossKits.has(type_name):
		return DOUBLE_BOSS_POINTS if BossKits.is_double(type_name) else BOSS_POINTS
	return int(ENEMY_TYPES[type_name]["xp"]) * POINTS_PER_XP


func tick(delta: float) -> void:
	# Every event, bosses included, goes out on time. .3–.66 held a boss back while three were
	# out (MAX_BOSSES_OUT); .67 took that out (the user: 场上最多三个限制去掉). Not while the game
	# stands still (0.12.0, the user picked it): a cut-in can't play then, so
	# the 10:00 boss, coming the frame 加班's cut-in starts, got a line only. Held, it comes the
	# frame after, its own cut-in and all; the clock stood still meanwhile, so it is still on time.
	while _next_event < _events.size() and _game.elapsed >= _events[_next_event]["at"] and not _game.is_frozen():
		_run_event(_events[_next_event])
		_next_event += 1

	_spawn_budget += spawn_rate() * delta
	while _spawn_budget >= 1.0:
		_spawn_budget -= 1.0
		if _game.enemies.size() >= MAX_ALIVE:
			_spawn_budget = 0.0
			break
		_game.spawn_enemy(_pick_type(), _game.offscreen_point(_game.random_direction()))


## 测试模式 (TestMode): a run started at `seconds` skips everything planned before then (those
## bosses would have come and gone). Returns how many bosses that skipped, for their year-end
## bonus upgrades.
func skip_to(seconds: float) -> int:
	var bosses := 0
	while _next_event < _events.size() and _events[_next_event]["at"] < seconds:
		if _events[_next_event]["kind"] == "elite":
			bosses += 1
		_next_event += 1
	return bosses


## 测试模式: the next planned boss, now.
func bring_boss() -> void:
	for index in range(_next_event, _events.size()):
		var event: Dictionary = _events[index]
		if event["kind"] == "elite":
			_events.remove_at(index)
			_run_event(event)
			return


## Seconds until the next boss is due, or -1 when none is left.
func seconds_to_next_boss() -> float:
	for index in range(_next_event, _events.size()):
		if _events[index]["kind"] == "elite":
			return _events[index]["at"] - _game.elapsed
	return -1.0


## Whether the `order`-th boss of the run (0 at 2:00) is a double: the 8:00 one, and every one in
## 加班 (0.12.0), whose bosses are its toughest.
func is_double_at(order: int) -> bool:
	return order == BossKits.DOUBLE_ORDER or boss_time(order) >= Game.SHIFT_SECONDS


## When the `order`-th boss of the run comes (0.8.9): one every BOSS_EVERY from the first of
## BossKits.SLOT_AT. 0.4.5–0.12.1 the day's rule could bring them all 30 s sooner (老板视察).
static func boss_time(order: int) -> float:
	return BossKits.SLOT_AT[0] + order * BOSS_EVERY


## The run's bosses, for the run's data: seconds and type, e.g. 120:deadline,480:pie_boss. Those of
## the ten minutes only: 加班's (`extra`) are planned to MAX_SECONDS, far past where any run gets.
func boss_rolls() -> String:
	var parts := PackedStringArray()
	for event in _events:
		if event["kind"] == "elite" and not event.get("extra", false):
			parts.append("%d:%s" % [roundi(event["at"]), event["type"]])
	return ",".join(parts)


## The run's schedule: the rings (the map's own in place of 硅谷's, RING_SWAPS), the weather drawn
## for it and its bosses (_draw_bosses).
func _plan_events() -> Array[Dictionary]:
	var events: Array[Dictionary] = []
	var rings: Dictionary = Maps.current.RING_SWAPS
	for written: Dictionary in EVENTS:
		var event := written.duplicate(true)
		if rings.has(event["type"]):
			# The 8:30 one repeats the 1:30 one twice over, and keeps saying so.
			var twice: bool = event.get("text", "").contains("×2")
			event["text"] = rings[event["type"]]["text"].trim_suffix("！") + " ×2！" if twice else rings[event["type"]]["text"]
			event["type"] = rings[event["type"]]["type"]
		# 0.4.5–0.12.1 the day's rule could double it (合围加倍).
		events.append(event)
	events.append({"at": weather["at"], "kind": "map_event", "id": weather["id"], "seconds": weather["seconds"],
		"count": 0, "text": weather["text"]})
	# One every BOSS_EVERY from 2:00 until the run is over, each as strong as its place in the run
	# (BossKits.strength, 0.8.9), at boss_time: on into 加班, 10:00 included, to MAX_SECONDS (0.12.0;
	# 0.11.0 ended the run at 10:00, with none then). 0.3.20 (the user: 不要叫首领，改成互联网词汇):
	# 空降 for a boss.
	var count := 0
	while boss_time(count) < Game.MAX_SECONDS:
		count += 1
	var bosses := _draw_bosses(count)
	for order in count:
		var at := boss_time(order)
		events.append({"at": at, "kind": "elite", "type": bosses[order], "count": 1,
			"stats": BossKits.strength(order, at >= Game.SHIFT_SECONDS), "text": "空降：%s",
			# 加班's: not in the run's data (boss_rolls).
			"extra": at >= Game.SHIFT_SECONDS})
	events.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a["at"] < b["at"])
	return events


## A crowd enemy of the moment, by the time's mix (a meeting room's elites, MapObjects).
func crowd_type() -> String:
	return _pick_type()


func _pick_type() -> String:
	var mix: Dictionary = WAVES[-1]["mix"]
	for wave: Dictionary in WAVES:
		if _game.elapsed < wave["until"]:
			mix = wave["mix"]
			break
	var names := mix.keys()
	var weights := PackedFloat32Array()
	for type_name in names:
		weights.append(mix[type_name])
	return names[_game.spawn_rng.rand_weighted(weights)]


func _run_event(event: Dictionary) -> void:
	if event["kind"] == "map_event":
		_game.start_map_event(event)
	var count: int = event["count"]
	# 0.4.5–0.12.1 合围加倍's days dropped a magnet by the player as each ring closed in.
	for i in count:
		if event["kind"] == "ring":
			var direction := Vector2.from_angle(TAU * i / count)
			_game.spawn_enemy(event["type"], _game.player.position + direction * RING_RADIUS)
		else:
			# From where the player is heading, not a random side: nothing about a boss is random. As
			# strong as its place in the run (BossKits.strength, 0.8.9).
			_game.spawn_enemy(event["type"], _game.offscreen_point(_game.player.facing), event.get("stats", {}))
	if event.has("text"):
		Sound.play("alarm")
		var line := tr(event["text"])
		if event["kind"] == "elite":
			line = line % tr(ENEMY_TYPES[event["type"]]["name"])
		# A boss and the weather come with a cut-in since 0.3.20, a ring still as a line at the top
		# (stopping as it closes in would only leave less time to get out); a line too when no
		# cut-in can play (Game.play_cut_in).
		if not _cut_in_for(event, line):
			_game.announce(line)


## The cut-in for a boss coming (its face, 「XX空降了！」 (「XX来终面了！」 for the 8:00 one until 0.8.9), its arrival
## line; no hint how to dodge, the user: 不用给提示) or the weather (its picture, its line split at the
## first 「！」). False when it isn't one of those or no cut-in could play.
func _cut_in_for(event: Dictionary, line: String) -> bool:
	match event["kind"]:
		"elite":
			var type_id: String = event["type"]
			var name := tr(ENEMY_TYPES[type_id]["name"])
			var title := tr("%s空降了！") % name
			var said := ""
			if BossKits.has(type_id):
				var arrive: String = BossKits.KITS[type_id]["lines"].get("arrive", "")
				said = "「%s」" % tr(arrive) if arrive != "" else ""
			return _game.play_cut_in(ENEMY_TYPES[type_id]["art"], title, said)
		"map_event":
			# Either 「！」 or 「!」 (0.10.10): the English lines have the second, so the whole line went
			# up as the title and ran off both sides of a phone held upright.
			var cut := maxi(line.find("！"), line.find("!"))
			var title := line.substr(0, cut + 1) if cut >= 0 else line
			var rest := line.substr(cut + 1).strip_edges() if cut >= 0 else ""
			return _game.play_cut_in("event_" + str(event["id"]), title, rest)
	return false
