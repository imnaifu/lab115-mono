extends SceneTree
## Plays a run with a simple bot (dodges nearby enemies, picks random upgrades) and prints a
## summary. Exits with code 1 if the run broke a basic invariant.
##
##   godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=120
##
## Options: --seconds=N (game seconds to simulate), --god (player can't die), --die-at=N (kill
## the player at N seconds to reach the end screen), --restart-at=N (press restart at N
## seconds; the run then continues in the fresh scene), --shots=DIR --shot-every=N (save a
## screenshot every N game seconds, plus the title, the first level-up panel and the end
## screen; needs a window, so drop --headless), --pause-at=N (open the pause screen at N
## seconds and screenshot it), --window=WxH (window size, e.g. 405x720 to see a phone held upright),
## --lang=zh|en (UI language for this run, instead of the saved or system one),
## --teleport=X,Y (start the run at that world position, to look at a district),
## --corner=SECONDS (with --shots and --all-weapons, set the screensaver's corner blast off then and
## screenshot the frames after it),
## --handheld (behave as on a phone, e.g. with --window=405x720 to see it held upright),
## --orientation=portrait|landscape (a phone's Settings choice for this run, not saved),
## --sound (play the sound effects and music; off by default, since nobody listens to a test run
## and streams still playing when it quits are reported as leaked),
## --all-weapons=N (start with every weapon at level N and take only perks at level-ups, to
## compare the weapons' damage share in the report), --perks=id:level,... (start with those
## passives, e.g. --perks=standup:5,cost_cut:5), --boss=type,... (bring those enemy types in
## next to the player at the start, e.g. --boss=deadline,pie_boss to watch their attacks),
## --boss-hp=S (those bosses come in with that share of their health, e.g. --boss-hp=0.49 to see
## a double go straight into its second phase, BossKits.PHASE_TWO_HEALTH),
## --from=M (start the run at minute M, as 测试模式 does; --seconds still counts from the start),
## --weather (start the map's weather as the run starts, as 测试模式's 天气 button does),
## --share (with --shots, also render the end screen's result image into the shots directory, or
## with --pause-at the pause screen's run-so-far image),
## --only-perks (at level-ups take a passive whenever one is offered, so the run shows what the
## starting weapon alone does), --hold-hp=R (keep the player's health at that share of the maximum, e.g. 0.2 to look at the
## low-health bar; they can't die), --job=coder|pm|designer|ops|data_scientist (play as that job; not saved), --evolve (start with every weapon the job can carry evolved,
## to look at the evolutions),
## --company=<id> (0.9.0): the player's company (a Companies id), as if picked.
## --avatar=CODE (0.9.2): the player's face (a 头像码, e.g. n1:3.5.12.2.7.0.33.0.0.0.2.1), in memory
## only, for the pages that show it (the title's 个人 chip).
## --pick-tab=N (0.10.1, with --collection=6): the company list's tab N rather than the player's own.
## --collection=6 (0.9.0): the 入职 page with the list of companies over it.
## --collection=0|2|3 (with --shots, also screenshot a page from home, .96: 0 成就, 2 个人, 3 历史战绩; 1 was 打卡
## until 0.4.0 and is 成就 again now; 3 个人 · 战绩 and 4 个人 · 图鉴 until 0.4.4, when 个人 became one
## page; one 收藏 page with 打卡 / 成就 / 图鉴 / 战绩 tabs until .96; 5 the 入职 page, 0.8.11),
## --board (with --shots, also screenshot the title's 排行榜 page, .89),
## --sample-totals (fill the save's totals, in memory only, with long numbers, and since 0.9.1 the
## 最高职级 and three kept runs, e.g. with --collection=2 to see the 个人 page hold them, 0.8.10),
## --luck=N
## (start with that much luck, to see rarer cards), --card=ID (take that 规则卡, Rules.CARDS, 0.4.5:
## it is put among the day's three; the bot takes a random one of them otherwise; none for no card
## at all, the run starting straight away), --day-weapon=ID (start with that shared weapon as the
## 今日武器 instead of the day's, 0.13.0; none for none: the job's weapon alone; --rule=ID played a
## 今日规则 0.4.5–0.12.1), --cloud=local|<url>
## (connect the cloud save to that Nakama server, as the web build does), --save-page (with
## --shots, also screenshot the settings and the 云存档 page; with --cloud, synced and with a
## 存档码), --keep-page (0.10.4, with --collection and --save-page: the page from home stays open
## under the settings and the 云存档 page, as when the player opens them from it: nothing of it may
## show through). --stamps, --revives, --decline-revive, --salary and --meta=full went with 局外成长 in
## 0.4.0 (every run starts the same). Progress (成就, 图鉴) is kept in memory only, and so is the
## cloud save's device id: a bot run never touches the save.

## Overlays pop in with a short animation; screenshots wait this many frames for it to settle.
const OVERLAY_SETTLE_FRAMES := 20
## The longest a parcel can ride the banner plane before it's let go (0.8.11): one crossing of the
## widest screen with the plane, rope and longest banner, at BannerPlane.SPEED, with room to spare.
const PLANE_RIDE_MOST := 14.0
## The result screen's rows pop in one after another, and its board line waits on the server: its
## shot waits longer.
const END_SETTLE_FRAMES := 90
## Run times (seconds) at which the report notes the player's level.
const REPORT_TIMES := [60, 180, 300, 450, 600]

var _game: Game
var _frames := 0
var _max_frames := 120 * 60
var _god := false
var _shot_dir := ""
var _shot_every_frames := 0
var _upgrades_taken := 0
var _peak_enemies := 0
var _wander_angle := 0.0
var _started_usec := 0
var _die_at := -1.0
var _restart_at := -1.0
var _restarts := 0
## --clock-out-at=SECONDS (0.12.1): the pause screen's 早退 / 下班 pressed then; the run ends on the
## result screen, as RunHistory.ENDINGS says (left_early before 10:00, clocked_out in 加班).
var _clock_out_at := -1.0
var _clock_out_frames := -1
var _clock_out_problem := ""
## The run's weather and bosses as the restart came (0.4.3, 今日局): the fresh run must draw the same.
var _plan_before_restart := ""
## --staff=COMPANY (0.10.0, with --board=company): that company's own list (厂内榜) on the 大厂 tab.
## --board=total: the 排行榜 page's 总榜 tab rather than the day's (0.4.3); --board=company: its 大厂
## tab (0.9.0).
var _board_total := false
var _board_company := false
var _level_up_frames := 0
var _end_frames := 0
var _level_up_shot_taken := false
## The 规则卡 panel (0.4.5) screenshotted, and the frames it has been open.
var _rules_shot_taken := false
var _rules_frames := 0
## 刷新 (.96), checked once, at the first level-up where the job's own pair is due: what went wrong
## ("" when fine), and whether it ran at all.
var _reroll_problem := ""
var _reroll_checked := false
var _title_frames := 0
var _pause_at := -1.0
var _pause_frames := 0
var _pause_shot_taken := false
var _lang := ""
var _teleport: Variant = null
var _all_weapons_level := 0
var _perks := PackedStringArray()
var _bosses := PackedStringArray()
var _boss_hp_share := 1.0
## The boss attacks seen this run, by shape (Game.boss_move), and the bosses that reached their
## second phase: the report shows a double's both attacks coming and its phase two.
var _boss_moves := {}
## Every cut-in of the run: [art, the run's clock then] (0.12.0: the 10:00 boss's comes after 加班's).
var _cut_ins := []
var _summoned: Array[Enemy] = []
var _from_minute := 0
var _weather := false
var _luck := 0.0
var _share := false
var _hold_hp := -1.0
var _only_perks := false
var _evolve := false
## Melee jobs' bots only step away from enemies right on top of them, so their swings land.
var _avoid_radius := 70.0
var _share_started := false
var _share_saved := false
## The 成就 / 个人 tab to screenshot at the title, or -1; and frames it has been open.
var _collection_tab := -1
var _corner_at := -1.0
## --rush=SECONDS: the 茶水间's lift given at that time, to see its trail in the shots (0.8.19).
var _rush_at := -1.0
var _corner_frames := 0
var _collection_frames := 0
var _board_page := false
## --pick-tab=N (0.10.1, with --collection=6): which of the company list's tabs is shown.
var _pick_tab := -1
## --staff=COMPANY: the company whose own list the 大厂 tab's screenshot shows (厂内榜, 0.10.0).
var _board_staff := ""
var _board_frames := 0
var _save_page := false
## --keep-page: the --collection page stays open under what is shot after it.
var _keep_page := false
var _save_page_frames := 0
## Player level when each REPORT_TIMES second was reached, for comparing pacing between builds.
var _levels_at := {}
var _worst_frame_ms := 0.0
var _last_frame_usec := 0


func _initialize() -> void:
	Settings.overrides["sound"] = false
	Settings.overrides["music"] = false
	# Chinese unless --lang says otherwise: since 0.5.11 the game goes by the device's language
	# when none was picked, and a test run shouldn't change with the machine it runs on.
	Settings.overrides["language"] = "zh"
	Progress.to_disk = false
	if OS.get_cmdline_user_args().has("--sample-totals"):
		# Long ones: 3 digits of days, 100+ hours, a 5-digit total (个人, 0.8.10).
		Progress.set_stat("days", range(20000, 20123))
		Progress.set_stat("worked", 123 * 3600 + 45 * 60)
		Progress.set_stat("longest", 59 * 60 + 59)
		Progress.set_stat("kills", 98765)
		Progress.set_stat("most_kills", 4321)
		Progress.set_stat("best_score", 123450)
		Progress.set_stat("runs", 456)
		# And 个人's 最高职级 and latest runs (0.9.1): three kept runs, the longest not the newest.
		Progress.set_stat("top_level", 52)
		Progress.add_run("sample01", {"at": 1797300000, "day": 20801, "job": "coder", "result": "died", "seconds": 312, "score": 10240,
			"level": 14, "kills": 420, "killer": "bug", "damage": [], "weapons": [], "passives": [], "evolved": []})
		# Gone down in 加班 (0.12.0): 累倒 since 0.12.1, its killer in the details.
		Progress.add_run("sample02", {"at": 1797290000, "day": 20801, "job": "coder", "result": "overtime", "seconds": 694, "score": 123450,
			"level": 52, "kills": 4321, "killer": "pie_boss", "damage": [], "weapons": [], "passives": [], "evolved": []})
		# Left in 加班: 下班 (0.12.1).
		Progress.add_run("sample03", {"at": 1797280000, "day": 20800, "job": "coder", "result": "quit", "seconds": 754,
			"level": 31, "kills": 1820, "killer": "", "damage": [], "weapons": [], "passives": [], "evolved": []})
		# The other two of 0.12.1's endings, for 历史战绩's page: left early, and out of time.
		Progress.add_run("sample04", {"at": 1797270000, "day": 20800, "job": "coder", "result": "quit", "seconds": 205, "score": 6120,
			"level": 9, "kills": 260, "killer": "bug", "damage": [], "weapons": [], "passives": [], "evolved": []})
		Progress.add_run("sample05", {"at": 1797260000, "day": 20799, "job": "coder", "result": "full", "seconds": 1200, "score": 154210,
			"level": 60, "kills": 9876, "killer": "", "damage": [], "weapons": [], "passives": [], "evolved": []})
	for arg in OS.get_cmdline_user_args():
		var value := arg.get_slice("=", 1)
		if arg.begins_with("--seconds="):
			_max_frames = int(float(value) * 60.0)
		elif arg == "--god":
			_god = true
		elif arg.begins_with("--shots="):
			_shot_dir = value
		elif arg.begins_with("--shot-every="):
			_shot_every_frames = int(float(value) * 60.0)
		elif arg.begins_with("--die-at="):
			_die_at = float(value)
		elif arg.begins_with("--restart-at="):
			_restart_at = float(value)
		elif arg.begins_with("--clock-out-at="):
			_clock_out_at = float(value)
		elif arg.begins_with("--pause-at="):
			_pause_at = float(value)
		elif arg.begins_with("--lang="):
			_lang = value
		elif arg == "--handheld":
			Device.force_handheld = true
		elif arg.begins_with("--orientation="):
			Settings.overrides["orientation"] = value
		elif arg == "--sound":
			Settings.overrides.erase("sound")
			Settings.overrides.erase("music")
		elif arg.begins_with("--all-weapons="):
			_all_weapons_level = clampi(int(value), 1, Upgrades.MAX_LEVEL)
		elif arg.begins_with("--perks="):
			_perks = value.split(",")
		elif arg.begins_with("--boss="):
			_bosses = value.split(",")
		elif arg.begins_with("--boss-hp="):
			_boss_hp_share = clampf(float(value), 0.01, 1.0)
		elif arg.begins_with("--from="):
			_from_minute = int(value)
		elif arg == "--weather":
			_weather = true
		elif arg == "--share":
			_share = true
		elif arg.begins_with("--seed="):
			# 今日局 (0.4.3): draw the run from this text instead of the day's seed; "random" for a
			# seed of its own, as every run had before.
			Settings.overrides["seed"] = value
		elif arg.begins_with("--day="):
			# The day (days since 1970-01-01 UTC) instead of today's: its job and seed (the date's).
			Settings.overrides["day"] = int(value)
		elif arg.begins_with("--card="):
			Settings.overrides["card"] = value
		elif arg.begins_with("--day-weapon="):
			Settings.overrides["day_weapon"] = value
		elif arg.begins_with("--job="):
			Settings.overrides["job"] = value
			if Upgrades.WEAPONS[Jobs.data(value)["weapon"]]["type"] == "melee":
				_avoid_radius = 35.0
		elif arg == "--only-perks":
			_only_perks = true
		elif arg.begins_with("--hold-hp="):
			_hold_hp = clampf(float(value), 0.01, 1.0)
		elif arg == "--evolve":
			_evolve = true
		elif arg == "--board" or arg.begins_with("--board="):
			# --board=total for the 总榜 tab (0.4.3), the day's otherwise.
			_board_page = true
			_board_total = value == "total"
			# --board=company for the 大厂 tab (0.9.0).
			_board_company = value == "company"
		elif arg.begins_with("--corner="):
			_corner_at = float(value)
		elif arg.begins_with("--rush="):
			_rush_at = float(value)
		elif arg.begins_with("--collection="):
			_collection_tab = int(value)
		elif arg == "--save-page":
			_save_page = true
		elif arg == "--keep-page":
			_keep_page = true
		elif arg.begins_with("--pick-tab="):
			_pick_tab = int(value)
		elif arg.begins_with("--staff="):
			_board_staff = value
		elif arg.begins_with("--avatar="):
			# The player's face (a 头像码), in memory only, for the pages that show it.
			Progress.set_profile("avatar", "1:%s" % value)
		elif arg.begins_with("--company="):
			# The player's company (0.9.0, Companies), for the pages and the 战绩图 that show it.
			Companies.save_mine(value)
		elif arg.begins_with("--luck="):
			_luck = float(value)
		elif arg.begins_with("--cloud="):
			Cloud.server_override = Cloud.LOCAL if value == "local" else value
		elif arg.begins_with("--teleport="):
			_teleport = Vector2(float(value.get_slice(",", 0)), float(value.get_slice(",", 1)))
		elif arg.begins_with("--window="):
			var dimensions := value.split("x")
			DisplayServer.window_set_size(Vector2i(int(dimensions[0]), int(dimensions[1])))
	# Load it as the current scene, like a real launch, so restart's scene reload works.
	change_scene_to_file("res://scenes/main.tscn")
	_started_usec = Time.get_ticks_usec()


func _process(_delta: float) -> bool:
	# Scene changes land a frame late; wait for the (new) Game to be in place.
	if _game == null or current_scene != _game:
		_game = current_scene as Game
		if _game == null:
			return false
		if _lang != "":
			Lang.apply(_lang)
	_frames += 1
	if _restart_at >= 0.0 and _restarts == 0 and _game.elapsed >= _restart_at:
		_restarts += 1
		print("[smoke] restarting at %.1fs" % _game.elapsed)
		_plan_before_restart = _plan_text()
		_game.restart()
		return false
	# 早退 / 下班 (0.12.1): pause, let the pause screen build, press the button it shows by then.
	if _clock_out_at >= 0.0 and _clock_out_frames < 0 and _game.state == Game.State.PLAYING and _game.elapsed >= _clock_out_at:
		_clock_out_frames = 0
		_game.set_paused(true)
		return false
	if _clock_out_frames >= 0 and _game.state == Game.State.PAUSED:
		_clock_out_frames += 1
		if _clock_out_frames < 3:
			return false
		var label := "下班" if _game.lasted_shift() else "早退"
		var button := _button_with(_game.hud._pause_holder, label)
		if button == null:
			_clock_out_problem = "no %s on the pause screen at %.1f s" % [label, _game.elapsed]
			_game.clock_out()
		else:
			print("[smoke] pressing %s at %.1fs" % [label, _game.elapsed])
			button.pressed.emit()
		return false
	match _game.state:
		Game.State.TITLE:
			if _shot_dir != "":
				_title_frames += 1
				if _title_frames < OVERLAY_SETTLE_FRAMES:
					return false
				if _title_frames == OVERLAY_SETTLE_FRAMES:
					_save_shot("title")
				if _collection_tab >= 0:
					if _collection_frames == 0:
						if _collection_tab < 2:
							_game.hud._open_awards(_collection_tab)
						elif _collection_tab == 3:
							# 历史战绩 (0.8.17) with two made-up runs, the newer one opened. They go into
							# this machine's save: for the Docker screenshots, whose save is thrown away.
							Progress.add_run("test0001", {"at": 1797200000, "day": 20800, "job": "coder", "result": "died", "seconds": 754,
								"level": 31, "kills": 1820, "killer": "bug", "card": "", "day_weapon": "", "turn": 1,
								"damage": [["enter", 46], ["screensaver", 31], ["drone", 15], ["scapegoat", 8]],
								"weapons": [["enter", 7], ["screensaver", 5], ["drone", 3], ["outsource", 2]], "passives": [["might", 3], ["armor", 2]], "evolved": []})
							Progress.add_run("test0002", {"at": 1797100000, "day": 20799, "job": "ops", "result": "quit", "seconds": 312,
								"level": 14, "kills": 420, "killer": "", "damage": [["firewall", 100]], "weapons": [["firewall", 4]], "passives": [], "evolved": []})
							_game.hud._history_open["test0001"] = true
							_game.hud._open_history()
						elif _collection_tab == 5:
							# The 入职 page, its 工牌 at its biggest (0.8.11).
							_game.hud._open_avatar_page("join")
						elif _collection_tab == 6:
							# The 入职 page with the list of companies over it (0.9.0).
							_game.hud._open_avatar_page("join")
							_game.hud._pick_company(_game.hud._avatar_company, func(_id: String) -> void: pass, _pick_tab)
						else:
							_game.hud._open_profile()
					_collection_frames += 1
					if _collection_frames < OVERLAY_SETTLE_FRAMES:
						return false
					_save_shot("collection")
					if not _keep_page:
						_game.hud._collection_open = false
						_game.hud._avatar_open = false
					_collection_tab = -1
				if _board_page:
					# With a server (--cloud), the board once signed in: it can't be read before.
					if Cloud.server_override != "" and not Leaderboard.online():
						return false
					if _board_frames == 0:
						_game.hud._open_board()
						if _board_total:
							_game.hud._board_which = Leaderboard.BOARD_TOTAL
							_game.hud._board_answer = {}
							_game.hud._open_board()
						elif _board_company:
							_game.hud._board_which = Leaderboard.BOARD_COMPANY
							_game.hud._board_answer = {}
							_game.hud._board_staff = _board_staff
							_game.hud._open_board()
					_board_frames += 1
					if _board_frames < OVERLAY_SETTLE_FRAMES:
						return false
					_save_shot("board")
					_game.hud._board_open = false
					_board_page = false
				if _save_page:
					_save_page_frames += 1
					if _save_page_frames == 1:
						_game.hud._open_settings()
					# The settings wait for the cloud save to connect; the page after them for its
					# 存档码 to be made. Up to about 10 seconds each.
					var cloud := Cloud.shared()
					var waiting := cloud != null and (cloud.status == Cloud.Status.CONNECTING or _game.hud._save_busy \
						or (_game.hud._save_open and cloud.status == Cloud.Status.SYNCED and cloud.code.is_empty()))
					if _save_page_frames < OVERLAY_SETTLE_FRAMES or (waiting and _save_page_frames < 600):
						return false
					if not _game.hud._save_open:
						_save_shot("settings")
						_game.hud._open_save_page()
						_save_page_frames = 1
						return false
					_save_shot("save")
					_game.hud._close_save_page()
					_game.hud._close_settings()
					_save_page = false
			_game.start_run()
			if _teleport != null:
				_game.player.position = _teleport
			_game.player.luck += _luck
			if _all_weapons_level > 0 or _evolve:
				_grant_all_weapons()
			for perk in _perks:
				for i in int(perk.get_slice(":", 1)):
					_game.upgrades.apply({"kind": "passive", "id": perk.get_slice(":", 0)})
			if not _perks.is_empty():
				_game.inventory_changed.emit()
			if _from_minute > 0:
				_game._fast_forward(_from_minute)
			_game.boss_move.connect(func(form: String) -> void: _boss_moves[form] = _boss_moves.get(form, 0) + 1)
			_game.cut_in.connect(func(art: String, _title: String, _line: String) -> void: _cut_ins.append([art, _game.elapsed]))
			for i in _bosses.size():
				var side := Vector2.from_angle(TAU * i / _bosses.size()) * 110.0
				var boss := _game.spawn_enemy(_bosses[i], _game.player.position + side)
				boss.hp = boss.max_hp * _boss_hp_share
				_summoned.append(boss)
			if _weather:
				_game.test_weather()
		Game.State.PAUSED:
			if _pause_at >= 0.0 and not _pause_shot_taken and _shot_dir != "":
				_pause_frames += 1
				if _pause_frames < OVERLAY_SETTLE_FRAMES:
					return false
				_save_shot("pause")
				_pause_shot_taken = true
			if _share and _pause_at >= 0.0 and _shot_dir != "" and DisplayServer.get_name() != "headless":
				if not _share_started:
					_share_started = true
					_game.hud._make_share_image()
					return false
				if _game.hud._sharing:
					return false
				if not _share_saved:
					_share_saved = true
					DirAccess.copy_absolute(ProjectSettings.globalize_path("user://share_card.png"), "%s/shot_share_pause.png" % _shot_dir)
					print("[smoke] saved %s/shot_share_pause.png" % _shot_dir)
			# The window losing focus pauses the game too; a bot run should carry on.
			_game.set_paused(false)
		Game.State.LEVEL_UP when _game.rule_offer:
			# The 规则卡 before the run (0.4.5): --card's, or a random one of the three.
			if _shot_dir != "" and not _rules_shot_taken:
				_rules_frames += 1
				if _rules_frames < OVERLAY_SETTLE_FRAMES:
					return false
				_save_shot("rules")
				_rules_shot_taken = true
			var wanted: String = Settings.overrides.get("card", "")
			var index := _game.current_choices.find_custom(func(choice: Dictionary) -> bool: return choice["id"] == wanted)
			_game.choose_upgrade(index if index >= 0 else _pick_choice())
		Game.State.LEVEL_UP:
			if _shot_dir != "" and not _level_up_shot_taken:
				_level_up_frames += 1
				if _level_up_frames < OVERLAY_SETTLE_FRAMES:
					return false
				_save_shot("level_up")
				_level_up_shot_taken = true
			if not _reroll_checked and _game.current_choices.any(func(c: Dictionary) -> bool: return c.get("milestone", false)):
				_check_reroll()
			_game.choose_upgrade(_pick_choice())
			_upgrades_taken += 1
		Game.State.PLAYING:
			_game.player.input_override = _steer()
			if _god:
				_game.player.hp = _game.player.max_hp
			if _hold_hp > 0.0:
				_game.player.hp = _game.player.max_hp * _hold_hp
				_game.player.queue_redraw()
			if _die_at >= 0.0 and _game.elapsed >= _die_at:
				_game.player.take_damage(INF)
			if _pause_at >= 0.0 and not _pause_shot_taken and _game.elapsed >= _pause_at:
				_game.set_paused(true)
				# Without a window there is nothing to capture; just exercise the pause screen once.
				_pause_shot_taken = _shot_dir == ""
	_peak_enemies = maxi(_peak_enemies, _game.enemies.size())
	for at: int in REPORT_TIMES:
		if _game.elapsed >= at and not _levels_at.has(at):
			_levels_at[at] = _game.level
	# Without a window frames run back to back, so the gap between them is the frame's cost.
	var now_usec := Time.get_ticks_usec()
	if _last_frame_usec > 0 and _game.state == Game.State.PLAYING and _game.elapsed > 1.0:
		_worst_frame_ms = maxf(_worst_frame_ms, (now_usec - _last_frame_usec) / 1000.0)
	_last_frame_usec = now_usec

	# --corner=SECONDS: the screensaver's corner blast at that time of the run (as if a logo had hit
	# the screen's top left corner), with a shot of each of the next few frames (0.8.17).
	if _rush_at >= 0.0 and _game.state == Game.State.PLAYING and _game.elapsed >= _rush_at:
		_rush_at = -1.0
		_game.player.rush(MapObjects.PANTRY_SPEED, MapObjects.PANTRY_SECONDS)
	if _corner_at >= 0.0 and _game.state == Game.State.PLAYING and _game.elapsed >= _corner_at:
		if _corner_frames == 0:
			var half := _game.view_half()
			var logo_weapon := _game.player.get_weapon("screensaver") as BounceWeapon
			if logo_weapon != null:
				var logo := BounceWeapon.Logo.new()
				logo.position = _game.player.position - half + Vector2.ONE * 4.0
				logo_weapon._on_edge_bounce(logo, half, 12.0)
		_corner_frames += 1
		if _corner_frames in [2, 8, 16]:
			_save_shot("corner_%02d" % _corner_frames)
		if _corner_frames > 16:
			_corner_at = -1.0
	if _shot_dir != "" and _shot_every_frames > 0 and _frames % _shot_every_frames == 0:
		# Several a second get tenths in their names, or they would overwrite each other.
		_save_shot("%03ds" % floori(_game.elapsed) if _shot_every_frames >= 60 else "%05.1fs" % _game.elapsed)
	if _game.state == Game.State.ENDED and _shot_dir != "":
		_end_frames += 1
		if _end_frames < END_SETTLE_FRAMES:
			return false
		if _end_frames == END_SETTLE_FRAMES:
			_save_shot("end")
		if _share and DisplayServer.get_name() != "headless":
			if not _share_started:
				_share_started = true
				_game.hud._make_share_image()
				return false
			if _game.hud._sharing:
				return false
			DirAccess.copy_absolute(ProjectSettings.globalize_path("user://share_card.png"), "%s/shot_share.png" % _shot_dir)
			print("[smoke] saved %s/shot_share.png" % _shot_dir)
	if _game.state == Game.State.ENDED or _frames >= _max_frames:
		quit(_report())
		return true
	return false


## Blends three urges: run from close enemies (weighted by proximity), drift toward the
## nearest pickup, and slowly circle so the bot keeps covering new ground.
func _steer() -> Vector2:
	var player := _game.player
	var away := Vector2.ZERO
	for enemy in _game.query_enemies(player.position, _avoid_radius):
		var offset := player.position - enemy.position
		away += offset / maxf(offset.length_squared(), 1.0)
	_wander_angle += 0.004
	var steer := Vector2.from_angle(_wander_angle) * 0.5
	if away.length_squared() > 0.000001:
		steer += away.normalized() * 2.0
	var nearest_pickup: Pickup = null
	var best_distance_sq := 160.0 * 160.0
	for pickup in _game.pickups:
		var distance_sq := pickup.position.distance_squared_to(player.position)
		if distance_sq < best_distance_sq:
			best_distance_sq = distance_sq
			nearest_pickup = pickup
	if nearest_pickup != null:
		steer += (nearest_pickup.position - player.position).normalized()
	return steer.normalized()


## Every weapon the job can carry at the --all-weapons level (full level with --evolve, then
## evolved).
func _grant_all_weapons() -> void:
	var target_level := Upgrades.MAX_LEVEL if _evolve else _all_weapons_level
	for weapon_id in Upgrades.weapons_for(_game.player.job):
		var weapon := _game.player.get_weapon(weapon_id)
		if weapon == null:
			weapon = Upgrades.create_weapon(weapon_id)
			_game.player.add_weapon(weapon)
		while weapon.level < target_level:
			# A job weapon takes its two directions in turn.
			weapon.level_up(("a" if weapon.branch_a <= weapon.branch_b else "b") if Upgrades.BRANCHES.has(weapon_id) else "")
		if _evolve and Upgrades.EVOLUTIONS.has(weapon_id):
			weapon.evolve()
	_game.inventory_changed.emit()


## A random card; with --all-weapons, a perk whenever one is offered so the weapons stay level.
func _pick_choice() -> int:
	var choices := _game.current_choices
	if _all_weapons_level > 0 or _only_perks:
		for i in choices.size():
			if choices[i]["kind"] != "weapon":
				return i
	return _game.rng.randi() % choices.size()


func _save_shot(label: String) -> void:
	if DisplayServer.get_name() == "headless":
		return
	DirAccess.make_dir_recursive_absolute(_shot_dir)
	var path := "%s/shot_%s.png" % [_shot_dir, label]
	root.get_texture().get_image().save_png(path)
	print("[smoke] saved %s" % path)


func _report() -> int:
	var weapon_levels := PackedStringArray()
	for weapon in _game.player.weapons:
		weapon_levels.append("%s:%d%s" % [weapon.id, weapon.level, "*" if weapon.evolved else ""])
	var passive_levels := PackedStringArray()
	for passive_id: String in _game.upgrades.passive_levels:
		passive_levels.append("%s:%d" % [passive_id, _game.upgrades.passive_levels[passive_id]])
	var wall_ms := (Time.get_ticks_usec() - _started_usec) / 1000.0
	print("[smoke] job=%s map=%s" % [_game.player.job, Maps.current_id])
	print("[smoke] jobs open=%s" % [Jobs.open_jobs()])
	print("[smoke] daily day=%d (%s) seed=%s job of the day=%s" % [Daily.today(), Daily.date_text(), Daily.seed_text(),
		Daily.job()])
	print("[smoke] day_weapon=%s card=%s (on offer %s) might=%.2f max_hp=%.0f speed=%.1f weapons=%d/%d" % [_game.day_weapon,
		_game.rules.card, ",".join(Rules.card_ids()), _game.player.might, _game.player.max_hp, _game.player.move_speed,
		_game.player.weapons.size(), _game.upgrades.weapon_limit()])
	print("[smoke] result=%s elapsed=%.1fs level=%d kills=%d upgrades=%d peak_enemies=%d hp=%.0f/%.0f" % [
		_outcome(), _game.elapsed, _game.level, _game.kills, _upgrades_taken, _peak_enemies,
		_game.player.hp, _game.player.max_hp])
	print("[smoke] naps=%d" % _game.naps)
	# The companies on the billboards built so far: the run's language's own (City.shows_brand,
	# 0.8.8: 国内大厂 in Chinese, 海外大厂 in English; the stone signs and logos went in 0.8.11).
	# And the buildings on the lawns (0.8.11, City._place_lawn_building).
	var companies_seen := {}
	var lawn_buildings := 0
	var pending: Array[Node] = [_game]
	while not pending.is_empty():
		var node: Node = pending.pop_back()
		# Not the 2.5D view's photo studios (SubViewports with a copy of each sign they photograph).
		if node is SubViewport:
			continue
		if node is Billboard:
			var company: String = node.brand.get("text", "?")
			companies_seen[company] = companies_seen.get(company, 0) + 1
		elif node is Sprite2D and (node as Sprite2D).texture is AtlasTexture \
				and ((node as Sprite2D).texture as AtlasTexture).atlas.resource_path.begins_with(Art.BUILDING_DIR):
			lawn_buildings += 1
		pending.append_array(node.get_children())
	print("[smoke] companies seen=%s lawn buildings=%d" % [companies_seen, lawn_buildings])
	# 刷新 left against bosses down: each boss adds one (Game.BOSS_REROLLS, 0.8.7), after the
	# reroll check spent the run's own at the first milestone level-up.
	print("[smoke] rerolls left=%d bosses killed=%d luck=%.0f" % [_game.player.rerolls, _game.telemetry._bosses_killed,
		_game.player.luck])
	print("[smoke] weapons=%s passives=%s (* evolved)" % [", ".join(weapon_levels), ", ".join(passive_levels)])
	print("[smoke] last hurt by=%s" % _game.telemetry.last_hurt_by)
	# Which enemies are about at the end, by kind.
	var crowd_counts := {}
	for node in _game.entity_layer.get_children():
		if node is Enemy:
			var type_name: String = (node as Enemy).type_name
			crowd_counts[type_name] = crowd_counts.get(type_name, 0) + 1
	var crowd_parts := PackedStringArray()
	for type_name: String in crowd_counts:
		crowd_parts.append("%s:%d" % [type_name, crowd_counts[type_name]])
	print("[smoke] enemies about=%s" % ", ".join(crowd_parts))
	print("[smoke] achievements=%s" % ",".join(_game.achievements.new_ids))
	print("[smoke] boss rolls=%s" % _game.spawner.boss_rolls())
	print("[smoke] bosses killed=%d of %d, picks taken=%d (bosses and the meeting room), still owed=%d" % [
		_game.telemetry._bosses_killed, _game.telemetry._bosses_seen, _game.boss_picks, _game.queued_boss_picks])
	var uncollected_xp := 0
	for pickup in _game.pickups:
		if pickup.kind == Pickup.Kind.XP:
			uncollected_xp += pickup.value
	print("[smoke] xp left on the floor=%d (in %d pickups)" % [uncollected_xp, _game.pickups.size()])
	print("[smoke] %d frames in %.0f ms (%.2f ms/frame, worst %.1f ms)" % [_frames, wall_ms, wall_ms / _frames, _worst_frame_ms])
	var levels := PackedStringArray()
	for at: int in REPORT_TIMES:
		if _levels_at.has(at):
			levels.append("%ds:Lv%d" % [at, _levels_at[at]])
	print("[smoke] levels %s" % " ".join(levels))
	var total_damage := 0.0
	for source: String in _game.damage_by_source:
		total_damage += _game.damage_by_source[source]
	var shares := PackedStringArray()
	var sources: Array = _game.damage_by_source.keys()
	sources.sort_custom(func(a, b): return _game.damage_by_source[a] > _game.damage_by_source[b])
	for source: String in sources:
		shares.append("%s %.0f%%" % [source, 100.0 * _game.damage_by_source[source] / maxf(total_damage, 1.0)])
	print("[smoke] damage %s" % ", ".join(shares))

	var problems := PackedStringArray()
	if _peak_enemies == 0:
		problems.append("no enemies spawned")
	if _game.kills == 0:
		problems.append("no kills")
	if _game.elapsed > 30.0 and _game.level < 2:
		problems.append("never levelled up")
	# 规则卡 (0.4.5): a card from the day's three taken. 今日武器 (0.13.0): the day's (or --day-weapon's),
	# carried since the start (it may have levelled up since; --all-weapons and --evolve hand out the
	# rest anyway).
	if Settings.overrides.get("card", "") != "none" and not Rules.card_ids().has(_game.rules.card):
		problems.append("规则卡 %s isn't one of the day's %s" % [_game.rules.card, Rules.card_ids()])
	if _game.day_weapon != Daily.weapon():
		problems.append("今日武器 %s, the day's is %s" % [_game.day_weapon, Daily.weapon()])
	if _game.day_weapon != "" and _game.player.get_weapon(_game.day_weapon) == null:
		problems.append("今日武器 %s isn't carried" % _game.day_weapon)
	if _game.day_weapon != "" and not Upgrades.shared_weapons().has(_game.day_weapon):
		problems.append("今日武器 %s isn't a shared weapon" % _game.day_weapon)
	# The day's weapon comes round once in every round of the shared weapons, never two days running.
	var round_start := floori(Daily.today() / float(Upgrades.shared_weapons().size())) * Upgrades.shared_weapons().size()
	var round_weapons := range(round_start, round_start + Upgrades.shared_weapons().size()).map(func(day: int) -> String: return Daily.weapon_for(day))
	if round_weapons.any(func(id: String) -> bool: return round_weapons.count(id) > 1):
		problems.append("a round of 今日武器 repeats one: %s" % [round_weapons])
	for day in range(Daily.today() - 30, Daily.today() + 30):
		if Daily.weapon_for(day) == Daily.weapon_for(day + 1):
			problems.append("今日武器 %s two days running (day %d)" % [Daily.weapon_for(day), day])
			break
	if _game.player.weapons.size() > _game.upgrades.weapon_limit():
		problems.append("%d weapons, %d allowed" % [_game.player.weapons.size(), _game.upgrades.weapon_limit()])
	# The kill check above already covers the fresh run working after a restart.
	if _restart_at >= 0.0 and _restarts == 0:
		problems.append("restart never happened")
	# How a run ends, by how and when (RunHistory.ENDINGS, 0.12.1), the kept ones from before too.
	for case: Array in [["died", 300, "laid_off"], ["died", 700, "burned_out"], ["overtime", 650, "burned_out"], ["quit", 300, "left_early"],
		["quit", 700, "clocked_out"], ["full", 600, "clocked_out"], ["full", Game.MAX_SECONDS, "all_nighter"], ["full", 3600, "all_nighter"], ["win", 700, "win"]]:
		if RunHistory.ending_of(case[0], case[1]) != case[2]:
			problems.append("%s at %d s reads %s, not %s" % [case[0], case[1], RunHistory.ending_of(case[0], case[1]), case[2]])
	if _clock_out_at >= 0.0:
		var due := "clocked_out" if _game.lasted_shift() else "left_early"
		if _clock_out_problem != "":
			problems.append(_clock_out_problem)
		if _game.state != Game.State.ENDED or not _game.left_run or _game.ending() != due:
			problems.append("clocked out at %.1f s: %s, left %s, %s" % [_clock_out_at, Game.State.keys()[_game.state], _game.left_run, _game.ending()])
		else:
			# On the result screen, its title saying so.
			var prefix := tr("下班" if due == "clocked_out" else "早退") + " · "
			var titled := _game.hud._end_holder.find_children("", "Label", true, false).any(func(label: Label) -> bool: return label.text.begins_with(prefix))
			if not titled:
				problems.append("the result screen has no %s title" % prefix)
			# And 历史战绩 lists it so (a test run leaves no trace).
			var kept: Dictionary = Progress.runs().get(_game.run_id, {})
			if not TestMode.on and _game.elapsed >= RunHistory.MIN_SECONDS and (kept.get("result", "") != "quit"
				or RunHistory.ending_of(kept.get("result", ""), float(kept.get("seconds", 0))) != due):
				problems.append("the run kept as %s" % [kept])
	# 今日局 (0.4.3): a run of the same day draws the same weather and bosses, and is the day's job.
	if _restarts > 0 and Daily.seed_text() != "random" and _plan_text() != _plan_before_restart:
		problems.append("the fresh run drew %s, the first %s" % [_plan_text(), _plan_before_restart])
	if not TestMode.on and not Settings.overrides.has("job") and _game.player.job != Daily.job():
		problems.append("played as %s on a day of %s" % [_game.player.job, Daily.job()])
	if _reroll_problem != "":
		problems.append(_reroll_problem)
	# The crowd's curve never jumps in the ten minutes (0.4.6: no 1.5 times at 10:00, a steeper climb
	# from 8:00): no 30-second step of them adds more than LATE_SPAWN_STEP.
	for step in range(1, int(Game.SHIFT_SECONDS / Spawner.SPAWN_STEP_SECONDS)):
		var at := step * Spawner.SPAWN_STEP_SECONDS
		var rise := Spawner.rate_at(at, 1.0) - Spawner.rate_at(at - Spawner.SPAWN_STEP_SECONDS, 1.0)
		if rise > Spawner.LATE_SPAWN_STEP + 0.001:
			problems.append("the crowd jumps by %.2f a second at %.0f s" % [rise, at])
			break
	# 加班 (0.12.0) is the jump: nothing before 10:00, then OVERTIME_JUMP times the health and hits
	# and OVERTIME_SPAWN times the crowd, OVERTIME_GROWTH times more every OVERTIME_STEP_SECONDS.
	var shift := Game.SHIFT_SECONDS
	var plain_rate := Spawner.SPAWN_START + Spawner.SPAWN_STEP * Spawner.LATE_SPAWN_FROM / Spawner.SPAWN_STEP_SECONDS \
		+ Spawner.LATE_SPAWN_STEP * (shift - Spawner.LATE_SPAWN_FROM) / Spawner.SPAWN_STEP_SECONDS
	if Spawner.overtime_times(shift - 0.1) != 1.0 or not is_equal_approx(Spawner.overtime_times(shift), Spawner.OVERTIME_JUMP) \
		or not is_equal_approx(Spawner.overtime_times(shift + Spawner.OVERTIME_STEP_SECONDS * 2.0), Spawner.OVERTIME_JUMP * pow(Spawner.OVERTIME_GROWTH, 2.0)):
		problems.append("加班 is ×%.2f / ×%.2f / ×%.2f at 9:59.9, 10:00, 11:00" % [Spawner.overtime_times(shift - 0.1),
			Spawner.overtime_times(shift), Spawner.overtime_times(shift + Spawner.OVERTIME_STEP_SECONDS * 2.0)])
	# How the multiplier reads after a × (the cut-in, the clock's 加班 ×2.6).
	for pair: Array in [[2.0, "2"], [2.3, "2.3"], [2.645, "2.6"], [3.0417, "3"], [9.96, "10"], [10.7, "11"]]:
		if UiKit.times_text(pair[0]) != pair[1]:
			problems.append("×%s reads ×%s, not ×%s" % [pair[0], UiKit.times_text(pair[0]), pair[1]])
	if not is_equal_approx(Spawner.hp_scale_at(shift, 1.0), (1.0 + shift / 60.0 * Spawner.HP_PER_MINUTE) * Spawner.OVERTIME_JUMP) \
		or not is_equal_approx(Spawner.rate_at(shift, 1.0), plain_rate * Spawner.OVERTIME_SPAWN):
		problems.append("at 10:00 health ×%.2f and %.2f a second" % [Spawner.hp_scale_at(shift, 1.0), Spawner.rate_at(shift, 1.0)])
	# 拆快递, 会议之王 and 午休达人 count over all runs (0.4.7): the run's share goes into the saved
	# totals when it ends (finished here when the test ran out of time rather than the run), and the
	# 成就 page shows how far along each is.
	# And 个人's 总上班时长 and 单局最多击杀 (0.8.10): the run's whole seconds added, its kills kept if
	# the most; and today among the 上班天数.
	var total_keys := ["parcels_opened", "rooms_won", "naps", "worked"]
	if not _game.achievements._finished:
		var totals_before := total_keys.map(func(key: String) -> int: return int(Progress.stat(key, 0)))
		var run_counts := [_game.map_objects.parcels_opened, _game.map_objects.rooms_won, _game.naps, floori(_game.elapsed)]
		var most_before := int(Progress.stat("most_kills", 0))
		var top_level_before := Achievements.top_level()
		_game.achievements.finish()
		# 个人's 最高职级 (0.9.1): the run's level kept if the highest.
		if Achievements.top_level() != maxi(top_level_before, _game.level):
			problems.append("top level %d, not the larger of %d and %d" % [Achievements.top_level(), top_level_before, _game.level])
		for i in total_keys.size():
			if int(Progress.stat(total_keys[i], 0)) != totals_before[i] + run_counts[i]:
				problems.append("%s total %d, not %d + %d" % [total_keys[i], int(Progress.stat(total_keys[i], 0)), totals_before[i], run_counts[i]])
		if int(Progress.stat("most_kills", 0)) != maxi(most_before, _game.kills):
			problems.append("most kills %d, not the larger of %d and %d" % [int(Progress.stat("most_kills", 0)), most_before, _game.kills])
		if not Achievements.days_worked().has(Daily.today()):
			problems.append("today isn't among the days worked")
		print("[smoke] 个人 days=%d worked=%d s most kills=%d top level=%d" % [Achievements.days_worked().size(), Achievements.worked_seconds(), Achievements.most_kills(), Achievements.top_level()])
	problems.append_array(_company_problems())
	for id: String in ["parcels_10", "rooms_all", "naps_3"]:
		if Achievements.progress(id)[1] == 0:
			problems.append("%s isn't counted across runs" % id)
	# 快递, rooms and desks come on the clock (0.4.6): none laid at the start, each kind's first at
	# its `first` and one more every `every` seconds of the run (0.4.5–0.12.1 the day's rule's; a test started
	# late skips the ones before), and a parcel gone PARCEL_WAITS after landing, so never more about
	# at once than that holds.
	var objects := _game.map_objects
	for kind: String in objects.plans:
		var plan: Dictionary = objects.plans[kind]
		var due := 0 if _game.elapsed < plan["first"] else floori((_game.elapsed - plan["first"]) / plan["every"]) + 1
		if _from_minute == 0 and absi(objects.appeared[kind] - due) > 1:
			problems.append("%d %ss came in %.0f s, %d due" % [objects.appeared[kind], kind, _game.elapsed, due])
	var parcels_about := objects.things().filter(func(thing: Dictionary) -> bool: return thing["kind"] == "parcel").size()
	# Since 0.8.11 a parcel rides the banner plane first, up to one crossing of the screen and its
	# banner (about 11 seconds sideways at BannerPlane.SPEED): PLANE_RIDE_MOST at the most.
	if parcels_about > ceili((PLANE_RIDE_MOST + MapObjects.PARCEL_DROP_WARN + MapObjects.PARCEL_WAITS) / objects.plans["parcel"]["every"]):
		problems.append("%d parcels about at once" % parcels_about)
	# The score (0.11.0) is the points of what was killed: ten at least for each, and never as many as
	# the server would turn down (its SCORE_PER_SECOND, 500 a second of the run).
	if _game.score < _game.kills * Spawner.POINTS_PER_XP or _game.score > _game.elapsed * 500.0:
		problems.append("%d points for %d kills in %.0f s" % [_game.score, _game.kills, _game.elapsed])
	if Achievements.best_score() < _game.score:
		problems.append("best score %d with %d this run" % [Achievements.best_score(), _game.score])
	# Ten minutes and the run goes on into 加班 (0.12.0; 0.11.0 ended it there), to MAX_SECONDS at
	# most: 敲钟上市 and the ten minutes' totals in at 10:00, and no job opened by it (Jobs.OPEN).
	if _game.elapsed > Game.MAX_SECONDS + 1.0:
		problems.append("the run went on to %.1f s" % _game.elapsed)
	if _game.lasted_shift() != (_game.elapsed >= Game.SHIFT_SECONDS) or _game.full_run() != (_game.elapsed >= Game.MAX_SECONDS):
		problems.append("lasted_shift %s, full_run %s at %.1f s" % [_game.lasted_shift(), _game.full_run(), _game.elapsed])
	if _game.lasted_shift():
		if not _game.overtime or _game.left_at_end < 0:
			problems.append("ten minutes up and no 加班 (left at the end %d)" % _game.left_at_end)
		if not _game.achievements._shift_counted:
			problems.append("ten minutes and their totals not in")
		if not Progress.has_achievement("ipo"):
			problems.append("ten minutes and no 敲钟上市")
		# 加班's achievements by how long it lasted, and the clock saying how tough it is so far.
		for id: String in Achievements.OVERTIME_AT:
			if _game.elapsed - Game.SHIFT_SECONDS >= Achievements.OVERTIME_AT[id] + Achievements.CHECK_GAP and not Progress.has_achievement(id):
				problems.append("%.0f s of 加班 and no %s" % [_game.elapsed - Game.SHIFT_SECONDS, id])
		if not _game.hud._shift_label.text.begins_with(tr("加班") + " ×"):
			problems.append("加班 and the clock says %s" % _game.hud._shift_label.text)
		# The 10:00 boss with its own cut-in, after 加班's (its event held while the game stood still).
		var shift_cut_ins := _cut_ins.filter(func(entry: Array) -> bool: return entry[1] >= Game.SHIFT_SECONDS and entry[1] < Game.SHIFT_SECONDS + 2.0)
		print("[smoke] cut-ins from 10:00: %s" % ", ".join(shift_cut_ins.map(func(entry: Array) -> String: return "%s@%.2f" % entry)))
		if _game.elapsed >= Game.SHIFT_SECONDS + 2.0:
			for event: Dictionary in _game.spawner._events:
				if event["kind"] != "elite" or not is_equal_approx(event["at"], Game.SHIFT_SECONDS):
					continue
				var art: String = Spawner.ENEMY_TYPES[event["type"]]["art"]
				if not _cut_ins.any(func(entry: Array) -> bool: return entry[0] == art and entry[1] >= Game.SHIFT_SECONDS):
					problems.append("the 10:00 boss (%s) came without its cut-in" % event["type"])
		if not TestMode.on and Jobs.open_jobs() != Jobs.OPEN:
			problems.append("ten minutes and jobs open beyond Jobs.OPEN: %s" % [Jobs.open_jobs()])
		# Every boss planned came (a run started later skipped the ones before).
		var skipped := range(BossKits.SLOT_AT.size()).filter(func(order: int) -> bool: return Spawner.boss_time(order) < _from_minute * 60.0).size()
		if _game.telemetry._bosses_seen < BossKits.SLOT_AT.size() - skipped:
			problems.append("only %d bosses in ten minutes" % _game.telemetry._bosses_seen)
	print("[smoke] score %d: %d down, %d bosses seen, %d still up" % [_game.score, _game.kills, _game.telemetry._bosses_seen, _game.enemies.size()])
	# The job's pair is first due at level 3 (skipped when a test starts later): past it, the check
	# must have run.
	if _game.level > 3 and _from_minute == 0 and not _reroll_checked:
		problems.append("never got to check 刷新")
	# Every boss down gives a pick (0.4.0, in place of the year-end bonus): taken, or still owed (the
	# run ended under its cut-in). One more may be on its way, its BOSS_PICK_DELAY not yet up.
	if _game.boss_picks + _game.queued_boss_picks + 1 < _game.telemetry._bosses_killed:
		problems.append("%d bosses down but only %d picks" % [_game.telemetry._bosses_killed, _game.boss_picks + _game.queued_boss_picks])
	# The two kinds (0.8.9): a single has one attack, a double two of two kinds; every boss's own
	# numbers are its kind's first one's (a single the 2:00 one's, a double the 8:00 one's), and the
	# singles' shapes all differ, as do the doubles' pairs.
	var shapes := {}
	for kind_ids: Array in [BossKits.SINGLES, BossKits.DOUBLES]:
		for boss_id: String in kind_ids:
			var attacks: Array = BossKits.KITS[boss_id]["attacks"]
			var double := kind_ids == BossKits.DOUBLES
			if attacks.size() != (2 if double else 1) or (double and attacks[0]["kind"] == attacks[1]["kind"]):
				problems.append("%s has the wrong attacks for its kind" % boss_id)
			var shape := "+".join(attacks.map(func(attack: Dictionary) -> String: return attack["form"]))
			if shapes.has(shape):
				problems.append("%s attacks as %s does" % [boss_id, shapes[shape]])
			shapes[shape] = boss_id
			var data: Dictionary = Spawner.ENEMY_TYPES[boss_id]
			var stats: Dictionary = BossKits.SLOT_STATS[BossKits.DOUBLE_ORDER if double else 0]
			if Spawner.points_of(boss_id) != (2000 if double else 1000):
				problems.append("%s is worth %d points" % [boss_id, Spawner.points_of(boss_id)])
			if data["hp"] != stats["hp"] or data["speed"] != stats["speed"] or data["damage"] != stats["damage"] or data["xp"] != stats["xp"]:
				problems.append("%s isn't as its kind's first (BossKits.SLOT_STATS)" % boss_id)
	if BossKits.KITS.size() != BossKits.SINGLES.size() + BossKits.DOUBLES.size():
		problems.append("a boss kit is neither a single nor a double")
	# The run's draws (.99): the weather one of the maps', each boss one of its slot's.
	var weathers := Maps.weathers().map(func(weather: Dictionary) -> String: return weather["id"])
	if not weathers.has(_game.spawner.weather["id"]):
		problems.append("weather %s isn't any map's" % _game.spawner.weather["id"])
	# The run's bosses (0.8.9): one every 2 minutes (Spawner.boss_time) while the run
	# lasts, to MAX_SECONDS (0.12.0), singles but for the 8:00 one (0.11.0) and those in 加班, each as
	# strong as its place (BossKits.strength; 加班's as the 8:00 one), none twice in the ten minutes,
	# never the same as the last of its kind, no two singles in a row of the same attack kind.
	var planned: Array = _game.spawner._events.filter(func(event: Dictionary) -> bool: return event["kind"] == "elite")
	var order_text := PackedStringArray()
	if Spawner.boss_time(planned.size()) < Game.MAX_SECONDS or Spawner.boss_time(planned.size() - 1) >= Game.MAX_SECONDS:
		problems.append("%d bosses planned to %.0f s" % [planned.size(), Game.MAX_SECONDS])
	var last_single := ""
	var last_double := ""
	for order in planned.size():
		var event: Dictionary = planned[order]
		var in_overtime: bool = event["at"] >= Game.SHIFT_SECONDS
		order_text.append(event["type"])
		if not is_equal_approx(event["at"], Spawner.boss_time(order)):
			problems.append("boss %d at %.0f s, not %.0f" % [order, event["at"], Spawner.boss_time(order)])
		if BossKits.is_double(event["type"]) != (order == BossKits.DOUBLE_ORDER or in_overtime):
			problems.append("boss %d (%s) is the wrong kind" % [order, event["type"]])
		if event.get("stats", {}) != BossKits.strength(order, in_overtime) or event.get("extra", false) != in_overtime:
			problems.append("boss %d (%s) isn't as strong as its place" % [order, event["type"]])
		if not in_overtime and order_text.slice(0, order).has(event["type"]):
			problems.append("boss %s comes twice" % event["type"])
		if BossKits.is_double(event["type"]):
			if event["type"] == last_double:
				problems.append("double %s twice in a row" % event["type"])
			last_double = event["type"]
		if not BossKits.is_double(event["type"]):
			if last_single != "" and BossKits.kind_of(event["type"]) == BossKits.kind_of(last_single):
				problems.append("two %s singles in a row (%s, %s)" % [BossKits.kind_of(event["type"]), last_single, event["type"]])
			last_single = event["type"]
	print("[smoke] boss order=%s" % ",".join(order_text.slice(0, 10)))
	if not _summoned.is_empty():
		var phases := PackedStringArray()
		for boss: Enemy in _summoned:
			if is_instance_valid(boss):
				phases.append("%s:%s" % [boss.type_name, "二阶段" if boss.phase_two else "一阶段"])
		print("[smoke] boss moves=%s summoned=%s" % [_boss_moves, ", ".join(phases)])
	print("[smoke] weather=%s parcels opened=%d of %d come down rooms won/lost=%d/%d of %d desks %d" % [_game.spawner.weather["id"],
		_game.map_objects.parcels_opened, _game.map_objects.appeared["parcel"], _game.map_objects.rooms_won, _game.map_objects.rooms_lost,
		_game.map_objects.appeared["room"], _game.map_objects.appeared["desk"]])
	if not problems.is_empty():
		printerr("[smoke] FAIL: %s" % ", ".join(problems))
		return 1
	print("[smoke] OK")
	return 0


func _outcome() -> String:
	if _game.state != Game.State.ENDED:
		return "timeout"
	# Left from the pause screen (0.12.1).
	if _game.left_run:
		return _game.ending()
	# Only MAX_SECONDS ends it by itself (Game.full_run, 0.12.0; ten minutes in 0.11.0, the full hour
	# 0.3.0–0.10.11).
	if _game.full_run():
		return "full_run"
	# Every other run ends going down since 0.4.1 ("victory" for one past 10:00 0.3.29–0.4.0), in 加班
	# or before it (0.12.0).
	return "overtime" if _game.lasted_shift() else "died"


## The words on every button under `root`, as set (before translation).
func _button_texts(root: Node) -> Array:
	return root.find_children("", "Button", true, false).map(func(button: Button) -> String: return button.text)


## The button under `root` that says `text`, or null.
func _button_with(root: Node, text: String) -> Button:
	for button: Button in root.find_children("", "Button", true, false):
		if button.text == text:
			return button
	return null


## 大厂榜 (0.9.0, Companies): every 大厂 and the two more to pick from, each once and with a name, the
## language's own first; one picked is kept and shown (the 换头像 page, the list with every company
## on it and a tap picking one, the 战绩图's facts, the 大厂 tab's lines and the result screen's
## line from a server's answer). The save is put back as it was.
func _company_problems() -> Array:
	var found := []
	var hud := _game.hud
	var kept: Variant = Progress.profile("company", "")
	var listed: Array = Companies.all()
	var seen := {}
	for id: String in listed:
		seen[id] = true
		if Companies.name_of(id).is_empty():
			found.append("company %s has no name" % id)
	var listed_due := BayArea.BRANDS.size() + Companies.EXTRA.size() + Companies.MORE.size()
	if listed.size() != listed_due or seen.size() != listed.size():
		found.append("%d companies listed (%d different), not %d" % [listed.size(), seen.size(), listed_due])
	# The list's tabs (0.10.1) hold every company between them, each once.
	var tabbed := 0
	for group: String in Companies.groups():
		tabbed += Companies.in_group(group).size()
	if tabbed != listed.size():
		found.append("the list's tabs hold %d companies of %d" % [tabbed, listed.size()])
	if not (BayArea.BRANDS_BY_LANGUAGE[Lang.current()] as Array).has(listed[0]):
		found.append("the list starts with %s, not one of the language's own" % listed[0])
	if not (BayArea.BRANDS_BY_LANGUAGE[Lang.current()] as Array).has(Companies.random_pick()):
		found.append("入职's company isn't one of the language's own")
	Companies.save_mine("bytehop")
	Companies.save_mine("no_such_company")
	if Companies.mine() != "bytehop":
		found.append("company kept is '%s', not bytehop" % Companies.mine())
	hud._open_avatar_page("edit")
	if hud._avatar_company != "bytehop":
		found.append("换头像 shows company '%s'" % hud._avatar_company)
	# 编辑工牌 doesn't change the company (0.10.8): no button for it, nothing kept by 保存.
	var edit_texts := _button_texts(hud._avatar_holder)
	if edit_texts.has(tr("选公司")) or edit_texts.has(tr("公司：%s") % Companies.name_of("bytehop")):
		found.append("编辑工牌 still has a company button: %s" % str(edit_texts))
	# Shrunk to the screen when too tall for it (0.10.8): sideways on a phone 保存 was off the bottom.
	var avatar_page: Control = hud._avatar_holder.get_child(0)
	if not avatar_page.resized.is_connected(hud._refit):
		found.append("编辑工牌 isn't fitted to the screen")
	hud._avatar_open = false
	# 个人's 换公司 (0.10.8): the list, and a tap on it is kept at once.
	var page_open: bool = hud._collection_open
	hud._open_profile()
	var change := _button_with(hud._collection_holder, "换公司")
	if change == null:
		found.append("个人 has no 换公司: %s" % str(_button_texts(hud._collection_holder)))
	else:
		change.pressed.emit()
		var list: Node = hud._root.get_child(hud._root.get_child_count() - 1).find_child("companies", true, false)
		var other: String = Companies.in_group(Companies.group_of("bytehop"))[2]
		if list == null:
			found.append("换公司 opened no list")
		else:
			(list.get_child(2) as Button).pressed.emit()
			if Companies.mine() != other:
				found.append("换公司 to %s kept '%s'" % [other, Companies.mine()])
	Companies.save_mine("bytehop")
	hud._collection_open = page_open
	# The list: a button a company, and a tap hands its id over and takes the list away.
	var picked := [""]
	var before: int = hud._root.get_child_count()
	hud._pick_company("bytehop", func(id: String) -> void: picked[0] = id)
	var cover: Node = hud._root.get_child(hud._root.get_child_count() - 1)
	# The tab the player's company is under (0.10.1): a button for each of that tab's companies.
	var shown: Array = Companies.in_group(Companies.group_of("bytehop"))
	var grid: Node = cover.find_child("companies", true, false)
	var options: Array = grid.get_children() if grid != null else []
	if hud._root.get_child_count() != before + 1 or options.size() != shown.size():
		found.append("the company list has %d buttons for %d companies" % [options.size(), shown.size()])
	else:
		(options[1] as Button).pressed.emit()
		if picked[0] != shown[1] or not cover.is_queued_for_deletion():
			found.append("tapping %s on the list picked '%s'" % [shown[1], picked[0]])
	if not cover.is_queued_for_deletion():
		cover.queue_free()
	if ShareCard.facts_of(_game)["company"] != "bytehop":
		found.append("the 战绩图 doesn't say the company")
	# The 大厂 tab from a server's answer: a line a company, the unknown one left out.
	var answer_kept: Dictionary = hud._board_answer
	hud._board_answer = {"mine": "bytehop", "champion": {"id": "goggle", "avg_score": 30000, "players": 2}, "companies": [
		{"id": "bytehop", "rank": 1, "avg_score": 42100, "players": 3, "top_name": "测试", "top_score": 60050},
		{"id": "jobless", "rank": 2, "avg_score": 20000, "players": 1, "top_name": "测试二", "top_score": 20000},
		{"id": "no_such_company", "rank": 3, "avg_score": 1, "players": 1, "top_name": "", "top_score": 1}]}
	var body := VBoxContainer.new()
	hud.add_child(body)
	hud._fill_company_board(body)
	var texts: Array = body.find_children("", "Label", true, false).map(func(label: Label) -> String: return label.text)
	# 我的公司, the champion's note, and two lines. No button there changes the company (0.10.8).
	if body.get_child_count() != 4 or not texts.has(Leaderboard.score_text(42100)) or not texts.has(Companies.name_of("jobless")):
		found.append("the 大厂 tab drew %d rows: %s" % [body.get_child_count(), str(texts)])
	if _button_with(body, "换公司") != null or _button_with(body, "选公司") != null or _button_with(body, "厂内榜") == null:
		found.append("the 大厂 tab's buttons are %s" % str(_button_texts(body)))
	body.queue_free()
	# Changed company today: the runs still count for the one before, and the tab says so.
	Companies.save_mine("goggle")
	var moved_body := VBoxContainer.new()
	hud.add_child(moved_body)
	hud._fill_company_board(moved_body)
	var moved_texts: Array = moved_body.find_children("", "Label", true, false).map(func(label: Label) -> String: return label.text)
	if not moved_texts.has(tr("今天的成绩还算在 %s，明天起算新公司") % Companies.name_of("bytehop")):
		found.append("the 大厂 tab doesn't say whose the day's runs are after a change: %s" % str(moved_texts))
	moved_body.queue_free()
	Companies.save_mine("bytehop")
	# 厂内榜 (0.10.0): a company's own list from a server's answer, in place of the companies: the
	# heading, its standing, three of the list, … and the player's own line further down.
	hud._board_staff = "bytehop"
	hud._staff_answer = {"company": "bytehop", "rank": 1, "avg_score": 42100, "players": 25, "records": [
		{"rank": 1, "user": "u1", "name": "测试", "score": 60050, "me": false, "avatar": ""},
		{"rank": 2, "user": "u2", "name": "测试二", "score": 50000, "me": false, "avatar": ""},
		{"rank": 3, "user": "u3", "name": "测试三", "score": 40000, "me": false, "avatar": ""}],
		"me": {"rank": 24, "user": "u9", "name": "我自己", "score": 13000, "me": true, "avatar": ""}}
	var staff_body := VBoxContainer.new()
	hud.add_child(staff_body)
	hud._fill_company_board(staff_body)
	var staff_texts: Array = staff_body.find_children("", "Label", true, false).map(func(label: Label) -> String: return label.text)
	if staff_body.get_child_count() != 7 or not staff_texts.has("我自己") or not staff_texts.has("24") or not staff_texts.has(Leaderboard.score_text(60050)):
		found.append("the 厂内榜 drew %d rows: %s" % [staff_body.get_child_count(), str(staff_texts)])
	staff_body.queue_free()
	hud._board_staff = ""
	hud._staff_answer = {}
	hud._board_answer = answer_kept
	var standing_kept: Dictionary = Leaderboard.last_company
	Leaderboard.last_company = {"run": _game.run_id, "id": "bytehop", "rank": 2, "avg_score": 30000, "players": 3, "companies": 5, "mine_score": 20000}
	var line: String = hud._company_result()
	if not line.contains(Companies.name_of("bytehop")) or not line.contains(tr("你拖了后腿")):
		found.append("the result screen's company line is '%s'" % line)
	if ShareCard.facts_of(_game)["company_rank"] != 2:
		found.append("the 战绩图 doesn't say the company's rank")
	# 厂内榜 (0.10.0): the player's place among their own, on the result screen and the 战绩图.
	Leaderboard.last_company["staff_rank"] = 3
	if not hud._company_result().contains(tr("厂内第 %d/%d") % [3, 3]) and not hud._company_result().contains("3/3"):
		found.append("the result screen's company line has no place among the staff: '%s'" % hud._company_result())
	if ShareCard.facts_of(_game)["staff_rank"] != 3:
		found.append("the 战绩图 doesn't say the place among the staff")
	# 0.10.2: the company's head count for the run-against-average cell, the player's own place when
	# this run is the one holding it, and the text to paste.
	var rank_kept := Leaderboard.last_rank
	var best_kept := Leaderboard.last_best_score
	Leaderboard.last_rank = 3
	Leaderboard.last_best_score = 0
	var card_facts: Dictionary = ShareCard.facts_of(_game)
	if card_facts["rank"] != 3 or card_facts["company_players"] != 3:
		found.append("the 战绩图 has rank %s and %s at the company" % [card_facts["rank"], card_facts["company_players"]])
	var pasted := ShareCard.text_of(card_facts)
	if not pasted.contains(Companies.name_of("bytehop")) or not pasted.contains(ShareCard.TEXT_LINK) or pasted.count("\n") != 2:
		found.append("the result text is '%s'" % pasted)
	# An earlier run with more points holds the day's place: this run's card doesn't claim it.
	Leaderboard.last_best_score = _game.score + 10
	if ShareCard.facts_of(_game)["rank"] != 0:
		found.append("the 战绩图 claims a place an earlier run holds")
	Leaderboard.last_rank = rank_kept
	Leaderboard.last_best_score = best_kept
	Leaderboard.last_company = standing_kept
	Progress.set_profile("company", kept)
	print("[smoke] 大厂 %d to pick from, kept and shown OK" % listed.size() if found.is_empty() else "[smoke] 大厂: %s" % str(found))
	return found


## 刷新 on a level-up with the job's pair due: as many cards again, the pair still there, one 刷新
## spent each time, and none once they're all spent.
func _check_reroll() -> void:
	_reroll_checked = true
	var count := _game.current_choices.size()
	var left := _game.player.rerolls
	if left < 1 or not _game.can_reroll():
		_reroll_problem = "刷新: none to use at the start (%d)" % left
		return
	while _game.player.rerolls > 0:
		var before := _game.player.rerolls
		_game.reroll_upgrade()
		var pair := _game.current_choices.filter(func(c: Dictionary) -> bool: return c.get("milestone", false))
		if _game.player.rerolls != before - 1:
			_reroll_problem = "刷新: %d left after one from %d" % [_game.player.rerolls, before]
		elif _game.current_choices.size() != count:
			_reroll_problem = "刷新: %d cards after, %d before" % [_game.current_choices.size(), count]
		elif pair.is_empty():
			_reroll_problem = "刷新: the job's pair went"
		if _reroll_problem != "":
			return
	if _game.can_reroll():
		_reroll_problem = "刷新: still allowed with none left"
		return
	_game.reroll_upgrade()
	if _game.player.rerolls != 0:
		_reroll_problem = "刷新: went below none"
	print("[smoke] 刷新 OK: %d used, %d cards each time" % [left, count])


## The run's weather and bosses (0.4.3: the day's seed draws them), to compare two runs of a day.
func _plan_text() -> String:
	return "%s %s" % [_game.spawner.weather["id"], _game.spawner.boss_rolls()]
