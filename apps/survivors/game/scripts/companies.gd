class_name Companies
extends RefCounted
## Which company the player says they're at (0.9.0, the user: 公司对抗榜 … 加一个「今日各厂平均存活」榜):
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
	return listed


static func known(id: String) -> bool:
	return BayArea.BRANDS.has(id) or EXTRA.has(id)


## The company's name in the game's language ("" for one unknown).
static func name_of(id: String) -> String:
	if not known(id):
		return ""
	var entry: Dictionary = EXTRA[id] if EXTRA.has(id) else BayArea.BRANDS[id]
	# A badge is the rest of the name (Linked + out).
	return TranslationServer.translate(entry["text"]) + str(entry.get("badge", ""))


static func color_of(id: String) -> Color:
	if not known(id):
		return Art.INK_MUTED
	return (EXTRA[id] if EXTRA.has(id) else BayArea.BRANDS[id])["color"]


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
