class_name Progress
extends RefCounted
## What carries over from run to run: achievements (Achievements), the running totals some of
## them count, the bestiary and the 战绩. Since 0.4.0 none of it makes a run easier (the user: 每个人
## 每次进来都是平等的): 打卡's landmark bonuses, 工资, 培训 and 返聘 are gone. Saved to user://progress.cfg
## next to the settings, which the web build keeps in the browser's IndexedDB: clearing the
## site's data loses it, so every save is also uploaded to the cloud save (Cloud), which a 存档码
## brings back on another device.
##
## Achievements are saved the moment they're earned, so closing the page mid-run keeps them; the
## totals are saved when a run ends.
##
## Two copies of the save (this device's and the cloud's, which another device may have added to)
## are merged rather than one picked (merge_text), and that only works because nothing in here
## ever goes down: an achievement keeps its earliest time, a set only gains members, a count only
## grows. Anything added later must follow the same rule. Counts from two devices merge to the
## larger, not the sum (counting per device is more than they're worth).
##
## Saves from before 0.4.0 still hold `stamps`, `revives`, `revives_used`, `salary` and `training`.
## Nothing reads them now; they're kept (merge_text keeps what it doesn't know) and merged by the
## old rules, so a page still on an older build merges them right.
##
## `profile` (0.8.0) holds who the player is: `avatar`, their 工牌's face (Avatar), as "<unix time
## it was picked>:<code>", where two saves keep the later one (on the same time, the larger text,
## so two devices agree), the one thing here that may go back to an older value. A page still on
## an older build keeps its own (it merges text by keeping this device's), until the next page load.
##
## 战绩 (66–0.4.3, shown on 个人 until its tab went in 0.4.4) are the one thing that goes: `runs` has
## an entry per run (its id, a summary that never changes), and only the newest RUNS_KEPT are kept,
## the rest dropped whenever two saves merge. Which ones are newest is the same on every device (by
## time, then id), so two devices merging still end up with the same list. Nothing adds to them now;
## a page still on an older build may, and 最长存活 reads them for a save from before `longest`
## (Achievements.longest_seconds).

const PATH := "user://progress.cfg"
## Sections whose keys are ids with the time they were earned: merged by keeping the earliest
## (the ones before 0.4.0 too, see the top).
const EARNED := ["stamps", "achievements", "revives", "revives_used"]
## How many 战绩 the save keeps (the user: 留最近 50 局).
const RUNS_KEPT := 50

## False keeps everything in memory only: the smoke test's runs mustn't fill the player's save.
static var to_disk := true

static var _config: ConfigFile


static func has_achievement(id: String) -> bool:
	return _load().has_section_key("achievements", id)


static func achievement_ids() -> PackedStringArray:
	return _keys("achievements")


## When `id` was earned (unix seconds; the earliest across devices), 0 if it wasn't.
static func achievement_time(id: String) -> int:
	return int(_load().get_value("achievements", id, 0))


static func add_achievement(id: String) -> void:
	_load().set_value("achievements", id, int(Time.get_unix_time_from_system()))
	_save()


## A run's summary, saved at once (dropping the oldest past RUNS_KEPT). Kept again since 0.8.17
## (RunHistory; nothing added any 0.4.4–0.8.16).
static func add_run(id: String, summary: Dictionary) -> void:
	_load().set_value("runs", id, summary)
	_prune_runs()
	_save()


## Every run kept for 战绩: run id -> its summary (RunHistory.record says what's in it).
static func runs() -> Dictionary:
	var kept := {}
	for id in _keys("runs"):
		kept[id] = _load().get_value("runs", id)
	return kept


## Drops all but the newest RUNS_KEPT runs: by their `at`, then by id, so every device picks the same.
static func _prune_runs() -> void:
	var ids := Array(_keys("runs"))
	if ids.size() <= RUNS_KEPT:
		return
	var config := _load()
	ids.sort_custom(func(a: String, b: String) -> bool:
		var at_a := int((config.get_value("runs", a) as Dictionary).get("at", 0))
		var at_b := int((config.get_value("runs", b) as Dictionary).get("at", 0))
		return at_a > at_b if at_a != at_b else a > b)
	for id: String in ids.slice(RUNS_KEPT):
		config.erase_section_key("runs", id)


## A running total or set (`kills`, `runs`, `bosses`, `wins`), or `default` before the first.
static func stat(key: String, default: Variant) -> Variant:
	return _load().get_value("stats", key, default)


## Changes a total without saving: Achievements saves them all together when a run ends.
static func set_stat(key: String, value: Variant) -> void:
	_load().set_value("stats", key, value)


## Who the player is (`avatar`, see the top), `default` before it's set.
static func profile(key: String, default: Variant) -> Variant:
	return _load().get_value("profile", key, default)


## Sets one of `profile` without saving (the caller saves).
static func set_profile(key: String, value: Variant) -> void:
	_load().set_value("profile", key, value)


static func save() -> void:
	_save()


## Forgets everything (the smoke test starting clean).
static func reset() -> void:
	_config = ConfigFile.new()


## The whole save as text, the form the cloud keeps it in (ConfigFile's own, so numbers stay
## integers and sets stay arrays, which JSON would blur).
static func to_text() -> String:
	return _load().encode_to_text()


## Folds another copy of the save (`text`, from to_text) into this one by the rules at the top,
## and saves when that changed anything. Keys and sections this version doesn't know are kept
## too, so an older build merging a newer one's save doesn't drop them. Returns whether it changed.
static func merge_text(text: String) -> bool:
	var other := ConfigFile.new()
	if text.is_empty() or other.parse(text) != OK:
		return false
	var config := _load()
	# Compared with what's there afterwards: runs the other side brings that are too old to keep
	# come and go again within the merge (_prune_runs), which isn't a change.
	var before := config.encode_to_text()
	for section in other.get_sections():
		for key in other.get_section_keys(section):
			var theirs: Variant = other.get_value(section, key)
			# Checked first: get_value takes a null default as none at all and logs an error.
			if not config.has_section_key(section, key):
				config.set_value(section, key, theirs)
				continue
			var mine: Variant = config.get_value(section, key)
			var merged: Variant
			if section in EARNED and (mine is int) and (theirs is int):
				merged = mini(mine, theirs)
			elif section == "profile" and (mine is String) and (theirs is String):
				merged = _later(mine, theirs)
			else:
				merged = _merge_value(mine, theirs)
			# Compared as text: arrays and dictionaries then compare by what's in them.
			if var_to_str(merged) != var_to_str(mine):
				config.set_value(section, key, merged)
	_prune_runs()
	var changed := config.encode_to_text() != before
	if changed:
		# Not uploaded from here: whoever merged is writing the result to the cloud already.
		_save(false)
	return changed


## A count keeps the larger, a set gains the other's members (in the order first seen), a table of
## counts merges per key; anything else keeps this device's value.
static func _merge_value(mine: Variant, theirs: Variant) -> Variant:
	if (mine is int or mine is float) and (theirs is int or theirs is float):
		return maxf(mine, theirs) if (mine is float or theirs is float) else maxi(mine, theirs)
	if mine is Array and theirs is Array:
		var union: Array = mine.duplicate()
		for item: Variant in theirs:
			if not union.has(item):
				union.append(item)
		return union
	if mine is Dictionary and theirs is Dictionary:
		var table: Dictionary = mine.duplicate()
		for key: Variant in theirs:
			table[key] = _merge_value(table[key], theirs[key]) if table.has(key) else theirs[key]
		return table
	return mine


## Of two "<unix time>:<value>" texts, the one picked later; on the same time the larger text, so
## that two devices merging each other's pick the same one.
static func _later(mine: String, theirs: String) -> String:
	var mine_at := mine.get_slice(":", 0).to_int()
	var theirs_at := theirs.get_slice(":", 0).to_int()
	if mine_at != theirs_at:
		return mine if mine_at > theirs_at else theirs
	return mine if mine >= theirs else theirs


static func _keys(section: String) -> PackedStringArray:
	var config := _load()
	return config.get_section_keys(section) if config.has_section(section) else PackedStringArray()


## `upload` false for a save that came from the cloud in the first place.
static func _save(upload: bool = true) -> void:
	# A test run (TestMode) keeps nothing: what it earns lasts only until the page closes.
	if TestMode.on:
		return
	if to_disk:
		_config.save(PATH)
	if upload:
		Cloud.save_changed()


static func _load() -> ConfigFile:
	if _config == null:
		_config = ConfigFile.new()
		# Missing on a first launch, and always when kept in memory.
		if to_disk:
			_config.load(PATH)
	return _config
