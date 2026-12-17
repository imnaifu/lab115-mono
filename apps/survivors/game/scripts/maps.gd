class_name Maps
extends RefCounted
## The map a run is played on: 硅谷 (BayArea), the only one since 0.8.4. `current` is the one this
## run is on, and City, Traffic and the rest ask it rather than a map by name. (Calling through a
## script held in a variable costs no more than calling it by name.)
##
## There were four more: 北京 (.20), 西雅图 (.34), 伦敦 (.37) and 新加坡 (.38), opened one by one
## from a map picker (ui/map_list.gd; before it a world map, ui/world_map.gd). .99 hid them (the
## user: 先把其他地图都藏起来，只用硅谷一张地图; 地图不用选择) and 0.8.4 deleted them with the picker,
## their landmarks and street art (the user: 首次加载处理下，其他地图去掉: about 2.4 MB of the web
## download). Their weathers stayed: since .99 硅谷 draws the run's weather from all five maps'
## (weathers). So did their bosses until 0.8.9 drew every boss from two kinds instead (BossKits
## SINGLES and DOUBLES: the four line-ups of four, 硅谷's BOSSES and OLD_MAP_BOSSES, went with it).
const ORDER := ["sv"]
## Every map built: the same one.
const ALL := ["sv"]
## The deleted maps' weathers (their MAP_EVENT), in the order the maps were listed in (伦敦, 西雅图,
## 新加坡, 北京): Spawner draws from weathers() with the day's seed, so the order is kept and a day
## draws the weather it did before the maps went.
# 突发事件 since 0.8.17 (the user: 天气 改成突发事件，大裁员是一个): the same four underneath with
# office names (大雾, 下雨, 热浪, 狂风 until then); ids, play and pictures unchanged.
const OLD_MAP_WEATHERS := [
	{"id": "fog", "at": 300.0, "seconds": 20.0, "text": "全楼停电！看不远，怪也走得慢",
		"name": "全楼停电", "hint": "只看得清身边，怪也走得慢"},
	{"id": "rain", "at": 300.0, "seconds": 20.0, "text": "茶水间漏水了！水坑里走不快",
		"name": "茶水间漏水", "hint": "水坑里走不快，把怪引进去"},
	{"id": "heat", "at": 300.0, "seconds": 20.0, "text": "空调坏了！地面烫脚，别踩红色的地方",
		"name": "空调坏了", "hint": "红色的地面烫人也烫怪，别踩，把怪引上去"},
	{"id": "sandstorm", "at": 300.0, "seconds": 20.0, "text": "下班高峰！人流往东挤，站稳了",
		"name": "下班高峰", "hint": "人流往东挤，逆着走慢"},
]
static var current: GDScript = BayArea
static var current_id := "sv"
## The current map's REPEAT_COLUMNS, read once per map (_repeat_columns).
static var _repeat_of: GDScript = null
static var _repeat := 0
## The balance bot's extra multipliers on top of the map's DIFFICULTY (tests/balance_bot.gd: e.g.
## {"hp": 1.4} to measure what 40% more enemy health does); empty in the game.
static var test_scale := {}


## The map's DIFFICULTY multiplier `key` (hp, damage, spawn), with the balance bot's test_scale.
static func difficulty(key: String) -> float:
	return float(current.DIFFICULTY[key]) * float(test_scale.get(key, 1.0))


## The map script for `id`: 硅谷's, whatever the id (an old save or board may still name a deleted
## map).
static func script_of(_id: String) -> GDScript:
	return BayArea


## The weathers a run draws from: 硅谷's, then the deleted maps' (OLD_MAP_WEATHERS).
static func weathers() -> Array:
	return [BayArea.MAP_EVENT] + OLD_MAP_WEATHERS


## Makes `id` the map the world is built from (before City is).
static func use(id: String) -> void:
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


## The map picked last on this device, if it is still there; else 硅谷 (a deleted map picked
## before .99 comes back as 硅谷).
static func saved() -> String:
	var id: String = Settings.get_value("map", "sv")
	return id if ORDER.has(id) else "sv"


## The job grade a run's level reads as on the current map: L1, L2… on 硅谷, P1, P2… on 北京. Since
## .33 every level-up is a promotion and the grade is all the game shows (the user dropped the
## separate level; before, a grade covered 10 levels and read "L4 · 12").
static func rank_of(level: int) -> String:
	return "%s%d" % [current.RANK_PREFIX, level]


## The title a level's grade carries (0.5.11, the user: 职级带头衔), the same ladder on every map and
## for every job: [lowest level, title], highest first. The steps follow the XP curve (DESIGN.md
## 2.4: about level 11 at 3:00, 20 at 5:00, 40 at 10:00), so a usual run climbs most of the ladder
## and only a strong one reaches the top (45 since 0.11.0, 50 until then: the best runs near 10:00 had
## reached 46 and 47).
const TITLES := [[45, "财务自由"], [40, "董事会"], [35, "CXO"], [30, "VP"], [25, "总监"], [20, "首席"],
	[15, "专家"], [10, "资深"], [6, "骨干"], [3, "校招"], [1, "实习生"]]


static func title_of(level: int) -> String:
	for step: Array in TITLES:
		if level >= step[0]:
			return step[1]
	return TITLES[-1][1]


## The grade with its title, translated: L12 · 资深 (the level-up heading).
static func rank_with_title(level: int) -> String:
	return "%s · %s" % [rank_of(level), TranslationServer.translate(title_of(level))]
