class_name BossKits
extends RefCounted
## The bosses (.45, the user's design, docs/boss设计.html), each with attacks of three kinds, 近战
## (melee: the boss moves itself, MeleeAttack), 定点 (placed: red shapes on the ground that go off,
## PlacedAttack) and 远程 (ranged: bullets, RangedAttack). Since 0.8.9 (the user: 每 4:00 倍数的 boss
## 双技能，2:00 出单技能 boss，4:00 出双，6:00 出单，随机 → 20 个 boss 看下有重复的缩减下，单双均分 →
## 主要看 boss 机制，不是名字) there are two kinds of boss, eight each: SINGLES with one attack, each
## of its own shape, and DOUBLES with two of two kinds taken in turn, no two with the same pair. A run
## has one every 2 minutes from 2:00 (Spawner), all singles but the 8:00 one (DOUBLE_ORDER, 0.11.0;
## a single and a double in turn until then) and those in 加班 (0.12.0, past 10:00); which one, the day's draw. Until 0.8.9 there were five maps' line-ups of four (three singles, then a double at
## 8:00), each slot drawn from the five; the four that only repeated another's shape went
## (末位淘汰 = 巨石应用's slam, 连环会 = AI's aimed bullets, 亚太区优化 = 法务审核's fan, 全员大会 =
## CEO 演讲's dash + 老板画饼's ring) and their tuned attacks became four singles' second ones.
## A double's second phase comes when half its health is gone (PHASE_TWO_HEALTH; 9:00 by the clock
## until 0.8.9): its attacks reach further, cover more, fire more (`phase2`, per attack). Nothing in
## a fight is random: a boss walks at the player WALK_SECONDS, attacks, walks again, always in the
## same order, and aims at where the player is when it starts. Every red shape is shown for long
## enough to walk out of it at the slowest job's speed (60), with a fifth of a second to spare.
##
## An attack's numbers are its design's; damage is before the map's multiplier (Enemy._hits).
## `lines` are its bubbles: on arrival, with every ATTACK_LINE_EVERY-th attack (per attack), on
## its second phase, on killing the player (the result screen) and on going down.

## When the ten minutes' four bosses come (Spawner): 2:00, 4:00, 6:00, 8:00 (0.4.5–0.12.1 the 今日规则
## 老板视察 brought each 30 s sooner, which let a fifth in at 9:30). More come in 加班 (0.12.0), every
## two minutes.
const SLOT_AT := [120.0, 240.0, 360.0, 480.0]
## Which of them is a double (0.11.0, the user: 只有八分钟是双技能), counting from 0: the 8:00 one, the
## ten minutes' last. Every other boss before 10:00 is a single; those in 加班 are doubles (0.12.0,
## Spawner.is_double_at).
const DOUBLE_ORDER := 3
## A double's second phase comes once it is down to this share of its health (0.8.9; until then
## at 9:00 by the clock).
const PHASE_TWO_HEALTH := 0.5
## Before its second phase it stands still and can't be hurt for this long, and says so.
const PHASE_TWO_GUARD := 1.0
## Walking between attacks; counted only while it is on screen, so it never attacks from off it.
const WALK_SECONDS := 3.0
## Between attacks in .78–0.3.28's 加班 (past 10:00, while clearing up); unused since.
const OVERTIME_WALK_SECONDS := 2.0
const LINE_SECONDS := 2.2
const ATTACK_LINE_EVERY := 3

## Each of the four bosses' numbers, before the map's and the minute's health multipliers
## (Spawner.hp_scale). A boss is as strong as when it comes, whichever it is (0.8.9; before, as its
## own slot in its map's line-up), so the 4:00 one turning single in 0.11.0 only lost an attack.
## Health ×1.2 for all but the 2:00 one in 0.11.0 (the user: 难度整体加一点，或者 boss 难度加一点 → picked
## the bosses alone; 1400 / 2200 / 3000 until then): most new players go down before 5:00, so the
## first stays. A longer fight rather than a harder run: bosses are 5-7% of the health that comes in.
## Speed 42-44 from .76 (the user: boss 移动速度快一点，这样能更好的打到 boss; 30-32 before): near
## the player a boss walks at it, as quick as the quicker crowd, so it no longer drops behind the
## crowd, and still under the slowest job's 60.
const SLOT_STATS := [
	{"hp": 600.0, "speed": 42.0, "damage": 12.0, "xp": 30},
	{"hp": 1680.0, "speed": 42.0, "damage": 20.0, "xp": 60},
	{"hp": 2640.0, "speed": 44.0, "damage": 24.0, "xp": 90},
	{"hp": 3600.0, "speed": 42.0, "damage": 26.0, "xp": 100},
]
## The two kinds of boss (0.8.9), eight each. A single's attack shapes all differ (近战 3, 定点 3,
## 远程 2); so do the doubles' pairs (近战 + 定点 2, 近战 + 远程 2, 定点 + 远程 4).
const SINGLES := ["deadline", "monolith", "redundancy", "committee", "pip", "forms", "ai", "gdpr"]
const DOUBLES := ["pie_boss", "scone_boss", "kaya_boss", "annual_party", "juanwang", "parachute_boss", "ppt", "server_elite"]

## How each attack's shape is dodged, said at the bottom the first time it comes up in a run
## (Hud) and in the 图鉴.
const HINTS := {
	"dash": "红带是它要冲的路线，横着躲开",
	"sweep": "红色扇形要扫过来，往侧边走出扇形",
	"leap": "红圈是它要落下的地方，走出去",
	"slam": "它会冲到你跟前，脚下的红圈填满就炸，退到圈外",
	"chain": "红圈一个接一个落在脚下，一直往前走",
	"bigcircle": "脚下的大红圈要砸下来，赶紧走出去",
	"bigsquare": "脚下的大红块要拍下来，赶紧走出去",
	"lead": "红框落在你要走到的地方，拐个弯",
	"cross": "红叉要落下来，横着或竖着走一步",
	"plus": "五个红圈摆成十字，斜着走出去",
	"checker": "红格要落下来，走到旁边的白格",
	"aimed": "红线是弹道，侧移躲开",
	"spread": "扇形弹要来了，站到两发之间或走出扇形",
	"ring": "一圈弹往外飞，钻缝躲开",
	"spiral": "它边转边甩，顺着它转的方向走",
	"homing": "追踪弹比你快，贴近时急转弯甩掉它",
}
const KIND_NAMES := {"melee": "近战", "placed": "定点", "ranged": "远程"}

## In the old maps' order (硅谷, 伦敦, 西雅图, 新加坡, 北京); which are singles and doubles: SINGLES,
## DOUBLES.
const KITS := {
	"deadline": {
		"attacks": [{"kind": "melee", "form": "dash", "name": "催上线", "width": 28.0, "length": 180.0, "warn": 1.0, "damage": 15.0}],
		"lines": {"arrive": "今天必须上线，没得商量", "attack": ["上线！上线！"], "kill": "进度落后，责任在你", "death": "…那就下个迭代吧"},
	},
	"server_elite": {
		# .46: 4 circles of 35 → 3 of 30, the user found it too hard (the bots died most at 4:00).
		"attacks": [
			{"kind": "placed", "form": "chain", "name": "级联故障", "count": 3, "every": 0.5, "radius": 30.0, "fuse": 1.2, "damage": 15.0},
			# A double since 0.8.9: 全员大会's 全员信 (its ring, 12 bullets, 0.8 s of warning), renamed.
			{"kind": "ranged", "form": "ring", "name": "告警风暴", "warn": 0.8, "count": 12, "rings": 1, "every": 0.5, "speed": 80.0, "damage": 8.0},
		],
		"phase2": [{"count": 5}, {"rings": 2}],
		"lines": {"arrive": "直接上线，出事我负责", "attack": ["先上线再说", "告警先别管"], "phase2": "全站都挂了",
			"kill": "P0 事故报告里有你", "death": "恢复了，复盘会明天开"},
	},
	"ai": {
		"attacks": [{"kind": "ranged", "form": "aimed", "name": "流式输出", "warn": 0.8, "count": 6, "every": 0.1, "speed": 140.0, "damage": 5.0}],
		"lines": {"arrive": "全员 all in AI", "attack": ["让 AI 来写"], "kill": "你的活 AI 能干", "death": "模型…还在训练"},
	},
	"pie_boss": {
		"attacks": [
			{"kind": "placed", "form": "bigcircle", "name": "画饼", "radius": 60.0, "fuse": 1.8, "damage": 20.0},
			# 0.3.12 (近战都能躲的): 10 bullets a ring (16), so the gaps are wide enough to stand in up close,
			# and 0.8 s of warning (0.6).
			{"kind": "ranged", "form": "ring", "name": "发期权", "warn": 0.8, "count": 10, "rings": 1, "every": 0.5, "speed": 70.0, "damage": 8.0},
		],
		"phase2": [{"radius": 80.0}, {"rings": 2}],
		"lines": {"arrive": "等公司上市，你就财务自由了", "attack": ["这个饼很大", "人人有期权"], "phase2": "期权要再等四年",
			"kill": "你不适合创业", "death": "散了吧，下一个项目见"},
	},
	"committee": {
		"attacks": [{"kind": "placed", "form": "lead", "name": "盖章", "count": 1, "every": 0.6, "ahead": 1.0, "radius": 40.0, "fuse": 1.2, "damage": 15.0}],
		"lines": {"arrive": "这个要我签字", "attack": ["先走审批"], "kill": "审批驳回", "death": "审批通过"},
	},
	"redundancy": {
		# 0.3.16 (the user: 冗余通知 boss 的扇形宽度小点，长度长一点，这样可以侧边走位躲): 60° and 120 long
		# (100° and 80 until then): a step aside in the second's warning clears it; backing off doesn't.
		# 40° since 0.5.6 (the user: 冗余通知太难躲了，扇形改窄一点): 80 away from it a step of 33
		# sideways clears it, 46 at 60° (every job walks 60–66 a second, and a second's warning
		# leaves about 0.7 of it after seeing the fan come up).
		"attacks": [{"kind": "melee", "form": "sweep", "name": "一刀切", "radius": 120.0, "angle": 40.0, "warn": 1.0, "damage": 15.0}],
		"lines": {"arrive": "今年预算砍一半", "attack": ["一刀切"], "kill": "你这个岗位，省了", "death": "预算…又批下来了"},
	},
	"gdpr": {
		"attacks": [{"kind": "ranged", "form": "spread", "name": "律师函", "warn": 0.8, "count": 5, "step": 15.0, "speed": 110.0, "damage": 8.0}],
		"lines": {"arrive": "这个要过一下法务", "attack": ["请查收律师函"], "kill": "风险太大，不予通过", "death": "法务没意见了"},
	},
	"scone_boss": {
		"attacks": [
			{"kind": "melee", "form": "leap", "name": "拍拍肩", "radius": 45.0, "warn": 1.3, "damage": 18.0},
			{"kind": "placed", "form": "plus", "name": "一叠协议", "radius": 28.0, "spacing": 55.0, "fuse": 1.2, "damage": 15.0},
		],
		"phase2": [{"radius": 60.0}, {"radius": 38.0, "spacing": 70.0}],
		"lines": {"arrive": "来，喝杯茶，聊聊", "attack": ["我们聊聊你的发展", "先把协议签了"], "phase2": "这不是绩效问题，是文化契合",
			"kill": "我们会想念你的", "death": "那…下周再约"},
	},
	"monolith": {
		"attacks": [{"kind": "melee", "form": "slam", "name": "推倒重写", "radius": 60.0, "warn": 1.1, "damage": 15.0}],
		"lines": {"arrive": "这套架构，推倒重写", "attack": ["推倒重写"], "kill": "回滚失败", "death": "…还是先留着老系统吧"},
	},
	"pip": {
		"attacks": [{"kind": "placed", "form": "cross", "name": "打低绩效", "width": 30.0, "length": 300.0, "fuse": 1.2, "damage": 18.0}],
		"lines": {"arrive": "我们需要谈谈你的表现", "attack": ["这里不达标"], "kill": "这季度绩效 C", "death": "这次…给你个 B 吧"},
	},
	"forms": {
		"attacks": [{"kind": "placed", "form": "checker", "name": "填表", "cell": 40.0, "fuse": 1.2, "damage": 15.0}],
		"lines": {"arrive": "先把这几张表填一下", "attack": ["这格不能空着"], "kill": "材料不全，退回", "death": "表格收齐了"},
	},
	"parachute_boss": {
		"attacks": [
			{"kind": "melee", "form": "leap", "name": "空降", "radius": 45.0, "warn": 1.1, "damage": 18.0},
			# A double since 0.8.9: 亚太区优化's 区域合并 (7 bullets 12° apart), renamed.
			{"kind": "ranged", "form": "spread", "name": "自带团队", "warn": 0.8, "count": 7, "step": 12.0, "speed": 120.0, "damage": 8.0},
		],
		# Its landing as HR 约谈's grows (45 → 60, 1.1 s still enough: a leap lands where the player
		# stood); two more bullets widen the fan, the gaps between them as they were.
		"phase2": [{"radius": 60.0, "warn": 1.3}, {"count": 9}],
		"lines": {"arrive": "我是总部派来的", "attack": ["空降！", "这是我带来的团队"], "phase2": "总部又派人来了",
			"kill": "我带了自己的团队", "death": "…我回总部了"},
	},
	"kaya_boss": {
		"attacks": [
			# 组织架构调整 since 0.8.8 (N+1 大礼包's 礼包落地 / 撒遣散费 before): same moves, new names.
			{"kind": "placed", "form": "bigsquare", "name": "新架构图落地", "half": 55.0, "fuse": 1.8, "damage": 20.0},
			{"kind": "ranged", "form": "spiral", "name": "换汇报线", "warn": 0.8, "seconds": 2.0, "every": 0.08, "arms": 1, "speed": 90.0, "damage": 8.0},
		],
		"phase2": [{"half": 75.0}, {"arms": 2}],
		"lines": {"arrive": "下周一起，新的汇报线生效", "attack": ["你换老板了", "两个团队合并一下"], "phase2": "不行，再调一次",
			"kill": "新架构里没有你的位置", "death": "…下个季度再调"},
	},
	"juanwang": {
		"attacks": [
			{"kind": "ranged", "form": "spiral", "name": "卷到飞起", "warn": 0.8, "seconds": 2.0, "every": 0.1, "arms": 1, "speed": 90.0, "damage": 6.0},
			# A double since 0.8.9: 末位淘汰's 圈名单 (its slam, 70 round, 1.2 s), renamed.
			{"kind": "melee", "form": "slam", "name": "冲业绩", "radius": 70.0, "warn": 1.2, "damage": 18.0},
		],
		# The slam's circle grows with time to walk out of it (85 round: 1.4 s).
		"phase2": [{"arms": 2}, {"radius": 85.0, "warn": 1.4}],
		"lines": {"arrive": "凌晨两点我还在线", "attack": ["卷起来", "今晚通宵冲业绩"], "phase2": "今晚不睡了",
			"kill": "你被卷没了", "death": "…今天先卷到这"},
	},
	"ppt": {
		"attacks": [
			{"kind": "placed", "form": "lead", "name": "下一页", "count": 3, "every": 0.6, "ahead": 1.0, "size": Vector2(60.0, 40.0), "fuse": 1.2, "damage": 15.0},
			# A double since 0.8.9: 连环会's 连环邀请 (4 bullets down a red line), renamed (激光笔 is
			# the 产品经理's weapon).
			{"kind": "ranged", "form": "aimed", "name": "重点标红", "warn": 0.8, "count": 4, "every": 0.15, "speed": 120.0, "damage": 8.0},
		],
		"phase2": [{"count": 4}, {"count": 6}],
		"lines": {"arrive": "请用 PPT 讲讲你的价值", "attack": ["下一页", "请看这里"], "phase2": "附录还有 50 页",
			"kill": "数据不够，故事没讲圆", "death": "感谢聆听"},
	},
	"annual_party": {
		"attacks": [
			# CEO 演讲 since 0.8.8 (年会讲话's 再冲一年 / 放鞭炮 before): same moves, a keynote's names.
			{"kind": "melee", "form": "dash", "name": "颠覆行业", "width": 32.0, "length": 220.0, "warn": 1.0, "damage": 20.0},
			{"kind": "placed", "form": "chain", "name": "One more thing", "count": 8, "every": 0.25, "radius": 25.0, "fuse": 1.0, "damage": 10.0},
		],
		"phase2": [{"width": 50.0, "length": 300.0}, {"radius": 38.0}],
		"lines": {"arrive": "感谢大家来到今天的发布会", "attack": ["我们要颠覆这个行业", "还有一件事…"], "phase2": "今年，我们 all in AI",
			"kill": "掌声送给你", "death": "…下面是问答环节"},
	},
}


static func has(type_id: String) -> bool:
	return KITS.has(type_id)


## The attack objects for a boss, in the order it takes them.
static func create_attacks(type_id: String, enemy: Enemy) -> Array[BossAttack]:
	var attacks: Array[BossAttack] = []
	for config: Dictionary in KITS[type_id]["attacks"]:
		var attack: BossAttack
		match config["kind"]:
			"melee":
				attack = MeleeAttack.new()
			"placed":
				attack = PlacedAttack.new()
			_:
				attack = RangedAttack.new()
		attack.enemy = enemy
		attack.config = config.duplicate()
		attacks.append(attack)
	return attacks


## Whether a boss is a double (two attacks, DOUBLES) rather than a single.
static func is_double(type_id: String) -> bool:
	return DOUBLES.has(type_id)


## A single's attack kind (melee / placed / ranged): Spawner keeps two singles in a row apart.
static func kind_of(type_id: String) -> String:
	return KITS[type_id]["attacks"][0]["kind"]


## The `order`-th boss of a run's numbers (0 at 2:00, 1 at 4:00, …), before the minute's and the
## map's health multipliers (加班's too): the four SLOT_STATS, a fifth before 10:00 (only 老板视察's at
## 9:30 was, 0.4.5–0.12.1) as the 6:00 one, the strongest single there is, and one in 加班 (`overtime`,
## 0.12.0, a double) as the 8:00 one.
static func strength(order: int, overtime := false) -> Dictionary:
	if overtime:
		return SLOT_STATS[DOUBLE_ORDER]
	return SLOT_STATS[order if order < SLOT_STATS.size() else 2]


## What a boss does, for the 图鉴 and the site: each attack's kind, name and how to dodge it.
static func describe(type_id: String) -> Array:
	var described := []
	for config: Dictionary in KITS[type_id]["attacks"]:
		described.append({"kind": KIND_NAMES[config["kind"]], "name": config["name"], "form": config["form"], "hint": HINTS[config["form"]]})
	return described
