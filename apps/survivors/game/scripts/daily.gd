class_name Daily
extends RefCounted
## 今日局 (0.4.3, the user: 每天去取个随机种子，然后去随机一些东西; 每局都是今日局; 可以保留职业，每天固定
## 职业; 初始武器也用随机种子控制): every run of a day is that day's. The day is the UTC one (the user
## picked UTC 0 点), counted as days since 1970-01-01.
##
## The day's seed is the date alone (the user: 直接用 utc 时间戳可以吗，不用服务), on this device's clock:
## nothing to fetch or wait for, the same offline. Anyone can work out a day's run ahead by moving
## their clock on, which the boards don't take (the server keeps a run to its day or the one before).
## A run's randomness comes from it (Game._seed_streams), one stream per system (stream()), so one
## system drawing more (a longer rain) doesn't shift another's draws (the cards of the 5th level-up).
##
## The day's job (job_for) comes from the date too. Each job gets one day in every round of
## Jobs.ORDER's size, in an order drawn for those days, never two days running. Its own weapon is
## the run's first, as always, so the job settles the starting weapon too (the user: 是的).

const DAY_SECONDS := 86400

## Today on this device's clock (UTC); a test's --day=N (Settings.overrides) instead.
static func today() -> int:
	if Settings.overrides.has("day"):
		return int(Settings.overrides["day"])
	return floori(Time.get_unix_time_from_system() / DAY_SECONDS)


## The text the day's randomness grows from: today's number. A test's --seed=TEXT (Settings.overrides)
## instead.
static func seed_text() -> String:
	if Settings.overrides.has("seed"):
		return str(Settings.overrides["seed"])
	return str(today())


## A random number generator for one system's draws (`purpose`: "cards", "spawns" …), seeded from the
## day's seed and the purpose, so each system draws the same on a day whatever the others draw.
## --seed=random (the balance bot's default) gives every run its own.
static func stream(purpose: String) -> RandomNumberGenerator:
	var generator := RandomNumberGenerator.new()
	if seed_text() == "random":
		generator.randomize()
		return generator
	generator.seed = _number_of("%s|%s" % [seed_text(), purpose])
	return generator


## The job a day is played as. The days go in rounds of one each (Jobs.ORDER), in an order drawn
## from the round's number; when a round would start with the job that ended the one before, its
## first two swap, so no job comes two days running (rotation).
static func job_for(day_number: int) -> String:
	return rotation(Jobs.ORDER, "jobs", day_number)


## The day's 今日武器 (0.13.0, in place of the 今日规则, which changed what a day's run could score; the
## user: 去掉影响的规则 → 给我个新的每天变化的方案): every run of the day starts with it at level 1 next to the job's own
## (Game._give_starting_weapons). One of the shared weapons (Upgrades.shared_weapons), each once in
## every round of their number, never two days running (rotation). The weapons weren't evened out for
## it (the user: 直接上，不用改), so some days start stronger than others.
static func weapon_for(day_number: int) -> String:
	return rotation(Upgrades.shared_weapons(), "weapons", day_number)


## Today's (weapon_for); a test's --day-weapon=ID (Settings.overrides) instead, --day-weapon=none for
## none at all (the job's weapon alone).
static func weapon() -> String:
	var forced: String = Settings.overrides.get("day_weapon", "")
	if forced == "none":
		return ""
	if Upgrades.shared_weapons().has(forced):
		return forced
	return weapon_for(today())


## One of `items` for a day, each once in every round of items.size() days, in an order drawn from
## the round's number and `tag`; when a round would start with what ended the one before, its first
## two swap, so nothing comes two days running. The day's job (job_for) and, since 0.13.0, the day's
## weapon (weapon_for); 0.4.5–0.12.1 the day's 今日规则.
static func rotation(items: Array, tag: String, day_number: int) -> Variant:
	var round_size := items.size()
	var round_index := floori(day_number / float(round_size))
	var order := _round_order(items, tag, round_index)
	if order[0] == _round_order(items, tag, round_index - 1)[-1]:
		var first: Variant = order[0]
		order[0] = order[1]
		order[1] = first
	return order[posmod(day_number, round_size)]


## The day's job (job_for today's).
static func job() -> String:
	return job_for(today())


## A day as the screens say it, today's when none is given: 12 月 3 日 (in English 12/3).
static func date_text(day_number: int = -1) -> String:
	if day_number < 0:
		day_number = today()
	var date := Time.get_datetime_dict_from_unix_time(day_number * DAY_SECONDS)
	return TranslationServer.translate("%d 月 %d 日") % [date["month"], date["day"]]


## A line for the day under the home page's 今日局 (0.5.11, the user: 游戏能多一些梗): a date's own
## when it has one (month * 100 + day), otherwise the weekday's. Words only: nothing in the run
## changes. It goes by the same day as date_text, so 周五 never sits under Saturday's date.
const DATE_TAGLINES := {
	101: "新年第一天，先定个 OKR",
	214: "情人节，和 Deadline 约会",
	401: "今天的需求都是真的",
	501: "劳动节，劳动光荣",
	1024: "1024，程序员节快乐",
	1111: "双 11，服务器先倒",
	1224: "平安夜，on-call 的是你",
	1225: "圣诞节，on-call 的是你",
	1231: "年终述职季",
}
## Sunday first, as Time's weekday counts.
const WEEKDAY_TAGLINES := ["周日，明天又是周一", "周一，先开个周会", "周二，需求又改了", "周三，离周末还有两天",
	"周四，周报该写了", "周五下午不上线", "周六还在搬砖？"]


static func tagline(day_number: int = -1) -> String:
	if day_number < 0:
		day_number = today()
	var date := Time.get_datetime_dict_from_unix_time(day_number * DAY_SECONDS)
	return DATE_TAGLINES.get(date["month"] * 100 + date["day"], WEEKDAY_TAGLINES[date["weekday"]])


## `items` in a round's order (rotation), before the swap that keeps one from two days running.
## The jobs' seeds are "jobs|<round>", as they were before rotation took over from job_for.
static func _round_order(items: Array, tag: String, round_index: int) -> Array:
	var order: Array = items.duplicate()
	var generator := RandomNumberGenerator.new()
	generator.seed = _number_of("%s|%d" % [tag, round_index])
	# Fisher-Yates, by hand: Array.shuffle draws from the global generator, not this one.
	for i in range(order.size() - 1, 0, -1):
		var other := generator.randi_range(0, i)
		var kept: Variant = order[i]
		order[i] = order[other]
		order[other] = kept
	return order


## A seed out of a text: the first 15 hex digits of its SHA-256, 60 bits, so always a positive int.
static func _number_of(text: String) -> int:
	return text.sha256_text().substr(0, 15).hex_to_int()
