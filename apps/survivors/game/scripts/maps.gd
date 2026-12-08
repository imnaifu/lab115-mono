class_name Maps
extends RefCounted
## The maps a run can be played on: 硅谷 (BayArea), from .20 北京 (Beijing), from .34 西雅图
## (Seattle), from .37 伦敦 (London), from .38 新加坡 (Singapore). Each is a script of constants and static functions under the same names; `current`
## is the one this run is on, and City, Traffic and the rest ask it rather than a map
## by name. (Calling through a script held in a variable costs no more than calling it by name.)
##
## Maps get harder down ORDER (each map's DIFFICULTY, shown as STARS from .60; until then by
## working week, 965 to 996, at the user's call): 硅谷 and 伦敦 one star, 西雅图 and 新加坡 two,
## 北京 three; the one to come (班加罗尔) goes in before 北京. (深圳 was planned too; the user took
## it off the route in .45.) 伦敦 is second and as hard as 硅谷, so 硅谷 stays the first map new
## players see.
## The title screen's map picker (ui/map_list.gd; .38–.59 an airport departures board, .34–.37 a
## world map like Kingdom Rush's campaign) lists them in that order and opens them one by one: a
## map opens once the one before it has been won.

## Since .99 only 硅谷 is on offer (the user: 先把其他地图都藏起来，只用硅谷一张地图; 地图不用选择):
## the other four are built and kept (ALL) but no run starts on them, and the title screen has no
## map button. To bring one back, put it back here, in ORDER's place by difficulty
## (.34–.98: ["sv", "ldn", "sea", "sg", "bj"]).
const ORDER := ["sv"]
## Every map built, on offer or not: for looking things up that outlive a map being hidden (a
## landmark's bonus checked in at on 北京 still counts, an old run on it still reads P12) and for
## the smoke test, which still plays them all (--map=).
const ALL := ["sv", "ldn", "sea", "sg", "bj"]
## Open from the first run, whatever unlocked() says: all of them for now (.34), at the user's call
## (the one-by-one rule is in, but every map stays open while they are being tested). 北京 has
## been open from the start since .25.
const OPEN_FROM_START := ["sv", "ldn", "sea", "sg", "bj"]
## Cities still to come, listed in the map picker as 敬请期待 (WorldMap.CITIES has their names).
## Empty while only 硅谷 is on offer (.99; was ["blr"]), so neither the picker nor the site
## promises another city.
const COMING_SOON := []
## The whole route, easiest first (.38, for the map picker, MapList): the playable maps (ORDER)
## with the cities still to come in their places. Just 硅谷 from .99 (was sv, ldn, sea, sg, blr, bj).
const ROUTE := ["sv"]

static var current: GDScript = BayArea
static var current_id := "sv"
## The current map's REPEAT_COLUMNS, read once per map (_repeat_columns).
static var _repeat_of: GDScript = null
static var _repeat := 0
## The smoke test plays any map without earning it first.
static var unlock_all := false
## The balance bot's extra multipliers on top of the map's DIFFICULTY (tests/balance_bot.gd: e.g.
## {"hp": 1.4} to measure what 40% more enemy health does); empty in the game.
static var test_scale := {}


## The map's DIFFICULTY multiplier `key` (hp, damage, spawn), with the balance bot's test_scale.
static func difficulty(key: String) -> float:
	return float(current.DIFFICULTY[key]) * float(test_scale.get(key, 1.0))


static func script_of(id: String) -> GDScript:
	match id:
		"bj":
			return Beijing
		"sea":
			return Seattle
		"ldn":
			return London
		"sg":
			return Singapore
	return BayArea


## Makes `id` the map the world is built from (before City is).
static func use(id: String) -> void:
	# ALL, not ORDER: saved() has already kept players to the maps on offer, and the smoke test
	# plays a hidden one on purpose.
	current_id = id if ALL.has(id) else "sv"
	current = script_of(current_id)


## Every this many block columns the current map's freeways and railway come round again: 硅谷's
## REPEAT_COLUMNS since 0.5.4 (the user: 地图改成无限的吧), so there's traffic however far one walks;
## 0 for a map whose roads are only where its FREEWAYS and RAILWAY_COLUMN say.
static func _repeat_columns() -> int:
	if _repeat_of != current:
		_repeat_of = current
		_repeat = int(current.get_script_constant_map().get("REPEAT_COLUMNS", 0))
	return _repeat


## The block column whose freeway and railway `column` has: itself, or on a map whose roads come
## round again, the one near the start it repeats (硅谷: -2 / -1 / 2 again at 6 / 7 / 10, -10 / -9 /
## -6, …).
static func road_column(column: int) -> int:
	var period := _repeat_columns()
	if period <= 0:
		return column
	var half := int(period / 2.0)
	return posmod(column + half, period) - half


## The freeway at a block's west edge ({} for none): the map's freeway_at, repeated.
static func freeway_at(column: int, row: int) -> Dictionary:
	return current.freeway_at(road_column(column), row)


## The freeway down a block column whatever the row, with its from_row ({} for none).
static func freeway_column(column: int) -> Dictionary:
	return current.FREEWAYS.get(road_column(column), {})


## Whether the railway runs down block column `column` in row `row`.
static func railway_at(column: int, row: int) -> bool:
	return road_column(column) == current.RAILWAY_COLUMN and current.has_railway(row)


## The railway's block column nearest world x: the map's one, or the nearest of its repeats.
static func railway_column_near(x: float) -> int:
	var column: int = current.RAILWAY_COLUMN
	var period := _repeat_columns()
	if period <= 0:
		return column
	return column + period * roundi((x / current.BLOCK_SIZE.x - column) / period)


## The map picked last on this device, if it is still open to it; else 硅谷.
static func saved() -> String:
	var id: String = Settings.get_value("map", "sv")
	# A hidden map (one picked before .99) falls back to 硅谷; the smoke test's --map= may pick any.
	if unlock_all and ALL.has(id):
		return id
	return id if ORDER.has(id) and unlocked(id) else "sv"


## Open: listed in OPEN_FROM_START, or the map before it in ORDER has been won (the first map is
## always open).
static func unlocked(id: String) -> bool:
	var index := ORDER.find(id)
	if index < 0:
		return false
	if index == 0 or OPEN_FROM_START.has(id) or unlock_all:
		return true
	return cleared(ORDER[index - 1])


## Won at least once on the map `id`. Wins are counted per map from .34 (`map_wins`, merged per
## map with the cloud save); before that only "any win" (the ipo achievement, so 硅谷, the only map
## then open to everyone) and 北京's own win achievement were kept, so those count too.
static func cleared(id: String) -> bool:
	if int((Progress.stat("map_wins", {}) as Dictionary).get(id, 0)) > 0:
		return true
	match id:
		"sv":
			return Progress.has_achievement("ipo")
		"bj":
			return Progress.has_achievement("win_beijing")
	return false


## What opens a locked map, for the world map.
static func unlock_hint(id: String) -> String:
	var index := ORDER.find(id)
	if index <= 0:
		return ""
	return TranslationServer.translate("在%s通关一次解锁") % TranslationServer.translate(script_of(ORDER[index - 1]).NAME)


## The job grade a run's level reads as on the current map: L1, L2… on 硅谷, P1, P2… on 北京. Since
## .33 every level-up is a promotion and the grade is all the game shows (the user dropped the
## separate level; before, a grade covered 10 levels and read "L4 · 12").
static func rank_of(level: int) -> String:
	return "%s%d" % [current.RANK_PREFIX, level]


## The title a level's grade carries (0.5.11, the user: 职级带头衔), the same ladder on every map and
## for every job: [lowest level, title], highest first. The steps follow the XP curve (DESIGN.md
## 2.4: about level 11 at 3:00, 20 at 5:00, 40 at 10:00), so a usual run climbs most of the ladder
## and only a long one reaches the top.
const TITLES := [[50, "财务自由"], [40, "董事会"], [35, "CXO"], [30, "VP"], [25, "总监"], [20, "首席"],
	[15, "专家"], [10, "资深"], [6, "骨干"], [3, "校招"], [1, "实习生"]]


static func title_of(level: int) -> String:
	for step: Array in TITLES:
		if level >= step[0]:
			return step[1]
	return TITLES[-1][1]


## The grade with its title, translated: L12 · 资深 (the level-up heading).
static func rank_with_title(level: int) -> String:
	return "%s · %s" % [rank_of(level), TranslationServer.translate(title_of(level))]


## The map's name with its stars, for the title screen's map button: 北京 ★★★ (.60; until then its
## working week, 北京 · 996).
static func label_of(id: String) -> String:
	var map := script_of(id)
	return "%s %s" % [TranslationServer.translate(map.NAME), "★".repeat(map.STARS)]
