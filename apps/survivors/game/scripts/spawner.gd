class_name Spawner
extends RefCounted
## Decides what spawns and when: a steady trickle whose mix shifts over the run, plus
## scripted events at fixed times: enemy rings closing in, the map's weather, and a boss every
## ENDLESS_BOSS_EVERY from 2:00, a single then a double in turn (BossKits, 0.8.9).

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
## Every run since 0.3.29 (无尽模式's rules, but a steeper crowd late: LATE_SPAWN_STEP) — 无尽模式 (Game.endless): the curve simply goes on (0.3.0, the user: 无尽模式去掉十分钟的描述，就是怪一直
## 线性加下去; picked 沿用普通曲线一直延长): 6.0 a second at 10:00, 8.25 at 15:00, 10.5 at 20:00 (0.3.23), health
## +25% a minute as ever, MAX_ALIVE unchanged. 0.2.0–0.2.3 jumped to 1.5 times the curve at 10:00
## and 0.25 more every 30 seconds. And past the last of the four bosses (BossKits.SLOT_AT) one
## more comes every ENDLESS_BOSS_EVERY seconds (the user picked 每 2 分钟接着来一个), up to
## ENDLESS_BOSSES_UNTIL (Game.ENDLESS_MAX_SECONDS: a run ends there): until 0.8.9 any map's boss at
## any slot, drawn evenly, as strong as its own slot; since, a single and a double in turn as all
## the bosses (_draw_bosses), as strong as their place in the run (BossKits.strength). Times the
## health of the moment, as every enemy.
const ENDLESS_BOSS_EVERY := 120.0
const ENDLESS_BOSSES_UNTIL := 3600.0
## Every run's since 0.3.29 — 无尽模式's health grows faster later (0.3.0, the user: 20 后更快，30 后再更快, after the balance bot
## with the crowd's curve alone lasted 14–60+ minutes once past 10:00, median about half an hour):
## from each [minute, extra] on, `extra` more a minute on top of HP_PER_MINUTE: +25% a minute until
## 20:00 (×6 then), +50% to 30:00 (×11), +100% after (×21 at 40:00, ×41 at 60:00) — until 0.3.30, below.
## 0.3.30 (the user, after a live run lasting 15 minutes of 加班 at full health: 太容易了，怪血量加一点
## → picked +25% a minute from 10:00): [10, 0.25] added, so +50% a minute from 10:00, +75% from 20:00,
## +125% from 30:00: ×6.0 at 15:00 (4.75 before), ×8.5 at 20:00 (6.0), ×12.25 at 25:00 (8.5).
const ENDLESS_HP_STEPS := [[10.0, 0.25], [20.0, 0.25], [30.0, 0.5]]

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
	"ghost": {"name": "404 幽灵", "art": "ghost404", "size": 26.0, "color": Color("eef1f6"),
		"hp": 23.0, "speed": 30.0, "damage": 10.0, "xp": 3, "radius": 6.0, "ghostly": true},
	"techdebt": {"name": "技术债", "art": "techdebt", "size": 28.0, "color": Color("ffd36b"),
		"hp": 58.0, "speed": 26.0, "damage": 12.0, "xp": 4, "radius": 6.0, "knockback_resist": 0.5},
	"server": {"name": "宕机服务器", "art": "server", "size": 38.0, "color": Color("a9b3c4"),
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
	"dingding": {"name": "工作群消息", "art": "dingding", "size": 22.0, "color": Color("5b9cff"),
		"hp": 5.0, "speed": 38.0, "damage": 5.0, "xp": 1, "radius": 5.0, "wobble": 30.0},
	# Three of the old local crowd back in every map's mix from .57 (the user: 加更多小怪类型，不用技能，
	# 只要数值), each with numbers of its own between the seven's: 小需求 quick fodder (a bug's
	# health and damage, a ping's speed), KPI quick and sturdy mid-run, 流量洪峰 a heavy between 技术债
	# and 宕机服务器. (Until .40 they were Beijing's stand-ins, the numbers of the ones they replaced.)
	"small_req": {"name": "小需求", "art": "small_req", "size": 24.0, "color": Color("ffd25e"),
		"hp": 13.0, "speed": 38.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	# 进度汇报 since 0.8.8 (日报 before: daily reports are a China thing; status updates are everywhere).
	"daily_report": {"name": "进度汇报", "art": "daily_report", "size": 24.0, "color": Color("fff7e0"),
		"hp": 18.0, "speed": 34.0, "damage": 8.0, "xp": 2, "radius": 6.0},
	"group_chat": {"name": "拉个群", "art": "group_chat", "size": 26.0, "color": Color("6cc25a"),
		"hp": 34.0, "speed": 23.0, "damage": 9.0, "xp": 3, "radius": 6.0},
	"read_no_reply": {"name": "已读不回", "art": "read_no_reply", "size": 26.0, "color": Color("eef1f6"),
		"hp": 23.0, "speed": 30.0, "damage": 10.0, "xp": 3, "radius": 6.0, "ghostly": true},
	"kpi": {"name": "KPI", "art": "kpi", "size": 28.0, "color": Color("ff5d5d"),
		"hp": 39.0, "speed": 35.0, "damage": 10.0, "xp": 3, "radius": 6.0, "knockback_resist": 0.5},
	"traffic_flood": {"name": "流量洪峰", "art": "traffic_flood", "size": 38.0, "color": Color("5b9cff"),
		"hp": 117.0, "speed": 26.0, "damage": 15.0, "xp": 6, "radius": 9.0, "knockback_resist": 0.6},
	# 西雅图.
	"at_here": {"name": "@here", "art": "at_here", "size": 22.0, "color": Color("7b68d9"),
		"hp": 5.0, "speed": 38.0, "damage": 5.0, "xp": 1, "radius": 5.0, "wobble": 30.0},
	"sev3_ticket": {"name": "Sev-3 工单", "art": "sev3_ticket", "size": 24.0, "color": Color("f7c948"),
		"hp": 10.0, "speed": 29.0, "damage": 6.0, "xp": 1, "radius": 6.0},
	"code_review": {"name": "CR 请求", "art": "code_review", "size": 24.0, "color": Color("fff7e0"),
		"hp": 18.0, "speed": 34.0, "damage": 8.0, "xp": 2, "radius": 6.0},
	"one_on_one": {"name": "1:1", "art": "one_on_one", "size": 26.0, "color": Color("bcdcf2"),
		"hp": 34.0, "speed": 23.0, "damage": 9.0, "xp": 3, "radius": 6.0},
	"night_page": {"name": "半夜 Page", "art": "night_page", "size": 26.0, "color": Color("eef1f6"),
		"hp": 23.0, "speed": 30.0, "damage": 10.0, "xp": 3, "radius": 6.0, "ghostly": true},
	"six_pager": {"name": "六页纸", "art": "six_pager", "size": 28.0, "color": Color("faf7f0"),
		"hp": 58.0, "speed": 26.0, "damage": 12.0, "xp": 4, "radius": 6.0, "knockback_resist": 0.5},
	"cloud_bill": {"name": "AWS 账单", "art": "cloud_bill", "size": 38.0, "color": Color("ffd25e"),
		"hp": 182.0, "speed": 20.0, "damage": 18.0, "xp": 10, "radius": 10.0, "knockback_resist": 0.8},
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
	# first double (4:00), the smoke test checks. Health before the minute's and the map's
	# multipliers, contact damage before the map's. Until 0.8.9 they came in five maps' line-ups of
	# four, each as strong as its slot; the four that went (末位淘汰, 连环会, 亚太区优化, 全员大会) only
	# repeated another's attack shapes. 0.8.6 (the user: 大厂梗去重 → go) turned the deleted maps'
	# local bosses into big-tech ones, ids kept (saves, telemetry): 委员会 → 审批流, GDPR 合规官 →
	# 法务审核, 老板递司康 → HR 约谈, 老板画咖椰吐司 → N+1 大礼包 (组织架构调整 since 0.8.8: N+1 is
	# China's severance formula and reads as nothing in English, the user: n+1 就是中国才有的).
	"deadline": {"name": "Deadline", "art": "deadline", "size": 50.0, "color": Color("ff5d5d"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"monolith": {"name": "巨石应用", "art": "monolith", "size": 60.0, "color": Color("8a909c"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"redundancy": {"name": "冗余通知", "art": "redundancy", "size": 54.0, "color": Color("d4b483"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"committee": {"name": "审批流", "art": "approval_flow", "size": 60.0, "color": Color("e8504a"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"pip": {"name": "PIP 绩效改进", "art": "pip", "size": 54.0, "color": Color("ffc2cf"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"forms": {"name": "表格", "art": "forms", "size": 60.0, "color": Color("fff7e0"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"ai": {"name": "AI 大模型", "art": "ai_boss", "size": 64.0, "color": Color("8c7cf0"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 16.0, "knockback_resist": 1.0, "elite": true},
	"gdpr": {"name": "法务审核", "art": "legal_review", "size": 58.0, "color": Color("c98a4b"),
		"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"pie_boss": {"name": "老板画饼", "art": "pie_boss", "size": 58.0, "color": Color("f2c46b"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"scone_boss": {"name": "HR 约谈", "art": "hr_talk", "size": 58.0, "color": Color("a9b3c4"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"kaya_boss": {"name": "组织架构调整", "art": "reorg", "size": 58.0, "color": Color("e8504a"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	# CEO 演讲 since 0.8.8 (年会讲话 before: the year-end party speech is an East Asian thing).
	"annual_party": {"name": "CEO 演讲", "art": "annual_party", "size": 58.0, "color": Color("ff5d5d"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"juanwang": {"name": "卷王", "art": "juanwang", "size": 58.0, "color": Color("ffd36b"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 15.0, "knockback_resist": 1.0, "elite": true},
	"parachute_boss": {"name": "空降老板", "art": "parachute_boss", "size": 52.0, "color": Color("d9d1f2"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	# 季度汇报 PPT since 0.8.8 (述职 PPT before: 述职 is China's; a quarterly review deck is everyone's).
	"ppt": {"name": "季度汇报 PPT", "art": "ppt", "size": 54.0, "color": Color("f0a35e"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 14.0, "knockback_resist": 1.0, "elite": true},
	"server_elite": {"name": "主库宕机", "art": "db_down", "size": 54.0, "color": Color("a9b3c4"),
		"hp": 1400.0, "speed": 42.0, "damage": 20.0, "xp": 60, "radius": 13.0, "knockback_resist": 1.0, "elite": true},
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
	"techdebt": ["TODO: 下个迭代还", "先这样吧"],
	"server": ["重启好了", "503"],
	"small_req": ["已排期", "就改一行"],
	"kpi": ["超额完成", "明年翻倍"],
	"traffic_flood": ["已扩容", "限流成功"],
	# The look-alikes' (LOOKALIKES, 0.8.6).
	"dingding": ["收到请回复", "在吗？"],
	"at_here": ["已静音", "请勿 @所有人"],
	"sev3_ticket": ["已转给别的组", "关单了"],
	"daily_report": ["同昨日", "今日无事"],
	"code_review": ["LGTM", "nit: 多了个空格"],
	"group_chat": ["已退群", "消息免打扰"],
	"one_on_one": ["最近挺好的", "没什么要聊的"],
	"read_no_reply": ["…", "在吗？"],
	"night_page": ["已 ack", "明早再看"],
	"six_pager": ["附录在第七页", "先读完再说"],
	"cloud_bill": ["预算超了", "已关机省钱"],
}

## Look-alikes of the crowd (0.8.6, the user: 大厂梗去重 → go): the deleted maps' own enemies, each with
## exactly the stats of one of ours (they stood in for it there, ENEMY_TYPES), now walking in 硅谷
## too. When the mix (WAVES, a meeting room's elites) picks an enemy that has some, it is the enemy
## itself or one of its look-alikes, evenly, from a stream of its own (Game.look_rng), so the
## spawns' draws (spawn_rng), and with them the day's run, stay what they were. Same stats, so the
## difficulty doesn't move. Not 早高峰打工人 (no exact twin) nor Prime 包裹 (the parcels' picture). The
## rings (EVENTS) keep the enemy their banner names.
const LOOKALIKES := {
	"ping": ["dingding", "at_here"],
	"bug": ["sev3_ticket"],
	"mail": ["daily_report", "code_review"],
	"meeting": ["group_chat", "one_on_one"],
	"ghost": ["read_no_reply", "night_page"],
	"techdebt": ["six_pager"],
	"server": ["cloud_bill"],
}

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
	{"until": 600.0, "mix": {"mail": 2, "kpi": 2, "ghost": 2, "techdebt": 2, "traffic_flood": 1, "server": 2}},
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
## the schedule again for the mode, since only 无尽模式 has bosses past the fourth.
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


## The run's `count` bosses in the order they come (0.8.9, the user: 2:00 出单技能 boss，4:00 出双，
## 6:00 出单，随机): a single, a double, a single…, drawn with the day's seed. Neither kind comes
## again till all eight of it have (nor the last of one round first in the next), and two singles
## in a row are never of the same attack kind (近战 / 定点 / 远程), so a run's singles differ. Until
## 0.8.9 (.99, the user picked boss 随机) each of the four slots drew from the five maps' line-ups,
## and every boss past 8:00 from all twenty, repeats and all.
func _draw_bosses(count: int) -> Array[String]:
	var bosses: Array[String] = []
	var singles_left: Array = []
	var doubles_left: Array = []
	var last_single := ""
	var last_double := ""
	for order in count:
		var double := order % 2 == 1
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
		var pick: String = pool[_game.spawn_rng.randi() % pool.size()]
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
	# The day's rule may add to it (内卷, Rules, 0.4.5).
	return rate_at(_game.elapsed, Maps.difficulty("spawn")) * _game.rules.spawn_times()


## spawn_rate() `seconds` into a run on a map spawning `map_spawn` times as many (static so the
## 官网 can chart it).
static func rate_at(seconds: float, map_spawn: float) -> float:
	var steps := floorf(seconds / SPAWN_STEP_SECONDS)
	var late_steps := maxf(0.0, steps - LATE_SPAWN_FROM / SPAWN_STEP_SECONDS)
	return (SPAWN_START + SPAWN_STEP * (steps - late_steps) + LATE_SPAWN_STEP * late_steps) * map_spawn


## Enemy HP multiplier so late enemies keep up with upgraded weapons: 1 + HP_PER_MINUTE a minute
## (3.5x by the ten-minute mark), times the map's (Maps: longer working weeks are harder).
func hp_scale() -> float:
	# The 加班申请 signed so far went on top .99–0.3.38.
	return hp_scale_at(_game.elapsed, Maps.difficulty("hp"))


## hp_scale() `seconds` into a run on a map whose enemies have `map_hp` times the health
## (ENDLESS_HP_STEPS later on: 无尽模式's until 0.3.29, every run's since).
static func hp_scale_at(seconds: float, map_hp: float) -> float:
	var minutes := seconds / 60.0
	var grown := minutes * HP_PER_MINUTE
	for step: Array in ENDLESS_HP_STEPS:
		grown += maxf(minutes - step[0], 0.0) * step[1]
	return (1.0 + grown) * map_hp


func tick(delta: float) -> void:
	# Every event, bosses included, goes out on time. .3–.66 held a boss back while three were
	# out (MAX_BOSSES_OUT); .67 took that out (the user: 场上最多三个限制去掉).
	while _next_event < _events.size() and _game.elapsed >= _events[_next_event]["at"]:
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


## The run's bosses, for the run's data: seconds and type, e.g. 120:deadline,240:pie_boss. The
## first four only: the later ones (one every ENDLESS_BOSS_EVERY) are planned an hour ahead.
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
		# The day's rule may double it (合围加倍, Rules, 0.4.5).
		event["count"] = event["count"] * _game.rules.ring_times()
		events.append(event)
	events.append({"at": weather["at"], "kind": "map_event", "id": weather["id"], "seconds": weather["seconds"],
		"count": 0, "text": weather["text"]})
	# One every ENDLESS_BOSS_EVERY from 2:00 to ENDLESS_BOSSES_UNTIL (past the fourth, 无尽模式's
	# until 0.3.29 and every run's since), each as strong as its place in the run (BossKits.strength,
	# 0.8.9), at the day's rule's time (老板视察, Rules, 0.4.5). 0.3.20 (the user: 不要叫首领，改成
	# 互联网词汇): 空降 for a boss; the 8:00 one came for its 终面 until 0.8.9, when it stopped being
	# the last of a kind.
	var count := floori((ENDLESS_BOSSES_UNTIL - BossKits.SLOT_AT[0]) / ENDLESS_BOSS_EVERY) + 1
	var bosses := _draw_bosses(count)
	for order in count:
		events.append({"at": _game.rules.boss_time(order), "kind": "elite", "type": bosses[order], "count": 1,
			"stats": BossKits.strength(order), "text": "空降：%s",
			# Past the first four: not in the run's data (boss_rolls).
			"extra": order >= BossKits.SLOT_AT.size()})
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
	var picked: String = names[_game.spawn_rng.rand_weighted(weights)]
	if not LOOKALIKES.has(picked):
		return picked
	var looks: Array = [picked] + LOOKALIKES[picked]
	return looks[_game.look_rng.randi() % looks.size()]


func _run_event(event: Dictionary) -> void:
	if event["kind"] == "map_event":
		_game.start_map_event(event)
	var count: int = event["count"]
	if event["kind"] == "ring":
		_game.rules.on_ring()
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
			var cut := line.find("！")
			var title := line.substr(0, cut + 1) if cut >= 0 else line
			var rest := line.substr(cut + 1) if cut >= 0 else ""
			return _game.play_cut_in("event_" + str(event["id"]), title, rest)
	return false
