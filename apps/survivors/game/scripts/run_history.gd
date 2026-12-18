class_name RunHistory
extends RefCounted
## 历史战绩 (0.8.17, the user: 个人里面支持查看历史局的信息; 66–0.4.3 it was 个人's 战绩 tab, gone in
## 0.4.4): a summary of each run kept in the save (Progress.runs, the newest Progress.RUNS_KEPT,
## synced with the cloud save like the rest), listed newest first on 个人's 历史战绩 page. Runs
## played 0.4.4–0.8.16 were never kept on the device, so they can't be shown.

## Runs shorter than this aren't kept (a start abandoned at once isn't a run worth listing).
const MIN_SECONDS := 30.0
## How a run ended (0.12.1, the user: 定义一些状态，没到 10min 死亡，没到 10min 中途推出叫早退，10min
## 后死亡，10min 后推出): its words and the pill's colour and text colour. Which one a run is goes by
## how it ended and how long it lasted (ending_of), so the runs kept before 0.12.1 are told apart too.
const ENDINGS := {
	# Down before the ten minutes are over.
	"laid_off": ["被裁", Art.BOSS_RED, Color.WHITE],
	# Left from the pause screen (早退, 重新开始) before then.
	"left_early": ["早退", Art.PAPER_SUNK, Art.INK_MUTED],
	# Down in 加班 (0.12.0's 加班; no 猝死 or 过劳死, which real news has made no joke).
	"burned_out": ["累倒", Art.BRAND_DEEP, Art.INK],
	# Left in 加班, or a run of 0.11.0's that ended at 10:00 by itself.
	"clocked_out": ["下班", Color("4caf6a"), Color.WHITE],
	# Ran out its time (Game.MAX_SECONDS), or one of the full hour before 0.11.0: dark, for the night.
	"all_nighter": ["通宵", Art.INK, Art.PAPER],
	# Runs kept from before 0.4.1, the last version with a win (past 10:00, then down).
	"win": ["通关", Color("4caf6a"), Color.WHITE],
}


## Which of ENDINGS a run is, from how it ended as kept (`result`: died, overtime (down in 加班,
## 0.12.0), quit (left), full (ran out its time) or win) and how long it lasted.
static func ending_of(result: String, seconds: float) -> String:
	match result:
		"win":
			return "win"
		"full":
			# 0.11.0 ended every run at 10:00 by itself: clocked out, not an all-nighter.
			return "all_nighter" if seconds >= Game.MAX_SECONDS else "clocked_out"
		"quit":
			return "clocked_out" if seconds >= Game.SHIFT_SECONDS else "left_early"
	return "burned_out" if result == "overtime" or seconds >= Game.SHIFT_SECONDS else "laid_off"


## Keeps the run `game` is playing, which ended as `result` (died / overtime / full, or quit when it
## was given up from the pause screen). Nothing in 测试模式, whose runs leave no trace.
static func record(game: Game, result: String) -> void:
	if TestMode.on or game.elapsed < MIN_SECONDS:
		return
	var player := game.player
	var total := 0.0
	for amount: float in game.damage_by_source.values():
		total += amount
	# Every weapon and passive that dealt damage, in percent of all of it, the biggest first (map
	# events and the like left out: they aren't the player's).
	var sources := []
	for source: String in game.damage_by_source:
		if Upgrades.WEAPONS.has(source) or Upgrades.PASSIVES.has(source):
			sources.append([source, roundi(100.0 * game.damage_by_source[source] / maxf(total, 1.0))])
	sources.sort_custom(func(a: Array, b: Array) -> bool: return a[1] > b[1])
	# What was carried, each with its level, so the page can show the build.
	var weapons := []
	var evolved := []
	for weapon in player.weapons:
		weapons.append([weapon.id, weapon.level])
		if weapon.evolved:
			evolved.append(weapon.id)
	var passives := []
	for passive_id: String in game.upgrades.passive_levels:
		passives.append([passive_id, int(game.upgrades.passive_levels[passive_id])])
	Progress.add_run(game.run_id, {
		"at": int(Time.get_unix_time_from_system()),
		"day": game.run_day,
		"job": player.job,
		"map": Maps.current_id,
		"result": result,
		"seconds": roundi(game.elapsed),
		"level": game.level,
		"kills": game.kills,
		# The points the boards rank by (0.11.0); a run kept before has none (score_of).
		"score": game.score,
		"killer": game.telemetry.last_hurt_by,
		"card": game.rules.card,
		# The day's 今日武器 (0.13.0); runs kept before have `rule`, the 今日规则, instead.
		"day_weapon": game.day_weapon,
		"damage": sources,
		"weapons": weapons,
		"passives": passives,
		"evolved": evolved,
		# Which of the 战绩图's pictures the run got (ShareCard.picture_of).
		"turn": game.runs_before,
		"version": Telemetry.VERSION,
		# The player's company then (0.9.0, Companies), "" for none: the 战绩图 made later says it.
		"company": Companies.mine(),
	})


## Every run kept, newest first, each a summary with its `id` added.
static func entries() -> Array:
	var runs := Progress.runs()
	var list := []
	for id: String in runs:
		var entry: Dictionary = (runs[id] as Dictionary).duplicate()
		entry["id"] = id
		list.append(entry)
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return int(a.get("at", 0)) > int(b.get("at", 0)) if int(a.get("at", 0)) != int(b.get("at", 0)) else str(a["id"]) > str(b["id"]))
	return list


## A kept run's score, -1 for one from before 0.11.0: those show how long they lasted instead.
static func score_of(entry: Dictionary) -> int:
	return int(entry.get("score", -1))


## The run marked 最佳 among `entries`: the highest score, or in a list with none from 0.11.0 on the
## longest; its id, "" in an empty one.
static func best_of(entries_listed: Array) -> String:
	var best := {}
	for entry: Dictionary in entries_listed:
		var ranks := [score_of(entry), int(entry.get("seconds", 0))]
		if best.is_empty() or ranks > [score_of(best), int(best.get("seconds", 0))]:
			best = entry
	return str(best.get("id", ""))


## What the 战绩图 says about a kept run (ShareCard.build_from), as ShareCard.facts_of gives for
## the run on screen. A run kept before 0.8.17 has no day or rules: the day it ended stands in.
static func card_facts(entry: Dictionary) -> Dictionary:
	var seconds := int(entry.get("seconds", 0))
	var result := str(entry.get("result", ""))
	var ending := ending_of(result, seconds)
	# Lasted the ten minutes, whichever way it ended after (0.12.0).
	var survived: bool = ending in ["burned_out", "clocked_out", "all_nighter", "win"]
	# A run given up has no culprit, whoever touched the player last.
	var killer := str(entry.get("killer", "")) if ending in ["laid_off", "burned_out"] else ""
	var best := ""
	var best_percent := 0
	for source: Array in entry.get("damage", []):
		if Upgrades.WEAPONS.has(source[0]):
			best = source[0]
			best_percent = int(source[1])
			break
	var day := int(entry.get("day", -1))
	if day < 0:
		day = floori(int(entry.get("at", 0)) / float(Daily.DAY_SECONDS))
	return {
		"survived": survived, "ending": ending, "day": day, "seconds": seconds, "job": str(entry.get("job", "")),
		"level": int(entry.get("level", 1)), "card": str(entry.get("card", "")), "day_weapon": str(entry.get("day_weapon", "")),
		"score": score_of(entry), "kills": int(entry.get("kills", 0)), "best": best, "best_evolved": (entry.get("evolved", []) as Array).has(best),
		"best_percent": best_percent, "killer": killer,
		"picture": ShareCard.picture_of(survived, killer, int(entry.get("turn", 0))),
		"roast": ShareCard._roast(seconds, survived, killer, ending),
		"company": str(entry.get("company", "")),
	}


## When a run ended, in this device's time: 11-01 23:22.
static func date_text(entry: Dictionary) -> String:
	var bias_seconds := int(Time.get_time_zone_from_system().get("bias", 0)) * 60
	var moment := Time.get_datetime_dict_from_unix_time(int(entry.get("at", 0)) + bias_seconds)
	return "%02d-%02d %02d:%02d" % [moment["month"], moment["day"], moment["hour"], moment["minute"]]


## A weapon's or passive's name (a weapon's evolved or not), in the player's language.
static func source_name(source: String, evolved: Array) -> String:
	if Upgrades.WEAPONS.has(source):
		return TranslationServer.translate(Upgrades.weapon_name(source, evolved.has(source)))
	return TranslationServer.translate(Upgrades.PASSIVES[source]["name"]) if Upgrades.PASSIVES.has(source) else source


## Its picture's name, or "" for something no longer in the game.
static func source_art(source: String) -> String:
	if Upgrades.WEAPONS.has(source):
		return Upgrades.WEAPONS[source]["art"]
	return Upgrades.PASSIVES[source]["art"] if Upgrades.PASSIVES.has(source) else ""
