class_name Telemetry
extends RefCounted
## Anonymous play data for tuning the game: how long runs last, what kills players, which
## weapons carry them. Sent as events to the self-hosted Umami at stats.lab115.com (the same
## instance daily.lab115.com reports to), through a small helper the web page defines
## (window.survivorsTelemetry, in export_presets.cfg's html/head_include). Umami's script only
## runs on survivors.lab115.com, so the editor, local builds and the smoke test send nothing.
## Nothing personal goes out: no name or position. From .30 the page stamps every event with
## `install`, a random id this browser keeps (to count players and see who comes back), `page`,
## one per page load (to tie a load's events together; Umami's own session changes with the
## network), and once the cloud save has signed in `account`, its Nakama user id (to follow a
## player onto the cloud save and across devices sharing it; it isn't a credential, the device id
## and the 存档码 that sign in never go out). Besides, a random id per run (to tell duplicates
## apart), the run's numbers, the kind of device and its screen size.
##
## Events:
## - game_ready: once per page load, when the title screen is up: `load_ms` since the page
##   started loading (pageviews without it are visitors lost while the game loaded); from .30
##   also `from`, `runs_before` and `lang`, so who leaves at the title can be told apart by where
##   they came from and whether they played before.
## - load_abandoned (sent by the page, .30): a page hidden or closed before game_ready, with `ms`
##   waited and the download's `progress` in percent (-1 unknown). A phone that only switched
##   apps for a moment sends it too: the same `page`'s game_ready shows it came back.
## - run_start: `job` (Jobs), device, screen, orientation, language, tilt (until 0.8.10, when tilt
##   steering went; always false in the 60 days before), sound and music, runs played before,
##   `from` (the link's ?from=, e.g. "share" for the result image's QR code), and for a page's
##   first run `page_ms`, how long after the page opened it started; from .19, `stamps` and
##   `achievements`, how many landmarks this device has checked in at and achievements earned
##   (局外成长: the stamps' bonuses make a player stronger, so compare runs with the same count);
##   from .20 both events carry `map` (sv 硅谷, bj 北京, from .34 sea 西雅图); a 测试模式 run (TestMode)
##   sends neither; from .28, `cloud`, how the cloud save
##   stands on this device (Cloud.STATUS_NAMES: off / connecting / synced / offline / disabled),
##   to see whether it gets through in-app browsers.
##   From .30, `page_run`: the run's number on this page (2 and up are 再来一局).
## - run_end: `job`, `result` (win / died / restart / quit, and from 0.3.0 full: a 无尽模式 run that
##   lasted the full hour, any run's from 0.3.29; from 0.3.29 win is a run that clocked out at 10:00
##   and went down after it, a clear before, and `won` says whether it got past 10:00; from 0.3.17 lost, set by the page (export_presets.cfg's head script) on a
##   run left from an earlier page that died without closing — killed by the browser, as iOS does
##   past its memory limit, or crashed — with `ua`, that browser's userAgent; the same run usually
##   came as quit too when the page was hidden first, so a run with any lost copy was lost; `gl_lost`
##   on it when the WebGL canvas was taken away first, which the page also sends as its own event), seconds survived, level, kills, `killer`
##   (the last enemy type to hurt the player), weapons and perks with levels, each weapon's
##   damage share, the picks in order, `offered` (how often each card was offered, for pick
##   rates), `chests` (the ratings year-end bonuses landed on: angel / series_a / ipo, from .27 shown
##   as 绩效 B / A / S; from .63 also seed, 绩效 C), `evolved` (weapons evolved), a
##   `timeline` of
##   "seconds:level/HP/enemies" every 30 s (0.3.30–0.10.11 to 10:00 only, `timeline_late` going on
##   past it every 60 s), bosses met and killed, the `district` the run ended
##   in, and frames per second (average and worst second; from 0.5.12 also `fps_timeline`, each
##   FPS_WINDOW_SECONDS of the run's "average/worst", e.g. 58/41;57/39, the n-th the stretch up to
##   30·n seconds, "-" for one with no second sampled (the first 5 seconds aren't), the last the
##   stretch the run ended in, as far as it got; about 40 minutes fit in MAX_TEXT).
##   `dmg_<weapon>` is each weapon's share of all damage in percent, for the weapons (and damaging perks) that dealt any. From .19,
##   `new_stamps` and `new_achievements`: the ids checked in at and earned this run. From .21,
##   `boss_rolls`: the run's bosses as planned (Spawner.boss_rolls, e.g. 120:deadline,240:server_elite);
##   from .21 to .44 which boss came when, with which extra moves and affixes, changed every run,
##   since .45 it is the map's fixed four.
##   From .27, `luck` (the player's at the end) and `rarities`: how many upgrades of each rarity
##   (普通,优秀,稀有,史诗,传说, Upgrades.RARITIES) the run got, picked or (until .44) out of a chest, and
##   `lucky_cards`, how many level-ups luck added a card to.
##   From .43 (绩效 S gives a 返聘, a revive saved across runs): run_start's `revives`, how many the
##   player had saved; run_end's `revive` when they died holding one, `used` or `declined` (the
##   revive dialog's 下班), at `revive_at` seconds.
##   From .44 (year-end bonuses pay 工资 for 培训, no upgrades): run_start's `training` (ranks bought,
##   Training.summary: max_hp:2,might:3) and `salary` (工资 there to spend); run_end's `salary`, what
##   this run's bonuses paid. `rarities` counts picked cards only from .44.
##   From .46 (each year-end bonus applies one upgrade again, at its 绩效's rarity): run_end's
##   `chest_upgrades`, those upgrades' card ids in order (like `picks`; `rarities` still counts
##   picked cards only, so it compares with .44 and .45).
##   From .61 (午休 and 红包 drop from regular kills): run_end's `naps` and `red_packets`, how many
##   were picked up; `salary` counts what the 红包 paid too.
##   From .96 (刷新): run_end's `rerolls`, how many level-ups the player redrew (Game.reroll_upgrade);
##   the redrawn cards count in `offered` too. The ranks bought are in run_start's `training`
##   (reroll:N), the run having Player.BASE_REROLLS + N.
##   From .99 (the weather and bosses drawn per run, things on the map): run_end's `weather` (the
##   MAP_EVENT id drawn: quake / rain / fog / heat / sandstorm), `parcels` (快递 opened), `rooms_won`
##   and `rooms_lost` (紧急会议室 cleared in time or not), `forms` (加班申请 signed) and `desks` (工位
##   cards taken, id:rarity in order, e.g. might:1,haste:3). `boss_rolls` now differs run to run
##   again. Bosses no longer drop a 珍珠奶茶; parcels hold them.
##   From 0.4.0 (every run starts the same: 打卡, 培训, 返聘, 工资, 年终奖, 红包 and 加班申请 gone; a boss
##   down or a meeting room won is a pick like a level-up's): run_start no longer has `stamps`,
##   `revives`, `training` or `salary`; run_end no longer has `chests`, `chest_upgrades`, `salary`,
##   `red_packets`, `new_stamps`, `checkins`, `forms`, `revive` or `revive_at`, and has `boss_picks`
##   (picks a boss or a meeting room gave; they're in `picks`, `offered` and `rarities` too).
##   From 0.4.3 (今日局: every run of a day drawn from the day's seed, the job the day's): run_start and
##   run_end have `day` (days since 1970-01-01 UTC, the seed itself); `job` is the day's
##   (Daily.job_for) outside 测试模式.
##   From 0.4.5 (规则卡 and 今日规则, Rules): run_start and run_end have `card` (the 规则卡 taken, a
##   Rules.CARDS id) and `rule` (the day's 今日规则, a Rules.RULES id).
##   From 0.9.0 (大厂榜, Companies): run_start and run_end have `company` (the player's, a
##   Companies id, "" for none); the `company` event is a pick (`action` pick, `company`, `from`
##   the one before, `where` join / avatar / board), and `join`'s done has `company` too.
##   From 0.4.6 (no 10:00: the crowd steeper from 8:00, no 加班): run_end has no `overtime` (the 加班
##   tier, 0.3.29–0.4.5); 快递 come down every 30 seconds and go after 30, so `parcels` (opened)
##   is out of `parcels_dropped` (come down), not comparable with 0.4.5's; rooms and desks come on
##   the clock too (a room every 3 minutes from 2:45, a desk every 3 from 0:45; 2:30 and 1:00 until 0.10.7), so `rooms_won`,
##   `rooms_lost` and `desks` aren't either.
##   From 0.13.0 (今日武器 in place of 今日规则, Daily.weapon): run_start and run_end have `day_weapon`
##   (the shared weapon every run of the day starts with at level 1, an Upgrades.WEAPONS id) and no
##   `rule`; with no rule the crowd, the rings, the bosses' times and the map's things are the same
##   every day, and every run has two weapons from the start, so runs aren't comparable with 0.12.1's.
##   From 0.12.1 (the five endings, RunHistory.ENDINGS): the pause screen's 早退 / 下班 ends the run on
##   the result screen, `result` restart as its 重新开始 (and its 下班 before) gives, so `result` and
##   `won` tell them apart: died + not won 被裁, died + won 累倒, restart + not won 早退, restart + won
##   下班, full 通宵 (20:00, Game.MAX_SECONDS; `seconds` to 1200 at most). quit (the page closed) isn't
##   one of them: 历史战绩 doesn't keep it.
##   From 0.12.0 (加班 past 10:00, the user: 十分钟后也不结束游戏，而是直接加大难度): the run goes on past 10:00
##   with every enemy's health and every hit on the player ×2, then ×1.15 more every 30 s, 1.25 times
##   the crowd and a double boss every two minutes (Spawner.overtime_times): `seconds` goes past 600
##   again (to 1800 at most, `result` full there, which no run reaches), a run that went down in 加班
##   is `result` died with `won` true, and `bosses` still lists only the ten minutes' bosses.
##   From 0.11.0 (ten minutes at most, ranked by score): run_end has `score` (Game.score, the points of
##   everything killed); `seconds` stops at 600 and four bosses come in place of one every two
##   minutes (five under 老板视察), the 4:00 one a single now, and all but the 2:00 one with 1.2 times the health.
##   From 0.8.7 (a 刷新 for every boss down, 锦鲤 +30 a level, luck uncapped and 锦鲤's alone): a run has
##   more 刷新 to spend, so `rerolls` isn't comparable with 0.8.6's; `luck` can pass 170 (265 at
##   most) and comes only from 锦鲤 (no desk card), so it reads straight as how much 锦鲤 was taken.
## - cloud_action (.30): the cloud save and its page (设置 → 云存档), `action` with a `result`: connect
##   (once per page when the first sync settles: synced / offline, `ms`, `merged` when the cloud
##   brought progress), open (the 云存档 page, with its `status`), code (a 存档码 made: ok /
##   offline), copy (复制 tapped), copied (the page's copy button: ok / hold, when only a long
##   press can copy), redeem (a code entered: ok / invalid / not_found / offline, with the
##   `previous` account), redeem_cancelled (the page's field closed), delete (ok / offline, with
##   the deleted `account`), enable; reset (.56–0.4.3: 重置进度, with the `account` the device left).
## - share (.30): the result image. `open` from the game with `where` (end / pause); then from
##   the page's dialog share, shared / share_cancelled (the system share sheet's outcome), save,
##   close. A long press on the image (how WeChat saves) can't be seen.
## - feedback (.94, Feedback, 提意见): `action` open (the field shown), sent, failed (with the
##   server's `error`: length / too_many / offline), or offline (the button tapped while the cloud
##   save hadn't signed in, so the field never opened); `where` is the entry (settings / end) and
##   `length` the characters sent. Giving up is the opens less the sends. Never the text: that is
##   on the server only (Storage → feedback in the Nakama console).
## From .94 the page adds `source` to game_ready: where this browser first came from, for
## tools/channel_report.py. The first visit's ?from= (one per channel, README「渠道链接」), else
## `ref:<host>` of the page that linked here, else `direct`; `old` for a browser that already
## played before .94 (its first visit unknown). Kept in localStorage `survivors-source`, never
## changed after, so a player coming back without the link still counts for their channel.
## The page itself also reports script errors (js_error), see export_presets.cfg.
## A run still going when the page closes is saved as a snapshot every SNAPSHOT_SECONDS and
## sent as a "quit" by the page itself when it closes and again on the next visit (in-app
## browsers often close before the first send gets out), so the same `run` can arrive more
## than once: keep the one with the most `seconds`.

## Bumped with every release (not only balance changes), so data from before and after can be
## told apart and the version shown on the title screen pins down which build someone is on.
## A bare number from 64 on (the user: 版本去掉日期，只保留数字); up to 63 it was
## "2026-10-28.<n>" (the very first build plain "2026-10-28"), so to compare across both, read an
## old one's number after its last dot. Kept a string: the page and version.txt take it as text.
## A standard major.minor.patch from 0.0.1 (the user: 版本改下，用标准版本形式; picked 0.0.1): the
## same build as 99, renamed, so data marked 99 and 0.0.1 play alike; the bare numbers (64-99) and
## dated ones before came first. A small change bumps the last number, a big one the middle one
## (the user: 小改动加小的，大改动加中的).
const VERSION := "0.13.2"
const TIMELINE_SECONDS := 30.0
## run_end's `fps_timeline` (0.5.12): the frames per second in each stretch this long of the run.
const FPS_WINDOW_SECONDS := 30.0
const SNAPSHOT_SECONDS := 10.0
## Umami keeps string values up to 500 characters.
const MAX_TEXT := 480

## Whether this page load has sent game_ready, and started a run yet: the scene (and with it
## this object) is rebuilt for every run, the page isn't.
static var _ready_sent := false
static var _runs_on_page := 0

var _game: Game
var _run_id := ""
var _picks := PackedStringArray()
## Times each card id was offered at a level-up.
var _offered := {}
## 工位 cards taken this run (.99), id:rarity.
var _desks := PackedStringArray()
## Upgrades got by rarity tier (Upgrades.RARITIES), picked (and from chests until .44).
var _rarities := PackedInt32Array([0, 0, 0, 0, 0])
## Level-ups where luck added a card (Upgrades.lucky_card).
var _lucky_cards := 0
## Level-ups redrawn with a 刷新 (.96, Game.reroll_upgrade).
var _rerolls := 0
var _timeline := PackedStringArray()
var _next_sample := TIMELINE_SECONDS
var _snapshot_left := SNAPSHOT_SECONDS
var _fps_sum := 0.0
var _fps_count := 0
var _fps_worst := INF
## Each finished FPS_WINDOW_SECONDS stretch's "average/worst" (fps_timeline), and the one going on.
var _fps_windows := PackedStringArray()
var _window_sum := 0.0
var _window_count := 0
var _window_worst := INF
var _window_end := FPS_WINDOW_SECONDS
var _second_left := 1.0
var _bosses_seen := 0
var _bosses_killed := 0
var _peak_enemies := 0
var _started := false
var _finished := false
## The type of the last enemy that hurt the player; at death, what killed them. `last_hurt_how`
## is how that hit landed (Game.hurt_player).
var last_hurt_by := ""
var last_hurt_how := ""


func _init(game: Game) -> void:
	_game = game


## The title screen is up: sent once per page load.
func on_title_shown() -> void:
	if _ready_sent or not OS.has_feature("web"):
		return
	_ready_sent = true
	# The page reloads a tab brought back after a release into the new version, and since 0.8.20
	# checks right here too: a page loaded as an older release reloads once (see there).
	_call("setVersion(%s)" % JSON.stringify(VERSION))
	_send("game_ready", {
		"version": VERSION,
		"device": "phone" if Device.is_handheld() else "desktop",
		"load_ms": _page_ms(),
		"from": _link_source(),
		"runs_before": Settings.get_value("runs_played", 0),
		"lang": Lang.current(),
	})


func start() -> void:
	_started = true
	_run_id = _game.run_id
	_runs_on_page += 1
	var runs_before: int = Settings.get_value("runs_played", 0)
	Settings.set_value("runs_played", runs_before + 1)
	var screen := DisplayServer.window_get_size()
	var data := {
		"version": VERSION,
		"run": _run_id,
		# Enemies still up at 10:00, -1 for a run that ended before (.78: a win is clearing them;
		# `seconds` of a win is then the clear time the leaderboard ranks).
		"left_at_end": _game.left_at_end,
		# normal or endless (无尽模式, Game.endless, 0.2.0; runs before were all normal).
		"mode": "endless" if _game.endless else "normal",
		# When the 大招 first went off (Ultimates, .81), -1 when it didn't; since .95 kills charge it
		# and `ults` is how many times it went off.
		"ult_at": snappedf(_game.ultimates.used_at, 0.1),
		"ults": _game.ultimates.casts,
		"job": _game.player.job,
		# 今日局 (0.4.3): the run's day (days since 1970-01-01 UTC), which is its seed.
		"day": _game.run_day,
		# The player's company (0.9.0, Companies), "" for none.
		"company": Companies.mine(),
		# The 规则卡 taken (0.4.5, Rules) and the day's 今日武器 (0.13.0; `rule`, the 今日规则, until then).
		"card": _game.rules.card,
		"day_weapon": _game.day_weapon,
		"map": Maps.current_id,
		"device": "phone" if Device.is_handheld() else "desktop",
		"screen": "%dx%d" % [screen.x, screen.y],
		"orientation": _orientation(),
		"lang": Lang.current(),
		"sound": Sound.sfx_enabled(),
		"music": Sound.music_enabled(),
		"runs_before": runs_before,
		"from": _link_source(),
		"achievements": Progress.achievement_ids().size(),
		"cloud": Cloud.status_name(),
		"page_run": _runs_on_page,
		# 2d, or 25d (View25D, ?view=25d since 0.8.16; 0.5.0–0.8.15 it was everyone's and ?view=2d the
		# flat one); runs before 0.5.0 were all 2d.
		"view": "25d" if _game.view_25d != null else "2d",
	}
	if _runs_on_page == 1:
		data["page_ms"] = _page_ms()
	_send("run_start", data)
	# Saved right away rather than at the first SNAPSHOT_SECONDS tick, so a page closed in the
	# first seconds of a run still reports it as a quit.
	_save_snapshot()


## Called every frame of play.
func tick(delta: float) -> void:
	if not _started or _finished:
		return
	_peak_enemies = maxi(_peak_enemies, _game.enemies.size())
	# The engine's FPS is already a one-second average; sample it once a second, skipping the
	# first few while the run settles in.
	_second_left -= delta
	if _second_left <= 0.0:
		_second_left += 1.0
		if _game.elapsed > 5.0:
			var fps := Engine.get_frames_per_second()
			_fps_sum += fps
			_fps_count += 1
			_fps_worst = minf(_fps_worst, fps)
			_window_sum += fps
			_window_count += 1
			_window_worst = minf(_window_worst, fps)
	if _game.elapsed >= _window_end:
		_window_end += FPS_WINDOW_SECONDS
		_fps_windows.append(_fps_window())
		_window_sum = 0.0
		_window_count = 0
		_window_worst = INF
	if _game.elapsed >= _next_sample:
		_next_sample += TIMELINE_SECONDS
		_timeline.append("%d:%d/%d/%d" % [roundi(_game.elapsed), _game.level, ceili(_game.player.hp), _game.enemies.size()])
	_snapshot_left -= delta
	if _snapshot_left <= 0.0:
		_snapshot_left = SNAPSHOT_SECONDS
		_save_snapshot()


## The stretch so far's "average/worst" frames per second, "-" if it had no second sampled.
func _fps_window() -> String:
	if _window_count == 0:
		return "-"
	return "%d/%d" % [roundi(_window_sum / _window_count), roundi(_window_worst)]


func _save_snapshot() -> void:
	_call("snapshot(%s)" % JSON.stringify(JSON.stringify(_summary("quit"))))


func on_pick(choice: Dictionary) -> void:
	_picks.append(_card_id(choice))
	_count_rarity(choice)


## Weapon and passive upgrades only: the heal card and evolutions have no rarity.
func _count_rarity(choice: Dictionary) -> void:
	if choice["kind"] in ["weapon", "passive"]:
		_rarities[choice.get("rarity", 0)] += 1


## A card's id in the data; a job weapon's direction card has its direction after it: "prd:b".
static func _card_id(choice: Dictionary) -> String:
	return choice["id"] + (":" + choice["branch"] if choice.has("branch") else "")


func on_offer(choices: Array) -> void:
	for choice: Dictionary in choices:
		var card := _card_id(choice)
		_offered[card] = _offered.get(card, 0) + 1


func on_desk(choice: Dictionary) -> void:
	_desks.append("%s:%d" % [choice["id"], choice.get("rarity", 0)])


func on_lucky_card() -> void:
	_lucky_cards += 1


func on_reroll() -> void:
	_rerolls += 1




func on_enemy_spawned(enemy: Enemy) -> void:
	if enemy.is_elite:
		_bosses_seen += 1


func on_enemy_killed(enemy: Enemy) -> void:
	if enemy.is_elite:
		_bosses_killed += 1


## Sends the run's summary once; later calls (the end screen's restart after a death) do nothing.
func finish(result: String) -> void:
	if not _started or _finished:
		return
	_finished = true
	_send("run_end", _summary(result))
	_call("clear(%s)" % JSON.stringify(_run_id))


func _summary(result: String) -> Dictionary:
	var player := _game.player
	var weapons := PackedStringArray()
	var evolved := PackedStringArray()
	for weapon in player.weapons:
		weapons.append("%s:%d" % [weapon.id, weapon.level])
		if weapon.evolved:
			evolved.append(weapon.id)
	var perks := PackedStringArray()
	for perk_id: String in _game.upgrades.passive_levels:
		perks.append("%s:%d" % [perk_id, _game.upgrades.passive_levels[perk_id]])
	var offered := PackedStringArray()
	for card_id: String in _offered:
		offered.append("%s:%d" % [card_id, _offered[card_id]])
	# The stretch the run ended in counts too, as far as it got. (A copy: a snapshot every
	# SNAPSHOT_SECONDS builds this summary as well, and the run goes on.)
	var fps_windows := _fps_windows.duplicate()
	if _window_count > 0:
		fps_windows.append(_fps_window())
	var data := {
		"version": VERSION,
		"run": _run_id,
		# Enemies still up at 10:00, -1 for a run that ended before (.78–0.3.28: a win cleared them and
		# its `seconds` was the clear time; 0.3.29: 10:00 is the win, `seconds` how long it lasted).
		"left_at_end": _game.left_at_end,
		# Lasted ten minutes, as in every version (0.3.29–0.10.11 and since 0.12.0 the run then went
		# on). 0.11.0 ended it there, with `result` full (the full hour 0.3.0–0.10.11, 30:00 in 0.12.0,
		# 20:00 since 0.12.1); the others are died, restart and quit.
		"won": _game.lasted_shift(),
		"mode": "endless" if _game.endless else "normal",
		"job": player.job,
		"day": _game.run_day,
		"company": Companies.mine(),
		"card": _game.rules.card,
		"day_weapon": _game.day_weapon,
		"map": Maps.current_id,
		"result": result,
		"seconds": roundi(_game.elapsed),
		"level": _game.level,
		"kills": _game.kills,
		"score": _game.score,
		"killer": last_hurt_by,
		"killer_how": last_hurt_how,
		"hp": ceili(player.hp),
		"max_hp": roundi(player.max_hp),
		"weapons": ",".join(weapons),
		"perks": ",".join(perks),
		"picks": ",".join(_picks).left(MAX_TEXT),
		"offered": ",".join(offered).left(MAX_TEXT),
		"boss_picks": _game.boss_picks,
		"naps": _game.naps,
		"luck": roundi(player.luck),
		"rarities": ",".join(Array(_rarities).map(func(count: int) -> String: return str(count))),
		"lucky_cards": _lucky_cards,
		"rerolls": _rerolls,
		"evolved": ",".join(evolved),
		"district": Maps.current.district_of(Vector2i((player.position / City.BLOCK).floor())),
		"timeline": ";".join(_timeline).left(MAX_TEXT),
		"bosses_seen": _bosses_seen,
		"bosses_killed": _bosses_killed,
		"peak_enemies": _peak_enemies,
		"fps_avg": roundi(_fps_sum / _fps_count) if _fps_count > 0 else 0,
		"fps_worst": roundi(_fps_worst) if _fps_count > 0 else 0,
		"fps_timeline": ";".join(fps_windows).left(MAX_TEXT),
		"device": "phone" if Device.is_handheld() else "desktop",
		"new_achievements": ",".join(_game.achievements.new_ids),
		"boss_rolls": _game.spawner.boss_rolls().left(MAX_TEXT),
		"weather": _game.spawner.weather["id"],
		"parcels": _game.map_objects.parcels_opened,
		"takeouts": _game.map_objects.takeouts_opened,
		"pantries": _game.map_objects.pantries_used,
		# Come down this run, opened or not (0.4.6: on the clock, gone unopened after 30 seconds).
		"parcels_dropped": _game.map_objects.appeared["parcel"],
		"rooms_won": _game.map_objects.rooms_won,
		"rooms_lost": _game.map_objects.rooms_lost,
		"desks": ",".join(_desks).left(MAX_TEXT),
	}
	# Each source's share of all damage dealt, in percent (the end screen's ranking): only those
	# that dealt some, now that there are fifteen weapons and a run carries six of them.
	var total := 0.0
	for amount: float in _game.damage_by_source.values():
		total += amount
	for source: String in _game.damage_by_source:
		data["dmg_" + source] = roundi(100.0 * _game.damage_by_source[source] / maxf(total, 1.0))
	return data


func _orientation() -> String:
	if _game.screen_turned:
		return "turned"
	var size := DisplayServer.window_get_size()
	return "portrait" if size.y > size.x else "landscape"


## Milliseconds since the page started loading.
static func _page_ms() -> int:
	if not OS.has_feature("web"):
		return 0
	return int(JavaScriptBridge.eval("Math.round(performance.now())"))


## The page link's ?from= (who sent the player here), or "".
static func _link_source() -> String:
	if not OS.has_feature("web"):
		return ""
	var source = JavaScriptBridge.eval("(new URLSearchParams(location.search).get('from') || '').slice(0, 40)")
	return source if source is String else ""


func _send(event: String, data: Dictionary) -> void:
	_call("track(%s, %s)" % [JSON.stringify(event), JSON.stringify(data)])


## The cloud save's account (Cloud), stamped on every event from now on; "" when there's none.
static func set_account(account: String) -> void:
	_call("setAccount(%s)" % JSON.stringify(account))


## An event from outside a run (the 云存档 page, the cloud save, sharing), with the version and the
## kind of device added.
static func send_event(event: String, data: Dictionary) -> void:
	data["version"] = VERSION
	data["device"] = "phone" if Device.is_handheld() else "desktop"
	_call("track(%s, %s)" % [JSON.stringify(event), JSON.stringify(data)])


static func _call(call: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.survivorsTelemetry && window.survivorsTelemetry.%s" % call)
