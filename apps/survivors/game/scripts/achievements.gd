class_name Achievements
extends RefCounted
## 成就: goals across runs, kept for good (Progress). Badges with a banner when earned, nothing
## more: since 0.4.0 none pays anything (the user: 成就保留，不给任何东西只是成就; 工资 by tier .96–0.3.38).
##
## One of these follows a run: tick() checks what can be seen any time (minutes survived,
## kills, weapons carried, the score), the on_* calls what happens at a moment, and finish() adds the
## run to the running totals.

## Shown in this order on the 成就 page, grouped, each with its picture and its tier (TIERS, set
## by hand from how hard it is, not from the live rates, so a tier doesn't shift as they come in).
## `goal` marks the ones counted up across runs (progress() says how far along).
## 0.3.18 took out 财务自由 (all_clear: every job's win, every landmark, the whole 图鉴; 大满贯 holds it
## now), 网红打卡 (stamps_5: 5 landmarks, which with 硅谷 alone came with 湾区通) and 打工人 (kills_50k,
## between 万人斩 and 十万人斩); the user: 有些重复的删掉. Ones already earned stay in the save, out of
## the list and the count.
const LIST := [
	# 0.8.0 (the user: 成就整理下，多搞一些): eight groups, each from 青铜 up to 黄金, 大满贯 first; 37 more,
	# some easy ones among them (few were); a few re-tiered to sit with the rest of their group.
	# The one platinum since 0.3.18 (the user: 白金改成一个，就是大满贯), first on the page as 财务自由 was.
	# Earlier rounds, before 0.8.0 moved them into its groups: 0.3.14 (the user: 成就再多加一些 → 全加，
	# 再来一些): 21 more, in the groups they belong to. 0.3.18 (the user: 多一些后期成就 → 全加): the long
	# haul. 无尽模式 (Game.endless, 0.2.0, the user: 加更多的成就; picked 无尽撑到 11 / 12 / 15 分钟).
	# Platinum in 0.3.0–0.3.17 (the user: 加个撑满 60min 的白金成就), gold from 0.3.18 (the user: 白金改成一个，就是大满贯).
	{"id": "everything", "tier": "platinum", "art": "ach_grand_trophy", "group": "上班", "name": "大满贯", "text": "拿到其他所有成就"},
	{"id": "first_day", "tier": "bronze", "art": "coffee", "group": "上班", "name": "第一天上班", "text": "打完第一局"},
	{"id": "runs_10", "tier": "bronze", "art": "daily_report", "group": "上班", "name": "试用期满", "text": "累计打 10 局", "goal": 10},
	{"id": "on_board", "tier": "bronze", "art": "thumbs_up_sign", "group": "上班", "name": "上榜了", "text": "上一次今日榜"},
	{"id": "days_7", "tier": "silver", "art": "standup", "group": "上班", "name": "一周打卡", "text": "7 个不同的日子都上过班", "goal": 7},
	{"id": "streak_5", "tier": "silver", "art": "first_coffee", "group": "上班", "name": "连续出勤", "text": "连续 5 天每天都打过一局", "goal": 5},
	{"id": "runs_50", "tier": "silver", "art": "day1", "group": "上班", "name": "老员工", "text": "累计打 50 局", "goal": 50},
	{"id": "top3", "tier": "silver", "art": "ach_podium", "group": "上班", "name": "榜上有名", "text": "进任意一个排行榜的前 3 名"},
	{"id": "days_30", "tier": "gold", "art": "ach_medal", "group": "上班", "name": "全勤奖", "text": "30 个不同的日子都上过班", "goal": 30},
	{"id": "runs_200", "tier": "gold", "art": "ach_cake", "group": "上班", "name": "十年老员工", "text": "累计打 200 局", "goal": 200},
	{"id": "top1", "tier": "gold", "art": "icon_trophy", "group": "上班", "name": "今日第一", "text": "拿到今日榜第 1 名"},
	{"id": "two_minutes", "tier": "bronze", "art": "align_call", "group": "生存", "name": "熬过晨会", "text": "一局撑过 2 分钟"},
	{"id": "probation", "tier": "bronze", "art": "stock_options", "group": "生存", "name": "转正", "text": "一局撑过 5 分钟"},
	{"id": "title_senior", "tier": "bronze", "art": "kpi", "group": "生存", "name": "升资深", "text": "一局升到 10 级「资深」"},
	{"id": "ipo", "tier": "silver", "art": "bell", "group": "生存", "name": "敲钟上市", "text": "打满 10 分钟"},
	{"id": "untouched", "tier": "silver", "art": "firewall", "group": "生存", "name": "毫发无损", "text": "开局 3 分钟一滴血没掉"},
	{"id": "title_director", "tier": "silver", "art": "one_on_one", "group": "生存", "name": "升总监", "text": "一局升到 25 级「总监」"},
	{"id": "steady_win", "tier": "gold", "art": "ach_shield_heart", "group": "生存", "name": "稳如老狗", "text": "打满 10 分钟，生命一直在一半以上"},
	{"id": "no_passives", "tier": "gold", "art": "frugality", "group": "生存", "name": "极简主义", "text": "不拿任何被动打满 10 分钟"},
	{"id": "title_free", "tier": "gold", "art": "moneybag", "group": "生存", "name": "财务自由", "text": "一局升到 45 级「财务自由」"},
	# How long 加班 lasts (0.12.0, the user picked 加班 achievements as a goal there besides the score),
	# gold both: past the one run in ten that makes the ten minutes, every enemy is twice as tough
	# and more so every 30 seconds (Spawner.overtime_times). In the art of 0.3.29's 加班 and 通宵 (20:00
	# and 30:00, RETIRED), the long runs before them.
	{"id": "overtime_1", "tier": "gold", "art": "deadline", "group": "生存", "name": "自愿加班", "text": "加班撑过 1 分钟"},
	{"id": "overtime_3", "tier": "gold", "art": "night_page", "group": "生存", "name": "最后一个走", "text": "加班撑过 3 分钟"},
	# What the boards rank by (0.11.0), about 4, 6½ and 9 minutes of killing everything that comes; named
	# after the grades of a performance review.
	{"id": "score_10k", "tier": "bronze", "art": "thumbs_up_sign", "group": "战斗", "name": "符合预期", "text": "一局拿到 10000 分"},
	{"id": "score_30k", "tier": "silver", "art": "ach_medal", "group": "战斗", "name": "超出预期", "text": "一局拿到 30000 分"},
	{"id": "score_60k", "tier": "gold", "art": "icon_trophy", "group": "战斗", "name": "远超预期", "text": "一局拿到 60000 分"},
	{"id": "hundred", "tier": "bronze", "art": "bug", "group": "战斗", "name": "开张", "text": "一局打死 100 个怪"},
	{"id": "kills_1k", "tier": "bronze", "art": "techdebt", "group": "战斗", "name": "小试牛刀", "text": "累计打死 1000 个怪", "goal": 1000},
	{"id": "first_boss", "tier": "bronze", "art": "chest", "group": "战斗", "name": "初战告捷", "text": "打掉第一个 boss"},
	{"id": "thousand", "tier": "silver", "art": "skull", "group": "战斗", "name": "千人斩", "text": "一局打死 1000 个怪"},
	{"id": "all_four_bosses", "tier": "silver", "art": "ach_chest_stack", "group": "战斗", "name": "四连斩", "text": "一局打掉 4 个 boss"},
	{"id": "all_bosses", "tier": "silver", "art": "ai_boss", "group": "战斗", "name": "boss 克星", "text": "打掉过 10 种 boss", "goal": 10},
	{"id": "ten_thousand", "tier": "silver", "art": "skull", "group": "战斗", "name": "万人斩", "text": "累计打死 10000 个怪", "goal": 10000},
	{"id": "boss_kills_50", "tier": "silver", "art": "elimination", "group": "战斗", "name": "boss 收割机", "text": "累计打掉 50 个 boss", "goal": 50},
	{"id": "three_thousand", "tier": "gold", "art": "ach_skull_pile", "group": "战斗", "name": "两千人斩", "text": "一局打死 2000 个怪"},
	# 16 since 0.8.9 (20 before; four bosses that only repeated another's attacks went, BossKits).
	{"id": "bosses_every", "tier": "gold", "art": "ach_magnifier", "group": "战斗", "name": "老板全见过", "text": "16 种 boss 每种都打掉过", "goal": 16},
	{"id": "kills_100k", "tier": "gold", "art": "ach_skull_crown", "group": "战斗", "name": "十万人斩", "text": "累计打死 100000 个怪", "goal": 100000},
	{"id": "boss_kills_200", "tier": "gold", "art": "ach_crosshair", "group": "战斗", "name": "老板杀手", "text": "累计打掉 200 个 boss", "goal": 200},
	{"id": "max_weapon", "tier": "bronze", "art": "ach_wrench_star", "group": "武器和技能", "name": "技术专家", "text": "一局有一把武器升到满级"},
	{"id": "full_kit", "tier": "bronze", "art": "keyboard", "group": "武器和技能", "name": "全栈", "text": "一局带满 6 把武器"},
	{"id": "first_skill", "tier": "bronze", "art": "laser_pointer", "group": "武器和技能", "name": "大招初体验", "text": "第一次放技能"},
	{"id": "legend_card", "tier": "bronze", "art": "jewel", "group": "武器和技能", "name": "出金了", "text": "抽到一张传说卡"},
	{"id": "first_evolve", "tier": "bronze", "art": "star_gold", "group": "武器和技能", "name": "技术升级", "text": "第一次进化武器"},
	{"id": "skill_five", "tier": "silver", "art": "enter_key", "group": "武器和技能", "name": "技能控", "text": "一局放 5 次技能"},
	{"id": "full_passives", "tier": "silver", "art": "icon_bag", "group": "武器和技能", "name": "装备齐全", "text": "一局拿满 6 种被动"},
	{"id": "legend_3", "tier": "silver", "art": "star_gold", "group": "武器和技能", "name": "天选打工人", "text": "一局抽到 3 张传说卡"},
	{"id": "skills_100", "tier": "silver", "art": "ui_bulb", "group": "武器和技能", "name": "技能大师", "text": "累计放 100 次技能", "goal": 100},
	{"id": "all_max", "tier": "gold", "art": "monitors", "group": "武器和技能", "name": "全栈专家", "text": "一局 6 把武器全部满级"},
	{"id": "weapons_all_max", "tier": "gold", "art": "gear", "group": "武器和技能", "name": "十八般武艺", "text": "15 把武器每把都升满过", "goal": 15},
	# One a job, for the day it comes round (0.8.0; each job's 敲钟 at ten minutes went in 0.4.6).
	{"id": "ipo_coder", "tier": "silver", "art": "coder", "group": "职业", "name": "资深程序员", "text": "用程序员打满 10 分钟", "job": "coder"},
	{"id": "ipo_pm", "tier": "silver", "art": "pm", "group": "职业", "name": "资深产品经理", "text": "用产品经理打满 10 分钟", "job": "pm"},
	{"id": "ipo_designer", "tier": "silver", "art": "designer", "group": "职业", "name": "资深设计师", "text": "用设计师打满 10 分钟", "job": "designer"},
	{"id": "ipo_ops", "tier": "silver", "art": "ops", "group": "职业", "name": "资深运维", "text": "用运维打满 10 分钟", "job": "ops"},
	{"id": "ipo_data_scientist", "tier": "silver", "art": "data_scientist", "group": "职业", "name": "资深数据科学家", "text": "用数据科学家打满 10 分钟", "job": "data_scientist"},
	{"id": "endless_all_jobs", "tier": "gold", "art": "ach_night_office", "group": "职业", "name": "全员加班", "text": "5 个职业都打满 10 分钟", "goal": 5},
	{"id": "first_parcel", "tier": "bronze", "art": "parcel_locker", "group": "地图", "name": "第一个快递", "text": "开第一个快递"},
	{"id": "first_room", "tier": "bronze", "art": "meeting", "group": "地图", "name": "第一次开会", "text": "打赢第一间紧急会议室"},
	{"id": "first_nap", "tier": "bronze", "art": "nap_pod", "group": "地图", "name": "第一次午休", "text": "捡到一次午休"},
	{"id": "golden_desk", "tier": "bronze", "art": "ach_gold_chair", "group": "地图", "name": "金色工位", "text": "用一次金色工位"},
	{"id": "parcels_10", "tier": "silver", "art": "parcel", "group": "地图", "name": "拆快递", "text": "累计开 300 个快递", "goal": 300},
	{"id": "rooms_all", "tier": "silver", "art": "meeting_room", "group": "地图", "name": "会议之王", "text": "累计打赢 25 间紧急会议室", "goal": 25},
	{"id": "naps_3", "tier": "silver", "art": "nap", "group": "地图", "name": "午休达人", "text": "累计捡到 100 次午休", "goal": 100},
	{"id": "weathers_all", "tier": "silver", "art": "thunderstorm", "group": "地图", "name": "风雨无阻", "text": "5 种突发事件都撑过去", "goal": 5},
	{"id": "layoff_dodge", "tier": "silver", "art": "layoff_box", "group": "地图", "name": "躲过裁员", "text": "大裁员时一个纸箱都没砸中你"},
	{"id": "cards_all", "tier": "silver", "art": "card", "group": "规则", "name": "规则卡全收集", "text": "11 张规则卡每张都用过", "goal": 11},
	{"id": "cards_ipo", "tier": "gold", "art": "reroll", "group": "规则", "name": "什么规则都行", "text": "11 张规则卡每张都打满 10 分钟", "goal": 11},
	{"id": "train_hit", "tier": "bronze", "art": "shuttle", "group": "彩蛋", "name": "赶上了班车", "text": "被园区班车撞飞一次"},
	{"id": "ebike_hit", "tier": "bronze", "art": "delivery_ebike", "group": "彩蛋", "name": "外卖先走", "text": "被外卖电动车撞飞一次"},
	{"id": "corner", "tier": "bronze", "art": "screensaver", "group": "彩蛋", "name": "撞角了", "text": "屏保撞进屏幕角落一次"},
	{"id": "shuttle_10", "tier": "silver", "art": "shuttle_stop", "group": "彩蛋", "name": "班车常客", "text": "累计被班车撞飞 10 次", "goal": 10},
	{"id": "corner_5", "tier": "silver", "art": "icon_window", "group": "彩蛋", "name": "屏保大师", "text": "屏保累计撞角 5 次", "goal": 5},
	{"id": "nap_boss", "tier": "silver", "art": "tea_time", "group": "彩蛋", "name": "趁老板午睡", "text": "午休定住全场时打掉一个 boss"},
	# No longer earned (RETIRED, shown() leaves them out); kept for data() and the saves that have them.
	# 20 / 30 / 60 minutes and ten bosses in a run, past what one can last since 0.11.0.
	{"id": "endless_11", "tier": "silver", "art": "deadline", "group": "生存", "name": "加班", "text": "撑到 20:00"},
	{"id": "endless_12", "tier": "gold", "art": "night_page", "group": "生存", "name": "通宵", "text": "撑到 30:00"},
	{"id": "endless_15", "tier": "gold", "art": "icon_infinity", "group": "生存", "name": "死亡行军", "text": "撑满 60 分钟"},
	{"id": "endless_bosses", "tier": "gold", "art": "investor", "group": "战斗", "name": "加班费", "text": "一局打掉 10 个 boss"},
	{"id": "win_london", "tier": "gold", "art": "", "group": "生存", "name": "大本钟敲钟", "text": "在伦敦地图撑过 10 分钟"},
	{"id": "win_seattle", "tier": "gold", "art": "", "group": "生存", "name": "太空针敲钟", "text": "在西雅图地图撑过 10 分钟"},
	{"id": "win_singapore", "tier": "gold", "art": "", "group": "生存", "name": "鱼尾狮敲钟", "text": "在新加坡地图撑过 10 分钟"},
	{"id": "win_beijing", "tier": "gold", "art": "", "group": "生存", "name": "后厂村敲钟", "text": "在北京地图撑过 10 分钟"},
	{"id": "close_call", "tier": "gold", "art": "", "group": "生存", "name": "极限上市", "text": "撑过 10 分钟时剩不到 10 点血"},
	{"id": "bestiary_all", "tier": "gold", "art": "bug", "group": "战斗", "name": "全图鉴", "text": "图鉴里的怪全都遇到过", "goal": 27},
	{"id": "win_coder", "tier": "gold", "art": "coder", "group": "职业", "name": "程序员敲钟", "text": "用程序员撑过 10 分钟", "job": "coder"},
	{"id": "win_pm", "tier": "gold", "art": "pm", "group": "职业", "name": "产品经理敲钟", "text": "用产品经理撑过 10 分钟", "job": "pm"},
	{"id": "win_designer", "tier": "gold", "art": "designer", "group": "职业", "name": "设计师敲钟", "text": "用设计师撑过 10 分钟", "job": "designer"},
	{"id": "win_ops", "tier": "gold", "art": "ops", "group": "职业", "name": "运维敲钟", "text": "用运维撑过 10 分钟", "job": "ops"},
	{"id": "win_data_scientist", "tier": "gold", "art": "data_scientist", "group": "职业", "name": "数据科学家敲钟", "text": "用数据科学家撑过 10 分钟", "job": "data_scientist"},
	{"id": "stamps_all", "tier": "gold", "art": "", "group": "打卡", "name": "湾区通", "text": "硅谷 5 个地标全部打卡", "goal": 5},
	{"id": "ldn_stamps_all", "tier": "gold", "art": "", "group": "打卡", "name": "伦敦通", "text": "伦敦 5 个地标全部打卡", "goal": 5},
	{"id": "sea_stamps_all", "tier": "gold", "art": "", "group": "打卡", "name": "西雅图通", "text": "西雅图 5 个地标全部打卡", "goal": 5},
	{"id": "sg_stamps_all", "tier": "gold", "art": "", "group": "打卡", "name": "新加坡通", "text": "新加坡 5 个地标全部打卡", "goal": 5},
	{"id": "bj_stamps_all", "tier": "gold", "art": "", "group": "打卡", "name": "京城通", "text": "北京 5 个地标全部打卡", "goal": 5},
	{"id": "speedrun", "tier": "gold", "art": "", "group": "生存", "name": "速通", "text": "普通模式 11:00 内清完场通关"},
	{"id": "rehired", "tier": "bronze", "art": "", "group": "生存", "name": "回来上班", "text": "用一次返聘复活"},
	{"id": "full_hp_win", "tier": "gold", "art": "tea_time", "group": "生存", "name": "满血十分钟", "text": "撑过 10 分钟时生命是满的"},
	{"id": "forms_win", "tier": "gold", "art": "forms", "group": "地图", "name": "卷到底", "text": "签满 3 张加班申请并通关"},
	{"id": "stamps_run", "tier": "silver", "art": "first_coffee", "group": "打卡", "name": "全勤", "text": "一局把 5 个打卡点都打一遍"},
	{"id": "red_packets_10", "tier": "silver", "art": "", "group": "彩蛋", "name": "红包雨", "text": "一局捡到 10 个红包"},
	{"id": "bestiary_100", "tier": "gold", "art": "ach_magnifier", "group": "战斗", "name": "图鉴大师", "text": "图鉴里每种怪都打死过 100 只", "goal": 27},
	{"id": "revives_10", "tier": "silver", "art": "", "group": "生存", "name": "返聘专家", "text": "累计用 10 次返聘", "goal": 10},
	{"id": "salary_100k", "tier": "gold", "art": "", "group": "生存", "name": "小富翁", "text": "累计挣 ¥100,000 工资", "goal": 100000},
	{"id": "training_full", "tier": "gold", "art": "dumbbell", "group": "生存", "name": "培训毕业", "text": "培训全部练满"},
	{"id": "job_wins_3", "tier": "gold", "art": "ach_medal", "group": "职业", "name": "职业满贯", "text": "5 个职业各撑过 10 分钟 3 次", "goal": 5},
]
## 「加班」 was 「无尽」 until 0.3.29 (无尽模式 went into the one mode, its achievements with it), and
## went into 生存 in 0.8.0. 「打卡」 went in 0.4.0 with 打卡 (its achievements are RETIRED).
const GROUPS := ["上班", "生存", "战斗", "武器和技能", "职业", "地图", "规则", "彩蛋"]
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
	# 0.8.0's.
	"runs_10": 25.0, "on_board": 30.0, "days_7": 8.0, "streak_5": 5.0, "days_30": 1.0, "top1": 0.5,
	"two_minutes": 80.0, "title_senior": 70.0, "title_director": 25.0, "title_free": 5.0,
	"hundred": 85.0, "kills_1k": 50.0, "bosses_every": 0.5,
	"first_skill": 60.0, "legend_card": 40.0, "full_passives": 20.0, "legend_3": 5.0, "skills_100": 3.0, "weapons_all_max": 0.3,
	"ipo_coder": 3.0, "ipo_pm": 3.0, "ipo_designer": 3.0, "ipo_ops": 3.0, "ipo_data_scientist": 3.0,
	"score_10k": 50.0, "score_30k": 15.0, "score_60k": 3.0,
	# 0.12.0's.
	"overtime_1": 1.0, "overtime_3": 0.1,
	"first_parcel": 70.0, "first_room": 50.0, "first_nap": 60.0, "weathers_all": 2.0, "layoff_dodge": 10.0,
	"cards_all": 3.0, "cards_ipo": 0.3, "ebike_hit": 35.0, "shuttle_10": 5.0, "corner_5": 8.0, "nap_boss": 10.0,
}
const SURVIVE_SECONDS := 300.0
const UNTOUCHED_SECONDS := 180.0
const KILLS_IN_A_RUN := 1000
## The score achievements by the points they take (0.11.0).
const SCORE_AT := {"score_10k": 10000, "score_30k": 30000, "score_60k": 60000}
## The 加班 achievements by the seconds past the ten minutes they take (0.12.0).
const OVERTIME_AT := {"overtime_1": 60.0, "overtime_3": 180.0}
## 0.3.14's run goals. 两千人斩 since 0.11.0 (3000 until then, its id): about 2,350 enemies come in ten
## minutes, and the live runs near 10:00 had 1,550-2,630.
const KILLS_BIG_RUN := 2000
const SKILLS_IN_A_RUN := 5
## 拆快递, 午休达人 and 会议之王 count over all runs since 0.4.7 (the user: 成就不应该几百几千个 → 改成累计的),
## in the saved stats `parcels_opened`, `naps` and `rooms_won` (their goals in ACHIEVEMENTS: about
## 50 runs of five minutes each, as 老员工's). In a run until then: parcels 10 (5 in 0.4.6, when
## they began to come on the clock), naps 3, rooms all of the map's 3 (6 on 全员开会 days; 3 won in
## 0.4.6).
const BOSSES_IN_A_RUN := 4
## 0.3.18's: the best rank for 榜上有名, the share of health 稳如老狗 never
## goes under (each job's wins for 职业满贯 until 0.4.6, the kills of each kind for 图鉴大师 until 0.4.4).
const TOP_RANK := 3
const STEADY_SHARE := 0.5
## 0.8.0's: 熬过晨会's minutes, 开张's kills, the levels of 升资深, 升总监 and 财务自由 (Maps.TITLES), and
## 天选打工人's legendary cards.
const EARLY_SECONDS := 120.0
const KILLS_FIRST_RUN := 100
const TITLE_LEVELS := {"title_senior": 10, "title_director": 25, "title_free": 45}
const LEGENDS_IN_A_RUN := 3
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
## Bosses killed this run (0.3.14: 四连斩, boss 收割机).
var _boss_kills := 0
## Health went under STEADY_SHARE this run (稳如老狗, 0.3.18).
var _below_half := false
var _finished := false
## The ten minutes' totals are in (_count_shift, 0.12.0): at 10:00, or at finish() for a run that
## somehow skipped it.
var _shift_counted := false
## 0.8.0's, this run's share of what's counted across runs (added in at finish()): the weapons taken
## all the way (十八般武艺), the weathers lived through (风雨无阻), the 规则卡 used and lasted the ten
## minutes with (规则), legendary cards taken, times hit by a shuttle and screensaver corners.
var _maxed_ids := {}
var _weathers := {}
var _legends := 0
var _shuttle_hits := 0
var _corners := 0


func _init(game: Game) -> void:
	_game = game


static func data(id: String) -> Dictionary:
	for entry: Dictionary in LIST:
		if entry["id"] == id:
			return entry
	return {}


## Achievements no run can earn any more, out of the list and the count (one earned stays in the save):
## 速通 with the clear (0.3.29); 0.4.0's with 打卡, 返聘, 工资 and 培训, 红包 and 加班申请.
## Those whose picture nothing else used have none since 0.8.5 ("art": ""), the drawing deleted to
## shrink the first load (the user: 首次加载, 清掉用不到的图): no run can earn them to show it.
const RETIRED := [
	"speedrun",
	"stamps_all", "ldn_stamps_all", "sea_stamps_all", "sg_stamps_all", "bj_stamps_all", "stamps_run",
	"rehired", "revives_10", "salary_100k", "training_full", "red_packets_10", "forms_win",
	# The 怪物图鉴's, gone with its page in 0.4.4 (the user: 个人那里优化下，能删就删).
	"bestiary_all", "bestiary_100",
	# Those on lasting ten minutes, 0.4.6 (the user: 10 min 这个也去掉吧 → 都推荐来): each job's 敲钟 and
	# 职业满贯 (全员加班 asks all five jobs already), 满血十分钟 and 极限上市 (the health at 10:00, a
	# moment no longer there) and the other maps' 敲钟 (hidden anyway, Maps.ORDER). 敲钟上市, 极简主义
	# and 稳如老狗 went to fifteen minutes instead, and back to ten with the run's end in 0.11.0.
	"win_coder", "win_pm", "win_designer", "win_ops", "win_data_scientist", "job_wins_3",
	"full_hp_win", "close_call", "win_london", "win_seattle", "win_singapore", "win_beijing",
	# Past what a ten-minute run can reach (0.11.0): 加班, 通宵, 死亡行军 and 加班费.
	"endless_11", "endless_12", "endless_15", "endless_bosses",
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
		"all_bosses", "bosses_every":
			done = _still_about(PackedStringArray(Progress.stat("bosses", []))).size()
		"runs_10":
			done = Progress.stat("runs", 0)
		"days_7", "days_30":
			done = days_worked().size()
		"streak_5":
			done = longest_streak(days_worked())
		"kills_1k":
			done = Progress.stat("kills", 0)
		"skills_100":
			done = Progress.stat("skill_casts", 0)
		"weapons_all_max":
			done = (Progress.stat("maxed_weapons", []) as Array).size()
		"weathers_all":
			done = (Progress.stat("weathers", []) as Array).size()
		"cards_all":
			done = (Progress.stat("cards_used", []) as Array).size()
		"cards_ipo":
			done = (Progress.stat("cards_ipo", []) as Array).size()
		"shuttle_10":
			done = Progress.stat("shuttle_hits", 0)
		"corner_5":
			done = Progress.stat("corners", 0)
	return [mini(done, entry["goal"]), entry["goal"]]


func tick(delta: float) -> void:
	_check_left -= delta
	if _check_left > 0.0:
		return
	_check_left = CHECK_GAP
	var player := _game.player
	if _game.elapsed >= SURVIVE_SECONDS:
		_unlock("probation")
	for id: String in SCORE_AT:
		if _game.score >= SCORE_AT[id]:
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
	# The run's ten minutes over (0.11.0; fifteen 0.4.6–0.10.11, and twenty for 全员加班), after the
	# health check just above: 稳如老狗 on all of them. The tick Game gives as they end, before 加班's
	# first hit (0.12.0, Game._start_overtime), judges them; later ones find them unlocked already.
	if _game.lasted_shift():
		_unlock("ipo")
		if _game.upgrades.passive_levels.is_empty():
			_unlock("no_passives")
		if not _below_half:
			_unlock("steady_win")
		var jobs: Array = (Progress.stat("endless_jobs", []) as Array).duplicate()
		if not jobs.has(player.job):
			jobs.append(player.job)
			Progress.set_stat("endless_jobs", jobs)
		if jobs.size() >= Jobs.ORDER.size():
			_unlock("endless_all_jobs")
	for id: String in OVERTIME_AT:
		if _game.elapsed - Game.SHIFT_SECONDS >= OVERTIME_AT[id]:
			_unlock(id)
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
	_tick_more(player)
	_check_everything()


## 0.8.0's, what a frame of play can tell (the user: 成就整理下，多搞一些).
func _tick_more(player: Player) -> void:
	if _game.elapsed >= EARLY_SECONDS:
		_unlock("two_minutes")
	if _game.kills >= KILLS_FIRST_RUN:
		_unlock("hundred")
	if Progress.stat("kills", 0) + _game.kills >= data("kills_1k")["goal"]:
		_unlock("kills_1k")
	for id: String in TITLE_LEVELS:
		if _game.level >= TITLE_LEVELS[id]:
			_unlock(id)
	var casts: int = _game.ultimates.casts
	if casts >= 1:
		_unlock("first_skill")
	if Progress.stat("skill_casts", 0) + casts >= data("skills_100")["goal"]:
		_unlock("skills_100")
	if _game.upgrades.passive_levels.size() >= Upgrades.MAX_PASSIVES:
		_unlock("full_passives")
	for weapon in player.weapons:
		if Upgrades.weapon_maxed(weapon):
			_maxed_ids[weapon.id] = true
	if _union("maxed_weapons", _maxed_ids).size() >= data("weapons_all_max")["goal"]:
		_unlock("weapons_all_max")
	# The firsts of the map's things, counting earlier runs' (a player from before has them already).
	if Progress.stat("parcels_opened", 0) + _game.map_objects.parcels_opened >= 1:
		_unlock("first_parcel")
	if Progress.stat("rooms_won", 0) + _game.map_objects.rooms_won >= 1:
		_unlock("first_room")
	if Progress.stat("naps", 0) + _game.naps >= 1:
		_unlock("first_nap")
	# The run's weather lived through: over, the player still up (5:20 or so).
	var events := _game.map_events
	if events.weather_over():
		_weathers[events.weather_id()] = true
		if events.weather_id() == "quake" and not events.player_hit:
			_unlock("layoff_dodge")
	if _union("weathers", _weathers).size() >= data("weathers_all")["goal"]:
		_unlock("weathers_all")
	# The 规则卡 taken (at the start), and the ten minutes lasted with it.
	var card := _game.rules.card
	if card != "":
		if _union("cards_used", {card: true}).size() >= data("cards_all")["goal"]:
			_unlock("cards_all")
		if _game.lasted_shift() and _union("cards_ipo", {card: true}).size() >= data("cards_ipo")["goal"]:
			_unlock("cards_ipo")
	# Each job's ten minutes, on the days it comes round.
	if _game.lasted_shift():
		_unlock("ipo_" + player.job)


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
	if _still_about(_all_bosses()).size() >= data("all_bosses")["goal"]:
		_unlock("all_bosses")
	if _still_about(_all_bosses()).size() >= data("bosses_every")["goal"]:
		_unlock("bosses_every")
	# 趁老板午睡 (0.8.0): down while a 午休 holds everyone still.
	if _game.nap_left > 0.0:
		_unlock("nap_boss")


func on_train_hit() -> void:
	_unlock("train_hit")
	_shuttle_hits += 1
	if Progress.stat("shuttle_hits", 0) + _shuttle_hits >= data("shuttle_10")["goal"]:
		_unlock("shuttle_10")


## A vehicle knocked the player aside (Traffic): a delivery e-bike is 外卖先走 (0.8.0).
func on_vehicle_hit(vehicle: String) -> void:
	if vehicle.begins_with("ebike"):
		_unlock("ebike_hit")


## A card taken on a level-up (Game.choose_upgrade): legendary ones count (0.8.0).
func on_card_picked(choice: Dictionary) -> void:
	if Upgrades.RARITIES[choice.get("rarity", 0)]["id"] != "legendary":
		return
	_legends += 1
	_unlock("legend_card")
	if _legends >= LEGENDS_IN_A_RUN:
		_unlock("legend_3")


## Where the run just put on its job's board stands there (Hud._send_clear, 0.3.18; the map's board
## counted too until 0.4.0, when only the jobs' were left).
func on_board_rank(rank: int) -> void:
	if rank > 0:
		_unlock("on_board")
	if rank > 0 and rank <= TOP_RANK:
		_unlock("top3")
	if rank == 1:
		_unlock("top1")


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
		_corners += 1
		if Progress.stat("corners", 0) + _corners >= data("corner_5")["goal"]:
			_unlock("corner_5")


## A weapon at its last level: a shared one's MAX_LEVEL, a job's own both directions full.
static func _maxed(weapon: Weapon) -> bool:
	if Upgrades.BRANCHES.has(weapon.id):
		return weapon.branch_a >= Upgrades.BRANCH_MAX and weapon.branch_b >= Upgrades.BRANCH_MAX
	return weapon.level >= Upgrades.MAX_LEVEL


## The ten minutes are over and 加班 starts (Game._start_overtime, 0.12.0): their totals go in and are
## saved at once (as the achievements just unlocked for them were), so a page closed in 加班, which
## never reaches finish(), keeps them.
func reach_shift() -> void:
	_count_shift()
	Progress.save()


## A run that lasted its ten minutes into the totals, once (reach_shift, or finish() for one that
## got past without it): each job's `wins` (职业满贯's until 0.4.6) and each map's, which open the
## next map, and the 规则卡 lasted them with.
func _count_shift() -> void:
	if _shift_counted:
		return
	_shift_counted = true
	if _game.rules.card != "":
		Progress.set_stat("cards_ipo", _union("cards_ipo", {_game.rules.card: true}))
	var wins: Dictionary = Progress.stat("wins", {})
	wins[_game.player.job] = wins.get(_game.player.job, 0) + 1
	Progress.set_stat("wins", wins)
	# Per map too (.34): ten minutes there opens the next map on the world map (Maps.unlocked).
	var map_wins: Dictionary = Progress.stat("map_wins", {})
	map_wins[Maps.current_id] = int(map_wins.get(Maps.current_id, 0)) + 1
	Progress.set_stat("map_wins", map_wins)


## The run is over (gone down, in 加班 or before, MAX_SECONDS up or given up): the run's kills, bosses
## and the rest go into the totals. Only once, however it ended.
func finish() -> void:
	if _finished:
		return
	_finished = true
	_unlock("first_day")
	if _game.lasted_shift():
		_count_shift()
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
	# 0.8.10's, for 个人's 总上班时长 and 单局最多击杀 (worked_seconds, most_kills): the time worked,
	# whole seconds, and the most kills in a run; counts, so two devices' saves merge to the larger.
	Progress.set_stat("worked", int(Progress.stat("worked", 0)) + floori(_game.elapsed))
	Progress.set_stat("most_kills", maxi(int(Progress.stat("most_kills", 0)), _game.kills))
	# 0.11.0's, for 个人's 最高分 (best_score); a count, so two devices' saves merge to the larger.
	Progress.set_stat("best_score", maxi(int(Progress.stat("best_score", 0)), _game.score))
	# 0.9.1's, for 个人's 最高职级 (top_level): the highest level reached in a run; a count, so two
	# devices' saves merge to the larger.
	Progress.set_stat("top_level", maxi(int(Progress.stat("top_level", 0)), _game.level))
	if Progress.stat("runs", 0) >= data("runs_200")["goal"]:
		_unlock("runs_200")
	if Progress.stat("runs", 0) >= data("runs_10")["goal"]:
		_unlock("runs_10")
	# 0.8.0's totals: the days played (UTC, as the 今日局's), skills, the sets, the times hit and corners.
	# With the 战绩's days from before 0.4.4 (days_worked, 0.8.10), so 上班天数 and these agree.
	var days := days_worked()
	if not days.has(Daily.today()):
		days.append(Daily.today())
	Progress.set_stat("days", days)
	if days.size() >= data("days_7")["goal"]:
		_unlock("days_7")
	if days.size() >= data("days_30")["goal"]:
		_unlock("days_30")
	if longest_streak(days) >= data("streak_5")["goal"]:
		_unlock("streak_5")
	Progress.set_stat("skill_casts", Progress.stat("skill_casts", 0) + _game.ultimates.casts)
	Progress.set_stat("maxed_weapons", _union("maxed_weapons", _maxed_ids))
	Progress.set_stat("weathers", _union("weathers", _weathers))
	if _game.rules.card != "":
		Progress.set_stat("cards_used", _union("cards_used", {_game.rules.card: true}))
	Progress.set_stat("shuttle_hits", Progress.stat("shuttle_hits", 0) + _shuttle_hits)
	Progress.set_stat("corners", Progress.stat("corners", 0) + _corners)
	_check_everything()
	Progress.save()


## The longest run in seconds, for 个人's 最长存活 (0.4.4): the saved `longest`, or the longest of the
## 战绩 a save from before it still holds (Progress.runs), whichever is longer, 0 before any.
static func longest_seconds() -> int:
	var longest := int(Progress.stat("longest", 0))
	for summary: Dictionary in Progress.runs().values():
		longest = maxi(longest, int(summary.get("seconds", 0)))
	return longest


## The days worked (个人's 上班天数, 0.8.10), UTC as Daily.today(): the ones saved since 0.8.0
## (`days`) and those of the 战绩 a save from before 0.4.4 still keeps (Progress.runs, `at`). The
## days between (0.4.4–0.7.x) were never kept.
static func days_worked() -> Array:
	var days: Array = (Progress.stat("days", []) as Array).duplicate()
	for summary: Dictionary in Progress.runs().values():
		var at := int(summary.get("at", 0))
		var day := floori(at / float(Daily.DAY_SECONDS))
		if at > 0 and not days.has(day):
			days.append(day)
	return days


## The time worked over all runs, whole seconds (个人's 总上班时长, 0.8.10): counted since 0.8.10
## (`worked`) plus the 战绩 a save from before 0.4.4 keeps; the runs in between were never kept.
static func worked_seconds() -> int:
	var total := int(Progress.stat("worked", 0))
	for summary: Dictionary in Progress.runs().values():
		total += int(summary.get("seconds", 0))
	return total


## The most kills in one run (个人's 单局最多击杀, 0.8.10): kept since 0.8.10 (`most_kills`), and
## the 战绩 a save from before 0.4.4 keeps.
static func most_kills() -> int:
	var most := int(Progress.stat("most_kills", 0))
	for summary: Dictionary in Progress.runs().values():
		most = maxi(most, int(summary.get("kills", 0)))
	return most


## The most points in one run (个人's 最高分), 0 for a save with none played since 0.11.0.
static func best_score() -> int:
	return int(Progress.stat("best_score", 0))


## The highest level reached in one run (个人's 最高职级, 0.9.1): kept since 0.9.1 (`top_level`),
## and the highest among the runs the save keeps (历史战绩, 0.8.17 on, and the 战绩 from before
## 0.4.4). A player's earlier best run may be none of those, so this can read low for them.
static func top_level() -> int:
	var top := int(Progress.stat("top_level", 0))
	for summary: Dictionary in Progress.runs().values():
		top = maxi(top, int(summary.get("level", 0)))
	return top


## A saved set (`key`, an array) with this run's members (`more`'s keys) added, as an array.
static func _union(key: String, more: Dictionary) -> Array:
	var all: Array = (Progress.stat(key, []) as Array).duplicate()
	for item: Variant in more:
		if not all.has(item):
			all.append(item)
	return all


## The most days in a row among `days` (day numbers, in any order): 连续出勤.
static func longest_streak(days: Array) -> int:
	var sorted := days.duplicate()
	sorted.sort()
	var best := 0
	var run := 0
	var last := -2
	for day: Variant in sorted:
		run = run + 1 if int(day) == last + 1 else (run if int(day) == last else 1)
		last = int(day)
		best = maxi(best, run)
	return best


## Boss types killed in any run so far, this one included. Only the bosses there still are count
## towards 「boss 克星」 and 「老板全见过」 (_still_about), the four that went in 0.8.9 no longer.
func _all_bosses() -> PackedStringArray:
	var all := PackedStringArray(Progress.stat("bosses", []))
	for type_id: String in _bosses:
		if not all.has(type_id):
			all.append(type_id)
	return all


## The bosses among `ids` that a run can still meet (BossKits.SINGLES and DOUBLES).
static func _still_about(ids: PackedStringArray) -> PackedStringArray:
	var kept := PackedStringArray()
	for type_id: String in ids:
		if BossKits.SINGLES.has(type_id) or BossKits.DOUBLES.has(type_id):
			kept.append(type_id)
	return kept


func _unlock(id: String) -> void:
	if Progress.has_achievement(id) or data(id).is_empty():
		return
	Progress.add_achievement(id)
	new_ids.append(id)
	unlocked.emit(id)


