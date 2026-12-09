class_name BayArea
extends RefCounted
## The Silicon Valley stage as data: which district each city block belongs to, what stands
## there, the landmarks, the street names and the parody company signs. City reads it and
## draws; nothing here draws.
##
## Open ground since .52 (the user: 地图整体改空旷一点，只有打卡点的建筑；不要海，玩家哪里都能走，除非
## 到地图边界): a square of land round the start (BOUNDS) with no sea, where the only buildings are
## the five check-in landmarks (OPEN_GROUND), one just south of the start and one near each of
## the map's corners (.68, the user: 打卡点改成中间一个，靠近四个角个一个; .52–.67 they stood evenly
## on a ring round the start), the middle one big tech's headquarters and the corners the city's
## landmarks since .77, and a tree here and there. The other four maps are built the same way
## since .77. The districts still run the way the real peninsula does: San Francisco to the north, San Jose to the south, the hills on the west
## edge; US-101 and I-280 run north-south, Caltrain beside Alma St. (Until .51 it was the
## peninsula itself, built up street after street, with the Golden Gate's water to the north, the
## Pacific to the west and the Bay to the east.)
##
## One of the maps (Maps); Beijing has the same names, so whatever reads Maps.current works on
## either.

const NAME := "硅谷"
## How hard the map is, as the map picker shows it (MapList): one to three stars, by DIFFICULTY
## (.60, the user: 每个地图给个难度星星，硅谷一颗星; until then each map's working week, 965 here).
## DIFFICULTY says how much: enemy health, contact and move damage, and the spawn rate, as
## multiples. 硅谷 is the baseline.
const STARS := 1
## Enemy health ×1.25 since .99 (the user: 怪的强度也加一下，平衡一下; picked 小怪和 boss 一起加):
## to offset what the parcels, meeting rooms and desks (MapObjects) give, about +1.0 logit in a
## usual run by DESIGN.md 2.8's formula, against 4.3 × ln 1.25 = 0.96. 1.0 until then.
## ×1.375 since 0.6.1 (the user: 整局都简单，不只今天 → picked 怪生命 ×1.1 of four by the formula):
## another 4.3 × ln 1.1 = 0.41 logit off lasting ten minutes, the crowd at 8:00 as tough as at 9:12.
const DIFFICULTY := {"hp": 1.375, "damage": 1.0, "spawn": 1.0}
## The job grades the run's level reads as (Maps.rank_of): Google-style here, L1, L2…
const RANK_PREFIX := "L"
## Its four bosses, at 2:00, 4:00, 6:00 and 8:00 (.45, BossKits): Deadline（近战）、主库宕机（定点）、AI 大模型（远程）、老板画饼（定点 + 远程）.
const BOSSES := ["deadline", "server_elite", "ai", "pie_boss"]
## Regular enemies swapped for the map's own (Game.spawn_enemy, .36); 硅谷 keeps the originals.
const MOB_SWAPS := {}
const RING_SWAPS := {}
## The map's weather (MapEvents): 湾区地震 (debris crashing down). Every map's starts at 5:00 (.60, the
## user: 地图事件都放在 5:00; until then 4:30–5:00, each map a little apart).
## `name` and `hint` stay on screen while it lasts (.34, the user's ask: say what the weather is).
const MAP_EVENT := {"id": "quake", "at": 300.0, "seconds": 20.0, "text": "湾区地震！小心头顶掉下来的碎块",
	"name": "湾区地震", "hint": "躲开地上的红圈"}
## The district whose office blocks line a company campus wherever it stands (City._place_row).
const CAMPUS_DISTRICT := "peninsula"
## No edge since 0.5.4 (the user: 地图改成无限的吧): the town goes on every way for ever (City
## streams its blocks round the player), nothing counts as water, and the freeways and the railway
## come round again every REPEAT_COLUMNS block columns. .52–0.5.3 it was a square 1800 out every
## way from the start (BOUNDS, Rect2(-1520, -1620, 3600, 3600); 2300 until .86, the user: 地图改小
## 一点), fenced, outside it counting as water; the other maps keep theirs. Game puts the player at
## City.BLOCK × (0.5, 0.45) = (280, 180).
## Only the check-in landmarks stand (no rows of buildings), and trees don't block (City, .52).
const OPEN_GROUND := true
## The part of the world the 官网's map drawing shows (tools/dump_compendium.gd): the old square,
## the HQ in the middle and the four corner landmarks (the minimap showed it until .44).
const OVERVIEW := Rect2(-1520.0, -1620.0, 3600.0, 3600.0)
## The freeways' and the railway's columns (FREEWAYS, RAILWAY_COLUMN: -2, -1 and 2) come round again
## every this many block columns (Maps.road_column, 0.5.4): 280 / Caltrain / 101 at 6 / 7 / 10 too,
## at -10 / -9 / -6, and so on, so the cars and the trains (赶上了 Caltrain) are there however far
## east or west one walks. North of their first rows (San Francisco) there are none, as before.
const REPEAT_COLUMNS := 8

## Block rows at or above / below these are San Francisco / San Jose; columns at or before
## HILLS_COLUMN are the hills, the map's west edge. (560 x 400 below is City.BLOCK, spelled out to
## keep the two classes' constants acyclic.) .52 moved San Francisco's edge a row north and the
## hills' a column west, so the 胡佛塔 stands on the peninsula.
const SF_ROW := -3
const SJ_ROW := 2
const HILLS_COLUMN := -3
const BLOCK_SIZE := Vector2(560.0, 400.0)
## The freeways and the railway, by block column, and the first row they run from; `north` /
## `south` are where the green signs point.
const FREEWAYS := {2: {"number": "101", "shield": "shield_us", "from_row": -1, "north": "San Francisco", "south": "San Jose"},
	-2: {"number": "280", "shield": "shield_interstate", "from_row": -1, "north": "San Francisco", "south": "San Jose"}}
const RAILWAY_COLUMN := -1
const RAILWAY_FROM_ROW := -4
## The railway runs on south for ever (Singapore's ends on Sentosa).
const RAILWAY_TO_ROW := 1000
## Salt ponds lined the Bay shore from this row south until .52; with no Bay there are none
## (east_shore_column), but City still reads the row.
const SALT_POND_FROM_ROW := -1
## Blocks given over to an airport runway: SFO's until .52, none on open ground.
const RUNWAYS: Array[Vector2i] = []
## What drives the freeways and the railway (Traffic, .37): robotaxis and Caltrain.
const VEHICLES := ["car_top"]
const TRAIN := "train_top"

## Per district: the `name` the HUD shows; ground colour; `structures` to line the streets with ("soco:<file>" for a
## soco-st building, "art:<svg>" for one of ours); the gap between them (at least 36, so the
## biggest boss, 32 across, still squeezes through a row instead of walking round it); which parody
## `brands` get rooftop signs and how often; the street `tree`; sidewalk `props`; how many
## bushes and trees dot the lawn; how often a block is a park; and the flat `decor`.
## Since .52 (OPEN_GROUND) only `ground`, `tree`, `bushes`, `lawn_trees` and `decor` show: there
## are no rows of buildings (the campus district's `structures` still make Goggle's), and each
## block gets at most one tree and one bush, a tree here and there as the user asked (零星).
const DISTRICTS := {
	"peninsula": {
		"name": "硅谷", "icon": "pear_park",
		"ground": Color("dcefc6"),
		"structures": ["soco:office", "soco:midrise_bands", "soco:midrise_grid", "soco:commercial",
			"soco:small_1", "soco:small_2", "soco:small_3", "soco:small_4", "soco:office_block"],
		"gap": [36.0, 70.0], "brands": ["pear", "goggle", "beta", "envy", "linkedout", "nutflix"],
		"brand_chance": 0.85, "tree": "palm", "props": ["bike", "bike_campus", "scooter", "cone"],
		"bushes": [0, 1], "lawn_trees": [0, 1], "park_chance": 0.2,
		"decor": [["flower", 11.0], ["poppy", 11.0], ["tuft", 12.0], ["tuft", 12.0]],
	},
	"sf": {
		"name": "旧金山", "icon": "cable_car",
		"ground": Color("e3e8da"),
		"structures": ["art:victorian_blue", "art:victorian_pink", "art:victorian_yellow",
			"art:victorian_mint", "art:victorian_blue", "art:victorian_pink", "soco:midrise_grid", "soco:small_3"],
		"gap": [36.0, 48.0], "brands": [], "brand_chance": 0.0, "tree": "",
		"props": ["robotaxi", "cable_car", "robotaxi"],
		"bushes": [0, 1], "lawn_trees": [0, 1], "park_chance": 0.15,
		"decor": [["tuft", 12.0], ["flower_pink", 11.0]],
	},
	"sj": {
		"name": "圣何塞", "icon": "mission_house",
		"ground": Color("e6eec6"),
		"structures": ["art:mission_house", "art:mission_house", "art:mission_house", "soco:supermarket",
			"soco:convenience_store", "soco:shop_1", "soco:shop_2"],
		"gap": [36.0, 64.0], "brands": ["envy", "nutflix", "pear"], "brand_chance": 0.4, "tree": "palm",
		"props": ["cone", "bike", "scooter"], "bushes": [0, 1], "lawn_trees": [0, 1], "park_chance": 0.15,
		"decor": [["poppy", 11.0], ["tuft", 12.0], ["flower", 11.0]],
	},
	"hills": {
		"name": "山区", "icon": "redwood",
		"ground": Color("f0dc9a"),
		"structures": ["soco:small_1", "soco:small_2", "soco:small_4"],
		"gap": [120.0, 220.0], "brands": ["sandhill"], "brand_chance": 1.0, "tree": "redwood",
		"props": [], "bushes": [0, 1], "lawn_trees": [0, 1], "park_chance": 0.4,
		"decor": [["poppy", 11.0], ["poppy", 11.0], ["tuft", 12.0]],
	},
}

## Height in logical pixels of each of our own structure drawings (soco-st buildings use
## City.BUILDING_SCALE instead), and of the props and trees.
const HEIGHTS := {
	"victorian_blue": 74.0, "victorian_pink": 74.0, "victorian_yellow": 74.0, "victorian_mint": 74.0,
	"mission_house": 50.0, "transamerica": 180.0, "sailsforce_tower": 196.0, "golden_gate": 170.0,
	"stanford_tower": 140.0, "pear_park": 62.0, "caltrain": 46.0,
	"palm": 58.0, "redwood": 92.0, "bush": 23.0,
	"bike": 22.0, "bike_campus": 22.0, "cone": 14.0, "robotaxi": 24.0, "cable_car": 30.0, "scooter": 24.0,
	"dino_skeleton": 64.0, "thumbs_up_sign": 58.0, "burger_shop": 58.0, "stadium": 150.0, "plane": 96.0,
}

## One-off landmarks by block, replacing that block's row of buildings. "brand_row:<brand>"
## is an ordinary row where every building carries that brand (a company campus); "hq:<brand>" is
## the company's headquarters, one big tower with its sign (City.HQ_STRUCTURE).
## The five check-in spots, one just south of the start and one near each corner (.68): since .77
## (the user: 打卡点设计，只放总部在这个城市的，其余的还是用城市标志) the middle one is the one big
## tech company headquartered here, Goggle (its tower, the dinosaur on the lawn), and the corners
## are the city's landmarks: 金门大桥 north-west, 胡佛塔 north-east, Levy's 球场 south-east and the
## 泛美金字塔 south-west (Pear's ring until .77). Since .86 (the map 3600 across, 4600 before) the
## corners are the blocks two columns and three rows out (about 26 s' walk from the start, 39 s
## at three columns and rows -5 / 4), about 400 in from every edge. (.52-.67 the five stood evenly on a ring, Goggle a
## row of its offices.)
const LANDMARKS := {
	Vector2i(0, 1): "hq:goggle",
	Vector2i(-2, -3): "art:golden_gate",
	Vector2i(2, -3): "art:stanford_tower",
	Vector2i(2, 3): "art:stadium",
	Vector2i(-2, 3): "art:transamerica",
}
## Landmarks standing on a block's lawn, behind its buildings: the campus mascots.
const LAWN_LANDMARKS := {Vector2i(0, 1): "dino_skeleton"}
## The map's landmarks (the middle one, then the corners clockwise from the north-west): its
## picture, the block it stands on (in LANDMARKS / LAWN_LANDMARKS), its name and a line about it.
## Only scenery since 0.4.0 (the user: 打卡去掉，地标留着); until then they were the 打卡 spots (Stamps,
## opening at 1:00 / 3:00 / 5:00 / 7:00 / 9:00 in this order), each with a small bonus for good once
## checked in at (DESIGN.md 2.10). The name and the ids are from then.
const STAMPS := {
	"goggle": {"art": "dino_skeleton", "block": Vector2i(0, 1), "name": "Goggle 总部", "note": "草坪上躺着一副恐龙骨架"},
	"golden_gate": {"art": "golden_gate", "block": Vector2i(-2, -3), "name": "金门大桥", "note": "一路往西北，走到地图角上"},
	"stanford_tower": {"art": "stanford_tower", "block": Vector2i(2, -3), "name": "胡佛塔", "note": "斯坦福的钟塔，创业故事都从这儿开始"},
	# Where Sailsforce 大厦 stood until .52.
	"stadium": {"art": "stadium", "block": Vector2i(2, 3), "name": "Levy's 球场", "note": "周末看球的地方"},
	"pear_park": {"art": "transamerica", "block": Vector2i(-2, 3), "name": "泛美金字塔", "note": "旧金山天际线上的尖塔"},
}
## Signs that belong to a landmark drawing.
const LANDMARK_BRANDS := {"stadium": "levys"}
## Landmarks that are only partly solid, as [from, to] fractions of their width: the Golden
## Gate's towers block, the deck between them is walked under.
const SOLID_SPANS := {"golden_gate": [[0.22, 0.28], [0.72, 0.78]]}

## Parody companies: a name, an icon and a colour, close enough to recognise and drawn from
## scratch rather than borrowing anyone's logo.
const BRANDS := {
	"pear": {"text": "Pear", "icon": "icon_pear", "color": Color("6b7280")},
	"goggle": {"text": "Goggle", "icon": "icon_goggles", "color": Color("3f7fe0")},
	"beta": {"text": "Beta", "icon": "icon_infinity", "color": Color("3f7fe0")},
	"envy": {"text": "Envy", "icon": "icon_eye", "color": Color("4c9a2a")},
	"nutflix": {"text": "NUTFLIX", "icon": "icon_nut", "color": Color("d63a2f")},
	"linkedout": {"text": "Linked", "badge": "out", "color": Color("2f6fb5")},
	"sailsforce": {"text": "Sailsforce", "icon": "icon_sail", "color": Color("2f9ad6")},
	"sandhill": {"text": "Sand Hill Capital", "icon": "moneybag", "color": Color("8a6a2c")},
	"station": {"text": "Palo Alto", "color": Color("2f3542")},
	"outnin": {"text": "Out-N-In", "color": Color("d63a2f")},
	"levys": {"text": "Levy's Stadium", "color": Color("b8262b")},
}

## Real street names, roughly where they run. North-south roads by block column, east-west
## roads by block row; anything off the table gets a numbered avenue.
const NORTH_SOUTH := {
	-3: "Skyline Blvd", -2: "I-280", -1: "Alma St", 0: "El Camino Real",
	1: "Middlefield Rd", 2: "US-101", 3: "Shoreline Blvd",
}
## San Francisco's own north-south streets (the peninsula's roads don't run up there).
const NORTH_SOUTH_SF := {-2: "Sunset Blvd", -1: "Divisadero St", 0: "Van Ness Ave", 1: "Embarcadero"}
const EAST_WEST := {
	-4: "Lombard St", -3: "Market St", -2: "Geary Blvd", -1: "Sand Hill Rd", 0: "University Ave",
	1: "California Ave", 2: "Castro St", 3: "Santa Clara St", 4: "Story Rd",
}


static func district_of(block: Vector2i) -> String:
	if block.y <= SF_ROW:
		return "sf"
	if block.y >= SJ_ROW:
		return "sj"
	if block.x <= HILLS_COLUMN:
		return "hills"
	return "peninsula"


static func north_south_name(column: int, row: int = 0) -> String:
	if row <= SF_ROW and NORTH_SOUTH_SF.has(column):
		return NORTH_SOUTH_SF[column]
	return NORTH_SOUTH.get(column, "%s Ave" % _ordinal(absi(column)))


static func east_west_name(row: int) -> String:
	return EAST_WEST.get(row, "%s St" % _ordinal(absi(row)))


static func _ordinal(number: int) -> String:
	var suffix := "th"
	if number % 100 < 11 or number % 100 > 13:
		suffix = {1: "st", 2: "nd", 3: "rd"}.get(number % 10, "th")
	return "%d%s" % [number, suffix]


## The block column whose road is the row's last before the Bay: none since .52 (no sea), so no
## salt ponds either (City).
static func east_shore_column(_row: int) -> Variant:
	return null


static func east_water_x(_row: int) -> float:
	return INF


## No water anywhere since 0.5.4 (no edge either); off the square counted as water .52–0.5.3.
static func is_water(_point: Vector2) -> bool:
	return false


## None (see is_water).
static func water_rects(_area: Rect2) -> Array[Rect2]:
	var none: Array[Rect2] = []
	return none


## What of `area` lies outside `bounds`, as up to four rects: the bands north and south of it full
## width, and west and east of it between them. Every open map's water_rects (.77).
static func water_rects_outside(bounds: Rect2, area: Rect2) -> Array[Rect2]:
	var rects: Array[Rect2] = []
	if area.position.y < bounds.position.y:
		rects.append(Rect2(area.position.x, area.position.y, area.size.x, minf(bounds.position.y, area.end.y) - area.position.y))
	if area.end.y > bounds.end.y:
		var south := maxf(bounds.end.y, area.position.y)
		rects.append(Rect2(area.position.x, south, area.size.x, area.end.y - south))
	var top := maxf(area.position.y, bounds.position.y)
	var bottom := minf(area.end.y, bounds.end.y)
	if bottom > top:
		if area.position.x < bounds.position.x:
			rects.append(Rect2(area.position.x, top, minf(bounds.position.x, area.end.x) - area.position.x, bottom - top))
		if area.end.x > bounds.end.x:
			var east := maxf(bounds.end.x, area.position.x)
			rects.append(Rect2(east, top, area.end.x - east, bottom - top))
	return rects


static func freeway_at(column: int, row: int) -> Dictionary:
	var freeway: Dictionary = FREEWAYS.get(column, {})
	if freeway.is_empty() or row < freeway["from_row"]:
		return {}
	return freeway


static func has_railway(row: int) -> bool:
	return row >= RAILWAY_FROM_ROW

