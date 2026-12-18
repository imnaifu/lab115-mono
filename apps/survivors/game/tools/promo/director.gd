extends "res://tests/smoke_test.gd"
## Films one take of a promo video (tools/promo/promo.py): the smoke test's bot plays, this sets the
## scene and stops after the take. Nothing is drawn over the game here: captions, cards and music
## are put on afterwards, so changing them never means filming again.
##
## Options besides the smoke test's: --take-file=res://… (the take, as promo.py writes it: every
## time in frames from the take's first, negative before it). Prints the first and last frame
## worth keeping.
##
## The take's keys (promo.py fills in every one):
## - warmup: frames played before the take, the game running SKIP_SPEED times as fast so the crowd
##   has gathered; back to normal SETTLE frames before it. frames: the take's length.
## - weapons: {id: level} on top of the job's own; evolved: ids among them that are evolved.
## - boss: enemy types (Spawner.ENEMY_TYPES) that walk in at boss_at, beaten from beat_at on.
## - skill_at: the job's skill goes off (kept full until then); skill_card: its explanation card.
## - level_up_at: the level-up cards come up for `cards` frames, then card_pick is taken.
## - slowmo: [[from, until, speed], …]: the game runs at that speed in between.
## - hud, weather, errands (things to pick up, the parcels' plane), hints, achievements: whether
##   they are shown; ease: how slowly the bot turns (1 is at once, as the smoke test).
## - sound, music: the game's sound effects and its own music, into the recording.
## - lang: the game's language.

const SKIP_SPEED := 4.0
const SETTLE := 60
const BOSS_NEAR := 95.0

var _take := {}
var _played := -1
var _cards_left := -1
var _bosses_in: Array[Enemy] = []
var _heading := Vector2.ZERO


func _initialize() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--take-file="):
			var text := FileAccess.get_file_as_string(arg.substr("--take-file=".length()))
			var parsed: Variant = JSON.parse_string(text)
			if typeof(parsed) == TYPE_DICTIONARY:
				_take = parsed
	if _take.is_empty():
		printerr("[director] no take: pass --take-file=res://… (promo.py does)")
		quit(2)
		return
	if not _check_take():
		quit(2)
		return
	super()
	# After the smoke test's own (sound off, Chinese) and before the game's scene is in: the HUD
	# puts some of its text together when it's built, too late for --lang's Lang.apply.
	Settings.overrides["language"] = _take["lang"]
	Settings.overrides["sound"] = bool(_take["sound"])
	Settings.overrides["music"] = bool(_take["music"])


## Unknown ids would only show as a crash deep in the game: said here, by name.
func _check_take() -> bool:
	var problems := PackedStringArray()
	for weapon_id: String in _take["weapons"]:
		if not Upgrades.WEAPONS.has(weapon_id):
			problems.append("no weapon %s (Upgrades.WEAPONS)" % weapon_id)
	for weapon_id: String in _take["evolved"]:
		if not Upgrades.EVOLUTIONS.has(weapon_id):
			problems.append("%s doesn't evolve (Upgrades.EVOLUTIONS)" % weapon_id)
	for type_name: String in _take["boss"]:
		if not Spawner.ENEMY_TYPES.has(type_name):
			problems.append("no enemy type %s (Spawner.ENEMY_TYPES)" % type_name)
	for problem in problems:
		printerr("[director] %s" % problem)
	return problems.is_empty()


func _process(delta: float) -> bool:
	if _game != null and current_scene == _game and _cards_left > 0 and _game.state == Game.State.LEVEL_UP:
		# The cards stay up long enough to be read, then the chosen one is taken.
		_played += 1
		_cards_left -= 1
		if _cards_left == 0:
			_game.choose_upgrade(clampi(int(_take["card_pick"]), 0, _game.current_choices.size() - 1))
		return _finished()
	var done: bool = super(delta)
	if _game == null or _game.state == Game.State.TITLE or (_played < 0 and _game.state != Game.State.PLAYING):
		return done
	_played += 1
	var frame := _played - int(_take["warmup"])
	if _played == 0:
		_set_scene()
	_set_speed(frame)
	if not _take["errands"]:
		_clear_errands()
	if _take["level_up_at"] != null and frame == int(_take["level_up_at"]):
		_cards_left = int(_take["cards"])
		_game.test_level_up()
	elif _cards_left < 0 and _game.state == Game.State.PLAYING:
		# No other level-up cuts in.
		_game.xp = mini(_game.xp, _game.xp_to_next() - 2)
	if not (_take["boss"] as Array).is_empty():
		if frame == int(_take["boss_at"]):
			_bring_bosses()
		elif _take["beat_at"] != null and frame >= int(_take["beat_at"]):
			for boss in _bosses_in:
				if is_instance_valid(boss):
					boss.hp = minf(boss.hp, 1.0)
	if _take["skill_at"] != null:
		if frame < int(_take["skill_at"]):
			_game.ultimates.charge = Ultimates.CHARGE_FULL
		elif frame == int(_take["skill_at"]):
			_game.ultimates.cast()
	if frame == 0:
		print("[director] first_frame=%d" % Engine.get_frames_drawn())
	return done or _finished()


## Once, as the run starts: a take is a few seconds of an ordinary run, not a first one.
func _set_scene() -> void:
	if not _take["hints"]:
		_game._star_hint_done = true
		_game.has_moved = true
	if not _take["achievements"]:
		for connection: Dictionary in _game.achievements.unlocked.get_connections():
			_game.achievements.unlocked.disconnect(connection["callable"])
		# "技能已充满" is one of them too: every take would have it.
		for connection: Dictionary in _game.ultimates.charged.get_connections():
			_game.ultimates.charged.disconnect(connection["callable"])
	if not _take["skill_card"]:
		for connection: Dictionary in _game.ultimates.went_off.get_connections():
			_game.ultimates.went_off.disconnect(connection["callable"])
	if not _take["weather"]:
		# Puddles and hot ground hide the fight.
		for index in range(_game.spawner._events.size() - 1, _game.spawner._next_event - 1, -1):
			if _game.spawner._events[index]["kind"] == "map_event":
				_game.spawner._events.remove_at(index)
	if not _take["hud"]:
		_game.hud.visible = false


func _set_speed(frame: int) -> void:
	if frame < -SETTLE:
		if _game.state == Game.State.PLAYING:
			Engine.time_scale = SKIP_SPEED
		return
	var speed := 1.0
	for window: Array in _take["slowmo"]:
		if frame >= int(window[0]) and frame < int(window[1]):
			speed = float(window[2])
	Engine.time_scale = speed


## Along the picture's long side, so they stay in it: to the right on a wide one, above on a tall one.
func _bring_bosses() -> void:
	var half := _game.view_half()
	var ahead := Vector2(half.x * 0.68, -20.0) if half.x >= half.y else Vector2(0.0, -half.y * 0.5)
	var types: Array = _take["boss"]
	for i in types.size():
		# Side by side, across the way they come from.
		var spread := (i - (types.size() - 1) / 2.0) * 46.0
		var across := Vector2(0.0, spread) if half.x >= half.y else Vector2(spread, 0.0)
		_bosses_in.append(_game.spawn_enemy(types[i], _game.player.position + ahead + across))


func _finished() -> bool:
	if _played < int(_take["warmup"]) + int(_take["frames"]):
		return false
	print("[director] last_frame=%d" % Engine.get_frames_drawn())
	Engine.time_scale = 1.0
	quit()
	return true


## The bot turns at once, which reads as a twitch on film: eased, as a thumb would. And it keeps a
## boss in the picture: level with it across the picture's short side, and within BOSS_NEAR.
func _steer() -> Vector2:
	var steer: Vector2 = super()
	var half := _game.view_half()
	for boss in _bosses_in:
		if not is_instance_valid(boss) or boss.dead:
			continue
		var to_boss := boss.position - _game.player.position
		var across := Vector2(0.0, to_boss.y) if half.x >= half.y else Vector2(to_boss.x, 0.0)
		steer += across.limit_length(40.0) / 40.0
		if to_boss.length() > BOSS_NEAR:
			steer += to_boss.normalized() * 2.0
		break
	_heading = _heading.lerp(steer.limit_length(1.0), 1.0 / maxf(float(_take["ease"]), 1.0))
	return _heading.limit_length(1.0)


## The take's weapons rather than every one there is (the smoke test's --all-weapons calls this).
func _grant_all_weapons() -> void:
	for weapon_id: String in _take["weapons"]:
		var weapon := _game.player.get_weapon(weapon_id)
		if weapon == null:
			weapon = Upgrades.create_weapon(weapon_id)
			_game.player.add_weapon(weapon)
		while weapon.level < int(_take["weapons"][weapon_id]):
			# A job's own weapon takes its two directions in turn, as the smoke test's does.
			weapon.level_up(("a" if weapon.branch_a <= weapon.branch_b else "b") if Upgrades.BRANCHES.has(weapon_id) else "")
		if (_take["evolved"] as Array).has(weapon_id):
			weapon.evolve()
	_game.inventory_changed.emit()


## Nothing to pick up or stand in, and no plane bringing it: their labels crowd a close shot, and
## every take would have the same banner across it.
func _clear_errands() -> void:
	_game.city._deliveries.clear()
	if _game.city._plane != null:
		_game.city._plane.queue_free()
		_game.city._plane = null
	for index in range(_game.map_objects.things().size() - 1, -1, -1):
		_game.map_objects._remove(index)
