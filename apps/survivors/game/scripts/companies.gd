class_name Companies
extends RefCounted
## Which company the player says they're at (0.9.0, the user: 公司对抗榜 … 加一个「今日各厂平均存活」榜; the average
## score since 0.11.0):
## one of the map's parody 大厂 (BayArea.BRANDS, China's and the overseas ones alike whatever the
## language, the user picked one board of all 25) or one of EXTRA, for those at none of them. It
## is on their 工牌's band, goes with every run to the boards (Leaderboard: the server averages
## each company's players' best that day, survivors.lua) and on the 战绩图. Nothing in a run reads
## it: every run still starts the same.
##
## Kept in the save's `profile` as "<unix time it was picked>:<id>", like the face (Progress: of two
## devices' the later one stays).

## Not at any of the 大厂: 其他公司 and 待业中 (the user took both).
const EXTRA := {
	"other": {"text": "其他公司", "color": Color("57606f")},
	"jobless": {"text": "待业中", "color": Color("8b95a1")},
}
## More to pick from (0.10.1, the user: 多加一些 … 可以，再继续加; 虾皮加到国内): not on the map
## (BayArea.BRANDS' 25 each have a roof sign drawn for them), only on the list, the 工牌, the boards
## and the 战绩图. `group` is the list's tab: "zh" 国内, "en" 海外, "other" neither a 大厂. The
## server's whitelist (survivors.lua COMPANIES) has every id here: add to both.
const MORE := {
	"redyam": {"text": "小红薯", "color": Color("e0443c"), "group": "zh"},
	"bilibala": {"text": "哔哩哗哩", "color": Color("e8739a"), "group": "zh"},
	"hungryyet": {"text": "饿了没", "color": Color("1e88e5"), "group": "zh"},
	"tripp": {"text": "携城", "color": Color("2f7fd6"), "group": "zh"},
	"zhihoo": {"text": "知呼", "color": Color("1772f6"), "group": "zh"},
	"weibro": {"text": "微薄", "color": Color("e6622d"), "group": "zh"},
	"mihoyum": {"text": "米哈柚", "color": Color("5a8fd8"), "group": "zh"},
	"djeye": {"text": "大江", "color": Color("4a4f57"), "group": "zh"},
	"lenoto": {"text": "连想", "color": Color("d8322a"), "group": "zh"},
	"sfbreeze": {"text": "顺风", "color": Color("2b2b2b"), "group": "zh"},
	"antforest": {"text": "蚂蚁森林", "color": Color("1677ff"), "group": "zh"},
	"bydee": {"text": "比呀迪", "color": Color("c8322e"), "group": "zh"},
	"nioh": {"text": "喂来", "color": Color("2aa7a0"), "group": "zh"},
	"shellter": {"text": "贝克", "color": Color("3072f6"), "group": "zh"},
	"shopeek": {"text": "瞎皮", "color": Color("ee4d2d"), "group": "zh"},
	"hippofresh": {"text": "河马", "color": Color("1fa7d8"), "group": "zh"},
	# 彩鸟 since 0.10.3 (菜鸡 in 0.10.1–0.10.2; the user: 菜鸡这个不合适，尽量读音类似吧): 菜鸡 calls the
	# player bad at the game, in large type on their own 工牌 and 战绩图.
	"rookiebird": {"text": "彩鸟", "color": Color("2f6fd0"), "group": "zh"},
	"xpung": {"text": "小朋汽车", "color": Color("5aa832"), "group": "zh"},
	"liaroma": {"text": "理香汽车", "color": Color("3d8f7a"), "group": "zh"},
	"oppa": {"text": "OPPA", "color": Color("1d8a52"), "group": "zh"},
	"iflyash": {"text": "讯灰", "color": Color("2a6fd6"), "group": "zh"},
	"iqiyee": {"text": "爱奇异", "color": Color("19b955"), "group": "zh"},
	"three6o": {"text": "三六洞", "color": Color("23ac38"), "group": "zh"},
	"catel": {"text": "宁得时代", "color": Color("2a5caa"), "group": "zh"},
	"stripes": {"text": "Stripes", "color": Color("635bff"), "group": "en"},
	"adobo": {"text": "Adobo", "color": Color("e0322a"), "group": "en"},
	"slacker": {"text": "Slacker", "color": Color("611f69"), "group": "en"},
	"spotifried": {"text": "Spotifried", "color": Color("1db954"), "group": "en"},
	"airbnbed": {"text": "AirBnBed", "color": Color("ff5a5f"), "group": "en"},
	"orackle": {"text": "Orackle", "color": Color("c74634"), "group": "en"},
	"intol": {"text": "Intol", "color": Color("0068b5"), "group": "en"},
	"samsong": {"text": "Samsong", "color": Color("1428a0"), "group": "en"},
	"nintendont": {"text": "Nintendon't", "color": Color("e60012"), "group": "en"},
	"paypaul": {"text": "Paypaul", "color": Color("003087"), "group": "en"},
	"spaceex": {"text": "SpaceEx", "color": Color("2b2f36"), "group": "en"},
	"palantear": {"text": "Palantear", "color": Color("3a3f47"), "group": "en"},
	"zoomed": {"text": "Zoomed", "color": Color("2d8cff"), "group": "en"},
	"dropbocks": {"text": "Dropbocks", "color": Color("0061ff"), "group": "en"},
	"pigma": {"text": "Pigma", "color": Color("a259ff"), "group": "en"},
	"notionless": {"text": "Notionless", "color": Color("3a3a3a"), "group": "en"},
	"snapchap": {"text": "Snapchap", "color": Color("c9a700"), "group": "en"},
	"sorny": {"text": "Sorny", "color": Color("2b2b2b"), "group": "en"},
	"ibem": {"text": "IBeM", "color": Color("1f70c1"), "group": "en"},
	"cloudflair": {"text": "Cloudflair", "color": Color("f38020"), "group": "en"},
	"snowfake": {"text": "Snowfake", "color": Color("29b5e8"), "group": "en"},
	"shopifly": {"text": "Shopifly", "color": Color("5e8e3e"), "group": "en"},
	"readit": {"text": "Readit", "color": Color("ff4500"), "group": "en"},
	"outsourced": {"text": "外包", "color": Color("6b7280"), "group": "other"},
	"startup": {"text": "创业公司", "color": Color("d9822b"), "group": "other"},
	"civil": {"text": "体制内", "color": Color("b03a2e"), "group": "other"},
	"student": {"text": "学生党", "color": Color("3f8fd6"), "group": "other"},
	"stateowned": {"text": "国企", "color": Color("a8322a"), "group": "other"},
	"foreignfirm": {"text": "外企", "color": Color("2f6fb0"), "group": "other"},
	"bank": {"text": "银行", "color": Color("1f7a5c"), "group": "other"},
	"freelance": {"text": "自由职业", "color": Color("8a5bd6"), "group": "other"},
	"smallshop": {"text": "小厂", "color": Color("7a8794"), "group": "other"},
	"intern": {"text": "实习生", "color": Color("4caf6a"), "group": "other"},
	"examprep": {"text": "考公中", "color": Color("c2703d"), "group": "other"},
	"richandfree": {"text": "财务自由", "color": Color("c9a227"), "group": "other"},
	"theboss": {"text": "老板本人", "color": Color("2f3542"), "group": "other"},
}
## The list's tabs (_pick_company): [group, its name], the language's own companies first.
const GROUPS := {"zh": "国内", "en": "海外", "other": "其他"}


## Every company to pick from, the language's own first (国内大厂 in Chinese, 海外大厂 in English),
## then the other language's, then EXTRA.
static func all() -> Array:
	var by_language: Dictionary = BayArea.BRANDS_BY_LANGUAGE
	var listed: Array = (by_language.get(Lang.current(), []) as Array).duplicate()
	for language: String in by_language:
		for id: String in by_language[language]:
			if not listed.has(id):
				listed.append(id)
	listed.append_array(EXTRA.keys())
	listed.append_array(MORE.keys())
	return listed


## The list's tabs in the order shown, the language's own companies first: 国内 / 海外 / 其他 in
## Chinese, 海外 first in English.
static func groups() -> Array:
	return ["en", "zh", "other"] if Lang.current() == "en" else ["zh", "en", "other"]


## Which tab a company is under: the map's by their language, EXTRA under "other".
static func group_of(id: String) -> String:
	if MORE.has(id):
		return MORE[id]["group"]
	if EXTRA.has(id):
		return "other"
	for language: String in BayArea.BRANDS_BY_LANGUAGE:
		if (BayArea.BRANDS_BY_LANGUAGE[language] as Array).has(id):
			return language
	return "other"


## A tab's companies: the map's first, then the ones added since, as listed.
static func in_group(group: String) -> Array:
	return all().filter(func(id: String) -> bool: return group_of(id) == group)


static func known(id: String) -> bool:
	return BayArea.BRANDS.has(id) or EXTRA.has(id) or MORE.has(id)


static func _entry(id: String) -> Dictionary:
	return EXTRA[id] if EXTRA.has(id) else MORE[id] if MORE.has(id) else BayArea.BRANDS[id]


## The company's name in the game's language ("" for one unknown).
static func name_of(id: String) -> String:
	if not known(id):
		return ""
	var entry: Dictionary = _entry(id)
	# A badge is the rest of the name (Linked + out).
	return TranslationServer.translate(entry["text"]) + str(entry.get("badge", ""))


static func color_of(id: String) -> Color:
	if not known(id):
		return Art.INK_MUTED
	return _entry(id)["color"]


## The player's company, "" before they pick one.
static func mine() -> String:
	var saved := str(Progress.profile("company", ""))
	var id := saved.get_slice(":", 1) if saved.count(":") == 1 else ""
	return id if known(id) else ""


## Keeps `id` as the player's company (the save, which the cloud save carries to their other devices).
static func save_mine(id: String) -> void:
	if not known(id) or id == mine():
		return
	Progress.set_profile("company", "%d:%s" % [int(Time.get_unix_time_from_system()), id])
	Progress.save()


## One of the language's own 大厂, for 入职 to start from: nobody has to pick.
static func random_pick() -> String:
	var own: Array = BayArea.BRANDS_BY_LANGUAGE.get(Lang.current(), [])
	if own.is_empty():
		own = BayArea.BRANDS.keys()
	return own[randi() % own.size()]
