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
## What stands on the lawns is in the way since 0.8.17 (the user: 房子树什么的加上不能穿过; .52–0.8.16
## 哪里都能走, the lawn's buildings, trees and campus scenery only drawn): a building's base, a
## tree's trunk and a scene's foot push bodies out (City.resolve), enemies walk round them, a
## boss's charge and shots stop at them. Bushes and flowers stay scenery.
const SOLID_SCENERY := true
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
		# No company signs on roofs since 0.8.11 (`brands`; OPEN_GROUND builds no rows anyway: the
		# buildings stand on the lawns, LAWN_BUILDINGS).
		"structures": ["soco:office", "soco:midrise_bands", "soco:midrise_grid", "soco:commercial",
			"soco:small_1", "soco:small_2", "soco:small_3", "soco:small_4", "soco:office_block"],
		"gap": [36.0, 70.0], "brands": [],
		"brand_chance": 0.0, "tree": "plane_tree", "props": [],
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
	# Season.XMAS_SCENES, standing in for the campus scenery.
	"xmas_tree": 46.0, "snowman": 30.0, "gift_pile": 24.0,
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
## 大厂，英文是海外大厂): the billboards keep to the language's own list (City.shows_brand); until
## 0.8.11 the stone signs, the big logos and the shuttles did too. Picking one draws the same random numbers either way, so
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
## The companies' marks went in 0.8.11 (the user: 大厂那些标都去掉，分辨率太低了，加一些办公楼，小房子
## 之类的): the stone signs by the road (0.7.0, on 60% of the blocks), the big logos on the lawns
## (0.8.2, a third of them), the signs on the roofs and the shuttles in the companies' colours
## (0.8.2). Buildings stand on the lawns instead (City._place_lawn_building), the map's only ones
## (OPEN_GROUND builds no rows): on this share of the blocks, one of LAWN_BUILDINGS (the office
## towers and small houses the other maps' rows had, and the shops, the convenience store and the
## supermarket that went with those maps in 0.8.4), LAWN_BUILDING_SCALE of a row building's size,
## walked through like the trees here.
const LAWN_BUILDING_CHANCE := 0.5
const LAWN_BUILDINGS := ["soco:office", "soco:office_block", "soco:midrise_bands", "soco:midrise_grid",
	"soco:commercial", "soco:small_1", "soco:small_2", "soco:small_3", "soco:small_4", "soco:shop_1",
	"soco:shop_2", "soco:convenience_store", "soco:supermarket",
	# 0.8.19 (the user: 多加一些建筑，医院银行啥的乱七八糟的, then 银行可以去掉 / 公民馆去掉，市政厅这种也是
	# 去掉，留一些日常上班常见的): twelve more from the same illustrator, what one passes on the way
	# to work. Tried and taken out again: the bank (the site's only one is drawn at an angle), the
	# city hall, public hall, court, police station, fire station, museum and factory.
	"soco:hospital", "soco:clinic", "soco:dentist", "soco:drugstore", "soco:post_office",
	"soco:police_box", "soco:school", "soco:preschool", "soco:gym", "soco:hotel",
	"soco:apartment", "soco:department_store"]
const LAWN_BUILDING_SCALE := 0.65
## The lawn buildings that are offices (not the shops, the store or the supermarket): each carries
## a company's sign on its roof (0.8.14, BrandSign; the user: 能做一下高清大厂 logo 加到楼顶吗), one
## of the run's language's companies, its name as a wordmark the way BRANDS' "sign" says.
const SIGNED_BUILDINGS := ["soco:office", "soco:office_block", "soco:midrise_bands", "soco:midrise_grid",
	"soco:commercial", "soco:small_1", "soco:small_2", "soco:small_3", "soco:small_4"]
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

## Parody companies: a name and a colour, close enough to recognise, and since 0.8.14 `sign`, how
## the name looks on a roof (BrandSign: the mocked company's colours, never its real mark). The
## billboards show the name on their band. From 0.8.11 to 0.8.13 only the billboards showed them
## (their name on the band), and no icons (the user: 大厂那些标都去掉，分辨率太低了):
## until then each had one drawn from scratch, on the roofs, the stone signs, the big logos and the
## shuttles, and the bank, the station, the burger bar and the stadium had entries for the
## landmarks that went in 0.7.0.
const BRANDS := {
	"pear": {"text": "Pear", "color": Color("6b7280"), "sign": {"icon": "brand_pear"}},
	"goggle": {"text": "Goggle", "color": Color("3f7fe0"), "sign": {"letters": [Color("4285f4"), Color("ea4335"), Color("fbbc05"), Color("4285f4"), Color("34a853"), Color("ea4335")]}},
	"beta": {"text": "Beta", "color": Color("3f7fe0"), "sign": {"ink": Color("0866ff")}},
	"envy": {"text": "Envy", "color": Color("4c9a2a"), "sign": {"plate": Color("1a1a1a"), "ink": Color("76b900")}},
	"nutflix": {"text": "NUTFLIX", "color": Color("d63a2f"), "sign": {"plate": Color("141414"), "ink": Color("e50914")}},
	"linkedout": {"text": "Linked", "badge": "out", "color": Color("2f6fb5"), "sign": {"ink": Color("0a66c2")}},
	"sailsforce": {"text": "Sailsforce", "color": Color("2f9ad6"), "sign": {"plate": Color("00a1e0"), "ink": Color.WHITE}},
	# 0.8.2: the American ones the other maps had (Seattle's, London's), the ones the user picked,
	# and China's big companies (Beijing's names where it had them), each drawn from scratch. The
	# Chinese names are the run's language's (City.brand_entry: TenCents, AliPapa … in English).
	"microhard": {"text": "Microhard", "color": Color("2f6fb0"), "sign": {"icon": "brand_microhard", "ink": Color("737373")}},
	"amazin": {"text": "Amazin'", "color": Color("e08a1e"), "sign": {"ink": Color("232f3e"), "smile": Color("ff9900")}},
	"closedai": {"text": "ClosedAI", "color": Color("12805f"), "sign": {"ink": Color("111111")}},
	"tesler": {"text": "Tesler", "color": Color("cc2b2b"), "sign": {"ink": Color("e31937")}},
	"oober": {"text": "Oober", "color": Color("2f3542"), "sign": {"plate": Color("111111"), "ink": Color.WHITE}},
	"deepmine": {"text": "DeepMine", "color": Color("2f6fb0"), "sign": {"ink": Color("2f6fb0")}},
	"tencents": {"text": "疼讯", "color": Color("1f6fd6"), "sign": {"ink": Color("0052d9")}},
	"alipapa": {"text": "阿狸爸爸", "color": Color("e8650c"), "sign": {"ink": Color("ff6a00")}},
	"bytehop": {"text": "字节跳跳", "color": Color("1f2a44"), "sign": {"icon": "brand_bytehop"}},
	"baidoo": {"text": "白度", "color": Color("2f5fe0"), "sign": {"letters": [Color("de0f17"), Color("2932e1")]}},
	"meituantuan": {"text": "美团团", "color": Color("b8860b"), "sign": {"plate": Color("ffd100"), "ink": Color("111111")}},
	"pinduoshao": {"text": "拼多少", "color": Color("e02e24"), "sign": {"plate": Color("e02e24"), "ink": Color.WHITE}},
	"jingxi": {"text": "京西", "color": Color("e1251b"), "sign": {"plate": Color("e1251b"), "ink": Color.WHITE}},
	"huawhy": {"text": "花为", "color": Color("c7000b"), "sign": {"ink": Color("c7000b")}},
	"bigrice": {"text": "大米", "color": Color("ff6a00"), "sign": {"plate": Color("ff6900"), "ink": Color.WHITE}},
	"slowhand": {"text": "慢手", "color": Color("ff5000"), "sign": {"plate": Color("ff4906"), "ink": Color.WHITE}},
	"netodd": {"text": "网异", "color": Color("d63a2f"), "sign": {"plate": Color("c8161d"), "ink": Color.WHITE}},
	"beepbeep": {"text": "嘀嘀", "color": Color("f08a4b"), "sign": {"ink": Color("fc9153")}},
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

