class_name Game
extends Node2D
## One run of the game. Builds the world, drives enemies and pickups every frame, and tracks
## XP, level-ups and how the run ends. Weapons and UI reach shared state through here.

signal inventory_changed
## `lucky`: luck added a card to these (Upgrades.lucky_card).
signal level_up_offered(choices: Array, lucky: bool)
signal run_ended
signal announced(text: String)
## A boss is starting one of its attacks (its form, BossKits.HINTS); the HUD explains how to dodge it.
signal boss_move(form: String)
## The screensaver's logo hit a corner and the game stands still for its cut-in (on_screensaver_corner).
signal corner_cut_in
## Every corner the screensaver's logo hits (0.3.26: its blast is the whole screen), for the HUD's flash.
signal corner_hit
## A moment worth stopping for (play_cut_in): its cut-in, `art` / `title` / `line`, which Hud plays
## while the game stands still CUT_IN_SECONDS.
signal cut_in(art: String, title: String, line: String)
## The player went down (0.6.0): the second before the result screen starts (DEATH_SECONDS); the
## HUD greys the screen.
signal death_started

## LEVEL_UP is any pick on the level-up panel: a level-up's, a boss's (boss_offer) or a desk's.
## CHEST (the year-end bonus's dialog) and REVIVE (返聘's) went with them in 0.4.0.
enum State { TITLE, PLAYING, PAUSED, LEVEL_UP, ENDED }

## The ten-minute shift (0.11.0, the user: 目前看游戏确实没啥目标，改成最多 10min，排行用分数，分数由击杀怪决定):
## what counts is `score`, the points of everything killed (Spawner.points_of). Going down earlier
## costs nothing but the time left to score in, and lasting the ten minutes earns nothing by itself.
## Since 0.12.0 (the user: 十分钟后也不结束游戏，而是直接加大难度，很大的那种) the run doesn't end there:
## 加班 starts (_start_overtime), every enemy much tougher and every hit much harder, more so every
## 30 seconds (Spawner.overtime_times), so the run goes on until the player goes down, within a few
## minutes. 0.11.0 ended it there, 下班了！.
## 0.4.1–0.10.11 there was no such goal (the user then: 去掉 10min 的概念，撑的越久越好): a run went on to the
## full hour at most and the boards ranked how long. 0.3.29–0.4.0 it was won at 10:00 and went on
## (下班, 加班 after); .78–0.3.28 nothing new came after it and the run was won when the last enemy left
## went down (a clear, timed for the board); until .77 it was won the moment the clock reached it.
const SHIFT_SECONDS := 600.0
## The longest a run can last: it ends by itself there, 通宵 (RunHistory.ENDINGS). 20:00 since 0.12.1
## (the user: 不用到 30，最多 20; 30:00 in 0.12.0), where 加班 has made everything about 33 times
## tougher, past what anyone lasts. Within what the server takes (SCORE_MAX_MS, 30 minutes,
## nakama/modules/survivors.lua).
const MAX_SECONDS := 1200.0
## .78–0.3.28's 加班 (the user: 10:00 后所有怪加一下数值; 屏幕也可以变红之类的，提升紧张度), while clearing up
## after 10:00: every enemy faster each 30-second tier, all damage to the player ×1.5 then +0.3 a
## tier, bosses walking only BossKits.OVERTIME_WALK_SECONDS between attacks, speed caps rising late;
## 0.3.29–0.4.5 only the red alarm light and (until 0.4.1) the hurried music were left. All gone in
## 0.4.6 (DESIGN.md 2.7).
## The relabelled crowd (Enemy.make_ally): how often one fighting another trades blows, and how far
## it looks for one to go after.
const ALLY_FIGHT_EVERY := 0.5
const ALLY_SEEK := 400.0
## 无尽模式 (0.2.0, the user: 十分钟后继续出怪，只不过数量上再多一些; 改成无尽模式，新加，原来的模式不动):
## picked on the 出发 page (Settings "endless"), open from the first run. Since 0.3.0 (the user:
## 无尽模式去掉十分钟的描述，就是怪一直线性加下去) it has no 10:00 at all: no clock-out, no clear and no
## 加班 (clearing() stays off), the crowd's curve simply goes on and a boss comes
## every two minutes after the fourth, until the player goes down or
## clocks out. 0.2.0–0.2.3 played the usual run to 10:00 and then spawned 1.5 times more with the
## 加班 tiers. Kept apart from the usual mode (the user's call): never a win, so no map opened, no
## 敲钟 achievement and nothing on the clear boards; it has its own boards ranking how long a run
## lasted (Leaderboard) and its own achievements. It ended by itself at the full hour (0.3.0, the
## user: 最多 60min 就好 → 60:00 自动结束), the server's longest.
## Since 0.3.29 (the user: 只留一个模式，无尽模式去掉，代码可以先留着) the 出发 page has no switch and every
## run is the one mode (`endless` stays false); its rules past 10:00 were every run's until 0.11.0
## (SHIFT_SECONDS), and this code is left for the record.
## The 出发 page's demo (0.2.1, the user: 选职业下面只用职业名和武器和数值，然后下面加个能动的动画，模拟用户
##在玩，要展示普通攻击和技能; picked 和局内一模一样的效果): while the page is up this very game plays
## on behind it (`previewing`, still the title state), shown in a small view of its world under the
## job card (Hud._preview_view): the picked job walks a loop round where it stands (PREVIEW_ROAM,
## PREVIEW_LOOP_SECONDS), PREVIEW_CROWD of the first minute's crowd walk in from PREVIEW_RING
## away, its own weapon fights them, and PREVIEW_CAST_GAP seconds after its 技能 is over it goes off
## again (the real one, cut-in and all). It can't be hurt, nothing drops, the clock stands, nothing
## is saved and the sound effects are hushed (Sound.hush); 上班 starts the run on a fresh scene.
## 6 and 0.6 s from 0.2.3 (the user: demo 里面的怪少一点); 12 and 0.3 s until then.
const PREVIEW_CROWD := 6
const PREVIEW_SPAWN_EVERY := 0.6
const PREVIEW_RING := 140.0
## How near the half of the crowd already there when the demo starts stands (so the weapon is at
## work at once, not after the first walk in).
const PREVIEW_NEAR := Vector2(60.0, 120.0)
const PREVIEW_ROAM := 36.0
const PREVIEW_LOOP_SECONDS := 7.0
const PREVIEW_FIRST_CAST := 3.0
const PREVIEW_CAST_GAP := 3.0
const PREVIEW_TYPES := ["bug", "ping"]
## Logical view sizes; project.godot's viewport size is the landscape one.
const LANDSCAPE_VIEW := Vector2i(640, 360)
const PORTRAIT_VIEW := Vector2i(360, 640)
## Enemies appear this far outside the screen edge, enough to hide the biggest boss.
const SPAWN_MARGIN := 40.0
const GRID_CELL := 32.0
## Query rects are padded by this so large enemies whose centre sits in a neighbouring cell
## are still found.
const MAX_ENEMY_RADIUS := 16.0
## How hard a boss's touch knocks the player away, pixels per second at first (Player.knock_back).
const BOSS_KNOCKBACK := 320.0
## The most an enemy's hit_radius gets (a 64-tall boss with 加厚: 64 × 0.36 × 1.2), for the grid
## lookup in query_enemies.
const MAX_HIT_RADIUS := 28.0
## Enemies left this far behind are moved back in front of the player so pressure never drops.
## 460 since .97 (560 before): with a slower crowd (Spawner.ENEMY_TYPES) the ones left behind come
## round again sooner, so there's always some on the player's heels. Never nearer than where enemies
## come in (relocate_distance), or a fresh one would be moved on and on.
const RELOCATE_DISTANCE := 460.0
## How much past the far corner of where enemies come in (offscreen_point) the relocation starts.
const RELOCATE_PAST_SPAWN := 30.0
## An enemy that starts going round a building keeps to the flow field this long. "Straight is
## fine" only means some grid path runs straight there, not that the direct line is clear;
## without this, one rounding a corner flipped between the two every frame and stood still.
const DETOUR_HOLD_SECONDS := 0.6
## Pickups on the ground at most: past it a new star takes in the one farthest from the player
## (_drop_xp). 200 since 0.8.12 (the user: 1 改成 300 → 改成 200, for the frame rate: every star is a node and
## a 2.5D card); 500 since .86 (the user: 星星上限 500，最远的删掉; 400 before, and then a kill's XP
## went into some star already down anywhere on the map, so late in a run stars stopped dropping
## where things died).
const MAX_PICKUPS := 200
## With this many pickups down, a new star's XP goes into a star lying within STAR_MERGE_RADIUS
## instead (_drop_xp, 0.8.12; the user: 经验星合并 ok → 改成 48 pixel): a player who lets stars lie
## had hundreds on the ground late in a run (about 200 by 15:00 for the bot), each one a node and a
## 2.5D card re-placed every frame as it bobs. Under it nothing merges, so early on the ground looks
## as before. Bot runs at 24 and 40 pixels merged 17-60% of the drops yet left as many lying (they
## pile up where the player doesn't go, further apart than that), so MAX_PICKUPS came down too.
const STAR_MERGE_FROM := 60
const STAR_MERGE_RADIUS := 48.0
## What a 珍珠奶茶 heals. Since .99 it comes only in the parcels on the ground (MapObjects; the
## user: 奶茶放到快递里面，boss 不用了). .48–.98 only bosses dropped one, one each (the user's call:
## 奶茶改成只有 boss 掉落，回血改成 20); until then 1.2% of regular kills did too, about 9 a run in
## the live data's median run on top of the bosses', and each healed 30.
const HEAL_AMOUNT := 20.0
## A magnet pulls in the stars on screen (since .48; every star on the map before, so each one
## could bank several level-ups). Until .32 any kill dropped one 0.4% of the time and every boss
## dropped one: about 13 a run, the user felt the run kept leveling up in bursts. Since then only
## regular kills from level 10 on (Vampire Survivors' Vacuum only drops from level 12): 0.2% (about
## 4-5 a run) until .48, 0.5% since (the user's call, with the pull cut down to the screen).
## .61–.71 never two of a kind within 60 seconds (the user: 磁铁也是); .72 took that out for all
## three rare drops (the user: 移出 60s 不重复掉的设计), so each kill just rolls its chance.
const MAGNET_DROP_CHANCE := 0.005
const MAGNET_FROM_LEVEL := 10
## A 午休 (.61, Vampire Survivors' Orologion) stops every enemy, bosses too and the ones that turn
## up meanwhile, for NAP_SECONDS (the user: 全场怪定住 3s，包括 boss). Stopped is Enemy.stun: no
## walking and no new attack, but touching still hurts and a boss's shapes already down still go
## off. Regular kills from level 10 on drop one, as often as a magnet (the user: 概率和磁铁一样).
const NAP_DROP_CHANCE := 0.005
const NAP_FROM_LEVEL := 10
## 2 since 0.3.34 (the user: 午休改短点 → 2s; 3 before).
const NAP_SECONDS := 2.0
## A boss down (and a meeting room won, MapObjects) is a pick like a level-up's since 0.4.0 (the user:
## 年终奖、红包删掉，干掉 boss 和升级一样，给选择): offer_boss_pick. Until then it opened a year-end bonus
## (年终奖: a 绩效 rating, 工资 for 培训 and one upgrade at the rating's rarity), and 返聘 (bought in
## 培训) could bring a dead player back once a run; both went with 培训 (DESIGN.md 2.5, 2.12).
## Melee feel: a beat of hit-stop when a melee weapon lands on a boss (at most every
## HITSTOP_GAP), a small shake when one swing catches a crowd of SHAKE_CROWD or more.
const HITSTOP_SECONDS := 0.04
const HITSTOP_GAP := 0.3
const HITSTOP_SPEED := 0.05
const SHAKE_CROWD := 5
## A boss going down: a longer beat of hit-stop, a ring and a shake.
const BOSS_KILL_HITSTOP := 0.08
## How long after a boss goes down its pick comes (its cut-in, then the cards; .69 for the year-end
## bonus it was until 0.4.0): long enough to see it fall before the dialog covers it.
const BOSS_PICK_DELAY := 0.6
## 刷新 a boss down adds to the run's (Player.rerolls; 0.8.7).
const BOSS_REROLLS := 1
## Hits pushing at least this hard kick up dust behind what they hit.
const DUST_PUSH := 120.0
## Every job talks trash (Jobs "lines") when its own weapon lands a hit, at most this often.
const TAUNT_GAP := 3.0
## A regular enemy going down says something (Spawner.QUIPS, 0.5.11) once in this many seconds, the
## gap drawn each time so it doesn't land on a beat.
const QUIP_GAP := Vector2(3.0, 6.0)
## What the player says when something happens to them (0.5.11, the user: 游戏能多一些梗): a 珍珠奶茶,
## a 午休, health falling under LOW_HP_SHARE, a weapon taken as far as it goes.
const REACTIONS := {
	"heal": ["续命", "三分糖去冰", "加珍珠"],
	"nap": ["带薪午睡", "午休不回消息"],
	"low_hp": ["血条比工资条还薄", "我先请个病假", "需要支援"],
	"maxed": ["这块我熟", "可以写进晋升材料了", "我是这方面的专家"],
}
const LOW_HP_SHARE := 0.3
## The low-health line comes at most this often, so health hovering at the line doesn't repeat it.
const LOW_HP_LINE_GAP := 30.0

## Set by restart() so "play again" skips the title screen; static so it survives the reload.
static var skip_title := false

## True while the game is drawn turned a quarter turn to fill an upright phone.
var screen_turned := false

var state := State.TITLE
var elapsed := 0.0
var kills := 0
## What the kills are worth so far (Spawner.points_of), the number the boards rank by (0.11.0).
var score := 0
## How many enemies were still up when the ten minutes ran out (-1 in a run that ended before).
var left_at_end := -1
## Past the ten minutes, in 加班 (0.12.0, _start_overtime).
var overtime := false
## Ended by the player, from the pause screen's 早退 / 下班 (clock_out, 0.12.1), not by going down.
var left_run := false
## This run is 无尽模式 (ENDLESS_LINES), as last picked on the 出发 page.
var endless := false
## The 出发 page's demo is playing (PREVIEW_CROWD); `_previewed` once it has, so 上班 starts afresh.
var previewing := false
var _previewed := false
var _preview_home := Vector2.ZERO
var _preview_clock := 0.0
var _preview_spawn_left := 0.0
var _preview_cast_left := 0.0
var level := 1
var xp := 0
var queued_level_ups := 0
## Picks earned by a boss or a meeting room (offer_boss_pick) still to come; offered before the
## banked level-ups, without moving the level on.
var queued_boss_picks := 0
## Whether the cards on screen are a boss's pick (the HUD heads them with who went down).
var boss_offer := false
## What the next boss pick's heading says went down (a boss's name, or the meeting room).
var _boss_pick_titles: Array[String] = []
var current_choices: Array = []
## Whether luck added a card to the level-up on screen; a 刷新 of it (reroll_upgrade) keeps it.
var _offer_lucky := false
## Total damage dealt per weapon id, for the end-of-run ranking.
var damage_by_source := {}
## When (`elapsed`) each source first dealt damage, for its damage per second (dps_of, .46).
var damage_since := {}
## Runs this device had played before this one (Settings' runs_played as the scene loaded).
var runs_before := 0
## Whether the player has moved yet this run; the HUD shows how to until they do.
var has_moved := false
## This run's id: Telemetry's `run`, and the key of the run's 战绩 in the save.
var run_id := "%08x" % randi()
## Boss picks taken this run (the run's data).
var boss_picks := 0
## What the heading of the boss pick on screen says went down.
var boss_offer_title := ""
## 午休 picked up this run (Telemetry).
var naps := 0
## Seconds left of the 午休 under way: enemies that turn up meanwhile are stopped for the rest.
var nap_left := 0.0

## The run's randomness, the day's since 0.4.3 (今日局, Daily; every run its own until then): one
## stream a system, so each draws the same on a day whatever the others draw (_seed_streams). `rng`
## is the rest's: the town's look, where enemies come from, drops.
var rng := RandomNumberGenerator.new()
## The level-up, boss and desk cards' (Upgrades): every run its own since 0.5.9, not the day's (see
## _seed_streams).
var card_rng := RandomNumberGenerator.new()
## The spawner's: the run's weather and bosses, which enemy comes next (Spawner).
var spawn_rng := RandomNumberGenerator.new()
## Where the parcels, meeting rooms and desks lie (MapObjects).
var object_rng := RandomNumberGenerator.new()
## Where the weather strikes (MapEvents).
var event_rng := RandomNumberGenerator.new()
## The day this run is (Daily.today when the scene was laid out), its streams grown from that day's seed.
var run_day := -1
## The day's 今日武器 (0.13.0, Daily.weapon): a shared weapon every run of the day starts with, next to
## the job's own; "" in a test's --day-weapon=none.
var day_weapon := ""
## The run's 规则卡 (0.4.5), and what it changes as the run goes (0.4.5–0.12.1 the day's 今日规则 too).
var rules: Rules
## Whether the cards on screen are the 规则卡 the run starts with (offer_rule_cards).
var rule_offer := false
var player: Player
var enemies: Array[Enemy] = []
var pickups: Array[Pickup] = []
var spawner: Spawner
var upgrades: Upgrades
var city: City
var flow_field: FlowField
var telemetry: Telemetry
var perks: Perks
## The job's 大招 (.81), and what it leaves out in the world: the designer's copies, the ops'
## servers.
var ultimates: Ultimates
var clones: Array[PlayerClone] = []
var turrets: Array[ServerTurret] = []
var hud: Hud
## Boss attacks in flight (HostileShot), ticked here.
var hostile_shots: Array[HostileShot] = []

var pickup_layer: Node2D
var entity_layer: Node2D
var effect_layer: Node2D
var number_layer: Node2D

var _enemy_grid := {}
var _corpses: Array[Enemy] = []
## Whether this device has been told that stars are XP (shown once, on the first drop ever).
var _star_hint_done := false
var _next_hitstop_msec := 0
## Standing still for a 技能 going off (freeze): no hit-stop may start or end meanwhile.
var _frozen := false
## Going down (0.6.0): DEATH_SECONDS of real time in slow motion (DEATH_SPEED) while the player falls
## over and the screen goes grey (Hud), then the result screen. The run's clock has stopped: only
## the crowd moves on, and nothing hurts anyone (hurt_player, damage_enemy).
const DEATH_SECONDS := 1.0
const DEATH_SPEED := 0.25
var dying := false
## The promotion's light (0.6.0, Effects.level_up_glow): the game stands still this long, a ring
## closing in on the player with stars drawn in, before the level-up's cards. Only for a level-up
## earned in play; the ones banked behind it, a boss's pick and a desk's come straight up.
const LEVEL_UP_GLOW_SECONDS := 0.35
var _glowing := false
## 撞角了 (0.3.15, the user: 屏保撞角暂停下，做个特效，类似技能): the game stands still CORNER_FREEZE seconds
## for a cut-in like a 技能's, at most once every CORNER_CUT_IN_GAP seconds of play (three logos can
## hit corners close together); in between a corner just blasts and says so, as before.
const CORNER_FREEZE := 0.8
## The game stands still this long for a cut-in like a 技能's (play_cut_in): before a boss's pick
## (a year-end bonus until 0.4.0; 0.3.19, the user: 紧急会议通过，boss 死亡都暂停下，给个动画，然后再开年终奖，不然不知道为啥开了),
## and since 0.3.20 (the user picked these: boss 出场、10:00 下班、通关、紧急会议开始、天气开始) as a boss
## comes, at the clock-out, before the result screen of a clear, as a meeting starts and as the weather comes.
const CUT_IN_SECONDS := 1.0
const CORNER_CUT_IN_GAP := 20.0
var _corner_cut_in_at := -INF
## Run time (`elapsed`) before which the job's weapon keeps quiet.
var _next_taunt_at := 0.0
var _next_quip_at := 0.0
var _next_low_hp_line_at := 0.0
## The parcels, meeting rooms and desks laid about the map each run (.99; 加班申请 forms until 0.4.0).
var map_objects: MapObjects
## Whether the cards on screen are a charged desk's (MapObjects) rather than a level-up's.
var desk_offer := false
var achievements: Achievements
## The run's weather while it runs (湾区地震, 狂风…; the Spawner draws and starts it).
var map_events: MapEvents
## The 2.5D view while it's switched on (View25D.on), else null: it only redraws the world.
var view_25d: View25D


func _ready() -> void:
	_register_input_actions()
	# A hit-stop cut short by the scene reloading would leave the game in slow motion.
	Engine.time_scale = 1.0
	TestMode.check()
	View25D.check()
	Lang.setup()
	Cloud.setup()
	_star_hint_done = Settings.get_value("star_hint_shown", false)
	runs_before = Settings.get_value("runs_played", 0)
	# The one mode since 0.3.29: the 出发 page's last 无尽 pick no longer counts.
	endless = false
	# The day's seed and job before anything is drawn or built (0.4.3).
	_seed_streams()
	day_weapon = Daily.weapon()
	rules = Rules.new(self)

	# The world is built from the map, so it is settled before anything else.
	Maps.use(Maps.saved())
	achievements = Achievements.new(self)
	player = Player.new()
	player.game = self
	player.setup_job(Jobs.saved())
	player.died.connect(_on_player_died)
	# Mid-block, on the lawn in front of the first row of buildings rather than on a crossing.
	player.position = City.BLOCK * Vector2(0.5, 0.45)

	city = City.new()
	city.game = self
	city.follow = player
	city.seed_value = rng.randi()
	city.z_index = -10
	# Keeps streaming blocks while paused, so the title screen shows the town behind it.
	city.process_mode = Node.PROCESS_MODE_ALWAYS
	flow_field = FlowField.new(city)

	pickup_layer = _add_layer(-5)
	entity_layer = _add_layer(0)
	entity_layer.y_sort_enabled = true
	effect_layer = _add_layer(10)
	number_layer = _add_layer(20)
	map_events = MapEvents.new()
	map_events.game = self
	add_child(map_events)
	entity_layer.add_child(player)
	add_child(city)
	var boss_pointers := BossPointers.new()
	boss_pointers.game = self
	number_layer.add_child(boss_pointers)
	map_objects = MapObjects.new()
	map_objects.game = self
	add_child(map_objects)

	upgrades = Upgrades.new(self)
	spawner = Spawner.new(self)
	telemetry = Telemetry.new(self)
	perks = Perks.new(self)
	ultimates = Ultimates.new(self)
	_give_starting_weapons()

	hud = Hud.new()
	hud.game = self
	add_child(hud)
	# After everything it mirrors exists (player, layers, map objects).
	if View25D.on:
		view_25d = View25D.new()
		view_25d.game = self
		add_child(view_25d)
	# The stars' trails from the first star on (it decides how to draw by the view, so after it).
	Effects.pickup_glints(self)
	# Frame costs printed for comparing the views; only ever in a 测试模式 run.
	if TestMode.on and View25D.metering:
		var meter := View25D.Meter.new()
		meter.game = self
		add_child(meter)
	inventory_changed.emit()
	apply_orientation()
	get_tree().root.size_changed.connect(apply_orientation)

	if skip_title:
		skip_title = false
		state = State.PLAYING
		_on_run_started()
	else:
		get_tree().paused = true
		Sound.music("title")
		telemetry.on_title_shown()


func _process(delta: float) -> void:
	if state == State.TITLE and previewing:
		_tick_preview(delta)
		return
	if state != State.PLAYING:
		return
	if dying:
		_tick_dying(delta)
		return
	elapsed += delta
	_apply_daylight()
	# A run goes on until the player goes down: past the ten minutes into 加班 (0.12.0; 0.11.0 ended
	# it there), and to MAX_SECONDS at the very most.
	if elapsed >= MAX_SECONDS:
		elapsed = MAX_SECONDS
		# Checked now, not at the next of its half-second checks: the run ends this frame.
		achievements.tick(Achievements.CHECK_GAP)
		_end_run()
		return
	if elapsed >= SHIFT_SECONDS and not overtime:
		_start_overtime()
	nap_left = maxf(0.0, nap_left - delta)
	if not has_moved and player.velocity.length_squared() > 1.0:
		has_moved = true
	spawner.tick(delta)
	rules.tick()
	telemetry.tick(delta)
	flow_field.update(delta, player.position)
	_rebuild_grid()
	_tick_enemies(delta)
	_tick_hostile_shots(delta)
	perks.tick(delta)
	_tick_ultimate_things(delta)
	_tick_pickups(delta)
	_check_player_contact()
	map_objects.tick(delta)
	achievements.tick(delta)


## The town in the run's light (DayLight): the ground and the buildings (the city) and everyone
## standing in it (the entity layer). In 2.5D the cards take it from their parents (View25D._paint)
## and the ground texture draws the city with it.
func _apply_daylight() -> void:
	var color := DayLight.tint(elapsed)
	city.modulate = color
	entity_layer.modulate = color


## The dying second's frames: the crowd and the boss shots carry on in slow motion, nothing else.
func _tick_dying(delta: float) -> void:
	flow_field.update(delta, player.position)
	_rebuild_grid()
	_tick_enemies(delta)
	_tick_hostile_shots(delta)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		set_paused(true)


## Half the visible world, in logical pixels (the camera has no zoom). A turned screen shows the
## world sideways, so its width and height swap. In 2.5D (0.5.0) the box round all the ground
## the tilted camera sees: nothing outside it is on screen, but not all inside it is.
func view_half() -> Vector2:
	if view_25d != null:
		return view_25d.view_half()
	var size := get_viewport().get_visible_rect().size
	if screen_turned:
		size = Vector2(size.y, size.x)
	return size / 2.0


## Phones play in portrait by default, like the genre's mobile hits (Vampire Survivors and
## Survivor.io both default to it: one thumb steers, the phone stays upright), and the layout
## simply follows how the phone is held. A phone whose player picked landscape in Settings
## draws the game turned a quarter turn while upright, so it plays sideways even with rotation
## lock on. Computers are always landscape; a window taller than wide gets that letterboxed.
## Otherwise a longer screen sees more of the world (aspect "expand").
func apply_orientation() -> void:
	var window := get_window()
	var upright := window.size.y > window.size.x
	var handheld := Device.is_handheld()
	var turned := handheld and upright and Device.prefers_landscape()
	# An upright phone uses the tall base size whether it shows the portrait layout or the turned
	# landscape one (whose layout swaps it back).
	var scale_size := PORTRAIT_VIEW if handheld and upright else LANDSCAPE_VIEW
	var aspect := Window.CONTENT_SCALE_ASPECT_KEEP if upright and not handheld else Window.CONTENT_SCALE_ASPECT_EXPAND
	if window.content_scale_size != scale_size:
		window.content_scale_size = scale_size
	if window.content_scale_aspect != aspect:
		window.content_scale_aspect = aspect
	screen_turned = turned
	player.set_screen_turned(turned)
	# After the content scale change has resized the visible rect.
	hud.call_deferred("fit_screen", turned)


# --- Enemies -------------------------------------------------------------------------------

## `stats` over its type's numbers: a boss's strength by its place in the run (BossKits.strength,
## 0.8.9: health, speed, contact damage, experience).
func spawn_enemy(type_name: String, at: Vector2, stats: Dictionary = {}) -> Enemy:
	# The map's own crowd in place of the regular enemies (the map's MOB_SWAPS, .36): one place, so
	# waves, rings and bosses' summons all get them.
	type_name = Maps.current.MOB_SWAPS.get(type_name, type_name)
	var data: Dictionary = Spawner.ENEMY_TYPES[type_name]
	if not stats.is_empty():
		data = data.merged(stats, true)
	var enemy := Enemy.new()
	enemy.setup(type_name, data, spawner.hp_scale())
	enemy.game = self
	rules.on_spawned(enemy)
	enemy.position = at if enemy.ghostly else city.resolve(at, enemy.radius)
	entity_layer.add_child(enemy)
	enemies.append(enemy)
	# Turning up during a 午休 doesn't get it out of one.
	if nap_left > 0.0:
		enemy.stun(nap_left, 1.0)
	telemetry.on_enemy_spawned(enemy)
	return enemy


## A boss's bullet (RangedAttack): `how` it lands for the result screen, `turn` for a homing one
## (radians a second), `seconds` before it runs out.
func fire_bullet(at: Vector2, velocity: Vector2, damage: float, thrower: String, how := "bullet", turn := 0.0,
		seconds := HostileShot.BULLET_SECONDS) -> void:
	var shot := HostileShot.new()
	shot.setup_bullet(at, velocity, damage, thrower, how, turn, seconds)
	effect_layer.add_child(shot)
	hostile_shots.append(shot)


## Damage to the player from anything: contact, a boss's attack. `by` is the enemy type, kept
## as what last hurt them (Telemetry's killer), and `how` the way it landed: "contact", "charge"
## (a boss rushing down its lane) or the attack's form (BossKits; the result screen's cause of
## death).
func hurt_player(amount: float, by: String, how: String = "contact") -> void:
	# 测试模式's invincibility; and the player already going down keeps the hit that did it as the
	# killer (Telemetry.last_hurt_by).
	if TestMode.god or dying:
		return
	telemetry.last_hurt_by = by
	telemetry.last_hurt_how = how
	var hp_before := player.hp
	# OKR (0.4.5): a boss past its time hurts more. And 加班 (0.12.0) makes every hit harder, the crowd's
	# and the bosses' alike, before the armour takes its share.
	player.take_damage(amount * rules.damage_times(by) * Spawner.overtime_times(elapsed))
	if player.hp < hp_before:
		achievements.on_hurt()
	# Crossing under LOW_HP_SHARE (still standing): a line about it (0.5.11).
	var low_hp := player.max_hp * LOW_HP_SHARE
	if player.hp > 0.0 and player.hp <= low_hp and hp_before > low_hp and elapsed >= _next_low_hp_line_at:
		_next_low_hp_line_at = elapsed + LOW_HP_LINE_GAP
		say(REACTIONS["low_hp"])


## All living enemies whose body overlaps the circle. For an attack (`attack`, the default) a
## boss's body is its hit_radius, the size it is drawn; touching the player, pushing and pulling
## go by its body (`radius`).
func query_enemies(center: Vector2, radius: float, attack := true) -> Array[Enemy]:
	var found: Array[Enemy] = []
	var reach := radius + MAX_HIT_RADIUS
	var min_cell := _cell_of(center - Vector2(reach, reach))
	var max_cell := _cell_of(center + Vector2(reach, reach))
	for cell_x in range(min_cell.x, max_cell.x + 1):
		for cell_y in range(min_cell.y, max_cell.y + 1):
			var bucket = _enemy_grid.get(Vector2i(cell_x, cell_y))
			if bucket == null:
				continue
			for enemy: Enemy in bucket:
				# The relabelled crowd (the data scientist's 大招) is on the player's side: nothing of
				# theirs hits it and it hurts nobody of theirs.
				if enemy.dead or enemy.ally_left > 0.0:
					continue
				var hit_distance := radius + (enemy.hit_radius if attack else enemy.radius)
				if enemy.position.distance_squared_to(center) <= hit_distance * hit_distance:
					found.append(enemy)
	return found


func nearest_enemy(from: Vector2, max_distance: float) -> Enemy:
	var best: Enemy = null
	var best_distance_sq := max_distance * max_distance
	for enemy in enemies:
		if enemy.dead or enemy.ally_left > 0.0:
			continue
		var distance_sq := enemy.position.distance_squared_to(from)
		if distance_sq < best_distance_sq:
			best_distance_sq = distance_sq
			best = enemy
	return best


## Half of a box round the player that is on screen all over: the view in 2D; in 2.5D smaller,
## since the near side of the tilted view is narrower (bounce and guide lines turn at its edges,
## parcels and rooms come down inside it).
func view_inner() -> Vector2:
	if view_25d != null:
		return view_25d.inner_half()
	return view_half()


## Whether a world point is on screen, `margin` past the edges counting as on (negative: that far
## inside). In 2.5D it's the ground the camera sees, wider and deeper ahead than behind.
func on_screen(point: Vector2, margin := 0.0) -> bool:
	if view_25d != null:
		return view_25d.sees(point, margin)
	var offset := (point - player.position).abs()
	var half := view_half() + Vector2.ONE * margin
	return offset.x <= half.x and offset.y <= half.y


func visible_enemies() -> Array[Enemy]:
	var visible: Array[Enemy] = []
	if view_25d != null:
		for enemy in enemies:
			if not enemy.dead and enemy.ally_left <= 0.0 and view_25d.sees(enemy.position):
				visible.append(enemy)
		return visible
	var half := view_half()
	for enemy in enemies:
		var offset := (enemy.position - player.position).abs()
		if not enemy.dead and enemy.ally_left <= 0.0 and offset.x < half.x and offset.y < half.y:
			visible.append(enemy)
	return visible


func random_visible_enemies(count: int) -> Array[Enemy]:
	var visible := visible_enemies()
	visible.shuffle()
	return visible.slice(0, count)


## A melee weapon just hit `hits` enemies, a boss among them if `hit_boss`.
func melee_impact(hits: int, hit_boss: bool) -> void:
	if hits >= SHAKE_CROWD:
		player.shake(0.08, 1.5)
	if hit_boss:
		hitstop(HITSTOP_SECONDS)


## Nearly freezes the game for `seconds` (at most once every HITSTOP_GAP).
func hitstop(seconds: float) -> void:
	if _frozen or dying or Time.get_ticks_msec() < _next_hitstop_msec:
		return
	_next_hitstop_msec = Time.get_ticks_msec() + roundi(HITSTOP_GAP * 1000.0)
	Engine.time_scale = HITSTOP_SPEED
	# Counted in real time: game time hardly moves meanwhile. A scene reloaded in between drops
	# the call, and _ready puts the speed back anyway.
	get_tree().create_timer(seconds, true, false, true).timeout.connect(_end_hitstop)


func _end_hitstop() -> void:
	# A hit-stop begun just before a 技能 must not let the game go on halfway through its cut-in, nor
	# one begun just before going down end the slow motion.
	if not _frozen and not dying:
		Engine.time_scale = 1.0


## The game standing quite still for `seconds` of real time, then `then` (0.1.1: a 技能 going off,
## SkillCutIn). The wait is paused with the tree, so the pause screen opened meanwhile holds it.
## The screensaver's logo hit a corner (BounceWeapon, after its blast): the achievement, and the
## cut-in (CORNER_FREEZE) unless one played lately, the game already stands still (a 技能's cut-in)
## or it is the 出发 page's demo.
func on_screensaver_corner() -> void:
	achievements.on_corner()
	if not previewing:
		corner_hit.emit()
	if previewing or _frozen or state != State.PLAYING or elapsed - _corner_cut_in_at < CORNER_CUT_IN_GAP:
		return
	_corner_cut_in_at = elapsed
	corner_cut_in.emit()
	freeze(CORNER_FREEZE, func() -> void: pass)


# --- The 出发 page's demo ------------------------------------------------------------------

## The 出发 page came up (Hud._process): the game behind it plays the demo (PREVIEW_CROWD).
func start_preview() -> void:
	if state != State.TITLE or previewing:
		return
	previewing = true
	_previewed = true
	_preview_home = player.position
	_preview_clock = 0.0
	_preview_spawn_left = 0.0
	_preview_cast_left = PREVIEW_FIRST_CAST
	Sound.hush = true
	get_tree().paused = false
	_fill_preview()


## The 出发 page went (back home, or 上班): the demo's crowd goes and the title stands still again.
func stop_preview() -> void:
	if not previewing:
		return
	previewing = false
	_clear_preview()
	Sound.hush = false
	if state == State.TITLE:
		get_tree().paused = true


## Clears the demo's floor (a new job picked, or the demo over): its crowd, the skill's copy and
## servers, the boost, the charge; the player back where it started.
func _clear_preview() -> void:
	# As a kill goes (_kill): hidden now, freed at the next grid rebuild, since a shot in flight
	# may still hold one.
	for enemy in enemies:
		enemy.dead = true
		enemy.visible = false
		_corpses.append(enemy)
	enemies.clear()
	for turret in turrets:
		if is_instance_valid(turret):
			turret.queue_free()
	turrets.clear()
	for clone in clones:
		if is_instance_valid(clone):
			clone.queue_free()
	clones.clear()
	player.boost_left = 0.0
	player.input_override = null
	player.position = _preview_home
	ultimates.charge = 0.0
	ultimates.casts = 0
	_preview_clock = 0.0
	_preview_spawn_left = 0.0
	_preview_cast_left = PREVIEW_FIRST_CAST
	if previewing:
		_fill_preview()


## Half the demo's crowd at once, near (PREVIEW_NEAR), the rest walking in after.
func _fill_preview() -> void:
	for i in PREVIEW_CROWD / 2:
		var away := rng.randf_range(PREVIEW_NEAR.x, PREVIEW_NEAR.y)
		spawn_enemy(PREVIEW_TYPES[rng.randi() % PREVIEW_TYPES.size()], player.position + random_direction() * away)


## A frame of the demo: what a frame of play does for the crowd and the skill, minus the spawner,
## the clock, touching the player, pickups, map objects, achievements and the run's data.
func _tick_preview(delta: float) -> void:
	_preview_clock += delta
	# A slow figure of eight round the start, so the weapons that aim where the player faces sweep.
	var phase := TAU * _preview_clock / PREVIEW_LOOP_SECONDS
	var target := _preview_home + Vector2(sin(phase), sin(phase * 2.0) * 0.5) * PREVIEW_ROAM
	var to_target := target - player.position
	player.input_override = (to_target / PREVIEW_ROAM * 2.0).limit_length(1.0) if to_target.length() > 2.0 else Vector2.ZERO
	_preview_spawn_left -= delta
	if _preview_spawn_left <= 0.0 and hostile_count() < PREVIEW_CROWD:
		_preview_spawn_left = PREVIEW_SPAWN_EVERY
		spawn_enemy(PREVIEW_TYPES[rng.randi() % PREVIEW_TYPES.size()], player.position + random_direction() * PREVIEW_RING)
	flow_field.update(delta, player.position)
	_rebuild_grid()
	_tick_enemies(delta)
	_tick_ultimate_things(delta)
	# The real 技能, again a little after the last one is over (servers, copy, allies, boost).
	if ultimates.seconds_left() <= 0.0 and not _frozen:
		_preview_cast_left -= delta
		if _preview_cast_left <= 0.0:
			_preview_cast_left = PREVIEW_CAST_GAP
			ultimates.charge = Ultimates.CHARGE_FULL
			ultimates.cast()


## Returns the wait's timer (null when going down), for what plays meanwhile to keep time with it.
func freeze(seconds: float, then: Callable) -> SceneTreeTimer:
	# Going down: no standing still (it would end the slow motion); what was to follow happens now.
	if dying:
		then.call()
		return null
	_frozen = true
	Engine.time_scale = 0.0
	var timer := get_tree().create_timer(seconds, false, false, true)
	timer.timeout.connect(_thaw.bind(then))
	return timer


## Whether the game stands still for a cut-in, a 技能 or a corner (freeze), for what waits it out.
func is_frozen() -> bool:
	return _frozen


func _thaw(then: Callable) -> void:
	_frozen = false
	Engine.time_scale = 1.0
	then.call()


## `silent` skips the hit sound, for damage that ticks constantly (the Wi-Fi field) and would
## otherwise patter non-stop; kills still pop.
func damage_enemy(enemy: Enemy, amount: float, push: Vector2 = Vector2.ZERO, source: String = "", silent: bool = false) -> void:
	# Shots still flying as the player goes down pass through: no kills, stars or damage counted
	# after the run's clock stopped.
	if enemy.dead or dying:
		return
	# A boss bracing for its second phase can't be hurt.
	if enemy.guarded():
		return
	enemy.take_hit(amount, push)
	damage_by_source[source] = damage_by_source.get(source, 0.0) + amount
	if not damage_since.has(source):
		damage_since[source] = elapsed
	Effects.damage_number(self, enemy.position, amount)
	# No spark for the constant ticks (the Wi-Fi field, the axes), which would cover the crowd.
	if not silent:
		# On the side the blow came from.
		var contact := -push.normalized() * enemy.radius * 0.6 if push != Vector2.ZERO \
			else Vector2(randf_range(-3.0, 3.0), randf_range(-3.0, 3.0))
		Effects.spark(self, enemy.position + contact, amount >= Effects.BIG_HIT)
	if push.length() >= DUST_PUSH and enemy.knockback_resist < 0.9:
		Effects.dust(self, enemy.position, push)
	if source == Jobs.data(player.job)["weapon"]:
		_taunt()
	if enemy.hp <= 0.0:
		_kill(enemy)
	elif not silent:
		Sound.play("hit")


## A line of the job's trash talk over the player (TAUNT_GAP apart at most).
func _taunt() -> void:
	if elapsed < _next_taunt_at:
		return
	say(Jobs.data(player.job)["lines"])


## One of `lines` over the player. Pushes the next trash talk back a whole TAUNT_GAP so the two
## don't stack over their head. (The global randi(): a run's own draws come from the day's streams,
## Daily.stream, and nothing said may shift them.)
func say(lines: Array) -> void:
	_next_taunt_at = elapsed + TAUNT_GAP
	Effects.callout(self, player.position + Vector2(0.0, -10.0), tr(lines[randi() % lines.size()]), Art.PAPER)


## A regular enemy's last word (Spawner.QUIPS) over where it fell, once in a QUIP_GAP.
func _quip(enemy: Enemy) -> void:
	if elapsed < _next_quip_at or not Spawner.QUIPS.has(enemy.type_name):
		return
	_next_quip_at = elapsed + randf_range(QUIP_GAP.x, QUIP_GAP.y)
	var lines: Array = Spawner.QUIPS[enemy.type_name]
	Effects.callout(self, enemy.position + Vector2(0.0, -8.0), tr(lines[randi() % lines.size()]), Art.PAPER, 11)


## A point just outside the visible screen in the given direction from the player, or, if
## that is water, the first of the opposite and the two sideways directions that is land:
## nothing walks out of the sea.
## How far behind an enemy is moved round again: RELOCATE_DISTANCE, or past the corners of where
## enemies come in on a wide screen.
func relocate_distance() -> float:
	return maxf(RELOCATE_DISTANCE, (view_half() + Vector2(SPAWN_MARGIN, SPAWN_MARGIN)).length() + RELOCATE_PAST_SPAWN)


func offscreen_point(direction: Vector2) -> Vector2:
	var half := view_half() + Vector2(SPAWN_MARGIN, SPAWN_MARGIN)
	var first_try := Vector2.ZERO
	for heading in [direction, -direction, direction.orthogonal(), -direction.orthogonal()]:
		var scale_x := half.x / absf(heading.x) if absf(heading.x) > 0.001 else INF
		var scale_y := half.y / absf(heading.y) if absf(heading.y) > 0.001 else INF
		var reach := minf(scale_x, scale_y)
		if view_25d != null:
			# Just past the edge of the ground seen that way: further ahead (north) than behind.
			var unit: Vector2 = heading.normalized()
			reach = view_25d.exit_distance(unit, SPAWN_MARGIN) / maxf(0.001, heading.length())
		var point: Vector2 = player.position + heading * reach
		if not city.is_water(point):
			return point
		if first_try == Vector2.ZERO:
			first_try = point
	return first_try


## Random spawn direction, biased toward where the player is walking so they run into enemies
## instead of outpacing them.
func random_direction() -> Vector2:
	if player.velocity.length_squared() > 1.0 and rng.randf() < 0.4:
		return Vector2.from_angle(player.velocity.angle() + rng.randf_range(-0.8, 0.8))
	return Vector2.from_angle(rng.randf() * TAU)


## The map's event coming on (the Spawner, at the map's MAP_EVENT time): it runs, and says so.
func start_map_event(event: Dictionary) -> void:
	map_events.start(event["id"], event["seconds"])


func announce(text: String) -> void:
	announced.emit(text)


func _kill(enemy: Enemy) -> void:
	enemy.dead = true
	kills += 1
	# The 出发 page's demo: the pop and the puff only, nothing charged, dropped or counted.
	if previewing:
		enemies.erase(enemy)
		Effects.poof(self, enemy.position, enemy.color)
		Effects.death_pop(self, enemy.body_sprite(), enemy.position, enemy.is_elite)
		enemy.visible = false
		_corpses.append(enemy)
		return
	score += Spawner.points_of(enemy.type_name)
	ultimates.on_killed(enemy)
	enemies.erase(enemy)
	telemetry.on_enemy_killed(enemy)
	if enemy.is_elite:
		Sound.boss_down()
	else:
		Sound.play("kill")
	Effects.poof(self, enemy.position, enemy.color)
	Effects.death_pop(self, enemy.body_sprite(), enemy.position, enemy.is_elite)
	if not enemy.is_elite:
		_quip(enemy)
	if enemy.is_elite:
		achievements.on_boss_killed(enemy.type_name)
		# Its last word, and whatever it left on the ground goes with it.
		var last_word: String = BossKits.KITS[enemy.type_name]["lines"].get("death", "") if BossKits.has(enemy.type_name) else ""
		if last_word != "":
			Effects.callout(self, enemy.position + Vector2(0.0, -20.0), tr(last_word), Art.PAPER, 13)
		enemy.release()
		Effects.ring(self, enemy.position, enemy.radius * 4.0, enemy.color)
		player.shake(0.25, 3.0)
		hitstop(BOSS_KILL_HITSTOP)
	var star: Pickup = null
	if enemy.xp_value > 0:
		star = _drop_xp(enemy.position, enemy.xp_value)
	perks.on_kill(enemy)
	if not _star_hint_done and star != null:
		_star_hint_done = true
		Settings.set_value("star_hint_shown", true)
		announce("捡星星升级！走近就会自动吸过来")
		# The live data had a first-time player stay at level 1 for 30 seconds: a toast at the top
		# wasn't enough to send them to the star.
		star.point_at()
	if enemy.is_elite:
		# A pick like a level-up's a beat later (0.4.0; the year-end bonus opened here until then). A
		# pausable timer, so a level-up or the pause screen holding the game holds it too; if the
		# run ends first (the tree stays paused) it never comes.
		var boss_name := tr(Spawner.ENEMY_TYPES[enemy.type_name]["name"])
		# OKR (0.4.5): down within its time, a second pick right after the first.
		var okr := rules.okr_hit(enemy)
		# A 刷新 for every boss down (0.8.7, the user: 打掉 boss 送刷新), given now so the pick it
		# brings can already use it. A meeting room's pick gives none.
		player.rerolls += BOSS_REROLLS
		get_tree().create_timer(BOSS_PICK_DELAY, false).timeout.connect(_pick_after_cut_in.bind(
			Spawner.ENEMY_TYPES[enemy.type_name]["art"], tr("%s被干掉了！") % boss_name,
			tr("赶上 DDL，多选一次，刷新 +1") if okr else tr("选一个带走，刷新 +1"), tr("%s被干掉了") % boss_name,
			tr("赶上 DDL") if okr else ""))
		# No 珍珠奶茶 from a boss since .99 (the user: 奶茶放到快递里面，boss 不用了): it comes in the
		# parcels on the ground (MapObjects) instead; .48–.98 every boss dropped one.
	# Regular kills drop no 珍珠奶茶 since .48, only now and then a magnet or a 午休 (a 红包 too
	# until 0.4.0).
	# Nothing but stars from a regular kill since 0.8.18 (the user: 小怪的磁铁也去掉; the 午休 went in
	# 0.8.17): the magnet is the parcels' and the 午休 the map's (MapObjects). MAGNET_DROP_CHANCE
	# and NAP_DROP_CHANCE are what they were until then.
	# Freed only once the grid no longer references it (next rebuild); until then queries skip
	# it via `dead`. Freeing now would leave a dangling entry for anything that queries before
	# the next rebuild.
	enemy.visible = false
	_corpses.append(enemy)


func _rebuild_grid() -> void:
	for corpse in _corpses:
		corpse.queue_free()
	_corpses.clear()
	_enemy_grid.clear()
	for enemy in enemies:
		var cell := _cell_of(enemy.position)
		if _enemy_grid.has(cell):
			_enemy_grid[cell].append(enemy)
		else:
			_enemy_grid[cell] = [enemy]


func _tick_enemies(delta: float) -> void:
	var target := player.position
	var relocate := relocate_distance()
	var relocate_sq := relocate * relocate
	for enemy in enemies:
		var separation := Vector2.ZERO if enemy.ghostly else _separation(enemy)
		# Ghosts drift through walls; everyone else takes the way round when one is in the way.
		var around := Vector2.ZERO
		if not enemy.ghostly:
			around = flow_field.heading(enemy.position)
			if around != Vector2.ZERO:
				enemy.detour_left = DETOUR_HOLD_SECONDS
			elif enemy.detour_left > 0.0:
				enemy.detour_left -= delta
				around = flow_field.heading(enemy.position, true)
		var heading := around if around != Vector2.ZERO else (target - enemy.position).normalized()
		if enemy.ally_left > 0.0:
			var foe := nearest_enemy(enemy.position, ALLY_SEEK)
			heading = ((foe.position if foe != null else target) - enemy.position).normalized()
		# The designer's copy close by draws it off the player (it keeps near the player, so no walls
		# to go round in between).
		var lure: Variant = _lure_for(enemy)
		if lure != null:
			heading = ((lure as Vector2) - enemy.position).normalized()
		enemy.tick(delta, heading, separation)
		if not enemy.ghostly:
			_keep_out_of_walls(enemy, target if lure == null else lure as Vector2, delta, around == Vector2.ZERO or lure != null)
		if enemy.position.distance_squared_to(target) > relocate_sq:
			var fresh_spot := offscreen_point(random_direction())
			enemy.position = fresh_spot if enemy.ghostly else city.resolve(fresh_spot, enemy.radius)


## The designer's copy within PlayerClone.LURE_RADIUS of the enemy (0.2.3), the closest of them,
## or null; bosses ignore it. Until 0.10.6 the outsourced workers drew enemies off the same way
## (the user: 去掉拉仇恨这个设定; the copy's was left as it is).
func _lure_for(enemy: Enemy) -> Variant:
	if clones.is_empty() or enemy.is_elite:
		return null
	var best: Variant = null
	var best_distance := INF
	for clone in clones:
		if not is_instance_valid(clone) or clone.is_queued_for_deletion() or clone.hp <= 0.0:
			continue
		var distance := clone.position.distance_squared_to(enemy.position)
		if distance < PlayerClone.LURE_RADIUS * PlayerClone.LURE_RADIUS and distance < best_distance:
			best_distance = distance
			best = clone.position
	return best


## Pushes an enemy out of buildings and the water. One walking straight that presses against a
## wall (a trunk, a building's corner) also slides along it toward the player's side; one
## already taking the flow field's way round needs no slide, which would only fight it.
func _keep_out_of_walls(enemy: Enemy, target: Vector2, delta: float, slide: bool) -> void:
	var resolved := city.resolve(enemy.position, enemy.radius)
	var push := resolved - enemy.position
	if slide and push.length_squared() > 0.0001:
		var along := push.orthogonal().normalized()
		if along.dot(target - resolved) < 0.0:
			along = -along
		resolved = city.resolve(resolved + along * enemy.speed * delta * 0.8, enemy.radius)
	enemy.position = resolved


## Position correction that pushes overlapping enemies apart, so crowds spread into a blob
## instead of stacking on one pixel. A boss shoulders through the crowd (.76, the user: 这样能更好的
## 打到 boss): the crowd still makes way for it, but only another boss pushes it back, so it is no
## longer held behind a wall of small fry.
func _separation(enemy: Enemy) -> Vector2:
	var push := Vector2.ZERO
	var cell := _cell_of(enemy.position)
	for cell_x in range(cell.x - 1, cell.x + 2):
		for cell_y in range(cell.y - 1, cell.y + 2):
			var bucket = _enemy_grid.get(Vector2i(cell_x, cell_y))
			if bucket == null:
				continue
			for other: Enemy in bucket:
				if other == enemy or other.ghostly:
					continue
				if enemy.is_elite and not other.is_elite:
					continue
				var offset := enemy.position - other.position
				var min_distance := enemy.radius + other.radius
				var distance_sq := offset.length_squared()
				if distance_sq < min_distance * min_distance and distance_sq > 0.0001:
					var distance := sqrt(distance_sq)
					push += offset / distance * (min_distance - distance)
	return push


func _tick_hostile_shots(delta: float) -> void:
	for i in range(hostile_shots.size() - 1, -1, -1):
		var shot := hostile_shots[i]
		shot.tick(delta, self)
		if shot.done:
			shot.queue_free()
			hostile_shots.remove_at(i)


func _check_player_contact() -> void:
	var strongest: Enemy = null
	var nearest_boss: Enemy = null
	for enemy in query_enemies(player.position, Player.HURT_RADIUS, false):
		# A leaping boss is up in the air (MeleeAttack): it only lands.
		if enemy.lift > 0.0:
			continue
		if strongest == null or enemy.damage > strongest.damage:
			strongest = enemy
		if enemy.is_elite and (nearest_boss == null or enemy.position.distance_squared_to(player.position) < nearest_boss.position.distance_squared_to(player.position)):
			nearest_boss = enemy
	if strongest == null:
		return
	var hp_before := player.hp
	hurt_player(strongest.damage, strongest.type_name, "charge" if strongest.is_charging() else "contact")
	# A hit that landed with a boss touching knocks the player off it (about BOSS_KNOCKBACK / 8
	# pixels, Player.SHOVE_DECAY), clear of its body, which near the player walks slower than they do.
	if nearest_boss != null and player.hp < hp_before:
		var away := player.position - nearest_boss.position
		player.knock_back((away.normalized() if away.length_squared() > 0.01 else -player.facing) * BOSS_KNOCKBACK)


func _cell_of(point: Vector2) -> Vector2i:
	return Vector2i(floori(point.x / GRID_CELL), floori(point.y / GRID_CELL))


# --- Pickups & XP --------------------------------------------------------------------------

## The new star where the enemy died, or with STAR_MERGE_FROM pickups down the star close by that
## took its XP in. With MAX_PICKUPS already down, the star farthest from the
## player goes and its XP comes into the new one: nothing is lost, the ones near keep coming.
func _drop_xp(at: Vector2, value: int) -> Pickup:
	if pickups.size() >= STAR_MERGE_FROM:
		var nearest: Pickup = null
		var nearest_sq := STAR_MERGE_RADIUS * STAR_MERGE_RADIUS
		for pickup in pickups:
			# One already flying in is about to be collected: its trail shouldn't change colour.
			if pickup.kind != Pickup.Kind.XP or pickup.attracted():
				continue
			var distance_sq := pickup.position.distance_squared_to(at)
			if distance_sq < nearest_sq:
				nearest_sq = distance_sq
				nearest = pickup
		if nearest != null:
			nearest.add_value(value)
			return nearest
	if pickups.size() >= MAX_PICKUPS:
		var farthest: Pickup = null
		var farthest_sq := -1.0
		for pickup in pickups:
			if pickup.kind != Pickup.Kind.XP:
				continue
			var distance_sq := pickup.position.distance_squared_to(player.position)
			if distance_sq > farthest_sq:
				farthest_sq = distance_sq
				farthest = pickup
		if farthest != null:
			value += farthest.value
			pickups.erase(farthest)
			farthest.queue_free()
	return _drop(Pickup.Kind.XP, at, value)


## Whether a regular kill drops a rare pickup: its `chance`, from `from_level` on (no gap between
## two of a kind since .72).
func _rare_drop_due(chance: float, from_level: int) -> bool:
	return level >= from_level and rng.randf() < chance


func _drop(kind: Pickup.Kind, at: Vector2, value: int) -> Pickup:
	var pickup := Pickup.new()
	pickup.setup(kind, value)
	pickup.position = at + Vector2(rng.randf_range(-3, 3), rng.randf_range(-3, 3))
	pickup_layer.add_child(pickup)
	pickups.append(pickup)
	return pickup


func _tick_pickups(delta: float) -> void:
	for i in range(pickups.size() - 1, -1, -1):
		var pickup := pickups[i]
		if pickup.tick(delta, player):
			pickups.remove_at(i)
			_collect(pickup)
			pickup.queue_free()


func _collect(pickup: Pickup) -> void:
	match pickup.kind:
		Pickup.Kind.XP:
			Sound.xp()
			Effects.pickup_glints(self).collected(pickup.position - player.position)
			add_xp(pickup.value)
		Pickup.Kind.HEAL:
			Sound.play("heal")
			player.heal(HEAL_AMOUNT)
			announce(tr("珍珠奶茶，回血 %d！") % roundi(HEAL_AMOUNT))
			say(REACTIONS["heal"])
		Pickup.Kind.MAGNET:
			Sound.play("magnet")
			# Only the stars on screen (.48, the user: 不是全图，而是全屏幕): the view is centred on
			# the player.
			var half := view_half()
			for other in pickups:
				var offset := (other.position - player.position).abs()
				if other.kind == Pickup.Kind.XP and offset.x <= half.x and offset.y <= half.y:
					other.attract()
			announce("磁铁！屏幕里的星星都飞过来了")
		Pickup.Kind.NAP:
			take_nap()


## A 午休 (NAP_SECONDS): every enemy on the map stops where it is, bosses for the whole time too,
## and the ones that turn up before it's over (spawn_enemy).
## `seconds` is the map's 午休's (MapObjects.NAP_SECONDS, 0.8.17); a dropped one's is NAP_SECONDS.
func take_nap(seconds: float = NAP_SECONDS) -> void:
	naps += 1
	nap_left = maxf(nap_left, seconds)
	for enemy in enemies:
		enemy.stun(seconds, 1.0)
		if enemy.is_elite:
			# Off to the upper right: straight above are its speech bubble and health bar.
			Effects.callout(self, enemy.position + Vector2(enemy.radius + 8.0, -enemy.radius), "Zzz", Art.BLUE, 13)
	Sound.play("standup")
	Effects.ring(self, player.position, view_half().length(), Art.BLUE)
	announce(tr("午休！所有怪定住 %d 秒") % roundi(seconds))
	say(REACTIONS["nap"])


## A source's damage per second while the player had it (.46, the result's 伤害排行): its total
## over the time since it first dealt damage, so a weapon taken late isn't measured against the
## minutes before it came (at least a second, so one early hit doesn't read as a huge number).
func dps_of(source: String) -> float:
	return damage_by_source.get(source, 0.0) / maxf(elapsed - damage_since.get(source, 0.0), 1.0)


## A straight line from 0.3.22 (the user, after a live run at level 23 by 6:30 with every star
## picked up: 升级经验改成线性增长，10:00 45 级左右): 5 + XP_PER_LEVEL a level past the first four,
## so a player who picks up nine stars in ten reaches about 20 by 5:00, 28 by 6:30, 45 by 10:00
## (35 with the old curve). 8.5 since 0.3.28 (the user, after a live clear at 46 by 10:00: 升级改慢一点，
## 10min 40 级): the same stars reach about 40 by 10:00. .33–0.3.21 it got 10 steeper still from level 10 (the user then found
## the level-ups too frequent; + max(0, level - 20) * 4 before that). The first four level-ups are
## on the line too since 0.8.17 (the user: 升级改成完全线性): 5 / 14 / 22 / 31, where they took
## 3 / 7 / 13 / 20 (EARLY_LEVEL_XP) so a new run got its first upgrades quickly.
func xp_to_next() -> int:
	return xp_needed(level)


## XP from `at_level` to the next, as xp_to_next() (static so the 官网 can list the curve).
# 8.0 and a first level of 4 since 0.8.17 (the user: 整体升级要的经验稍微调低一点点; 8.5 and 5 before).
const XP_PER_LEVEL := 8.0


static func xp_needed(at_level: int) -> int:
	return 4 + roundi((at_level - 1) * XP_PER_LEVEL)


func add_xp(amount: int) -> void:
	# The card's multiplier (跳槽, 0.4.5; 0.4.5–0.12.1 the day's rule's too).
	xp += rules.scaled_xp(amount)
	while xp >= xp_to_next():
		xp -= xp_to_next()
		level += 1
		queued_level_ups += 1
	_offer_level_up(true)


## The next pick due, if the game is free for it: a boss's first (offer_boss_pick), then the
## banked level-ups. `glow`: a level-up just earned in play, which gets the promotion's light first
## (LEVEL_UP_GLOW_SECONDS); `sound` false once the light already played it.
func _offer_level_up(glow := false, sound := true) -> void:
	if state != State.PLAYING or dying or _glowing or (queued_level_ups <= 0 and queued_boss_picks <= 0):
		return
	# Not over a cut-in's standing still (it holds the game already), nor before a boss's pick (its
	# own cut-in came first).
	if glow and not _frozen and queued_boss_picks <= 0:
		_glowing = true
		Sound.play("level_up")
		Effects.level_up_glow(self, freeze(LEVEL_UP_GLOW_SECONDS, _after_level_up_glow))
		return
	boss_offer = queued_boss_picks > 0
	if boss_offer:
		boss_offer_title = _boss_pick_titles.pop_front() if not _boss_pick_titles.is_empty() else ""
	_offer_lucky = upgrades.lucky_card()
	current_choices = upgrades.roll_choices(upgrades.choice_count(_offer_lucky), _offer_level())
	# Only a card that really came out counts (a near-empty pool may not fill the extra slot).
	_offer_lucky = _offer_lucky and current_choices.size() > upgrades.choice_count()
	telemetry.on_offer(current_choices)
	if _offer_lucky:
		telemetry.on_lucky_card()
	state = State.LEVEL_UP
	get_tree().paused = true
	if sound:
		Sound.play("level_up")
	level_up_offered.emit(current_choices, _offer_lucky)


func _after_level_up_glow() -> void:
	_glowing = false
	_offer_level_up(false, false)


## Whether the level-up on screen can be redrawn (刷新, .96): a 刷新 left this run, and something to
## redraw (only 摸鱼一会儿 is left once everything is maxed, and it would come back the same).
func can_reroll() -> bool:
	# A desk's cards aren't a level-up's to redraw (like a year-end bonus's upgrade), nor the 规则卡.
	if state != State.LEVEL_UP or player.rerolls <= 0 or desk_offer or rule_offer:
		return false
	return current_choices.any(func(choice: Dictionary) -> bool: return choice["kind"] != "heal")


## 刷新 (.96, the user: 新加刷新的能力，每局默认一次): spends one of the run's Player.rerolls and
## redraws the level-up on screen, as many cards as before (luck's extra one stays), the job's
## pair kept when it was due (Upgrades.roll_choices with `reroll`). Rarities are rolled again too.
func reroll_upgrade() -> void:
	if not can_reroll():
		return
	player.rerolls -= 1
	telemetry.on_reroll()
	var count := upgrades.choice_count(_offer_lucky)
	current_choices = upgrades.roll_choices(count, _offer_level(), true)
	_offer_lucky = _offer_lucky and current_choices.size() > upgrades.choice_count()
	telemetry.on_offer(current_choices)
	Sound.play("level_up")
	level_up_offered.emit(current_choices, _offer_lucky)


func choose_upgrade(index: int) -> void:
	if state != State.LEVEL_UP or index < 0 or index >= current_choices.size():
		return
	if rule_offer:
		_take_rule_card(current_choices[index])
		return
	if desk_offer:
		_take_desk(current_choices[index])
		return
	var picked: Dictionary = current_choices[index]
	upgrades.apply(picked)
	telemetry.on_pick(picked)
	achievements.on_card_picked(picked)
	# A weapon taken as far as it goes (0.5.11): a line about it, said once play resumes.
	if picked["kind"] == "weapon":
		var weapon := player.get_weapon(picked["id"])
		if weapon != null and Upgrades.weapon_maxed(weapon):
			say(REACTIONS["maxed"])
	if boss_offer:
		queued_boss_picks -= 1
		boss_picks += 1
		boss_offer = false
	else:
		queued_level_ups -= 1
	Sound.play("pick")
	state = State.PLAYING
	get_tree().paused = false
	inventory_changed.emit()
	# Several picks can be banked at once (big gems, a boss down meanwhile); offer them back to back.
	_offer_level_up()


## The level the offer on screen is for (Upgrades.roll_choices: the job's pair is due at some): a
## level-up's own, `level` having counted every banked one already; a boss pick's none (0), so it
## never brings the job's pair a second time.
func _offer_level() -> int:
	return 0 if boss_offer else level - queued_level_ups + 1


## A boss down or a meeting room won (0.4.0, the user: 干掉 boss 和升级一样，给选择): a pick on the
## level-up panel, headed `title` (who went down), as many cards as a level-up and rarities by luck
## the same. It doesn't move the level on. Offered at once when the game is free, or after
## whatever is on screen, before the banked level-ups.
func offer_boss_pick(title: String) -> void:
	queued_boss_picks += 1
	_boss_pick_titles.append(title)
	_offer_level_up()


# --- Things on the map (MapObjects, .99) -------------------------------------------------

## A charged desk (MapObjects): its cards on the level-up panel, the game held meanwhile. Waits
## for a free moment when a level-up or anything else is on screen.
func offer_desk(golden: bool) -> void:
	if state != State.PLAYING:
		map_objects.desk_waiting.append(golden)
		return
	desk_offer = true
	current_choices = upgrades.desk_choices(golden)
	state = State.LEVEL_UP
	get_tree().paused = true
	Sound.play("level_up")
	level_up_offered.emit(current_choices, false)


## The desk card picked: added to the player; then whatever level-ups were banked meanwhile.
func _take_desk(choice: Dictionary) -> void:
	upgrades.apply(choice)
	telemetry.on_desk(choice)
	desk_offer = false
	Sound.play("pick")
	state = State.PLAYING
	get_tree().paused = false
	inventory_changed.emit()
	_offer_level_up()


## A meeting room cleared in time (MapObjects): a pick like a boss's (a year-end bonus until 0.4.0).
func open_meeting_bonus() -> void:
	_pick_after_cut_in("meeting_room", tr("会开完了！"), tr("%d 个精英都打完了，选一个带走") % MapObjects.ROOM_ELITES, tr("会开完了"))


## A boss pick after its cut-in: what earned it, then the cards (offer_boss_pick, headed
## `pick_title`), and a second pick headed `extra_title` when there is one (OKR, 0.4.5). Straight to
## the cards (which wait their turn as ever) when no cut-in can play (play_cut_in).
func _pick_after_cut_in(art: String, title: String, line: String, pick_title: String, extra_title := "") -> void:
	var offer := func() -> void:
		offer_boss_pick(pick_title)
		if extra_title != "":
			offer_boss_pick(extra_title)
	if not play_cut_in(art, title, line, offer):
		offer.call()


## Stands the game still CUT_IN_SECONDS for a cut-in (`art`, `title`, `line`; Hud), then `then`.
## False, and nothing happens, when one can't play: the game already stands still (a 技能's, a corner's
## or another cut-in), a dialog is up, or it is the 出发 page's demo; the caller says it its usual way.
func play_cut_in(art: String, title: String, line: String, then := Callable()) -> bool:
	if state != State.PLAYING or _frozen or previewing or dying:
		return false
	cut_in.emit(art, title, line)
	freeze(CUT_IN_SECONDS, then if then.is_valid() else func() -> void: pass)
	return true


## A pickup put down by something on the map (a parcel's contents, MapObjects).
func drop(kind: Pickup.Kind, at: Vector2, value: int) -> Pickup:
	return _drop_xp(at, value) if kind == Pickup.Kind.XP else _drop(kind, at, value)


# --- Run state -----------------------------------------------------------------------------

## Picks the job on the title screen: remembered for next time, and the player rebuilt as it
## (build, look, starting weapon).
func set_job(job_id: String) -> void:
	if state != State.TITLE or job_id == player.job:
		return
	Settings.set_value("job", job_id)
	for weapon in player.weapons:
		weapon.queue_free()
	player.weapons.clear()
	player.setup_job(job_id)
	_give_starting_weapons()
	inventory_changed.emit()
	# The demo starts over with the new job: the last one's crowd, copy or servers go.
	if previewing:
		_clear_preview()


## What every run starts with: the job's own weapon, then the day's 今日武器 at level 1 (0.13.0).
func _give_starting_weapons() -> void:
	player.add_weapon(Upgrades.create_weapon(Jobs.data(player.job)["weapon"]))
	if day_weapon != "":
		player.add_weapon(Upgrades.create_weapon(day_weapon))


## The 出发 page's 普通 / 无尽 switch: remembered for next time; nothing else changes before the run.
func set_endless(on: bool) -> void:
	if state != State.TITLE:
		return
	endless = on
	Settings.set_value("endless", on)
	# Only 无尽模式 has bosses past the fourth.
	spawner.replan()


## The pause screen's 早退 (before the ten minutes are over) or 下班 (in 加班): the run ends there, on
## the result screen like one that went down (0.12.1, the user: 所有下班都给结算页; straight back to
## the title screen until then, as 回主页 still does).
func clock_out() -> void:
	if (state != State.PLAYING and state != State.PAUSED) or dying:
		return
	_end_run(true)


## The result screen's 回主页 (换职业 until .46; the pause screen's 下班 until 0.12.1): back to the title
## screen (to pick another job or map), a run still going counted as given up.
func change_job() -> void:
	_record_given_up()
	achievements.finish()
	telemetry.finish("restart")
	skip_title = false
	get_tree().paused = false
	get_tree().reload_current_scene()


## A run left from the pause screen (重新开始, 下班) goes on its board (it went into 战绩 as 下班
## until 0.4.4); one that already ended was recorded then, and the title screen has no run to record.
func _record_given_up() -> void:
	if state == State.PLAYING or state == State.PAUSED:
		# On its board too once it lasted Leaderboard.MIN_SECONDS (.96, the user: 下班也算), sent now since no result
		# screen follows; not awaited: it finishes on the Cloud node, which outlives the scene.
		if Leaderboard.record_run(self) and Leaderboard.online() and Leaderboard.has_name():
			Leaderboard.submit()
		RunHistory.record(self, "quit")


## Leaves the title screen. After the 出发 page's demo the run starts on a fresh scene, as 再来一局
## does: the demo's kills, damage, skill and crowd would otherwise carry into it.
func start_run() -> void:
	if state != State.TITLE:
		return
	if _previewed:
		stop_preview()
		skip_title = true
		get_tree().paused = false
		get_tree().reload_current_scene()
		return
	state = State.PLAYING
	get_tree().paused = false
	_on_run_started()


## The title screen left (or a run begun straight away, 再来一局): the 规则卡 first (offer_rule_cards),
## unless the day turned.
func _on_run_started() -> void:
	# The day turned (00:00 UTC) on the title screen (0.4.3): back to it on a fresh scene, laid out
	# from the new day's seed and showing its job.
	if Daily.today() != run_day:
		skip_title = false
		get_tree().reload_current_scene()
		return
	offer_rule_cards()


## 规则卡 (0.4.5, Rules): before the clock starts, the day's three on the level-up panel, the game
## held until one is taken (_take_rule_card). Every run, 再来一局 too: a run may take another.
func offer_rule_cards() -> void:
	# A test's --card=none: no card, straight into the run (the balance bot's plain run).
	if Settings.overrides.get("card", "") == "none":
		_begin_run()
		return
	rule_offer = true
	current_choices = Rules.card_choices()
	state = State.LEVEL_UP
	get_tree().paused = true
	level_up_offered.emit(current_choices, false)


## The 规则卡 taken: on the player, then the run starts.
func _take_rule_card(choice: Dictionary) -> void:
	rules.take_card(choice["id"])
	rule_offer = false
	Sound.play("pick")
	state = State.PLAYING
	get_tree().paused = false
	inventory_changed.emit()
	_begin_run()


## The run under way, its 规则卡 taken: reported, the music, and the tilt zeroed to how the phone is
## held right now, and said so: without the hint, the first tilt player wonders why holding the phone
## at an angle doesn't send them running.
func _begin_run() -> void:
	# Every run starts the same since 0.4.0 (the user: 每个人每次进来都是平等的): nothing from earlier
	# runs (打卡's landmark bonuses, 培训) goes on the player any more.
	# A test run (TestMode) isn't reported: it would skew the live numbers.
	if not TestMode.on:
		telemetry.start()
	elif TestMode.start_minute > 0:
		_fast_forward(TestMode.start_minute)
	Sound.music("battle")


## Seeds the run's streams from today's seed (Daily), and notes the day.
func _seed_streams() -> void:
	run_day = Daily.today()
	rng = Daily.stream("run")
	# The cards are drawn afresh every run (0.5.9, the user: 不要固定第一次升级出的卡，不要和选什么规则有关):
	# the day's stream made the same offers run after run, the first level-up's every time. A test's
	# --seed still fixes them (Daily.stream), so a seed replays and paired bot runs stay paired.
	if Settings.overrides.has("seed"):
		card_rng = Daily.stream("cards")
	else:
		card_rng = RandomNumberGenerator.new()
		card_rng.randomize()
	spawn_rng = Daily.stream("spawns")
	object_rng = Daily.stream("objects")
	event_rng = Daily.stream("events")


## 测试模式: the run as if played up to `minute`: the clock there, the bosses before it skipped,
## and the level a player who picks up every star would have, each level-up a random card, plus
## a random card for each skipped boss's pick.
func _fast_forward(minute: int) -> void:
	elapsed = minute * 60.0
	var bosses := spawner.skip_to(elapsed)
	var picks := TestMode.level_at(minute) - 1
	for i in picks:
		if level < TestMode.level_at(minute):
			level += 1
		var choices := upgrades.roll_choices(upgrades.choice_count(), level)
		if not choices.is_empty():
			upgrades.apply(choices[rng.randi() % choices.size()])
	# Each skipped boss's pick (0.4.0), taken at random like the level-ups'.
	for i in bosses:
		var boss_choices := upgrades.roll_choices(upgrades.choice_count())
		if not boss_choices.is_empty():
			upgrades.apply(boss_choices[rng.randi() % boss_choices.size()])
	xp = 0
	player.hp = player.max_hp
	inventory_changed.emit()
	announce(tr("测试模式：从 %d:00 开始，职级已升到 %s") % [minute, Maps.rank_of(level)])


## 测试模式 (the pause screen's buttons): the run's weather now.
func test_weather() -> void:
	var map_event: Dictionary = spawner.weather
	start_map_event(map_event)
	announce(map_event["text"])


## 测试模式: straight to the next level-up.
func test_level_up() -> void:
	add_xp(xp_to_next() - xp)


func set_paused(value: bool) -> void:
	if value and state == State.PLAYING and not dying:
		state = State.PAUSED
		get_tree().paused = true
	elif not value and state == State.PAUSED:
		state = State.PLAYING
		get_tree().paused = false


func restart() -> void:
	# A run given up from the pause screen; after it ended it was already sent.
	_record_given_up()
	achievements.finish()
	telemetry.finish("restart")
	# Straight into the next run, unless the day turned (00:00 UTC, 0.4.3) since this one was laid out:
	# then the title screen, to show the new day's job before its run.
	skip_title = Daily.today() == run_day
	get_tree().paused = false
	get_tree().reload_current_scene()


## Going down ends the run (返聘 brought a player back once until 0.4.0): since 0.6.0 after a second
## of slow motion with the player falling over and the screen going grey (DEATH_SECONDS).
func _on_player_died() -> void:
	if dying or state != State.PLAYING:
		return
	dying = true
	# The weapons stop with their owner; what they already fired flies on harmlessly (damage_enemy).
	for weapon in player.weapons:
		weapon.process_mode = Node.PROCESS_MODE_DISABLED
	player.fall()
	Engine.time_scale = DEATH_SPEED
	death_started.emit()
	# Real time, and on through a pause (none can open meanwhile, set_paused).
	get_tree().create_timer(DEATH_SECONDS, true, false, true).timeout.connect(_after_dying)


func _after_dying() -> void:
	Engine.time_scale = 1.0
	_end_run()


## The enemies still against the player (the relabelled ones are on their side).
func hostile_count() -> int:
	var count := 0
	for enemy in enemies:
		if enemy.ally_left <= 0.0:
			count += 1
	return count


## The 大招's leftovers, every frame of play: the servers fire, a copy is hurt by what touches it
## like the player, and the relabelled crowd turns on the rest (Enemy.make_ally): each one walks at
## the nearest of the others, and touching one, each hurts the other by its own contact damage
## every ALLY_FIGHT_EVERY; one whose health or time runs out is gone, no kill and no star.
func _tick_ultimate_things(delta: float) -> void:
	for i in range(turrets.size() - 1, -1, -1):
		if not turrets[i].tick(delta):
			turrets.remove_at(i)
	for i in range(clones.size() - 1, -1, -1):
		if not is_instance_valid(clones[i]) or clones[i].is_queued_for_deletion():
			clones.remove_at(i)
			continue
		var clone := clones[i]
		var strongest: Enemy = null
		for enemy in query_enemies(clone.position, Player.HURT_RADIUS, false):
			if enemy.lift <= 0.0 and (strongest == null or enemy.damage > strongest.damage):
				strongest = enemy
		if strongest != null:
			clone.take_damage(strongest.damage)
	for enemy in enemies.duplicate():
		if enemy.ally_left <= 0.0:
			continue
		enemy.ally_left -= delta
		enemy.ally_fight_left -= delta
		if enemy.ally_left <= 0.0 or enemy.hp <= 0.0:
			_dismiss_ally(enemy)
			continue
		if enemy.ally_fight_left > 0.0:
			continue
		var foes := query_enemies(enemy.position, enemy.radius + 4.0, false)
		if foes.is_empty():
			continue
		enemy.ally_fight_left = ALLY_FIGHT_EVERY
		var foe := foes[0]
		damage_enemy(foe, enemy.damage, (foe.position - enemy.position).normalized() * 40.0, Ultimates.SOURCE, true)
		enemy.take_hit(foe.damage, (enemy.position - foe.position).normalized() * 40.0)
		if enemy.hp <= 0.0:
			_dismiss_ally(enemy)


func _dismiss_ally(enemy: Enemy) -> void:
	enemy.dead = true
	enemy.ally_left = 0.0
	enemies.erase(enemy)
	Effects.poof(self, enemy.position, Enemy.ALLY_TINT)
	# Freed at the next grid rebuild, as a kill is (_kill): the grid may still list it till then.
	enemy.visible = false
	_corpses.append(enemy)


## The ten minutes are over (0.12.0): 加班 starts. What was still up is counted, and lasting the ten
## minutes is judged at this very moment, ahead of 加班's hits: the achievements (满血, 稳如老狗 go by
## the health now) and the totals, saved at once so that a page closed in 加班 keeps them
## (Achievements.reach_shift). Then a cut-in says how much harder it gets (a line at the top when
## none can play), ahead of the 10:00 boss's, which says its name in a line then.
func _start_overtime() -> void:
	overtime = true
	left_at_end = hostile_count()
	achievements.tick(Achievements.CHECK_GAP)
	achievements.reach_shift()
	Sound.play("alarm")
	# One line: the cut-in's band has room for its title and a line, not two.
	var harder := tr("怪物生命、伤害 ×%s，每 %d 秒再 +%d%%") % [UiKit.times_text(Spawner.OVERTIME_JUMP), roundi(Spawner.OVERTIME_STEP_SECONDS),
		roundi((Spawner.OVERTIME_GROWTH - 1.0) * 100.0)]
	if not play_cut_in(Jobs.data(player.job)["art"], tr("加班！"), harder):
		announce(tr("加班！") + harder)


## Whether this run lasted its ten minutes (SHIFT_SECONDS), into 加班 (0.12.0; where it ended in
## 0.11.0): what the achievements and totals for the ten minutes go by.
func lasted_shift() -> bool:
	return elapsed >= SHIFT_SECONDS


## How this run ended, or would if it ended now (RunHistory.ENDINGS, 0.12.1): 被裁, 早退, 累倒, 下班 or
## 通宵, by how it ended and whether it lasted the ten minutes.
func ending() -> String:
	return RunHistory.ending_of("quit" if left_run else "full" if full_run() else "died", elapsed)


## Whether this run lasted to MAX_SECONDS and so ended by itself, not by going down (0.12.0; the ten
## minutes in 0.11.0, the full hour 0.3.0–0.10.11).
func full_run() -> bool:
	return elapsed >= MAX_SECONDS


## `left`: by the player (clock_out, 0.12.1), not by going down or running out its time.
func _end_run(left := false) -> void:
	if state == State.ENDED:
		return
	state = State.ENDED
	left_run = left
	# A run that lasted Leaderboard.MIN_SECONDS goes on the boards (the result screen sends it, and
	# asks for a 昵称 first when there is none).
	Leaderboard.record_run(self)
	# What 历史战绩 tells the endings apart by, with how long it lasted (RunHistory.ending_of): one that
	# went down in 加班 kept apart since 0.12.0, as the 0.12.0 game shows it.
	RunHistory.record(self, "quit" if left else "full" if full_run() else "overtime" if lasted_shift() else "died")
	get_tree().paused = true
	# Before the run's data goes out and the result screen is built: both list what it earned.
	achievements.finish()
	# Only MAX_SECONDS ends a run by itself (0.12.0; the ten minutes in 0.11.0, the full hour
	# 0.3.0–0.10.11). One left from the pause screen says restart as before 0.12.1, when it went
	# straight to the title screen; `won` tells each before the ten minutes from one after.
	var result := "restart" if left else "full" if full_run() else "died"
	telemetry.finish(result)
	Sound.stop_music()
	# The cheer for one that lasted the ten minutes, even if 加班 got it in the end.
	Sound.play("win" if lasted_shift() else "lose")
	run_ended.emit()


func _add_layer(z: int) -> Node2D:
	var layer := Node2D.new()
	layer.z_index = z
	add_child(layer)
	return layer


static func _register_input_actions() -> void:
	var bindings := {
		"move_left": [KEY_A, KEY_LEFT],
		"move_right": [KEY_D, KEY_RIGHT],
		"move_up": [KEY_W, KEY_UP],
		"move_down": [KEY_S, KEY_DOWN],
	}
	var stick := {
		"move_left": [JOY_AXIS_LEFT_X, -1.0],
		"move_right": [JOY_AXIS_LEFT_X, 1.0],
		"move_up": [JOY_AXIS_LEFT_Y, -1.0],
		"move_down": [JOY_AXIS_LEFT_Y, 1.0],
	}
	for action: String in bindings:
		if InputMap.has_action(action):
			continue
		InputMap.add_action(action, 0.2)
		for keycode: Key in bindings[action]:
			var key_event := InputEventKey.new()
			# Physical keys so WASD stays in the same place on non-QWERTY layouts.
			key_event.physical_keycode = keycode
			InputMap.action_add_event(action, key_event)
		var motion := InputEventJoypadMotion.new()
		motion.axis = stick[action][0]
		motion.axis_value = stick[action][1]
		InputMap.action_add_event(action, motion)
