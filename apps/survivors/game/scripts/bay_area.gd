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
## Since 0.7.0 (the game renamed 大厂幸存者 / Tech Survivors; the user: 101 280 这些硅谷相关的也都去掉，
## caltrain 也是, then picked every other Bay Area thing too) nothing on it is the Bay Area's any
## more, only its id (sv), NAME and the history below: one campus district everywhere with ordinary
## street trees, no street signs (0.8.6), a 园区大道 with company shuttles and delivery
## e-bikes in place of the freeways and Caltrain, billboards beside it, company stone signs and
## campus scenery on the lawns (CAMPUS_SCENES), and 大裁员 for weather.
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
## The map's weather (MapEvents): 大裁员 since 0.7.0, office boxes crashing down (the user: 5:00 湾区地震
## 换成大厂主题; the same "quake" underneath, so the play and the run data's id are unchanged),
## 湾区地震 and its debris until then. Every map's starts at 5:00 (.60, the user: 地图事件都放在 5:00;
## until then 4:30–5:00, each map a little apart). Drawn for any run since .99 (Spawner.weather).
## `name` and `hint` stay on screen while it lasts (.34, the user's ask: say what the weather is),
## after its `icon` (event_<id> when there's none).
const MAP_EVENT := {"id": "quake", "at": 300.0, "seconds": 20.0, "text": "大裁员！小心头顶掉下来的纸箱",
	"name": "大裁员", "hint": "躲开地上的红圈", "icon": "event_layoff"}
## The district whose office blocks line a company campus wherever it stands (City._place_row).
const CAMPUS_DISTRICT := "campus"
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
## The 园区大道's column (FREEWAYS: -2) comes round again every this many block columns
## (Maps.road_column, 0.5.4): at 2, 6, -6 and so on, about 2240 apart, so the shuttles (赶上了班车)
## are there however far east or west one walks, and north and south too since 0.7.0. Until 0.7.0
## every 8, with 280 / Caltrain / 101 at -2 / -1 / 2 and only from the peninsula south.
const REPEAT_COLUMNS := 4

## (560 x 400 is City.BLOCK, spelled out to keep the two classes' constants acyclic.) Until 0.7.0
## rows at or above -3 were San Francisco, at or below 2 San Jose, columns at or before -3 the hills.
const BLOCK_SIZE := Vector2(560.0, 400.0)
## The wide roads, by block column, and the first row they run from (Maps.freeway_at). Since 0.7.0
## one, the 园区大道 (the user picked 换成园区大道 over no traffic at all): down column -2 (and its
## repeats) the whole way north and south, with no route number, shield or green signs pointing to a
## city (`avenue`: City paints it as a campus road and stands billboards beside it). Until then
## US-101 down column 2 and I-280 down -2, from row -1 south, signed to San Francisco and San Jose.
const FREEWAYS := {-2: {"number": "", "shield": "", "from_row": -1000000, "avenue": true, "north": "", "south": ""}}
## No railway since 0.7.0 (the user: caltrain 也是): has_railway is false everywhere and TRAIN empty,
## so no track is drawn and no trains run. Caltrain ran down column -1, beside Alma St, until then.
const RAILWAY_COLUMN := -1
const RAILWAY_FROM_ROW := -4
const RAILWAY_TO_ROW := 1000
## Salt ponds lined the Bay shore from this row south until .52; with no Bay there are none
## (east_shore_column), but City still reads the row.
const SALT_POND_FROM_ROW := -1
## Blocks given over to an airport runway: SFO's until .52, none on open ground.
const RUNWAYS: Array[Vector2i] = []
## What drives the 园区大道 (Traffic, .37): white company shuttles and delivery e-bikes since 0.7.0;
## robotaxis on the freeways and Caltrain on its track until then. No trains.
const VEHICLES := ["shuttle_top", "ebike_top"]
const TRAIN := ""
## The vehicles that count for 赶上了班车 (Achievements.on_train_hit) when they knock the player aside,
## as a train does on the maps that have one (Traffic).
const CAUGHT_BY := ["shuttle_top"]

## Per district: the `name` the HUD shows; ground colour; `structures` to line the streets with ("soco:<file>" for a
## soco-st building, "art:<svg>" for one of ours); the gap between them (at least 36, so the
## biggest boss, 32 across, still squeezes through a row instead of walking round it); which parody
## `brands` get rooftop signs and how often; the street `tree`; sidewalk `props`; how many
## bushes and trees dot the lawn; how often a block is a park; and the flat `decor`.
## Since .52 (OPEN_GROUND) only `ground`, `tree`, `bushes`, `lawn_trees` and `decor` show: there
## are no rows of buildings (the campus district's `structures` still make Goggle's), and each
## block gets at most one tree and one bush, a tree here and there as the user asked (零星).
## One district since 0.7.0 (the user: 按方向分的城区、棕榈树也换掉), a campus lawn with ordinary street
## trees (the plane trees London has), flowers and grass. Until then the peninsula (palms), San
## Francisco to the north (cable cars, robotaxis), San Jose to the south and the hills on the west
## (redwoods), with California poppies.
const DISTRICTS := {
	"campus": {
		"name": "园区",
		"ground": Color("dcefc6"),
		"structures": ["soco:office", "soco:midrise_bands", "soco:midrise_grid", "soco:commercial",
			"soco:small_1", "soco:small_2", "soco:small_3", "soco:small_4", "soco:office_block"],
		"gap": [36.0, 70.0], "brands": ["pear", "goggle", "beta", "envy", "linkedout", "nutflix"],
		"brand_chance": 0.85, "tree": "plane_tree", "props": [],
		"bushes": [0, 1], "lawn_trees": [0, 1], "park_chance": 0.2,
		"decor": [["flower", 11.0], ["flower_pink", 11.0], ["tuft", 12.0], ["tuft", 12.0]],
	},
}

## Height in logical pixels of each of our own structure drawings (soco-st buildings use
## City.BUILDING_SCALE instead), and of the props and trees. 0.8.5 (the user: 首次加载, 清掉用不到的图)
## deleted the drawings nothing draws any more, and their heights here: the landmarks and street
## scenery 0.7.0 took off (Victorian houses, Transamerica, the Golden Gate, Levy's stadium, the
## dinosaur, cable cars, robotaxis, Caltrain, redwoods…) and the campus scenery 0.8.2 took off
## (outdoor desk, bean bags, ping-pong, whiteboard). The nap pod, parcel lockers and thumbs-up sign
## stay: achievements show them.
const HEIGHTS := {
	"palm": 58.0, "bush": 23.0,
	"bike_campus": 22.0, "scooter": 24.0,
	"thumbs_up_sign": 58.0, "plane": 96.0,
	"plane_tree": 70.0, "coffee_cart": 28.0,
	"nap_pod": 28.0, "parcel_locker": 36.0, "shuttle_stop": 36.0,
}

## The campus scenery (0.7.0, the user: 地图去除地标，但是多加一些大厂特色): up to three of these on a
## block's lawn, the first on CAMPUS_SCENE_CHANCES[0] of the blocks, a second on [1] of those and a
## third on [2] of those (City._place_campus_scenes), about two to a screen held upright. Scenery only: walked through, no
## use in play, and no red, gold or parcel brown, so none of it passes for an enemy or a pickup.
## 0.8.2 (the user: 少一点奇怪的东西出现): only the three anyone knows at a glance, one on about half
## the blocks; the outdoor desk, bean bags, ping-pong table, whiteboard, nap pod and parcel lockers
## (up to three a block until then) are gone, the companies' logos taking their place.
const CAMPUS_SCENES := ["coffee_cart", "bike_campus", "shuttle_stop"]
const CAMPUS_SCENE_CHANCES := [0.5]
## Which companies a run shows, by its language (0.8.8, the user: 中文广告牌和英文能分开吗，中文是国内
## 大厂，英文是海外大厂): the stone signs, the big logos, the shuttles and the billboards keep to the
## language's own list (City.shows_brand). Picking one draws the same random numbers either way, so
## the same blocks get a sign, a logo or a billboard in both languages; only the company on it
## changes. (A billboard is set by its width, which its line sets, so what stands beside it shifts a
## little between the languages: so it did before the split, the two languages' lines never being
## the same length.)
const BRANDS_BY_LANGUAGE := {
	"zh": ["tencents", "alipapa", "bytehop", "baidoo", "meituantuan", "pinduoshao", "jingxi", "huawhy",
		"bigrice", "slowhand", "netodd", "beepbeep"],
	"en": ["pear", "goggle", "beta", "envy", "nutflix", "linkedout", "sailsforce", "microhard", "amazin",
		"closedai", "tesler", "oober", "deepmine"],
}
## A company's stone sign by the road on this share of the blocks (City._place_monument, 0.7.0):
## the parody big-tech companies of BRANDS, not the bank, the station, the burger bar or the stadium.
## 0.8.2 (the user: 多一点大厂 logo，多加一些大厂的名字): twice as many, and the Chinese companies
## and more American ones with them (the ones the other maps had kept their names).
const MONUMENT_BRANDS := ["pear", "goggle", "beta", "envy", "nutflix", "linkedout", "sailsforce",
	"microhard", "amazin", "closedai", "tesler", "oober", "deepmine",
	"tencents", "alipapa", "bytehop", "baidoo", "meituantuan", "pinduoshao", "jingxi", "huawhy",
	"bigrice", "slowhand", "netodd", "beepbeep"]
const MONUMENT_CHANCE := 0.6
## A company's big logo on a plinth on the lawn (LogoSculpture, 0.8.2) on this share of the blocks,
## one of MONUMENT_BRANDS that has an icon or a badge.
const LOGO_CHANCE := 0.33
## The 园区大道's shuttles in the companies' colours (0.8.2): "shuttle_top_<brand>" drawings that
## tools/build_liveries.py makes from shuttle_top and each brand's icon; Traffic picks one a shuttle.
const LIVERIES := {"shuttle_top": ["pear", "goggle", "beta", "envy", "nutflix", "sailsforce",
	"microhard", "amazin", "closedai", "tesler", "tencents", "alipapa", "bytehop", "meituantuan",
	"pinduoshao", "jingxi", "huawhy"]}
## The billboards beside the 园区大道, one every other block where the green freeway signs stood
## (City._place_billboard, 0.7.0): parody ads, a line and a company, in the run's language. Only the
## language's own companies' (BRANDS_BY_LANGUAGE, 0.8.8), so the Chinese companies' lines are read in
## Chinese alone and keep their China-only jokes (砍一刀, 遥遥领先…: swapped for plainer ones and
## back again within 0.8.8, once the split meant no one reads them in English).
const BILLBOARDS := [
	{"text": "你的下一个同事是 AI", "brand": "beta"},
	{"text": "还在手写代码？", "brand": "goggle"},
	{"text": "B 轮已融 · 疯狂招人", "brand": "envy"},
	{"text": "让 Agent 替你开会", "brand": "linkedout"},
	{"text": "上云吧，首月免费", "brand": "sailsforce"},
	{"text": "下一个独角兽就是你", "brand": "pear"},
	{"text": "大模型，小预算", "brand": "nutflix"},
	{"text": "降本增效，从今天开始", "brand": "goggle"},
	# 0.8.2: one or two for each company added.
	{"text": "试过关机再开机吗？", "brand": "microhard"},
	{"text": "一键下单，后悔来不及", "brand": "amazin"},
	{"text": "比你更懂你的代码", "brand": "closedai"},
	{"text": "自动驾驶，手别离方向盘", "brand": "tesler"},
	{"text": "下班打车，公司报销", "brand": "oober"},
	{"text": "下一步棋，我替你下", "brand": "deepmine"},
	{"text": "充值才能变强", "brand": "tencents"},
	{"text": "今晚 12 点，全场 5 折", "brand": "alipapa"},
	{"text": "大力出奇迹", "brand": "bytehop"},
	{"text": "有问题？先搜一下", "brand": "baidoo"},
	{"text": "30 分钟送达，超时免单", "brand": "meituantuan"},
	{"text": "砍一刀，帮帮忙", "brand": "pinduoshao"},
	{"text": "今天下单，明天到", "brand": "jingxi"},
	{"text": "遥遥领先", "brand": "huawhy"},
	{"text": "性价比之王", "brand": "bigrice"},
	{"text": "慢慢来，比较快", "brand": "slowhand"},
	{"text": "做游戏，也养猪", "brand": "netodd"},
	{"text": "打工人，车已到", "brand": "beepbeep"},
]
## What the little plane overhead tows now and then (BannerPlane, 0.7.0), in turn.
const BANNERS := ["急招！待遇面议", "全员大会下午 3 点", "融资成功，今晚团建", "本周上线，不许请假"]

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
## None since 0.7.0 (the user, renaming the game 大厂幸存者 / Tech Survivors: 去掉地标; picked 只去掉
## 硅谷的 over all five maps): the open ground round the start has only trees, roads, the freeways
## and the railway. Until then Goggle's tower at (0, 1) and 金门大桥 (-2, -3), 胡佛塔 (2, -3), Levy's
## 球场 (2, 3) and the 泛美金字塔 (-2, 3). The other maps keep theirs.
const LANDMARKS := {}
## Landmarks standing on a block's lawn, behind its buildings: the campus mascots. None since 0.7.0
## (Goggle's dinosaur skeleton stood on (0, 1)).
const LAWN_LANDMARKS := {}
## The map's landmarks (the middle one, then the corners clockwise from the north-west): its
## picture, the block it stands on (in LANDMARKS / LAWN_LANDMARKS), its name and a line about it.
## Only scenery since 0.4.0 (the user: 打卡去掉，地标留着); until then they were the 打卡 spots (Stamps,
## opening at 1:00 / 3:00 / 5:00 / 7:00 / 9:00 in this order), each with a small bonus for good once
## checked in at (DESIGN.md 2.10). The name and the ids are from then. Empty since 0.7.0 (see
## LANDMARKS): City then builds every block as thinly as one far from a landmark (City._density).
const STAMPS := {}
## Signs that belong to a landmark drawing. None since 0.8.5: Levy's stadium, the only one, went
## with 0.7.0's landmarks and its drawing in 0.8.5.
const LANDMARK_BRANDS := {}
## Landmarks that are only partly solid, as [from, to] fractions of their width (the Golden
## Gate's towers blocked, the deck between them was walked under). None since 0.8.5, the Golden
## Gate's drawing gone with 0.7.0's landmarks.
const SOLID_SPANS := {}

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
	# 0.8.2: the American ones the other maps had (Seattle's, London's), the ones the user picked,
	# and China's big companies (Beijing's names where it had them), each drawn from scratch. The
	# Chinese names are the run's language's (City.brand_entry: TenCents, AliPapa … in English).
	"microhard": {"text": "Microhard", "icon": "icon_window", "color": Color("2f6fb0")},
	"amazin": {"text": "Amazin'", "icon": "icon_box_smile", "color": Color("e08a1e")},
	"closedai": {"text": "ClosedAI", "icon": "icon_lock", "color": Color("12805f")},
	"tesler": {"text": "Tesler", "icon": "icon_bolt", "color": Color("cc2b2b")},
	"oober": {"text": "Oober", "icon": "icon_ride", "color": Color("2f3542")},
	"deepmine": {"text": "DeepMine", "icon": "icon_pickaxe", "color": Color("2f6fb0")},
	"tencents": {"text": "疼讯", "icon": "icon_coin", "color": Color("1f6fd6")},
	"alipapa": {"text": "阿狸爸爸", "icon": "icon_fox", "color": Color("e8650c")},
	"bytehop": {"text": "字节跳跳", "icon": "icon_note", "color": Color("1f2a44")},
	"baidoo": {"text": "白度", "icon": "icon_paw", "color": Color("2f5fe0")},
	"meituantuan": {"text": "美团团", "icon": "icon_kangaroo", "color": Color("b8860b")},
	"pinduoshao": {"text": "拼多少", "icon": "icon_tag", "color": Color("e02e24")},
	"jingxi": {"text": "京西", "icon": "icon_cart", "color": Color("e1251b")},
	"huawhy": {"text": "花为", "icon": "icon_bloom", "color": Color("c7000b")},
	"bigrice": {"text": "大米", "icon": "icon_rice", "color": Color("ff6a00")},
	"slowhand": {"text": "慢手", "icon": "icon_snail", "color": Color("ff5000")},
	"netodd": {"text": "网异", "icon": "icon_web", "color": Color("d63a2f")},
	"beepbeep": {"text": "嘀嘀", "icon": "icon_taxi", "color": Color("f08a4b")},
	"sandhill": {"text": "Sand Hill Capital", "icon": "moneybag", "color": Color("8a6a2c")},
	"station": {"text": "Palo Alto", "color": Color("2f3542")},
	"outnin": {"text": "Out-N-In", "color": Color("d63a2f")},
	"levys": {"text": "Levy's Stadium", "color": Color("b8262b")},
}

## No street names since 0.8.6 (the user: 街道路牌都去掉，不用这个): City puts up no street signs.
## Big-tech jokes from 0.7.0 (内卷路, 打卡街…), real Bay Area streets before that.


## One district since 0.7.0 (DISTRICTS).
static func district_of(_block: Vector2i) -> String:
	return "campus"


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


## None since 0.7.0 (RAILWAY_COLUMN); from RAILWAY_FROM_ROW south until then.
static func has_railway(_row: int) -> bool:
	return false

