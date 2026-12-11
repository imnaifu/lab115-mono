class_name Achievements
extends RefCounted
## 成就: goals across runs, kept for good (Progress). Badges with a banner when earned, nothing
## more: since 0.4.0 none pays anything (the user: 成就保留，不给任何东西只是成就; 工资 by tier .96–0.3.38).
##
## One of these follows a run: tick() checks what can be seen any time (minutes survived,
## kills, weapons carried, fifteen minutes), the on_* calls what happens at a moment,
## reach_ten_minutes() counts the ten minutes into the totals (its achievements until 0.4.6), and
## finish() adds the run to the running totals.

## Shown in this order on the 成就 page, grouped, each with its picture and its tier (TIERS, set
## by hand from how hard it is, not from the live rates, so a tier doesn't shift as they come in).
## `goal` marks the ones counted up across runs (progress() says how far along).
## 0.3.18 took out 财务自由 (all_clear: every job's win, every landmark, the whole 图鉴; 大满贯 holds it
## now), 网红打卡 (stamps_5: 5 landmarks, which with 硅谷 alone came with 湾区通) and 打工人 (kills_50k,
## between 万人斩 and 十万人斩); the user: 有些重复的删掉. Ones already earned stay in the save, out of
## the list and the count.
const LIST := [
	# The one platinum since 0.3.18 (the user: 白金改成一个，就是大满贯), first on the page as 财务自由 was.
	{"id": "everything", "tier": "platinum", "art": "ach_grand_trophy", "group": "生存", "name": "大满贯", "text": "拿到其他所有成就"},
	{"id": "first_day", "tier": "bronze", "art": "coffee", "group": "生存", "name": "第一天上班", "text": "打完第一局"},
	{"id": "probation", "tier": "bronze", "art": "stock_options", "group": "生存", "name": "转正", "text": "一局撑过 5 分钟"},
	{"id": "ipo", "tier": "silver", "art": "bell", "group": "生存", "name": "敲钟上市", "text": "撑过 15 分钟"},
	{"id": "win_london", "tier": "gold", "art": "big_ben", "group": "生存", "name": "大本钟敲钟", "text": "在伦敦地图撑过 10 分钟"},
	{"id": "win_seattle", "tier": "gold", "art": "space_needle", "group": "生存", "name": "太空针敲钟", "text": "在西雅图地图撑过 10 分钟"},
	{"id": "win_singapore", "tier": "gold", "art": "merlion", "group": "生存", "name": "鱼尾狮敲钟", "text": "在新加坡地图撑过 10 分钟"},
	{"id": "win_beijing", "tier": "gold", "art": "subway_13", "group": "生存", "name": "后厂村敲钟", "text": "在北京地图撑过 10 分钟"},
	{"id": "close_call", "tier": "gold", "art": "heart", "group": "生存", "name": "极限上市", "text": "撑过 10 分钟时剩不到 10 点血"},
	{"id": "untouched", "tier": "silver", "art": "firewall", "group": "生存", "name": "毫发无损", "text": "开局 3 分钟一滴血没掉"},
	{"id": "thousand", "tier": "silver", "art": "skull", "group": "战斗", "name": "千人斩", "text": "一局打死 1000 个怪"},
	{"id": "ten_thousand", "tier": "gold", "art": "skull", "group": "战斗", "name": "万人斩", "text": "累计打死 10000 个怪", "goal": 10000},
	{"id": "first_boss", "tier": "bronze", "art": "chest", "group": "战斗", "name": "初战告捷", "text": "打掉第一个 boss"},
	{"id": "all_bosses", "tier": "silver", "art": "ai_boss", "group": "战斗", "name": "boss 克星", "text": "打掉过 10 种 boss", "goal": 10},
	{"id": "bestiary_all", "tier": "gold", "art": "bug", "group": "战斗", "name": "全图鉴", "text": "图鉴里的怪全都遇到过", "goal": 27},
	{"id": "first_evolve", "tier": "bronze", "art": "star_gold", "group": "战斗", "name": "技术升级", "text": "第一次进化武器"},
	{"id": "full_kit", "tier": "silver", "art": "keyboard", "group": "战斗", "name": "全栈", "text": "一局带满 6 把武器"},
	{"id": "win_coder", "tier": "gold", "art": "coder", "group": "职业", "name": "程序员敲钟", "text": "用程序员撑过 10 分钟", "job": "coder"},
	{"id": "win_pm", "tier": "gold", "art": "pm", "group": "职业", "name": "产品经理敲钟", "text": "用产品经理撑过 10 分钟", "job": "pm"},
	{"id": "win_designer", "tier": "gold", "art": "designer", "group": "职业", "name": "设计师敲钟", "text": "用设计师撑过 10 分钟", "job": "designer"},
	{"id": "win_ops", "tier": "gold", "art": "ops", "group": "职业", "name": "运维敲钟", "text": "用运维撑过 10 分钟", "job": "ops"},
	{"id": "win_data_scientist", "tier": "gold", "art": "data_scientist", "group": "职业", "name": "数据科学家敲钟", "text": "用数据科学家撑过 10 分钟", "job": "data_scientist"},
	{"id": "stamps_all", "tier": "gold", "art": "golden_gate", "group": "打卡", "name": "湾区通", "text": "硅谷 5 个地标全部打卡", "goal": 5},
	{"id": "ldn_stamps_all", "tier": "gold", "art": "tower_bridge", "group": "打卡", "name": "伦敦通", "text": "伦敦 5 个地标全部打卡", "goal": 5},
	{"id": "sea_stamps_all", "tier": "gold", "art": "pike_place", "group": "打卡", "name": "西雅图通", "text": "西雅图 5 个地标全部打卡", "goal": 5},
	{"id": "sg_stamps_all", "tier": "gold", "art": "mbs", "group": "打卡", "name": "新加坡通", "text": "新加坡 5 个地标全部打卡", "goal": 5},
	{"id": "bj_stamps_all", "tier": "gold", "art": "summer_palace", "group": "打卡", "name": "京城通", "text": "北京 5 个地标全部打卡", "goal": 5},
	{"id": "train_hit", "tier": "bronze", "art": "shuttle", "group": "彩蛋", "name": "赶上了班车", "text": "被园区班车撞飞一次"},
	# 0.3.14 (the user: 成就再多加一些 → 全加，再来一些): 21 more, in the groups they belong to.
	{"id": "all_four_bosses", "tier": "silver", "art": "ach_chest_stack", "group": "战斗", "name": "四连斩", "text": "一局打掉 4 个 boss"},
	{"id": "three_thousand", "tier": "gold", "art": "ach_skull_pile", "group": "战斗", "name": "三千人斩", "text": "一局打死 3000 个怪"},
	{"id": "max_weapon", "tier": "bronze", "art": "ach_wrench_star", "group": "战斗", "name": "技术专家", "text": "一局有一把武器升到满级"},
	{"id": "all_max", "tier": "gold", "art": "monitors", "group": "战斗", "name": "全栈专家", "text": "一局 6 把武器全部满级"},
	{"id": "skill_five", "tier": "silver", "art": "enter_key", "group": "战斗", "name": "技能控", "text": "一局放 5 次技能"},
	{"id": "boss_kills_50", "tier": "silver", "art": "elimination", "group": "战斗", "name": "boss 收割机", "text": "累计打掉 50 个 boss", "goal": 50},
	{"id": "speedrun", "tier": "gold", "art": "ach_stopwatch", "group": "生存", "name": "速通", "text": "普通模式 11:00 内清完场通关"},
	{"id": "no_passives", "tier": "gold", "art": "frugality", "group": "生存", "name": "极简主义", "text": "不拿任何被动撑过 15 分钟"},
	{"id": "rehired", "tier": "bronze", "art": "rehire", "group": "生存", "name": "回来上班", "text": "用一次返聘复活"},
	{"id": "runs_50", "tier": "silver", "art": "day1", "group": "生存", "name": "老员工", "text": "累计打 50 局", "goal": 50},
	{"id": "full_hp_win", "tier": "gold", "art": "tea_time", "group": "生存", "name": "满血十分钟", "text": "撑过 10 分钟时生命是满的"},
	{"id": "parcels_10", "tier": "silver", "art": "parcel", "group": "地图", "name": "拆快递", "text": "累计开 300 个快递", "goal": 300},
	{"id": "rooms_all", "tier": "silver", "art": "meeting_room", "group": "地图", "name": "会议之王", "text": "累计打赢 25 间紧急会议室", "goal": 25},
	{"id": "forms_win", "tier": "gold", "art": "forms", "group": "地图", "name": "卷到底", "text": "签满 3 张加班申请并通关"},
	{"id": "golden_desk", "tier": "bronze", "art": "ach_gold_chair", "group": "地图", "name": "金色工位", "text": "用一次金色工位"},
	{"id": "naps_3", "tier": "silver", "art": "nap", "group": "地图", "name": "午休达人", "text": "累计捡到 100 次午休", "goal": 100},
	{"id": "stamps_run", "tier": "silver", "art": "first_coffee", "group": "打卡", "name": "全勤", "text": "一局把 5 个打卡点都打一遍"},
	{"id": "endless_bosses", "tier": "silver", "art": "investor", "group": "加班", "name": "加班费", "text": "一局打掉 10 个 boss"},
	{"id": "corner", "tier": "bronze", "art": "screensaver", "group": "彩蛋", "name": "撞角了", "text": "屏保撞进屏幕角落一次"},
	{"id": "red_packets_10", "tier": "silver", "art": "red_packet", "group": "彩蛋", "name": "红包雨", "text": "一局捡到 10 个红包"},
	# 0.3.18 (the user: 多一些后期成就 → 全加): the long haul.
	{"id": "kills_100k", "tier": "gold", "art": "ach_skull_crown", "group": "战斗", "name": "十万人斩", "text": "累计打死 100000 个怪", "goal": 100000},
	{"id": "boss_kills_200", "tier": "gold", "art": "ach_crosshair", "group": "战斗", "name": "老板杀手", "text": "累计打掉 200 个 boss", "goal": 200},
	{"id": "bestiary_100", "tier": "gold", "art": "ach_magnifier", "group": "战斗", "name": "图鉴大师", "text": "图鉴里每种怪都打死过 100 只", "goal": 27},
	{"id": "runs_200", "tier": "gold", "art": "ach_cake", "group": "生存", "name": "十年老员工", "text": "累计打 200 局", "goal": 200},
	{"id": "steady_win", "tier": "gold", "art": "ach_shield_heart", "group": "生存", "name": "稳如老狗", "text": "前 15 分钟生命一直在一半以上"},
	{"id": "revives_10", "tier": "silver", "art": "ach_rehire_loop", "group": "生存", "name": "返聘专家", "text": "累计用 10 次返聘", "goal": 10},
	{"id": "salary_100k", "tier": "gold", "art": "ach_coins", "group": "生存", "name": "小富翁", "text": "累计挣 ¥100,000 工资", "goal": 100000},
	{"id": "training_full", "tier": "gold", "art": "dumbbell", "group": "生存", "name": "培训毕业", "text": "培训全部练满"},
	{"id": "top3", "tier": "gold", "art": "ach_podium", "group": "生存", "name": "榜上有名", "text": "进任意一个排行榜的前 3 名"},
	{"id": "job_wins_3", "tier": "gold", "art": "ach_medal", "group": "职业", "name": "职业满贯", "text": "5 个职业各撑过 10 分钟 3 次", "goal": 5},
	{"id": "endless_all_jobs", "tier": "gold", "art": "ach_night_office", "group": "加班", "name": "全员加班", "text": "5 个职业都撑到 20:00", "goal": 5},
	# 无尽模式 (Game.endless, 0.2.0, the user: 加更多的成就; picked 无尽撑到 11 / 12 / 15 分钟).
	# 20 / 30 / 60 minutes from 0.3.0 (the user: 成就改难点了 → 20 30 60; 11 / 12 / 15 until then); the
	# ids keep the old minutes, as some have earned them already.
	{"id": "endless_11", "tier": "bronze", "art": "deadline", "group": "加班", "name": "加班", "text": "撑到 20:00"},
	{"id": "endless_12", "tier": "silver", "art": "night_page", "group": "加班", "name": "通宵", "text": "撑到 30:00"},
	# Platinum in 0.3.0–0.3.17 (the user: 加个撑满 60min 的白金成就), gold from 0.3.18 (the user: 白金改成一个，就是大满贯).
	{"id": "endless_15", "tier": "gold", "art": "icon_infinity", "group": "加班", "name": "996", "text": "撑满 60 分钟"},
]
## 「加班」 was 「无尽」 until 0.3.29 (无尽模式 went into the one mode, its achievements with it).
## 「打卡」 went in 0.4.0 with 打卡 (its achievements are RETIRED).
const GROUPS := ["生存", "战斗", "职业", "地图", "加班", "彩蛋"]
## Achievement tiers (.31, the user's call: like trophies), hardest first, with their colours.
## One platinum: 大满贯 (everything) since 0.3.18 (the user: 白金改成一个，就是大满贯). 财务自由 (all_clear)
## was the only one from .42 (万人斩, 京城通 and 全图鉴 before), and 996 (无尽模式's full hour) a second
## from 0.3.0; both are gold now.
## Each tier paid 工资 for 培训 .96–0.3.38 (¥200 / 400 / 800 / 8,888); nothing since 0.4.0.
const TIERS := {
	"platinum": {"name": "白金", "color": Color("6c8ebf"), "medal": "medal_platinum"},
	"gold": {"name": "黄金", "color": Color("d49a12"), "medal": "medal_gold"},
	"silver": {"name": "白银", "color": Color("8a909c"), "medal": "medal_silver"},
	"bronze": {"name": "青铜", "color": Color("b8733a"), "medal": "medal_bronze"},
}
## The 成就 page says how many players have each (rate()): from the live data (AchievementRates,
## written by tools/achievement_rates.py at each release) once it holds MIN_PLAYERS players; until
## then these estimates, in percent, judged from how hard each is (the user's call: hardcoded is
## fine to start with). Under RARE it reads 稀有.
const MIN_PLAYERS := 30
const RARE := 0.1
const ESTIMATED_RATES := {
	"first_day": 100.0, "probation": 45.0, "ipo": 8.0, "win_london": 6.0, "win_seattle": 5.0, "win_singapore": 4.0, "win_beijing": 3.0, "close_call": 4.0, "untouched": 8.0,
	"thousand": 20.0, "ten_thousand": 2.0, "first_boss": 80.0, "all_bosses": 10.0, "bestiary_all": 1.0,
	"first_evolve": 25.0, "full_kit": 30.0,
	"win_coder": 8.0, "win_pm": 6.0, "win_designer": 5.0, "win_ops": 5.0, "win_data_scientist": 4.0,
	"stamps_all": 25.0, "ldn_stamps_all": 8.0, "sea_stamps_all": 6.0, "sg_stamps_all": 5.0, "bj_stamps_all": 4.0, "train_hit": 40.0,
	"endless_11": 3.0, "endless_12": 1.0, "endless_15": 0.2,
	"all_four_bosses": 12.0, "three_thousand": 3.0, "max_weapon": 40.0, "all_max": 2.0, "skill_five": 10.0,
	"boss_kills_50": 2.0, "speedrun": 4.0, "no_passives": 0.3, "rehired": 15.0, "runs_50": 3.0, "full_hp_win": 2.0,
	"parcels_10": 5.0, "rooms_all": 4.0, "forms_win": 2.0, "golden_desk": 10.0, "naps_3": 5.0, "stamps_run": 10.0,
	"endless_bosses": 1.0, "corner": 30.0, "red_packets_10": 3.0,
	"kills_100k": 0.2, "boss_kills_200": 0.5, "bestiary_100": 0.5, "runs_200": 0.5, "steady_win": 1.5, "revives_10": 1.0,
	"salary_100k": 1.0, "training_full": 1.0, "top3": 2.0, "job_wins_3": 1.0, "endless_all_jobs": 0.3, "everything": 0.05,
}
const SURVIVE_SECONDS := 300.0
const UNTOUCHED_SECONDS := 180.0
const KILLS_IN_A_RUN := 1000
## 敲钟上市, 极简主义 and 稳如老狗 on fifteen minutes (0.4.6, the user: 10 min 这个也去掉吧 → 都推荐来:
## 留 3 个改成 15 分钟); ten until then, judged at 10:00 (Game.reach_ten_minutes), as were the ones
## RETIRED with it. Earned at ten, they stay earned.
const IPO_SECONDS := 900.0
## The 无尽 group's achievements by the second a run must reach: only in 无尽模式 until 0.3.29, in
## every run since (the user: 只留一个模式，无尽模式去掉 — runs go on past 10:00 now).
const ENDLESS_AT := {"endless_11": 1200.0, "endless_12": 1800.0, "endless_15": 3600.0}
## 0.3.14's run goals.
const KILLS_BIG_RUN := 3000
const SKILLS_IN_A_RUN := 5
## 拆快递, 午休达人 and 会议之王 count over all runs since 0.4.7 (the user: 成就不应该几百几千个 → 改成累计的),
## in the saved stats `parcels_opened`, `naps` and `rooms_won` (their goals in ACHIEVEMENTS: about
## 50 runs of five minutes each, as 老员工's). In a run until then: parcels 10 (5 in 0.4.6, when
## they began to come on the clock), naps 3, rooms all of the map's 3 (6 on 全员开会 days; 3 won in
## 0.4.6).
const BOSSES_IN_A_RUN := 4
const ENDLESS_BOSSES := 10
## 0.3.18's: the 无尽 time for 全员加班, the best rank for 榜上有名, the share of health 稳如老狗 never
## goes under (each job's wins for 职业满贯 until 0.4.6, the kills of each kind for 图鉴大师 until 0.4.4).
const ENDLESS_JOB_SECONDS := 1200.0
const TOP_RANK := 3
const STEADY_SHARE := 0.5
## Seconds between the checks tick() makes.
const CHECK_GAP := 0.5

signal unlocked(id: String)

## Earned this run, in order (the result screen and the run's data).
var new_ids := PackedStringArray()

var _game: Game
var _check_left := 0.0
var _hurt := false
## Boss types killed this run, added to the saved set when it ends.
var _bosses := {}
## Bosses killed this run (0.3.14: 四连斩, 加班费, boss 收割机).
var _boss_kills := 0
## Health went under STEADY_SHARE this run (稳如老狗, 0.3.18).
var _below_half := false
var _finished := false
## Past 10:00 (reach_ten_minutes), its totals in.
var _reached_ten := false


func _init(game: Game) -> void:
	_game = game


static func data(id: String) -> Dictionary:
	for entry: Dictionary in LIST:
		if entry["id"] == id:
			return entry
	return {}


## Achievements no run can earn any more, out of the list and the count (one earned stays in the save):
## 速通 with the clear (0.3.29); 0.4.0's with 打卡, 返聘, 工资 and 培训, 红包 and 加班申请.
const RETIRED := [
	"speedrun",
	"stamps_all", "ldn_stamps_all", "sea_stamps_all", "sg_stamps_all", "bj_stamps_all", "stamps_run",
	"rehired", "revives_10", "salary_100k", "training_full", "red_packets_10", "forms_win",
	# The 怪物图鉴's, gone with its page in 0.4.4 (the user: 个人那里优化下，能删就删).
	"bestiary_all", "bestiary_100",
	# Those on lasting ten minutes, 0.4.6 (the user: 10 min 这个也去掉吧 → 都推荐来): each job's 敲钟 and
	# 职业满贯 (全员加班 asks all five jobs already), 满血十分钟 and 极限上市 (the health at 10:00, a
	# moment no longer there) and the other maps' 敲钟 (hidden anyway, Maps.ORDER). 敲钟上市, 极简主义
	# and 稳如老狗 went to fifteen minutes instead (IPO_SECONDS).
	"win_coder", "win_pm", "win_designer", "win_ops", "win_data_scientist", "job_wins_3",
	"full_hp_win", "close_call", "win_london", "win_seattle", "win_singapore", "win_beijing",
]


## The achievements that belong to one map other than 硅谷 (its 敲钟 and 全部打卡), by map id.
const MAP_OF := {
	"win_london": "ldn", "win_seattle": "sea", "win_singapore": "sg", "win_beijing": "bj",
	"ldn_stamps_all": "ldn", "sea_stamps_all": "sea", "sg_stamps_all": "sg", "bj_stamps_all": "bj",
}


## The achievements that need every job (职业满贯, 全员加班): out while any is hidden (Jobs.OPEN).
const ALL_JOBS := ["job_wins_3", "endless_all_jobs"]


## The achievements in play, as the 成就 page lists and counts them: LIST without those for a
## feature that is switched off (技术升级 while Upgrades.EVOLUTION_ON is false), for a map not on
## offer (.99: all but 硅谷's) or for a job not on offer (0.4.1: all but the programmer's, Jobs.OPEN).
## One already earned stays in the save, just out of the list and the count.
static func shown() -> Array:
	return LIST.filter(func(entry: Dictionary) -> bool:
		if entry["id"] == "first_evolve" and not Upgrades.EVOLUTION_ON:
			return false
		if RETIRED.has(entry["id"]):
			return false
		# A hidden job's own 敲钟, and those that need all five (0.4.1, the user: 其他职业先完全隐藏).
		if entry.has("job") and not Jobs.is_open(entry["job"]):
			return false
		if ALL_JOBS.has(entry["id"]) and Jobs.open_jobs().size() < Jobs.ORDER.size():
			return false
		# A hidden map's own (敲钟, 全部打卡) can't be earned while no run is on it (.99).
		return not MAP_OF.has(entry["id"]) or Maps.ORDER.has(MAP_OF[entry["id"]]))


## How many of shown() this device has earned.
static func earned_count() -> int:
	return shown().filter(func(entry: Dictionary) -> bool: return Progress.has_achievement(entry["id"])).size()


## The tier's name and colour for `id`.
static func tier_of(id: String) -> Dictionary:
	return TIERS[data(id)["tier"]]


## Per tier, hardest first: [tier id, earned, shown] (the 成就 page's line at the top).
static func tier_counts() -> Array:
	var counts := []
	for tier: String in TIERS:
		var of_tier := shown().filter(func(entry: Dictionary) -> bool: return entry["tier"] == tier)
		var earned := of_tier.filter(func(entry: Dictionary) -> bool: return Progress.has_achievement(entry["id"])).size()
		counts.append([tier, earned, of_tier.size()])
	return counts


## The share of players who have earned `id`, 0 to 1 (see ESTIMATED_RATES).
static func rate(id: String) -> float:
	if AchievementRates.PLAYERS >= MIN_PLAYERS:
		return float(AchievementRates.UNLOCKS.get(id, 0)) / AchievementRates.PLAYERS
	return ESTIMATED_RATES.get(id, 0.0) / 100.0


## How it reads on the 成就 page: 12% 的玩家达成, 稀有 under RARE.
static func rate_text(id: String) -> String:
	var share := rate(id)
	var line: String = TranslationServer.translate("不到 1% 的玩家达成") if share < 0.01 \
		else TranslationServer.translate("%d%% 的玩家达成") % roundi(share * 100.0)
	return TranslationServer.translate("稀有 · ") + line if share < RARE else line


## How far along a counted achievement is, as [done, goal], from what's saved (a run in progress
## adds its share when it ends). [0, 0] for the others.
static func progress(id: String) -> Array:
	var entry := data(id)
	if not entry.has("goal"):
		return [0, 0]
	var done := 0
	match id:
		"ten_thousand", "kills_100k":
			done = Progress.stat("kills", 0)
		"boss_kills_50", "boss_kills_200":
			done = Progress.stat("boss_kills", 0)
		"runs_50", "runs_200":
			done = Progress.stat("runs", 0)
		"parcels_10":
			done = Progress.stat("parcels_opened", 0)
		"naps_3":
			done = Progress.stat("naps", 0)
		"rooms_all":
			done = Progress.stat("rooms_won", 0)
		"endless_all_jobs":
			done = (Progress.stat("endless_jobs", []) as Array).size()
		"all_bosses":
			done = (Progress.stat("bosses", []) as Array).size()
	return [mini(done, entry["goal"]), entry["goal"]]


func tick(delta: float) -> void:
	_check_left -= delta
	if _check_left > 0.0:
		return
	_check_left = CHECK_GAP
	var player := _game.player
	if _game.elapsed >= SURVIVE_SECONDS:
		_unlock("probation")
	for id: String in ENDLESS_AT:
		if _game.elapsed >= ENDLESS_AT[id]:
			_unlock(id)
	if _game.elapsed >= UNTOUCHED_SECONDS and not _hurt:
		_unlock("untouched")
	if _game.kills >= KILLS_IN_A_RUN:
		_unlock("thousand")
	# 0.3.14's, what a frame of play can tell.
	if _game.kills >= KILLS_BIG_RUN:
		_unlock("three_thousand")
	if Progress.stat("boss_kills", 0) + _boss_kills >= data("boss_kills_50")["goal"]:
		_unlock("boss_kills_50")
	if _boss_kills >= BOSSES_IN_A_RUN:
		_unlock("all_four_bosses")
	if _boss_kills >= ENDLESS_BOSSES:
		_unlock("endless_bosses")
	if _game.ultimates.casts >= SKILLS_IN_A_RUN:
		_unlock("skill_five")
	# Over all runs since 0.4.7, counting this run's share.
	if Progress.stat("parcels_opened", 0) + _game.map_objects.parcels_opened >= data("parcels_10")["goal"]:
		_unlock("parcels_10")
	if Progress.stat("rooms_won", 0) + _game.map_objects.rooms_won >= data("rooms_all")["goal"]:
		_unlock("rooms_all")
	if Progress.stat("naps", 0) + _game.naps >= data("naps_3")["goal"]:
		_unlock("naps_3")
	# 0.3.18's long haul, counting this run's share.
	if Progress.stat("kills", 0) + _game.kills >= data("kills_100k")["goal"]:
		_unlock("kills_100k")
	if Progress.stat("boss_kills", 0) + _boss_kills >= data("boss_kills_200")["goal"]:
		_unlock("boss_kills_200")
	if player.hp < player.max_hp * STEADY_SHARE:
		_below_half = true
	# Fifteen minutes (0.4.6), after the health check just above: 稳如老狗 on all of them.
	if _game.elapsed >= IPO_SECONDS:
		_unlock("ipo")
		if _game.upgrades.passive_levels.is_empty():
			_unlock("no_passives")
		if not _below_half:
			_unlock("steady_win")
	if _game.elapsed >= ENDLESS_JOB_SECONDS:
		var jobs: Array = (Progress.stat("endless_jobs", []) as Array).duplicate()
		if not jobs.has(player.job):
			jobs.append(player.job)
			Progress.set_stat("endless_jobs", jobs)
		if jobs.size() >= Jobs.ORDER.size():
			_unlock("endless_all_jobs")
	var maxed := player.weapons.filter(_maxed)
	if not maxed.is_empty():
		_unlock("max_weapon")
	if maxed.size() >= Jobs.MAX_WEAPONS:
		_unlock("all_max")
	if Progress.stat("kills", 0) + _game.kills >= data("ten_thousand")["goal"]:
		_unlock("ten_thousand")
	if player.weapons.size() >= Jobs.MAX_WEAPONS:
		_unlock("full_kit")
	for weapon in player.weapons:
		if weapon.evolved:
			_unlock("first_evolve")
	_check_everything()


## The player lost health (not just touched while still flashing from the last hit).
func on_hurt() -> void:
	_hurt = true
	# 稳如老狗 (0.3.18): checked at each hit, which a half-second check could miss between.
	if _game.player.hp < _game.player.max_hp * STEADY_SHARE:
		_below_half = true


## Bosses killed this run so far (the result screen's 打掉 boss, 0.4.1).
func boss_kills() -> int:
	return _boss_kills


func on_boss_killed(type_id: String) -> void:
	_bosses[type_id] = true
	_boss_kills += 1
	_unlock("first_boss")
	if _all_bosses().size() >= data("all_bosses")["goal"]:
		_unlock("all_bosses")


func on_train_hit() -> void:
	_unlock("train_hit")


## Where the run just put on its job's board stands there (Hud._send_clear, 0.3.18; the map's board
## counted too until 0.4.0, when only the jobs' were left).
func on_board_rank(rank: int) -> void:
	if rank > 0 and rank <= TOP_RANK:
		_unlock("top3")


## 大满贯 (0.3.18): every other achievement in play (shown()) earned.
func _check_everything() -> void:
	for entry: Dictionary in shown():
		if entry["id"] != "everything" and not Progress.has_achievement(entry["id"]):
			return
	_unlock("everything")


## A golden desk charged (MapObjects, 0.3.14).
func on_golden_desk() -> void:
	_unlock("golden_desk")


## The screensaver's logo hit a corner (BounceWeapon, 0.3.14); not in the 出发 page's demo.
func on_corner() -> void:
	if not _game.previewing:
		_unlock("corner")


## A weapon at its last level: a shared one's MAX_LEVEL, a job's own both directions full.
static func _maxed(weapon: Weapon) -> bool:
	if Upgrades.BRANCHES.has(weapon.id):
		return weapon.branch_a >= Upgrades.BRANCH_MAX and weapon.branch_b >= Upgrades.BRANCH_MAX
	return weapon.level >= Upgrades.MAX_LEVEL


## 10:00 (Game.reach_ten_minutes; 下班, the win, 0.3.29–0.4.0): the ten minutes into the totals, each
## job's `wins` (职业满贯's until 0.4.6) and each map's (which open the next map), saved at once so a
## page closed later keeps them. Its achievements were judged here 0.4.1–0.4.5 (the user's pick then:
## 改成在撑过 10 分钟那一刻判定); since 0.4.6 three are on fifteen minutes (tick) and the rest RETIRED.
## Once a run; finish() does it for a run that never got here (a test's).
func reach_ten_minutes() -> void:
	if _reached_ten:
		return
	_reached_ten = true
	var wins: Dictionary = Progress.stat("wins", {})
	wins[_game.player.job] = wins.get(_game.player.job, 0) + 1
	Progress.set_stat("wins", wins)
	# Per map too (.34): ten minutes there opens the next map on the world map (Maps.unlocked).
	var map_wins: Dictionary = Progress.stat("map_wins", {})
	map_wins[Maps.current_id] = int(map_wins.get(Maps.current_id, 0)) + 1
	Progress.set_stat("map_wins", map_wins)
	Progress.save()


## The run is over (gone down, the full hour or given up): the run's kills, bosses and the rest go
## into the totals. Ten minutes was counted at reach_ten_minutes(). Only once, however it ended.
func finish() -> void:
	if _finished:
		return
	_finished = true
	_unlock("first_day")
	if _game.past_ten:
		reach_ten_minutes()
	Progress.set_stat("runs", Progress.stat("runs", 0) + 1)
	Progress.set_stat("boss_kills", Progress.stat("boss_kills", 0) + _boss_kills)
	if Progress.stat("runs", 0) >= data("runs_50")["goal"]:
		_unlock("runs_50")
	Progress.set_stat("kills", Progress.stat("kills", 0) + _game.kills)
	Progress.set_stat("bosses", Array(_all_bosses()))
	# 0.4.7's counted map achievements (拆快递, 会议之王, 午休达人); counts, so two devices merge to the larger.
	Progress.set_stat("parcels_opened", Progress.stat("parcels_opened", 0) + _game.map_objects.parcels_opened)
	Progress.set_stat("rooms_won", Progress.stat("rooms_won", 0) + _game.map_objects.rooms_won)
	Progress.set_stat("naps", Progress.stat("naps", 0) + _game.naps)
	# The longest run (0.4.4, for 个人's 最长存活 once 战绩 went), whole seconds; a count, so two
	# devices' saves merge to the larger.
	Progress.set_stat("longest", maxi(int(Progress.stat("longest", 0)), floori(_game.elapsed)))
	if Progress.stat("runs", 0) >= data("runs_200")["goal"]:
		_unlock("runs_200")
	_check_everything()
	Progress.save()


## The longest run in seconds, for 个人's 最长存活 (0.4.4): the saved `longest`, or the longest of the
## 战绩 a save from before it still holds (Progress.runs), whichever is longer, 0 before any.
static func longest_seconds() -> int:
	var longest := int(Progress.stat("longest", 0))
	for summary: Dictionary in Progress.runs().values():
		longest = maxi(longest, int(summary.get("seconds", 0)))
	return longest


## Boss types killed in any run so far, this one included.
func _all_bosses() -> PackedStringArray:
	var all := PackedStringArray(Progress.stat("bosses", []))
	for type_id: String in _bosses:
		if not all.has(type_id):
			all.append(type_id)
	return all


func _unlock(id: String) -> void:
	if Progress.has_achievement(id) or data(id).is_empty():
		return
	Progress.add_achievement(id)
	new_ids.append(id)
	unlocked.emit(id)


