class_name Hud
extends CanvasLayer
## Screen-space UI, drawn after the design canvas 「硅谷幸存者 · 界面设计」: the HUD (upgrade slots,
## XP, clock, boss readouts, kills, district, joystick, hints) and the title, level-up, funding
## bag, pause, result and settings screens. Keeps running while the tree is paused so the
## screens can take input. The pieces come from UiKit.
## Screen visibility follows game.state every frame instead of being toggled by events, so a
## pick made from code (the smoke-test bot) closes the level-up screen too.
## Layout is anchored rather than placed, because the view is 640x360 or wider in landscape
## and 360x640 or taller on an upright phone in portrait; a phone set to landscape turns the
## whole layer a quarter turn instead (fit_screen, Game.apply_orientation). A screen is built
## when it opens, in the arrangement for the shape the HUD has then.

## Ignore picks for a moment after the cards appear, so keys held down while playing don't
## choose one by accident.
const PICK_DELAY_MS := 300
## How big the HUD comes out on a computer, of the size the stretched view alone would give it
## (0.3.38, the user: 网站版本的按钮什么的都太大了). The view is a phone's 640x360 blown up to fill
## the window, which put every button and line of text at about twice a phone's size. Only the
## HUD shrinks: the world, and how much of it is in sight, stays as it was.
const DESKTOP_UI_SCALE := 0.7
## In a small browser window the HUD shrinks less, so a HUD pixel never comes out under this many
## of the browser's own pixels: about what a phone held upright gets (360 across 390).
const DESKTOP_UI_MIN_CSS := 1.1
const SLOT_COUNT := 6
const SLOT_SIZE := 19.0
## Rows of SLOT_COUNT built for weapons and for passives: enough for 无尽模式's every passive (0.3.24).
const SLOT_ROWS_MAX := 3
## The title screen's cast standing on a line: art, height, how high it hops from.
const TITLE_SIZE := 44
## What the game is about, on home.
## With what to do in it since 0.11.0 (the user: 目前看游戏确实没啥目标), and 加班 after the ten
## minutes since 0.12.0.
const THEME_LINE := "撑过 10 分钟还要加班，打 Bug、打老板，拿高分"
## The smallest a level-up card's name (17 upright) goes to share its row with the card's tags.
const CARD_NAME_SMALLER := 15
## The logo's badge left of the name on the home screen (0.5.8): its height and the gap after it,
## as shares of the name's font size, so the two shrink together when the name has to.
const TITLE_BADGE_HEIGHT := 1.4
const TITLE_BADGE_GAP := 0.3
## The office block under the home screen's tiles (0.7.1): hidden below the first, at most the second.
const TITLE_OFFICE_MIN_HEIGHT := 72.0
## The room kept clear at each side of the screen by the banner under the announcements (_badge).
const BADGE_MARGIN := 12.0
## The same for a line at the top (_show_toast) and a boss hint at the bottom, with the room inside
## their own edges.
const TOAST_MARGIN := 28.0
const TITLE_OFFICE_MAX_HEIGHT := 190.0
const LOW_HP_RATIO := 0.35
## How red the screen's edges flash for a hit just taken (of the low-health vignette's full red).
const HURT_FLASH := 0.6
const XP_BAR_SIZE := Vector2(96, 18)
## The boss bar sits under the clock; on an upright phone it must clear the buttons on the right
## (the district's name was there too until 0.6.2, the minimap until .44).
const BOSS_BAR_WIDTH := 110.0
const BOSS_BAR_WIDTH_PORTRAIT := 80.0
## Level-up cards side by side when there are more than three of them (luck's extra card).
const LEVEL_UP_CARD_MIN_WIDTH := 112.0
## A rarer level-up card's edge, and the rarity it glows from (3, 史诗). As wide as an ordinary
## card's since 0.8.17 (the user: 优秀的卡的框的宽度和普通一样的吗 → 宽度一致; 4 in 0.8.11–0.8.16,
## UiKit.OUTLINE_HEAVY before): the rarity shows in the edge's colour, the fill and the tag.
const RARITY_CARD_EDGE := UiKit.OUTLINE
const RARITY_GLOW_FROM := 3
## The next-boss countdown under the clock shows this many seconds ahead.
const NEXT_BOSS_WARNING := 20.0
## How long the 昵称 dialog waits after the last keystroke before asking the server (.97).
const NAME_CHECK_DELAY := 0.4
## The 大招 button's size (_build_ultimate_button).
## 40 since 0.1.0 (the user: 大招改小一点); 48 until then.
const ULTIMATE_SIZE := 40.0
## Room between the district over it and the 技能 button (0.1.1, the user: 大招位置稍微往下一点，和地图
## 名字靠太近了): on top of the column's own 6. Since 0.6.2 it's under the kills and pause row.
const ULTIMATE_GAP := 12.0
## How long the first-boss hint saying what the 大招 does stays up: longer than a toast, it's a
## sentence to read.
const ULTIMATE_HINT_SECONDS := 4.0
## Charged and waiting (0.3.25, the user: 技能满了后，一直闪，带电火花之类的闪): the button blinks this
## many times a second, a full ring round it, and ULTIMATE_SPARKS little bolts crackle off the ring,
## drawn anew every ULTIMATE_SPARK_SECONDS so they jump about.
const ULTIMATE_BLINK_HZ := 3.0
const ULTIMATE_SPARKS := 4
const ULTIMATE_SPARK_SECONDS := 0.08
const ULTIMATE_SPARK_COLOR := Color("8fe3ff")
## A first few runs show how to move until the player does, after this long standing still.
const MOVE_HINT_AFTER := 2.0
const MOVE_HINT_RUNS := 3
const WARNING_SECONDS := 3.5
## Space kept around a screen that has to shrink to fit.
const FIT_MARGIN := 8.0
## How the last hit landed (Telemetry.last_hurt_how), for the result's 凶手 line when the killer has
## no line of its own to say (a boss says its BossKits "kill" line instead).
const KILL_CAUSES := {"charge": "被冲过来撞倒", "bullet": "被子弹命中", "heat": "被热晕了"}
## The cloud save's state on the settings and the 云存档 page, one per Cloud.Status.
const CLOUD_STATUS_TEXT := [
	"这个版本不连云端，进度只存在这台设备上",
	"正在连接…",
	"已同步",
	"没连上，进度先存在这台设备上，之后会自动补传",
	"已关闭，进度只存在这台设备上",
]
## Cloud.Redeem as cloud_action reports it (Telemetry).
const REDEEM_RESULTS := ["ok", "invalid", "not_found", "offline"]
## What entering a 存档码 came to, one per Cloud.Redeem.
const REDEEM_NOTES := [
	"找回了，两边的进度已经合并",
	"存档码是 12 位字母和数字，再核对一下",
	"没找到这个存档码",
	"没连上云端，稍后再试",
]

var game: Game

var _root: Control
var _top_bar: Control
var _xp_bar: ProgressBar
var _level_label: Label
var _time_label: Label
## What follows the clock: / 10:00, then 加班 in red once the ten minutes are over (0.12.0), with how
## much tougher it has made everything so far (加班 ×2.6, the user picked it, so the climb shows);
## and the room as wide before the clock, which keeps it in the middle.
var _shift_label: Label
var _clock_balance: Control
## The 加班 multiplier _shift_label shows (Spawner.overtime_times), 0 before 加班.
var _shown_overtime_times := 0.0
var _center_column: VBoxContainer
var _next_boss_pill: Control
var _next_boss_time: Label
## The 大招 (Ultimates, .81): a round button with the job's face and the ultimate's name, top
## right under the pause button (.83, the user: 大招放上面，下面不好按; at the bottom right in
## .81-.82); grey while it charges (.95, kills fill it; grey once used before); and whether its
## first filling up has brought the hint up yet (the first boss did until .95).
var _ultimate_button: Button
var _ultimate_label: Label
var _ultimate_hinted := false
var _ultimate_job := ""
## While a 大招 lasts (.93): a gold ring round the button running down with it, and the label
## counting (无敌 3.2, 自己人 ×12). While it charges (.95): a pale ring filling up, and the label
## the share (63%).
var _ultimate_ring: Control
var _ultimate_ring_share := 0.0
var _ultimate_ring_color := Art.PAPER
## Charged and waiting (ULTIMATE_BLINK_HZ): the bolts drawn now, when they were made, and dice of
## their own so the game's (Game.rng) don't move with the HUD's frame rate.
var _ultimate_full := false
var _ultimate_sparks: Array[PackedVector2Array] = []
var _ultimate_sparks_at := -INF
var _spark_rng := RandomNumberGenerator.new()
## The cut-in playing while a 技能 is set off (0.1.1), freed when it is over.
var _cut_in: SkillCutIn
## The top bar's right-hand column (kills and pause; the district too until 0.6.2), where the 大招
## button sits.
var _top_right: VBoxContainer
## The result screen's line about the clear-time board (.78): its rank, or a button to pick a 昵称.
var _board_row: VBoxContainer
## The 收藏 page's 排行榜 tab (.78): which map's board, and what came back for it.
var _board_map := ""
## Which board it shows: the day's or the total (Leaderboard.BOARD_DAY / BOARD_TOTAL, 0.4.3; a job's
## 0.3.7–0.4.2).
var _board_which := Leaderboard.BOARD_DAY
var _board_answer := {}
var _board_note := ""
## 厂内榜 (0.10.0): the company whose own players the 大厂 tab is showing ("" for the companies),
## and the server's answer for it (empty until it comes).
var _board_staff := ""
var _staff_answer := {}
## The map's weather while it lasts (the map's MAP_EVENT, .34): its name, seconds left, what to do.
var _weather_pill: Control
var _weather_time: Label
var _boss_bar: Control
var _boss_name: Label
var _boss_more: Label
var _boss_progress: ProgressBar
var _score_label: Label
var _pause_button: Button
var _weapon_slots: Array[Panel] = []
var _passive_slots: Array[Panel] = []
var _toast: PanelContainer
var _toast_label: Label
var _toast_tween: Tween
var _move_hint: Control
var _warning: Control
var _warning_label: Label
var _warning_tween: Tween
## Boss moves already explained this run.
var _warned := {}
var _vignette: TextureRect
## The screen going grey as the player goes down (0.6.0, Game.death_started), and staying grey behind
## the result screen: a filter over everything drawn before the HUD, hidden until then (it copies
## the screen every frame it shows).
var _death_grey: ColorRect
const DEATH_GREY_SECONDS := 0.7
const DEATH_GREY := 0.85
const DEATH_GREY_SHADER := """shader_type canvas_item;
uniform sampler2D screen : hint_screen_texture, filter_linear;
uniform float amount = 0.0;
void fragment() {
	vec3 color = texture(screen, SCREEN_UV).rgb;
	float grey = dot(color, vec3(0.299, 0.587, 0.114));
	COLOR = vec4(mix(color, vec3(grey * 0.92), amount), 1.0);
}
"""
var _joystick: Joystick
var _touch_index := -1
var _title_overlay: Control
var _title_holder: Control
var _title_heading: Control
var _title_badge: TextureRect
var _level_up_overlay: Control
var _cards_holder: CenterContainer
var _pause_overlay: Control
var _pause_holder: CenterContainer
var _end_overlay: Control
var _end_holder: Control
var _sharing := false
var _settings_overlay: Control
var _settings_holder: Control
var _settings_open := false
## The 成就 or 个人 page (from the title screen), and which tab it shows.
var _collection_overlay: Control
var _collection_holder: Control
var _collection_open := false
## The clear-time boards (.78) on a page of their own (.89, the user: 排行榜单独拿出去，放不下了; a
## 收藏 tab .78–.88): opened from the home screen's 排行榜 tile (.96; the trophy by the map button
## .89–.95) and from the result screen's board line.
var _board_overlay: Control
var _board_holder: Control
var _board_open := false
var _collection_tab := 0
## Which page the collection overlay is (.96): "awards" (成就, from the home screen's tile; with 打卡
## too until 0.4.0), "profile" (个人, from its chip) or "history" (历史战绩, from 个人, 0.8.17). One page, 收藏, until .96.
var _collection_kind := "awards"
## The page's scrolling list, whose position a redraw of the same tab keeps.
var _collection_scroll: ScrollContainer
## 历史战绩 opened to show their details (run ids): one at a time since 0.10.3.
var _history_open := {}
## The 云存档 page (from the settings), and its scrolling list.
var _save_overlay: Control
var _save_holder: Control
var _save_open := false
var _save_scroll: ScrollContainer
## 入职 and 换头像 (0.8.0): one page, `_avatar_mode` "join" (on the title screen until the player has
## a face and, where the server can be reached, a 昵称) or "edit" (from the 工牌 on 个人); the face
## being picked, not kept until 入职 / 保存, and its gender (0.8.1: 男 / 女 is the only choice).
var _avatar_overlay: Control
var _avatar_holder: Control
var _avatar_open := false
var _avatar_mode := "join"
var _avatar_code := ""
var _avatar_gender := Avatar.MALE
## The company showing on that page (0.9.0, Companies), kept with the face on 入职 / 保存.
var _avatar_company := ""
## The 云存档 page: what the last action on it came to (on a green or red strip at the top), whether
## one is still running (its buttons wait), and whether deleting is being asked about.
var _save_note := ""
var _save_note_ok := true
var _save_busy := false
var _confirm_delete := false
## A 存档码 is made the first time the view opens on a synced account; once per scene, so a failed
## try isn't repeated on every redraw.
var _code_requested := false
## The page's callback for a typed 存档码 (survivorsCode.ask), held until the page calls it.
var _code_callback: JavaScriptObject
## Where a computer build takes a 存档码 (the web asks in a field of the page's own).
var _code_field: LineEdit
## The web page's 昵称 dialog calls back into this (kept, or the browser drops it).
var _name_callback: JavaScriptObject
## The web 昵称 dialog's check as the player types (.97), kept alive like _name_callback.
var _name_check_callback: JavaScriptObject
## The web page's 提意见 dialog (.94, survivorsCode.askText) calls back into this, kept the same way.
var _feedback_callback: JavaScriptObject
## The banner for a landmark checked in at or an achievement earned, and the ones waiting.
var _badge: PanelContainer
var _badge_icon: TextureRect
var _badge_kicker: Label
var _badge_title: Label
var _badge_tween: Tween
var _badge_queue: Array = []
var _badge_current: Array = []
var _shown_state := -1
## Brightens the XP bar for a moment whenever XP comes in, so picking up a star registers.
var _xp_flash := 0.0
var _seen_xp := Vector2i.ZERO
var _accept_picks_at := 0
var _clock := 0.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_root = Control.new()
	_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.theme = UiKit.build_theme()
	add_child(_root)

	_build_death_grey()
	_build_vignette()
	if Season.xmas():
		# Over the world and under everything of the HUD's.
		_root.add_child(Snow.new(Snow.RUN_SCALE))
	_joystick = Joystick.new()
	_joystick.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_joystick.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_joystick)
	_build_top_bar()
	_build_ultimate_button()
	_build_toast()
	_build_badge()
	_build_bottom_hints()
	_title_overlay = _overlay(Art.PAPER_SOFT)
	_title_holder = _full(_title_overlay)
	_add_corner_version(_title_overlay)
	# Dialogs that pause play darken the world; the result and settings are pages of their own.
	_level_up_overlay = _overlay(Art.SCRIM)
	_cards_holder = _centered(_level_up_overlay)
	_pause_overlay = _overlay(Art.SCRIM)
	_pause_holder = _centered(_pause_overlay)
	_add_corner_version(_pause_overlay)
	_end_overlay = _overlay(Art.PAPER_SOFT)
	_end_holder = _full(_end_overlay)
	_add_corner_version(_end_overlay)
	_collection_overlay = _overlay(Art.PAPER_SOFT)
	_collection_holder = _full(_collection_overlay)
	_board_overlay = _overlay(Art.PAPER_SOFT)
	_board_holder = _full(_board_overlay)
	# Over the title and 个人; under 云存档, which 入职's 已有存档码？ opens over it.
	_avatar_overlay = _overlay(Art.PAPER_SOFT)
	_avatar_holder = _full(_avatar_overlay)
	# Last, so it opens on top of the title or pause screen it was opened from.
	_settings_overlay = _overlay(Art.PAPER_SOFT)
	_settings_holder = _full(_settings_overlay)
	# Opened from the settings, over them.
	_save_overlay = _overlay(Art.PAPER_SOFT)
	_save_holder = _full(_save_overlay)
	_show_title()

	game.inventory_changed.connect(_refresh_inventory)
	game.level_up_offered.connect(_show_level_up)
	game.run_ended.connect(_show_end)
	game.death_started.connect(_grey_out)
	game.announced.connect(_show_toast)
	game.boss_move.connect(_on_boss_move)
	game.achievements.unlocked.connect(_on_achievement)
	if Cloud.shared() != null:
		Cloud.shared().changed.connect(_on_cloud_changed)


func _notification(what: int) -> void:
	if what == NOTIFICATION_TRANSLATION_CHANGED:
		_fit_title()
		# The job card's lines are put together already translated, so they don't follow the
		# language on their own: the title is rebuilt instead.
		if game != null and game.state == Game.State.TITLE:
			_show_title.call_deferred()


func _process(delta: float) -> void:
	_clock += delta
	_xp_bar.value = clampf(float(game.xp) / game.xp_to_next(), 0.0, 1.0)
	var xp_now := Vector2i(game.level, game.xp)
	if xp_now != _seen_xp:
		_seen_xp = xp_now
		_xp_flash = 1.0
	_xp_flash = maxf(0.0, _xp_flash - delta * 4.0)
	_xp_bar.modulate = Color.WHITE.lerp(Color(1.4, 1.4, 1.4), _xp_flash)
	# The level as a job grade: L12 (P12 on 北京). Every level-up is a promotion now (.33), and the
	# level-up panel says so, so there is no separate 晋升 banner any more.
	_level_label.text = Maps.rank_of(game.level)
	_time_label.text = _clock_text(game.elapsed)
	if game.overtime:
		_show_overtime_clock()
	_score_label.text = Leaderboard.score_text(game.score)
	_update_next_boss()
	_update_ultimate()
	_update_weather()
	_update_boss_bar()
	# The announcements drop in under whatever the centre column shows right now.
	_toast.offset_top = _center_column.position.y + _center_column.size.y + 6.0
	# On a phone a wide banner would cover the 大招 button and its countdown (.93): below that
	# column then. A wide announcement too (0.10.10: the one saying where that button is).
	var column := _top_right.get_global_rect()
	if _toast.get_global_rect().end.x > column.position.x - 4.0:
		_toast.offset_top = maxf(_toast.offset_top, column.end.y + 6.0)
	_badge.offset_top = _toast.offset_top + maxf(34.0, _toast.size.y + 6.0)
	if _badge.get_global_rect().end.x > column.position.x - 4.0:
		_badge.offset_top = maxf(_badge.offset_top, column.end.y + 6.0)

	var hp_ratio := game.player.hp / game.player.max_hp
	var danger := clampf((LOW_HP_RATIO - hp_ratio) / LOW_HP_RATIO, 0.0, 1.0)
	# Low health keeps the edges pulsing; a hit just taken flashes them whatever the health.
	var glow := maxf(danger * (0.75 + 0.25 * sin(_clock * 6.0)), game.player.hurt_glow() * HURT_FLASH)
	# Not while going down: the screen goes grey then, and the heartbeat stops (below).
	_vignette.modulate.a = glow if game.state == Game.State.PLAYING and not game.dying else 0.0
	# The music follows the screen: it steps back under a dialog, the heartbeat goes with the
	# vignette. The last minute before 10:00 played faster until 0.4.1, when 10:00 stopped being a
	# goal to count down to; 加班's red alarm light at the sides and red clock went in 0.4.6 (the
	# user: 都推荐来), with nothing left at 10:00 to mark.
	var playing := game.state == Game.State.PLAYING and not game.dying
	var dialog := game.state in [Game.State.PAUSED, Game.State.LEVEL_UP]
	Sound.set_mix(dialog, danger if playing else 0.0, false)

	var state := game.state
	_title_overlay.visible = state == Game.State.TITLE
	# Only during play: under a dialog it shows through the scrim, behind the dialog's title.
	_top_bar.visible = state == Game.State.PLAYING
	_pause_button.visible = state == Game.State.PLAYING
	_level_up_overlay.visible = state == Game.State.LEVEL_UP
	_pause_overlay.visible = state == Game.State.PAUSED
	_end_overlay.visible = state == Game.State.ENDED
	_warning.visible = _warning.visible and state == Game.State.PLAYING
	_move_hint.visible = state == Game.State.PLAYING and not game.has_moved and game.elapsed > MOVE_HINT_AFTER \
		and game.runs_before < MOVE_HINT_RUNS and not _warning.visible
	if _move_hint.visible:
		_move_hint.modulate.a = 0.75 + 0.25 * sin(_clock * 5.0)
	if state != Game.State.TITLE and state != Game.State.PAUSED:
		_settings_open = false
		_save_open = false
	if state != Game.State.TITLE:
		_collection_open = false
		_avatar_open = false
	_avatar_overlay.visible = _avatar_open
	if state != Game.State.TITLE and state != Game.State.ENDED:
		_board_open = false
	_board_overlay.visible = _board_open
	_collection_overlay.visible = _collection_open
	_settings_overlay.visible = _settings_open
	_save_overlay.visible = _save_open
	if state != _shown_state:
		_shown_state = state
		if state != Game.State.PLAYING:
			_release_touch()
		if state == Game.State.PAUSED:
			_show_pause()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		_on_touch(event)
		return
	if event is InputEventScreenDrag:
		if event.index == _touch_index:
			_joystick.drag(_to_layout(event.position))
			game.player.touch_direction = _joystick.direction()
		return
	var key_event := event as InputEventKey
	if key_event == null or not key_event.pressed or key_event.echo:
		return
	var key := key_event.keycode
	if _save_open:
		if key == KEY_ESCAPE:
			_close_save_page()
		return
	if _settings_open:
		if key == KEY_ESCAPE:
			_close_settings()
		return
	if _board_open:
		if key == KEY_ESCAPE:
			_board_open = false
		return
	if _collection_open:
		if key == KEY_ESCAPE:
			_collection_open = false
		return
	match game.state:
		Game.State.TITLE:
			# Home: straight into a run (0.4.1; on to the 出发 page .96–0.4.0), the arrow keys
			# changing the job among the open ones (none to change while only one is, Jobs.OPEN).
			if key == KEY_ENTER or key == KEY_KP_ENTER or key == KEY_SPACE:
				game.start_run()
			elif key == KEY_LEFT or key == KEY_A:
				_step_job(-1)
			elif key == KEY_RIGHT or key == KEY_D:
				_step_job(1)
		Game.State.PLAYING:
			if key == KEY_ESCAPE or key == KEY_P:
				game.set_paused(true)
			elif key == KEY_SPACE:
				game.ultimates.cast()
		Game.State.PAUSED:
			if key == KEY_ESCAPE or key == KEY_P:
				game.set_paused(false)
			elif key == KEY_R:
				game.restart()
		Game.State.LEVEL_UP:
			if key >= KEY_1 and key <= KEY_9:
				_pick(key - KEY_1)
			elif key == KEY_R:
				_reroll()
		Game.State.ENDED:
			if key == KEY_R or key == KEY_ENTER or key == KEY_KP_ENTER:
				game.restart()


## Lays the HUD out landscape. On a turned screen that means sizing it to the screen's swapped
## dimensions and turning the whole layer a quarter turn, top edge along the screen's right.
## On a computer the whole layer is drawn smaller (_desktop_ui_scale) and laid out on a root that
## much bigger than the view, so every screen keeps its arrangement, only smaller.
func fit_screen(turned: bool) -> void:
	var view := get_viewport().get_visible_rect().size
	var ui_scale := _desktop_ui_scale(view)
	if turned:
		_root.set_anchors_preset(Control.PRESET_TOP_LEFT)
		_root.position = Vector2.ZERO
		_root.size = Vector2(view.y, view.x)
		transform = Transform2D(PI / 2.0, Vector2(view.x, 0.0))
	elif ui_scale < 1.0:
		transform = Transform2D.IDENTITY.scaled(Vector2.ONE * ui_scale)
		# Full-rect anchors would still give the root the view's own size (the layer's scale
		# doesn't change what it is anchored to), so it is sized by hand to fill the screen.
		_root.set_anchors_preset(Control.PRESET_TOP_LEFT)
		_root.position = Vector2.ZERO
		_root.size = view / ui_scale
	else:
		transform = Transform2D.IDENTITY
		_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	# The title has a portrait and a landscape arrangement; a new desktop scale changes the room
	# it has too.
	_show_title.call_deferred()


## The HUD layer's scale (DESKTOP_UI_SCALE): 1 on a phone, which the view is made for.
func _desktop_ui_scale(view: Vector2) -> float:
	if Device.is_handheld():
		return 1.0
	# Browser pixels per view pixel: on a high-density screen the window counts device pixels,
	# screen_get_scale() of them to a browser pixel (the page's devicePixelRatio).
	var browser_pixels := float(get_window().size.x) / view.x / DisplayServer.screen_get_scale()
	return clampf(DESKTOP_UI_MIN_CSS / browser_pixels, DESKTOP_UI_SCALE, 1.0)


# --- Touch joystick ------------------------------------------------------------------------

## Pressing anywhere starts a joystick there; dragging steers. The first finger wins, so a
## second tap (say, on the pause button) doesn't yank the stick.
func _on_touch(touch: InputEventScreenTouch) -> void:
	if touch.pressed:
		if game.state == Game.State.PLAYING and _touch_index == -1:
			_touch_index = touch.index
			_joystick.begin(_to_layout(touch.position))
	elif touch.index == _touch_index:
		_release_touch()


## Screen position to HUD layout position; they differ while the layer is turned.
func _to_layout(screen_position: Vector2) -> Vector2:
	return _root.get_global_transform_with_canvas().affine_inverse() * screen_position


func _release_touch() -> void:
	_touch_index = -1
	_joystick.end()
	game.player.touch_direction = Vector2.ZERO


## Since 0.10.10 (a Reddit player on a phone: the control felt sluggish, the movements felt slow) the
## base comes along with a finger dragged past its rim, and the player is at full speed from
## FULL_SPEED_AT of the way out. Until then the base stayed where the finger landed, so after a 120 px
## drag it took 128 px back before the player turned round, and half a drag was half the speed.
class Joystick extends Control:
	const RADIUS := 48.0
	const KNOB_RADIUS := 20.0
	const DEAD_ZONE := 0.15
	## The share of RADIUS from which the player walks at full speed; nearer in, slower.
	const FULL_SPEED_AT := 0.5

	var origin := Vector2.ZERO
	var knob := Vector2.ZERO
	var active := false

	func begin(at: Vector2) -> void:
		origin = at
		knob = at
		active = true
		queue_redraw()

	func drag(at: Vector2) -> void:
		# Past the rim the base follows, so turning back is measured from the finger, not from where
		# it first landed.
		origin = at - (at - origin).limit_length(RADIUS)
		knob = at
		queue_redraw()

	func end() -> void:
		active = false
		queue_redraw()

	func direction() -> Vector2:
		var offset := (knob - origin) / RADIUS
		return (offset / FULL_SPEED_AT).limit_length(1.0) if offset.length() > DEAD_ZONE else Vector2.ZERO

	func _draw() -> void:
		if not active:
			return
		draw_circle(origin, RADIUS, Color(Art.PAPER, 0.35))
		draw_arc(origin, RADIUS - 1.0, 0.0, TAU, 48, Color(Art.INK, 0.25), 2.0, true)
		draw_circle(knob, KNOB_RADIUS, Color(Art.PAPER, 0.9))
		draw_arc(knob, KNOB_RADIUS - 1.0, 0.0, TAU, 32, Art.INK, 2.5, true)


# --- HUD -----------------------------------------------------------------------------------

func _build_top_bar() -> void:
	_top_bar = Control.new()
	_top_bar.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_top_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_top_bar)

	# Weapons over passives, top left.
	var slots := VBoxContainer.new()
	slots.position = Vector2(8, 8)
	slots.add_theme_constant_override("separation", 3)
	slots.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_bar.add_child(slots)
	# As many slots as the run may carry, SLOT_COUNT a row: one row each, and in 无尽模式 (no limit,
	# 0.3.24) more rows that show once there is something to put in them (_refresh_inventory).
	for slot_list in [_weapon_slots, _passive_slots]:
		var grid := GridContainer.new()
		grid.columns = SLOT_COUNT
		grid.add_theme_constant_override("h_separation", 3)
		grid.add_theme_constant_override("v_separation", 3)
		grid.mouse_filter = Control.MOUSE_FILTER_IGNORE
		slots.add_child(grid)
		# Built for the most either can hold in 无尽模式 (13 passives, 11 weapons: three rows), whatever
		# the mode is now: the 出发 page can switch it after the HUD is up.
		for i in SLOT_COUNT * SLOT_ROWS_MAX:
			var slot := Panel.new()
			slot.custom_minimum_size = Vector2(SLOT_SIZE, SLOT_SIZE)
			slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
			grid.add_child(slot)
			slot_list.append(slot)
			_fill_slot(slot, "", 0, Art.PAPER)
	# 0.1.0–0.4.5 had the whole map under the slots (Minimap, the user: 加小地图); out since 0.4.6
	# (the user: 小地图去掉吧), when parcels, rooms and desks began to come by the player, on screen.

	# XP, the clock and the boss readouts, top centre, stacked so a hidden one takes no room.
	_center_column = VBoxContainer.new()
	_center_column.anchor_left = 0.5
	_center_column.anchor_right = 0.5
	_center_column.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_center_column.offset_top = 8
	_center_column.add_theme_constant_override("separation", 2)
	_center_column.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_bar.add_child(_center_column)

	_xp_bar = _progress(XP_BAR_SIZE, Art.PAPER, Art.BRAND)
	_xp_bar.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	# The outline goes over the fill, so the yellow never covers it.
	var outline := Panel.new()
	outline.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	outline.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var ring := UiKit.box(Color.TRANSPARENT, Art.INK, UiKit.OUTLINE, UiKit.PILL)
	ring.draw_center = false
	outline.add_theme_stylebox_override("panel", ring)
	_xp_bar.add_child(outline)
	_level_label = UiKit.label(Maps.rank_of(1), 11, "display")
	_level_label.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_level_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_level_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_level_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_xp_bar.add_child(_level_label)
	_center_column.add_child(_xp_bar)

	# The clock in big digits with a white edge, no pill: it reads over any ground. With how long the
	# run lasts after it (0.11.0), so the end is in sight from the first second. Counting up, not
	# down: the 规则卡 and the achievements name moments of the run (5:00 前…).
	var clock_row := HBoxContainer.new()
	clock_row.alignment = BoxContainer.ALIGNMENT_CENTER
	clock_row.add_theme_constant_override("separation", 5)
	clock_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_center_column.add_child(clock_row)
	_time_label = UiKit.label("00:00", 24, "display")
	_shift_label = UiKit.label("/ " + _clock_text(Game.SHIFT_SECONDS), 12, "display")
	# As much room before the clock as the length takes after it: the clock stays in the middle, off
	# the weapons' second row on a phone held upright.
	_clock_balance = Control.new()
	_clock_balance.mouse_filter = Control.MOUSE_FILTER_IGNORE
	clock_row.add_child(_clock_balance)
	clock_row.add_child(_time_label)
	_shift_label.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	clock_row.add_child(_shift_label)
	for clock_label: Label in [_time_label, _shift_label]:
		clock_label.add_theme_constant_override("outline_size", 7)
		clock_label.add_theme_color_override("font_outline_color", Art.PAPER)
		clock_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_clock_balance.custom_minimum_size.x = _shift_label.get_minimum_size().x

	# The next boss's countdown: a moment to get ready (Survivor.io shows one).
	_next_boss_pill = UiKit.panel(UiKit.box(Art.PAPER, Art.BOSS_RED, UiKit.OUTLINE, UiKit.PILL, Vector4(8, 1, 8, 2)))
	_next_boss_pill.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_next_boss_pill.visible = false
	var countdown := HBoxContainer.new()
	countdown.add_theme_constant_override("separation", 4)
	countdown.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_next_boss_pill.add_child(countdown)
	countdown.add_child(UiKit.label("下一个 boss", 10, "strong", Art.BOSS_RED))
	_next_boss_time = UiKit.label("", 10, "display", Art.BOSS_RED)
	countdown.add_child(_next_boss_time)
	_center_column.add_child(_next_boss_pill)

	# 湾区地震 12 秒 · 躲开地上的红圈, for as long as the weather lasts (the user wanted it said on
	# screen, not only in the toast as it starts).
	_weather_pill = UiKit.panel(UiKit.box(Art.SKY_LIGHT, Art.LINK, UiKit.OUTLINE, UiKit.PILL, Vector4(8, 1, 8, 2)))
	_weather_pill.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_weather_pill.visible = false
	var weather_row := HBoxContainer.new()
	weather_row.add_theme_constant_override("separation", 4)
	weather_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_weather_pill.add_child(weather_row)
	# The run's weather, drawn from every map's (Spawner.weather, .99).
	var map_event: Dictionary = game.spawner.weather
	# The weather's own icon (.37): rain, sand, fog; its `icon` if it has one (大裁员's box, 0.7.0).
	weather_row.add_child(UiKit.icon(map_event.get("icon", "event_" + map_event["id"]), 13))
	weather_row.add_child(UiKit.label(map_event.get("name", ""), 10, "strong", Art.LINK))
	_weather_time = UiKit.label("", 10, "display", Art.LINK)
	weather_row.add_child(_weather_time)
	weather_row.add_child(UiKit.label("· " + tr(map_event.get("hint", "")), 10, "body", Art.INK_MUTED))
	_center_column.add_child(_weather_pill)

	# The boss out the longest: name, health, how many more are out.
	_boss_bar = UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.PILL, Vector4(8, 3, 8, 3)))
	_boss_bar.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_boss_bar.visible = false
	var boss_row := HBoxContainer.new()
	boss_row.add_theme_constant_override("separation", 6)
	boss_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_boss_bar.add_child(boss_row)
	_boss_name = UiKit.label("", 11, "heavy", Art.BOSS_RED)
	boss_row.add_child(_boss_name)
	_boss_progress = _progress(Vector2(BOSS_BAR_WIDTH, 8), Art.PINK_LIGHT, Art.BOSS_RED)
	_boss_progress.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	boss_row.add_child(_boss_progress)
	_boss_more = UiKit.label("", 10, "display", Art.INK_MUTED)
	boss_row.add_child(_boss_more)
	_center_column.add_child(_boss_bar)

	# Kills and the buttons. (The district's name sat under them until 0.6.2, the user: 地图里右上角
	# 硅谷去掉 — one open map since .77, it always read 硅谷; a minimap between them until .44, the
	# user found it too busy.)
	var right := VBoxContainer.new()
	right.anchor_left = 1.0
	right.anchor_right = 1.0
	right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	right.offset_right = -8
	right.offset_top = 6
	right.add_theme_constant_override("separation", 6)
	right.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_bar.add_child(right)
	var buttons := HBoxContainer.new()
	buttons.alignment = BoxContainer.ALIGNMENT_END
	buttons.add_theme_constant_override("separation", 6)
	buttons.size_flags_horizontal = Control.SIZE_SHRINK_END
	buttons.mouse_filter = Control.MOUSE_FILTER_IGNORE
	right.add_child(buttons)
	# The score (0.11.0) where the kills were: it is what the boards rank by.
	var score_pill := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.PILL, Vector4(8, 3, 9, 3)))
	score_pill.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var score_row := HBoxContainer.new()
	score_row.add_theme_constant_override("separation", 3)
	score_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	score_pill.add_child(score_row)
	score_row.add_child(UiKit.icon("icon_trophy", 12))
	_score_label = UiKit.label("0", 11, "display")
	_score_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	score_row.add_child(_score_label)
	buttons.add_child(score_pill)
	# The 校准 button for tilt steering sat here until 0.8.10, when tilt went (the user: 陀螺仪能力去掉吧).
	_pause_button = UiKit.round_button("pause", game.set_paused.bind(true))
	buttons.add_child(_pause_button)
	_top_right = right


## A rounded bar: `track` behind, `fill` for the value.
func _progress(bar_size: Vector2, track: Color, fill: Color) -> ProgressBar:
	var bar := ProgressBar.new()
	bar.max_value = 1.0
	bar.show_percentage = false
	bar.custom_minimum_size = bar_size
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_stylebox_override("background", UiKit.box(track, Color.TRANSPARENT, 0, UiKit.PILL))
	bar.add_theme_stylebox_override("fill", UiKit.box(fill, Color.TRANSPARENT, 0, UiKit.PILL))
	return bar


func _update_weather() -> void:
	var seconds_left := game.map_events.weather_left()
	_weather_pill.visible = seconds_left > 0.0
	if _weather_pill.visible:
		_weather_time.text = tr("%d 秒") % ceili(seconds_left)


func _update_next_boss() -> void:
	var seconds_left := game.spawner.seconds_to_next_boss()
	_next_boss_pill.visible = seconds_left > 0.0 and seconds_left <= NEXT_BOSS_WARNING
	if _next_boss_pill.visible:
		_next_boss_time.text = "0:%02d" % ceili(seconds_left)


func _build_ultimate_button() -> void:
	var holder := VBoxContainer.new()
	holder.add_theme_constant_override("separation", 2)
	holder.size_flags_horizontal = Control.SIZE_SHRINK_END
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# In the holder, so it goes with the button when that is hidden.
	holder.add_child(UiKit.gap(ULTIMATE_GAP))
	_ultimate_button = UiKit.round_button(Jobs.data(game.player.job)["art"], game.ultimates.cast, ULTIMATE_SIZE)
	_ultimate_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	holder.add_child(_ultimate_button)
	_ultimate_ring = Control.new()
	_ultimate_ring.set_anchors_preset(Control.PRESET_FULL_RECT)
	_ultimate_ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ultimate_ring.draw.connect(_draw_ultimate_ring)
	_ultimate_button.add_child(_ultimate_ring)
	game.ultimates.winding_up.connect(_play_cut_in)
	game.corner_cut_in.connect(_play_corner_cut_in)
	game.corner_hit.connect(_flash_corner)
	game.cut_in.connect(_play_game_cut_in)
	game.ultimates.went_off.connect(_on_ultimate_went_off)
	game.ultimates.charged.connect(_on_ultimate_charged)
	_ultimate_label = UiKit.label(Jobs.ultimate(game.player.job)["name"], 11, "strong", Art.INK)
	_ultimate_label.add_theme_constant_override("outline_size", 5)
	_ultimate_label.add_theme_color_override("font_outline_color", Art.PAPER)
	_ultimate_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	holder.add_child(_ultimate_label)
	_top_right.add_child(holder)


## Shown in play only; glowing while it can go off, grey while it charges.
func _update_ultimate() -> void:
	var playing := game.state == Game.State.PLAYING
	_ultimate_button.get_parent().visible = playing
	# Under the pause screen opened halfway through, it waits unseen (SkillCutIn).
	if is_instance_valid(_cut_in):
		_cut_in.visible = playing
	if not playing:
		return
	# The job picked on the title screen, after the button was built.
	if _ultimate_job != game.player.job:
		_ultimate_job = game.player.job
		_ultimate_button.icon = Art.texture(Jobs.data(_ultimate_job)["art"])
	var can_go := game.ultimates.ready()
	var ultimate := Jobs.ultimate(game.player.job)
	var left := game.ultimates.seconds_left()
	_ultimate_button.disabled = not can_go
	var full := can_go and left <= 0.0
	_ultimate_button.modulate = Color.WHITE.lerp(Color(1.5, 1.4, 1.1), _ultimate_blink()) if full \
		else Color.WHITE if left > 0.0 else Color(1, 1, 1, 0.45)
	# Redrawn every frame while charged (the ring blinks), and once more as that ends to clear it.
	if full:
		# _clock going back is a new run's HUD; either way the bolts are due.
		if _clock - _ultimate_sparks_at >= ULTIMATE_SPARK_SECONDS or _clock < _ultimate_sparks_at:
			_ultimate_sparks_at = _clock
			_make_ultimate_sparks()
		_ultimate_ring.queue_redraw()
	elif _ultimate_full:
		_ultimate_ring.queue_redraw()
	_ultimate_full = full
	# The gold ring runs down while one lasts; otherwise a pale one fills as kills charge it.
	var share := clampf(left / maxf(game.ultimates.duration(), 0.001), 0.0, 1.0) if left > 0.0 \
		else 0.0 if can_go else game.ultimates.charge_share()
	var ring_color := UltimateTimer.SHIELD_COLOR if left > 0.0 else Art.PAPER
	if share != _ultimate_ring_share or ring_color != _ultimate_ring_color:
		_ultimate_ring_share = share
		_ultimate_ring_color = ring_color
		_ultimate_ring.queue_redraw()
	if left > 0.0:
		_ultimate_label.text = "%s ×%d" % [tr(ultimate["timer"]), game.ultimates.allies()] if game.player.job == "data_scientist" \
			else UltimateTimer.count_text(ultimate["timer"], left)
	else:
		_ultimate_label.text = tr(ultimate["name"]) if can_go else "%d%%" % floori(game.ultimates.charge_share() * 100.0)


## The ring round the 大招 button, clockwise from the top: gold running down while it lasts, pale
## filling up while it charges.
func _draw_ultimate_ring() -> void:
	var middle := _ultimate_ring.size / 2.0
	var radius := ULTIMATE_SIZE / 2.0 + 1.0
	if _ultimate_full:
		_draw_ultimate_charged(middle, radius)
		return
	if _ultimate_ring_share <= 0.0:
		return
	_ultimate_ring.draw_arc(middle, radius, 0.0, TAU, 48, Art.INK, 6.0, true)
	_ultimate_ring.draw_arc(middle, radius, -PI / 2.0, -PI / 2.0 + TAU * _ultimate_ring_share, 48, _ultimate_ring_color, 4.0, true)


## 0 to 1 and back ULTIMATE_BLINK_HZ times a second: how bright the charged button is just now.
func _ultimate_blink() -> float:
	return 0.5 + 0.5 * sin(_clock * TAU * ULTIMATE_BLINK_HZ)


## Charged and waiting: a full ring blinking between gold and white, and the bolts round it, inked,
## with a white core and a spark where each ends.
func _draw_ultimate_charged(middle: Vector2, radius: float) -> void:
	var blink := _ultimate_blink()
	_ultimate_ring.draw_arc(middle, radius, 0.0, TAU, 48, Art.INK, 6.0 + 2.0 * blink, true)
	_ultimate_ring.draw_arc(middle, radius, 0.0, TAU, 48, Art.BRAND.lerp(Art.PAPER, blink), 4.0 + 2.0 * blink, true)
	for bolt in _ultimate_sparks:
		var points := PackedVector2Array()
		for point in bolt:
			points.append(middle + point)
		# An ink edge like everything else's, or pale blue is lost on the light ground.
		_ultimate_ring.draw_polyline(points, Art.INK, 4.5, true)
		_ultimate_ring.draw_polyline(points, ULTIMATE_SPARK_COLOR, 2.5, true)
		_ultimate_ring.draw_polyline(points, Art.PAPER, 1.0, true)
		_ultimate_ring.draw_circle(points[points.size() - 1], 1.8, Art.PAPER)


## New bolts (every ULTIMATE_SPARK_SECONDS): each starts on the ring somewhere random and zigzags
## out 8-14 px, its kinks pushed a few px either side of the way out.
func _make_ultimate_sparks() -> void:
	_ultimate_sparks.clear()
	var radius := ULTIMATE_SIZE / 2.0 + 1.0
	for i in ULTIMATE_SPARKS:
		var out := Vector2.from_angle(_spark_rng.randf() * TAU)
		var side := out.orthogonal()
		var length := _spark_rng.randf_range(8.0, 14.0)
		var kinks := _spark_rng.randi_range(2, 3)
		var bolt := PackedVector2Array([out * radius])
		for step in range(1, kinks + 1):
			var reach := radius + length * step / float(kinks + 1)
			bolt.append(out * reach + side * _spark_rng.randf_range(-3.5, 3.5))
		bolt.append(out * (radius + length))
		_ultimate_sparks.append(bolt)


## Full again (.95): 大招充好了 over the player each time, and the first time how to set it off and
## what it does (.93: the name alone told nobody anything; two lines, so it fits a phone).
func _on_ultimate_charged() -> void:
	Effects.callout(game, game.player.position + Vector2(0.0, -44.0), tr("技能充好了！"), Art.BRAND, 14)
	Sound.play("ultimate")
	if _ultimate_hinted:
		return
	_ultimate_hinted = true
	var ultimate := Jobs.ultimate(game.player.job)
	var where := tr("技能充好了：点右上角放「%s」") if Device.is_handheld() else tr("技能充好了：按空格放「%s」")
	_show_toast(where % tr(ultimate["name"]) + "\n" + tr(ultimate["brief"]), ULTIMATE_HINT_SECONDS)


## The screensaver's logo in a corner (Game.on_screensaver_corner, 0.3.15): a 技能's cut-in, its
## logo and words, as long as the game stands still for it.
func _play_corner_cut_in() -> void:
	_cut_in = SkillCutIn.new()
	_root.add_child(_cut_in)
	_cut_in.play_with(Upgrades.WEAPONS["screensaver"]["art"], tr("屏保撞角！"), tr("屏幕里的怪全挨一下"), _root.size, Game.CORNER_FREEZE)


## Every corner the screensaver hits (0.3.26): the whole screen flashes white, its blast being the
## whole screen. Under the HUD's dialogs, which a hit while one is open doesn't happen under anyway.
func _flash_corner() -> void:
	var flash := ColorRect.new()
	# Brand yellow and longer since 0.8.17 (white at 0.5 for 0.3 s until then: it read as a glitch).
	flash.color = Color(Art.BRAND.lerp(Color.WHITE, 0.4), 0.5)
	flash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(flash)
	_root.move_child(flash, 0)
	# Real time: the corner's cut-in (Game.freeze) may stop the game meanwhile.
	var fade := flash.create_tween().set_ignore_time_scale()
	fade.tween_property(flash, "color:a", 0.0, 0.45)
	fade.tween_callback(flash.queue_free)


## A moment the game stops for (Game.play_cut_in: a year-end bonus about to open since 0.3.19; a boss
## coming, the clock-out, a clear, a meeting, the weather since 0.3.20).
func _play_game_cut_in(art: String, title: String, line: String) -> void:
	_cut_in = SkillCutIn.new()
	_root.add_child(_cut_in)
	_cut_in.play_with(art, title, line, _root.size, Game.CUT_IN_SECONDS)


## Set off (0.1.1): the cut-in over the HUD while the game stands still (SkillCutIn).
func _play_cut_in() -> void:
	_cut_in = SkillCutIn.new()
	_root.add_child(_cut_in)
	_cut_in.play(game.player.job, _root.size)


## The banner as it goes off (.93): the job's face, 大招「name」 and what it does in a line, ahead
## of any landmark or achievement waiting.
func _on_ultimate_went_off() -> void:
	var ultimate := Jobs.ultimate(game.player.job)
	_queue_badge([Jobs.data(game.player.job)["art"], tr("技能「%s」") % tr(ultimate["name"]), tr(ultimate["brief"]), Art.BRAND_DEEP, false, ""], true)


func _update_boss_bar() -> void:
	var boss: Enemy = null
	var others := 0
	# game.enemies is in spawn order, so the first boss found is the one out the longest.
	for enemy in game.enemies:
		if enemy.is_elite and not enemy.dead:
			if boss == null:
				boss = enemy
			else:
				others += 1
	_boss_bar.visible = boss != null
	if boss == null:
		return
	_boss_progress.custom_minimum_size.x = BOSS_BAR_WIDTH_PORTRAIT if _is_portrait() else BOSS_BAR_WIDTH
	_boss_name.text = boss.display_name()
	_boss_more.text = "+%d" % others if others > 0 else ""
	_boss_more.visible = others > 0
	_boss_progress.value = maxf(boss.hp, 0.0) / boss.max_hp


func _refresh_inventory() -> void:
	var weapons := game.player.weapons
	for i in _weapon_slots.size():
		var weapon: Weapon = weapons[i] if i < weapons.size() else null
		_fill_slot(_weapon_slots[i], weapon.art if weapon else "", weapon.level if weapon else 0, Art.SKY_LIGHT, weapon != null and weapon.evolved,
			Upgrades.level_text(weapon, true) if weapon else "")
		_weapon_slots[i].visible = i < _slots_shown(weapons.size())
	var passive_ids := game.upgrades.passive_levels.keys()
	for i in _passive_slots.size():
		var passive_id: String = passive_ids[i] if i < passive_ids.size() else ""
		var art: String = Upgrades.PASSIVES[passive_id]["art"] if passive_id != "" else ""
		_fill_slot(_passive_slots[i], art, game.upgrades.passive_levels.get(passive_id, 0), Art.MINT_LIGHT)
		_passive_slots[i].visible = i < _slots_shown(passive_ids.size())


## Slots shown for `count` things: full rows of SLOT_COUNT, one at least (0.3.24: 无尽模式 rows grow).
static func _slots_shown(count: int) -> int:
	return maxi(1, ceili(count / float(SLOT_COUNT))) * SLOT_COUNT


## A slot: the item's icon on its tint with the level on a small ink badge (a star once evolved,
## on yellow); empty, a faint square.
## `level_text` in place of the number when there is one: a job weapon's two directions, "2|3".
func _fill_slot(slot: Panel, art: String, item_level: int, fill: Color, evolved: bool = false, level_text: String = "") -> void:
	for child in slot.get_children():
		child.queue_free()
	var filled := art != ""
	if evolved:
		fill = Art.BRAND_SOFT
	slot.add_theme_stylebox_override("panel", UiKit.box(fill if filled else Color(Art.PAPER, 0.7), Color(Art.INK, 1.0 if filled else 0.35), 1, 4))
	if not filled:
		return
	var icon := UiKit.icon(art, SLOT_SIZE - 5.0)
	icon.position = Vector2(2.5, 2.5)
	slot.add_child(icon)
	var badge := Panel.new()
	badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	badge.add_theme_stylebox_override("panel", UiKit.box(Art.BRAND if evolved else Art.INK, Art.INK, 1 if evolved else 0, UiKit.PILL))
	var text := "★" if evolved else (level_text if level_text != "" else str(item_level))
	# Wider for a job weapon's "2|3".
	var badge_width := 10.0 if text.length() <= 1 else 16.0
	badge.position = Vector2(SLOT_SIZE - badge_width + 3.0, SLOT_SIZE - 6.0)
	badge.size = Vector2(badge_width, 10)
	slot.add_child(badge)
	var number := UiKit.label(text, 7, "display", Art.INK if evolved else Art.PAPER)
	number.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	number.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	number.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	number.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	badge.add_child(number)


func _build_toast() -> void:
	_toast = UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.PILL, Vector4(14, 4, 14, 5)))
	_toast.anchor_left = 0.5
	_toast.anchor_right = 0.5
	_toast.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_toast.modulate.a = 0.0
	_toast.resized.connect(func() -> void: _toast.pivot_offset = _toast.size / 2.0)
	_toast_label = UiKit.label("", 13, "strong")
	# Centred: the 大招 hint runs to two lines (.93).
	_toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast.add_child(_toast_label)
	_root.add_child(_toast)


func _show_toast(text: String, hold := 1.8) -> void:
	_toast_label.text = text
	# Wrapped within the screen (0.10.10): the programmer's 技能 hint in English, 555 px, ran off both
	# sides of a phone held upright.
	UiKit.wrap_within(_toast_label, _root.size.x - TOAST_MARGIN * 2.0)
	# Back to a zero-width anchor point, so the box regrows around the centre for the new text.
	_toast.offset_left = 0
	_toast.offset_right = 0
	_toast.modulate.a = 1.0
	_toast.scale = Vector2.ONE * 0.8
	if _toast_tween != null:
		_toast_tween.kill()
	_toast_tween = create_tween()
	# The HUD runs while paused, so without this a line said just before a level-up ran out unseen
	# behind the cards: it waits under the dialog and goes on after.
	_toast_tween.set_pause_mode(Tween.TWEEN_PAUSE_STOP)
	_toast_tween.tween_property(_toast, "scale", Vector2.ONE, 0.15).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_toast_tween.tween_interval(hold)
	_toast_tween.tween_property(_toast, "modulate:a", 0.0, 0.5)


## The banner for 局外成长 earned mid-run: a card under the announcements with a picture, a line
## saying what happened and the name. A landmark's comes down like a red stamp, slightly askew;
## an achievement's pops in gold. Several at once wait their turn.
func _build_badge() -> void:
	_badge = UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 6, 16, 6)))
	_badge.anchor_left = 0.5
	_badge.anchor_right = 0.5
	_badge.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_badge.modulate.a = 0.0
	_badge.resized.connect(func() -> void: _badge.pivot_offset = _badge.size / 2.0)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_badge.add_child(row)
	_badge_icon = UiKit.icon("star_gold", 34.0)
	row.add_child(_badge_icon)
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 0)
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(lines)
	_badge_kicker = UiKit.label("", 11, "strong")
	lines.add_child(_badge_kicker)
	_badge_title = UiKit.label("", 17, "heavy")
	lines.add_child(_badge_title)
	_root.add_child(_badge)


func _on_achievement(id: String) -> void:
	var entry := Achievements.data(id)
	# With its tier, in the tier's colour: 成就达成 · 黄金.
	var tier := Achievements.tier_of(id)
	# Nothing paid with it since 0.4.0 (the user: 成就保留，不给任何东西只是成就), so no ¥800 after it.
	_queue_badge([entry["art"], tr("成就达成") + " · " + tr(tier["name"]), tr(entry["name"]), tier["color"], false])


## `badge` is [art, line, name, colour, whether it's stamped on (a landmark check-in's until 0.4.0), and
## optionally the sound ("" for none)].
## `urgent` (the 大招's, .93) goes up now: whatever was showing goes back to the front of the
## queue to show again after it.
func _queue_badge(badge: Array, urgent := false) -> void:
	var showing := _badge_tween != null and _badge_tween.is_running()
	if not urgent:
		_badge_queue.append(badge)
		if not showing:
			_next_badge()
		return
	if showing:
		_badge_tween.kill()
		_badge_queue.push_front(_badge_current)
	_badge_queue.push_front(badge)
	_next_badge()


func _next_badge() -> void:
	if _badge_queue.is_empty():
		return
	var badge: Array = _badge_queue.pop_front()
	_badge_current = badge
	var stamp: bool = badge[4]
	_badge_icon.texture = Art.texture(badge[0])
	_badge_kicker.text = badge[1]
	_badge_kicker.add_theme_color_override("font_color", badge[3])
	_badge_title.text = badge[2]
	# Wrapped within the screen (0.7.2): the programmer's 技能 line, 33 characters, ran off both sides
	# of a phone held upright. The room is the screen less its margins, the picture and the padding.
	var room := _root.size.x - BADGE_MARGIN * 2.0 - 34.0 - 10.0 - 26.0 - UiKit.OUTLINE * 2.0
	UiKit.wrap_within(_badge_kicker, room)
	UiKit.wrap_within(_badge_title, room)
	_badge.add_theme_stylebox_override("panel", UiKit.box(Art.PAPER, badge[3] if stamp else Art.INK, UiKit.OUTLINE_HEAVY if stamp else UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 6, 16, 6)))
	# Back to a zero-width anchor point, so the box regrows round the centre for the new text.
	_badge.offset_left = 0
	_badge.offset_right = 0
	_badge.rotation = -0.06 if stamp else 0.0
	_badge.scale = Vector2.ONE * (1.7 if stamp else 0.7)
	_badge.modulate.a = 0.0
	# A sixth entry overrides the sound; "" for none (the 大招 has its own).
	var sound: String = badge[5] if badge.size() > 5 else ("pick" if stamp else "level_up")
	if sound != "":
		Sound.play(sound)
	_badge_tween = create_tween()
	# Held still under a dialog (level-up, chest, pause), as the announcements are.
	_badge_tween.set_pause_mode(Tween.TWEEN_PAUSE_STOP)
	if stamp:
		# Slammed down: big, then hard onto the page.
		_badge_tween.tween_property(_badge, "scale", Vector2.ONE, 0.16).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	else:
		_badge_tween.tween_property(_badge, "scale", Vector2.ONE, 0.2).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_badge_tween.parallel().tween_property(_badge, "modulate:a", 1.0, 0.08)
	_badge_tween.tween_interval(2.2)
	_badge_tween.tween_property(_badge, "modulate:a", 0.0, 0.4)
	_badge_tween.tween_callback(_next_badge)


## Two pills near the bottom: how to move, for a first few runs until the player does (the live
## data had a first-time player stand still at level 1 for half a minute); and in red, how to
## dodge a boss move the first time it comes up in a run.
func _build_bottom_hints() -> void:
	var drag := "按住屏幕任意处拖动来走位" if Device.is_handheld() else "用 WASD 或方向键走位"
	_move_hint = _bottom_pill(Art.INK, "ui_hand", drag)
	_root.add_child(_move_hint)
	_warning = _bottom_pill(Art.BOSS_RED, "ui_warning", "")
	_warning_label = _warning.get_child(0).get_child(1)
	_root.add_child(_warning)


func _bottom_pill(color: Color, art: String, text: String) -> Control:
	var pill := UiKit.panel(UiKit.box(Art.PAPER, color, UiKit.OUTLINE, UiKit.PILL, Vector4(12, 5, 12, 5)))
	pill.anchor_left = 0.5
	pill.anchor_right = 0.5
	pill.anchor_top = 1.0
	pill.anchor_bottom = 1.0
	pill.grow_horizontal = Control.GROW_DIRECTION_BOTH
	pill.grow_vertical = Control.GROW_DIRECTION_BEGIN
	pill.offset_bottom = -14
	pill.visible = false
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill.add_child(row)
	row.add_child(UiKit.icon(art, 14, color))
	row.add_child(UiKit.label(text, 12, "strong", color))
	return pill


func _on_boss_move(ability: String) -> void:
	Sound.boss_move(ability)
	if _warned.has(ability) or not BossKits.HINTS.has(ability):
		return
	_warned[ability] = true
	_warning_label.text = BossKits.HINTS[ability]
	# Wrapped within the screen (0.10.10): three of them ran off an upright phone in English. The 20
	# is the warning sign before it.
	UiKit.wrap_within(_warning_label, _root.size.x - TOAST_MARGIN * 2.0 - 20.0)
	_warning.offset_left = 0
	_warning.offset_right = 0
	_warning.visible = true
	_warning.modulate.a = 1.0
	if _warning_tween != null:
		_warning_tween.kill()
	_warning_tween = create_tween()
	_warning_tween.tween_interval(WARNING_SECONDS)
	_warning_tween.tween_property(_warning, "modulate:a", 0.0, 0.4)
	_warning_tween.tween_callback(func() -> void: _warning.visible = false)


func _build_death_grey() -> void:
	_death_grey = ColorRect.new()
	_death_grey.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_death_grey.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var grey_material := ShaderMaterial.new()
	grey_material.shader = Shader.new()
	grey_material.shader.code = DEATH_GREY_SHADER
	_death_grey.material = grey_material
	_death_grey.visible = false
	_root.add_child(_death_grey)


func _grey_out() -> void:
	_death_grey.visible = true
	# Real time: the game is in slow motion meanwhile (Game.DEATH_SPEED).
	# Through the material's setter rather than its property path, which exists only once the shader
	# is compiled (never in a headless run).
	var grey_material := _death_grey.material as ShaderMaterial
	var tween := _death_grey.create_tween().set_ignore_time_scale()
	tween.tween_method(func(amount: float) -> void: grey_material.set_shader_parameter("amount", amount),
		0.0, DEATH_GREY, DEATH_GREY_SECONDS).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)


## The edges a little darker (0.6.0), drawing the eye in to the player, in both views; and the red
## edges that pulse in as HP runs low.
func _build_vignette() -> void:
	var shade := Gradient.new()
	shade.offsets = PackedFloat32Array([0.0, 0.62, 1.0])
	shade.colors = PackedColorArray([Color(Art.INK, 0.0), Color(Art.INK, 0.0), Color(Art.INK, 0.3)])
	var shade_texture := GradientTexture2D.new()
	shade_texture.gradient = shade
	shade_texture.fill = GradientTexture2D.FILL_RADIAL
	shade_texture.fill_from = Vector2(0.5, 0.5)
	shade_texture.fill_to = Vector2(1.0, 1.0)
	var edges := TextureRect.new()
	edges.texture = shade_texture
	edges.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	edges.stretch_mode = TextureRect.STRETCH_SCALE
	edges.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	edges.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(edges)

	var gradient := Gradient.new()
	gradient.offsets = PackedFloat32Array([0.0, 0.6, 1.0])
	gradient.colors = PackedColorArray([Color(Art.HP_RED, 0.0), Color(Art.HP_RED, 0.0), Color(Art.HP_RED, 0.7)])
	var texture := GradientTexture2D.new()
	texture.gradient = gradient
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(0.5, 0.5)
	texture.fill_to = Vector2(1.0, 1.0)
	_vignette = TextureRect.new()
	_vignette.texture = texture
	_vignette.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_vignette.stretch_mode = TextureRect.STRETCH_SCALE
	_vignette.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_vignette.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_vignette.modulate.a = 0.0
	_root.add_child(_vignette)


# --- Title ---------------------------------------------------------------------------------

## The home screen (.96, the user: 点击开始游戏后，再选择职业; 战绩拿出来放首页，首页重新整理下; 做个个人页
## …入口放首页，打卡和成就放一起，单独一个入口): the 个人 chip (top left) and 设置 (top right), the name,
## the five jobs' faces, 开始搬砖, and tiles for what to come back to: 成就 and 排行榜 (培训 too, and
## 打卡 under 成就, until 0.4.0). Since 0.4.1 (the user: 去掉选职业的页面，第一页点击直接开局; 整个游戏
## 设计成轻量，rouglike) 开始搬砖 starts the run, the job picked here by its face while more than one
## is open (only the programmer is for now, Jobs.OPEN); .96–0.4.0 it led to the 出发 page, where the job
## (with a card and a demo) and the map were picked. Until .96 the jobs, the map, 培训 / 收藏 / 设置
## buttons and a two-line pitch were all on it. Since 0.4.3 (今日局) the day's job shows instead of
## faces to pick (_today_job), the faces staying for 测试模式.
func _show_title() -> void:
	_clear(_title_holder)
	var portrait := _is_portrait()
	# Two soft circles behind everything, as in the design.
	_title_holder.add_child(_blob(Art.FILL_SKY, 0.45, 140.0, Vector2(-40.0, 120.0), false))
	_title_holder.add_child(_blob(Art.FILL_MINT, 0.5, 120.0, Vector2(-50.0, 40.0), true))
	if Season.xmas():
		# Behind the page: the title covers the run's own snow.
		_title_holder.add_child(Snow.new())

	var page := _page(Vector4(16, 16, 16, 24) if portrait else Vector4(24, 12, 24, 14))
	_title_holder.add_child(page)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 0)
	column.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_child(column)

	var corners := HBoxContainer.new()
	corners.add_theme_constant_override("separation", 8)
	corners.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(corners)
	corners.add_child(_profile_chip())
	corners.add_child(UiKit.filler())
	var settings := UiKit.round_button("gear", _open_settings, 44.0)
	settings.tooltip_text = tr("设置")
	corners.add_child(settings)

	# The name and the buttons sit in the middle of what's left, a little above it.
	column.add_child(UiKit.filler())
	# No kicker over the name (.98, the user: 上面那个灰色中英文版本都去掉吧): in English it said the
	# same thing twice.
	# The logo's badge left of the name (0.5.8, the user: 工牌在左、字在右): one row, so the page
	# 360 high sideways doesn't lose any height to it.
	var title_row := HBoxContainer.new()
	title_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	title_row.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	title_row.alignment = BoxContainer.ALIGNMENT_CENTER
	column.add_child(title_row)
	_title_badge = TextureRect.new()
	_title_badge.texture = Art.texture("logo_badge")
	_title_badge.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_title_badge.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_title_badge.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_title_badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	title_row.add_child(_title_badge)
	_title_heading = _heading("大厂幸存者", TITLE_SIZE if portrait else 40)
	title_row.add_child(_title_heading)
	_size_title(TITLE_SIZE if portrait else 40)
	# What the game is about (0.10.10: a Reddit player asked what the theme was, and nothing said it),
	# under the name upright; sideways there's no room for another line (see _today_job).
	if portrait:
		column.add_child(UiKit.gap(10))
		var theme_line := UiKit.label(THEME_LINE, 14, "strong", Art.INK)
		theme_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		column.add_child(theme_line)
	# The day's job since 0.4.3 (今日局, the user: 每天固定职业), the jobs' faces to pick from in 测试模式
	# only (0.4.1–0.4.2 while more than one was open). Sideways the page is 360 high: the gaps tighten.
	column.add_child(UiKit.gap(18 if portrait else 6))
	column.add_child(_job_picker(portrait) if Jobs.can_pick() else _today_job(portrait))
	# The day's 今日武器 under its job (0.13.0; 0.4.5–0.12.1 the 今日规则); none in a test's
	# --day-weapon=none.
	if game.day_weapon != "":
		column.add_child(UiKit.gap(12 if portrait else 6))
		column.add_child(_day_weapon_pill(portrait))
	column.add_child(UiKit.gap(16 if portrait else 6))
	# No map button since .99 (the user: 地图不用选择); 0.8.4 deleted the other maps and the picker.

	var start := UiKit.primary_button("开始搬砖", game.start_run, 60.0 if portrait else 46.0, 21)
	start.custom_minimum_size.x = 312.0 if portrait else 300.0
	start.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	column.add_child(start)
	column.add_child(UiKit.gap(18 if portrait else 8))

	var tiles := HBoxContainer.new()
	tiles.alignment = BoxContainer.ALIGNMENT_CENTER
	tiles.add_theme_constant_override("separation", 8)
	tiles.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(tiles)
	var tile_width := 98.0 if portrait else 96.0
	# 培训 (.44) went with 局外成长 in 0.4.0 (the user: 培训 返聘 打卡 这些都去掉).
	tiles.add_child(_home_tile("star_gold", "成就", "%d/%d" % [Achievements.earned_count(), Achievements.shown().size()], _open_awards, tile_width))
	# The day's board and the total since 0.4.3 (the jobs' 0.4.0–0.4.2).
	tiles.add_child(_home_tile("icon_trophy", "排行榜", tr("今日榜 · 总榜"), _open_board, tile_width))
	if TestMode.on:
		column.add_child(UiKit.gap(8 if portrait else 4))
		column.add_child(_test_row())
	var below := UiKit.filler()
	below.size_flags_stretch_ratio = 1.4
	column.add_child(below)
	# The room under the tiles holds soco-st's office block (0.7.1, the user: 图都做), drawn as big as
	# that room allows up to its own size, and only where there's enough of it to read.
	var office := UiKit.illustration("office_campus", 0.0)
	office.custom_minimum_size = Vector2.ZERO
	office.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	office.offset_top = 10.0
	below.add_child(office)
	# In season (Season.xmas) a tree and presents at its foot on the left and a snowman on the
	# right, in front of it; gone with it where there's no room.
	var festive: Array[Control] = []
	if Season.xmas():
		for piece: Array in [["xmas_tree", 58.0, 2.0, false], ["gift_pile", 26.0, 44.0, false], ["snowman", 38.0, 4.0, true]]:
			var picture := UiKit.icon(piece[0], piece[1])
			picture.custom_minimum_size = Vector2.ZERO
			picture.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT if piece[3] else Control.PRESET_BOTTOM_LEFT)
			picture.offset_top = -piece[1]
			picture.offset_bottom = 0.0
			picture.offset_left = -piece[2] - piece[1] if piece[3] else piece[2]
			picture.offset_right = -piece[2] if piece[3] else piece[2] + piece[1]
			festive.append(picture)
			below.add_child(picture)
	below.resized.connect(func() -> void:
		office.visible = below.size.y >= TITLE_OFFICE_MIN_HEIGHT
		office.offset_bottom = -maxf(0.0, below.size.y - 10.0 - TITLE_OFFICE_MAX_HEIGHT)
		for picture in festive:
			picture.visible = office.visible)
	# Rebuilt on every orientation change, mid-run too, when the title is hidden; and twice in a
	# frame can happen, so only a start button still on screen takes the focus.
	if game.state == Game.State.TITLE:
		(func() -> void:
			if is_instance_valid(start) and start.is_inside_tree():
				_focus(start)).call_deferred()
	_fit_title()
	_check_join.call_deferred()


## The home screen's way into the 个人 page: the 昵称 (or 我的 without one) and ›. The job's face
## went in 0.5.6 (the user: 左上角个人，职业头像去掉): the job card under the title shows it already.
func _profile_chip() -> Button:
	var chip := UiKit.secondary_button("", _open_profile, 44.0, 14)
	var cloud := Cloud.shared()
	var shown_name := cloud.display_name if cloud != null and cloud.display_name != "" else tr("我的")
	var content := HBoxContainer.new()
	content.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	content.offset_left = 12
	content.offset_right = -12
	content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# The 工牌's face (0.8.0), once there is one.
	var face_shown := not Avatar.mine().is_empty()
	if face_shown:
		content.offset_left = 6
		content.add_theme_constant_override("separation", 6)
		# Cropped to a circle here (0.9.2, the user: 首页那里头像是方的，但是个人那个框是圆的; picked
		# over squaring the chip, which wouldn't match the round 设置 button beside it): a panel
		# that draws a disc and shows its child only where it drew. Square, as an ID photo, on the
		# 工牌 and the boards still.
		var disc := UiKit.panel(UiKit.box(Color.WHITE, Color.TRANSPARENT, 0, UiKit.PILL))
		disc.clip_children = CanvasItem.CLIP_CHILDREN_ONLY
		disc.custom_minimum_size = Vector2(30, 30)
		disc.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		disc.mouse_filter = Control.MOUSE_FILTER_IGNORE
		disc.add_child(_face_icon(Avatar.mine(), 30.0))
		content.add_child(disc)
	var label := UiKit.label(shown_name + "  ›", 14, "strong", Art.INK)
	label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	label.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	content.add_child(label)
	chip.add_child(content)
	# Wide enough for the name: the button doesn't size itself to a child.
	chip.custom_minimum_size.x = 24.0 + Art.font(700).get_string_size(shown_name + "  ›", HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x \
		+ (30.0 if face_shown else 0.0)
	chip.tooltip_text = tr("个人")
	return chip


## A home-screen tile: an icon, its name and one line of where things stand (9/28).
func _home_tile(art: String, title: String, status: String, action: Callable, width: float) -> Button:
	var tile := Button.new()
	tile.custom_minimum_size = Vector2(width, 92.0)
	tile.focus_mode = Control.FOCUS_ALL
	tile.add_theme_stylebox_override("normal", UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_CARD))
	tile.add_theme_stylebox_override("hover", UiKit.box(Art.PAPER_SUNK, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_CARD))
	tile.add_theme_stylebox_override("pressed", UiKit.box(Art.LINE, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_CARD))
	tile.add_theme_stylebox_override("focus", UiKit.focus_ring(UiKit.RADIUS_CARD))
	tile.pressed.connect(action)
	tile.pressed.connect(func() -> void: Sound.play("click"))
	var content := VBoxContainer.new()
	content.alignment = BoxContainer.ALIGNMENT_CENTER
	content.add_theme_constant_override("separation", 2)
	content.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tile.add_child(content)
	var icon := UiKit.icon(art, 30)
	icon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	content.add_child(icon)
	# Smaller when the name doesn't fit the tile (English Achievements ran past its edges).
	var shown_title := tr(title)
	var title_size := 14
	while title_size > 10 and Art.font(900).get_string_size(shown_title, HORIZONTAL_ALIGNMENT_LEFT, -1, title_size).x > width - 12.0:
		title_size -= 1
	var name_label := UiKit.label(title, title_size, "heavy", Art.INK)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	content.add_child(name_label)
	var status_size := 11
	while status_size > 9 and Art.font().get_string_size(status, HORIZONTAL_ALIGNMENT_LEFT, -1, status_size).x > width - 14.0:
		status_size -= 1
	var status_label := UiKit.label(status, status_size, "muted")
	status_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	status_label.clip_text = true
	content.add_child(status_label)
	return tile


## The 出发 page's 普通 / 无尽 switch (Game.set_endless, 0.2.0) and a line on what the picked one is.
func _mode_picker(portrait: bool) -> Control:
	var holder := VBoxContainer.new()
	holder.add_theme_constant_override("separation", 4)
	holder.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	holder.custom_minimum_size.x = 312.0 if portrait else 300.0
	var note := UiKit.label(_mode_note(game.endless), 12, "muted")
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	holder.add_child(UiKit.segmented([tr("普通模式"), tr("无尽模式")], 1 if game.endless else 0, func(index: int) -> void:
		game.set_endless(index == 1)
		note.text = tr(_mode_note(index == 1)), Art.PAPER_SUNK, 34.0))
	holder.add_child(note)
	return holder


func _mode_note(endless: bool) -> String:
	return "怪一直越来越多，打到倒下为止，比谁撑得久" if endless else "撑到 10:00 下班，清完场上的怪才算通关"


## 测试模式 (TestMode, ?debug=1): which minute the run starts at, and invincibility.
func _test_row() -> Control:
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 8)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var label := UiKit.label("测试", 13, "strong", Art.BOSS_RED)
	label.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(label)
	# Bare minutes: six of 0:00 don't fit a phone's row beside 无敌 (10:00 came in 0.12.0).
	var minutes := []
	for minute: int in TestMode.START_MINUTES:
		minutes.append(str(minute))
	var picker := UiKit.segmented(minutes, TestMode.START_MINUTES.find(TestMode.start_minute), func(index: int) -> void:
		TestMode.start_minute = TestMode.START_MINUTES[index]
		_show_title.call_deferred(), Art.PAPER_SUNK, 30.0)
	picker.custom_minimum_size.x = 220.0
	row.add_child(picker)
	row.add_child(UiKit.secondary_button(_god_text(), func() -> void:
		TestMode.god = not TestMode.god
		_show_title.call_deferred(), 30.0, 12))
	return row


func _god_text() -> String:
	return tr("无敌：开") if TestMode.god else tr("无敌：关")


## 测试模式's buttons on the pause screen: each resumes the run and then does its thing.
func _test_buttons() -> Control:
	var flow := HFlowContainer.new()
	flow.add_theme_constant_override("h_separation", 6)
	flow.add_theme_constant_override("v_separation", 6)
	var actions := [
		["突发事件", game.test_weather],
		["下个 boss", game.spawner.bring_boss],
		["升一级", game.test_level_up],
	]
	for entry: Array in actions:
		var action: Callable = entry[1]
		flow.add_child(UiKit.secondary_button(entry[0], func() -> void:
			game.set_paused(false)
			action.call(), 30.0, 12))
	flow.add_child(UiKit.secondary_button(_god_text(), func() -> void:
		TestMode.god = not TestMode.god
		_show_pause(), 30.0, 12))
	return flow


## A soft disc of `color` peeking in from the left (or right) edge.
func _blob(color: Color, alpha: float, diameter: float, offset: Vector2, from_right: bool) -> Control:
	var disc := Panel.new()
	disc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	disc.add_theme_stylebox_override("panel", UiKit.box(Color(color, alpha), Color.TRANSPARENT, 0, UiKit.PILL))
	if from_right:
		disc.anchor_left = 1.0
		disc.anchor_right = 1.0
		disc.offset_left = -diameter - offset.x
		disc.offset_right = -offset.x
	else:
		disc.offset_left = offset.x
		disc.offset_right = offset.x + diameter
	disc.offset_top = offset.y
	disc.offset_bottom = offset.y + diameter
	return disc


## Home's jobs (0.4.1): the open ones (Jobs.open_jobs) as round faces to tap, the picked one's name
## and own weapon under them. Shown only while more than one is open.
func _job_picker(portrait: bool) -> Control:
	var picked := game.player.job
	var face_size := 48.0 if portrait else 32.0
	var holder := VBoxContainer.new()
	holder.add_theme_constant_override("separation", 6 if portrait else 3)
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var faces := HBoxContainer.new()
	faces.alignment = BoxContainer.ALIGNMENT_CENTER
	faces.add_theme_constant_override("separation", 8 if portrait else 6)
	faces.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(faces)
	for job_id: String in Jobs.open_jobs():
		faces.add_child(_job_face(job_id, job_id == picked, face_size))
	var job_data := Jobs.data(picked)
	var weapon: Dictionary = Upgrades.WEAPONS[job_data["weapon"]]
	var line := HBoxContainer.new()
	line.alignment = BoxContainer.ALIGNMENT_CENTER
	line.add_theme_constant_override("separation", 6)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(line)
	line.add_child(UiKit.label(job_data["name"], 14, "heavy", Art.INK))
	line.add_child(UiKit.icon(weapon["art"], 16))
	line.add_child(UiKit.label(weapon["name"], 13, "strong", Art.INK_MUTED))
	return holder


## Home's 今日局 (0.4.3): the day, then the day's job, its face, name and own weapon (the run's first),
## as the picker shows the picked one's, but nothing to tap: every run of a day is played as it.
func _today_job(portrait: bool) -> Control:
	var job_id := game.player.job
	var face_size := 48.0 if portrait else 32.0
	var holder := VBoxContainer.new()
	holder.add_theme_constant_override("separation", 6 if portrait else 3)
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# With the day's line (0.5.11, Daily.tagline): under it upright, after it sideways, where the
	# home page is 360 high and has no room for another line.
	var day_text := tr("%s 的今日局") % Daily.date_text()
	if not portrait:
		# A player's first few runs get what the game is about here instead of the day's line.
		day_text = "%s · %s" % [day_text, tr(THEME_LINE if game.runs_before < MOVE_HINT_RUNS else Daily.tagline())]
	var day := UiKit.label(day_text, 13, "strong", Art.INK_MUTED)
	day.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	day.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	holder.add_child(day)
	if portrait:
		var tagline := UiKit.label(Daily.tagline(), 12, "body", Art.INK_MUTED)
		tagline.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		holder.add_child(tagline)
	# Sideways the face goes small into the name's line (0.4.5): the 今日武器 under it (the 今日规则
	# until 0.13.0) needs the room.
	if portrait:
		var face := UiKit.panel(UiKit.box(Art.BRAND_SOFT, Art.INK, UiKit.OUTLINE_HEAVY, UiKit.PILL))
		face.custom_minimum_size = Vector2(face_size, face_size)
		face.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		var centre := CenterContainer.new()
		centre.mouse_filter = Control.MOUSE_FILTER_IGNORE
		centre.add_child(UiKit.icon(Jobs.data(job_id)["art"], face_size * 0.82))
		face.add_child(centre)
		holder.add_child(face)
	var job_data := Jobs.data(job_id)
	var weapon: Dictionary = Upgrades.WEAPONS[job_data["weapon"]]
	var line := HBoxContainer.new()
	line.alignment = BoxContainer.ALIGNMENT_CENTER
	line.add_theme_constant_override("separation", 6)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(line)
	if not portrait:
		line.add_child(UiKit.icon(job_data["art"], 22.0))
	line.add_child(UiKit.label(job_data["name"], 14, "heavy", Art.INK))
	line.add_child(UiKit.icon(weapon["art"], 16))
	line.add_child(UiKit.label(weapon["name"], 13, "strong", Art.INK_MUTED))
	return holder


## The day's 今日武器 (0.13.0, Daily.weapon) as a pill: its picture, 今日武器 · its name, and what it
## does at level 1, on a second line upright, on the same line sideways (the home page is 360 high
## there). On home and over the 规则卡. 0.4.5–0.12.1 the same pill held the day's 今日规则.
func _day_weapon_pill(portrait: bool) -> Control:
	var entry := _day_weapon_entry()
	var pill := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 6, 12, 6)))
	pill.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill.add_child(row)
	row.add_child(UiKit.icon(entry["art"], 24.0 if portrait else 18.0))
	var name_text := tr("今日武器 · %s") % tr(entry["name"])
	if not portrait:
		var line := UiKit.label("%s：%s" % [name_text, tr(entry["text"])], 12, "strong", Art.INK)
		line.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		row.add_child(line)
		# A weapon's line is longer than the rules' were (0.13.0): in English the 屏保's ran past a
		# 640-wide screen. Set smaller to fit, and past the smallest size cut short with an ellipsis.
		# The 84 is the screen's margins, the picture, the gap and the pill's padding.
		var room := _root.size.x - 84.0
		UiKit.shrink_within(line, room, 10)
		if UiKit.text_width(line) > room:
			line.custom_minimum_size.x = room
			line.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		return pill
	pill.custom_minimum_size.x = minf(312.0, _root.size.x - 48.0)
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 0)
	lines.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(lines)
	var title := UiKit.label(name_text, 13, "heavy", Art.INK)
	title.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	lines.add_child(title)
	var effect := UiKit.label(entry["text"], 12, "muted")
	effect.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lines.add_child(effect)
	return pill


## The day's 今日武器 as a 规则卡-shaped entry (Rules.line_of): its picture, name and its level 1 line.
func _day_weapon_entry() -> Dictionary:
	var weapon: Dictionary = Upgrades.WEAPONS[game.day_weapon]
	return {"art": weapon["art"], "name": weapon["name"], "text": weapon["levels"][0]}


## The run's 规则卡 and the day's 今日武器 (0.13.0; the 今日规则 0.4.5–0.12.1), a line each: picture,
## what it is, its name and what it does (the pause screen, `room` wide).
func _rules_box(room: float) -> Control:
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 4)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var rows := []
	if Rules.CARDS.has(game.rules.card):
		rows.append(["规则卡", Rules.CARDS[game.rules.card]])
	if game.day_weapon != "":
		rows.append(["今日武器", _day_weapon_entry()])
	for row_data: Array in rows:
		var entry: Dictionary = row_data[1]
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 6)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(row)
		row.add_child(UiKit.icon(entry["art"], 18.0))
		var tag := UiKit.tag(row_data[0], Art.BRAND_SOFT, Art.INK)
		var line := UiKit.label(Rules.line_of(entry), 12, "body", Art.INK)
		line.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		line.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		# The 30 is the icon and the gaps.
		if Art.font().get_string_size(line.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x <= room - _tag_width(tag) - 30.0:
			row.add_child(tag)
			row.add_child(line)
			continue
		# Too long for the line beside the tag (English ones took up to four, 0.10.10): the name goes
		# beside the tag and what it does under both, at the full width.
		var lines := VBoxContainer.new()
		lines.add_theme_constant_override("separation", 0)
		lines.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(lines)
		var heading := HBoxContainer.new()
		heading.add_theme_constant_override("separation", 6)
		heading.mouse_filter = Control.MOUSE_FILTER_IGNORE
		lines.add_child(heading)
		heading.add_child(tag)
		heading.add_child(UiKit.label(entry["name"], 12, "strong", Art.INK))
		line.text = tr(entry["text"])
		lines.add_child(line)
	return box


## A job's face, to tap to pick it.
func _job_face(job_id: String, picked: bool, face_size: float) -> Button:
	var face := Button.new()
	face.custom_minimum_size = Vector2(face_size, face_size)
	face.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	# Start keeps the keyboard focus; arrow keys change the job (_unhandled_input).
	face.focus_mode = Control.FOCUS_NONE
	var resting := UiKit.box(Art.BRAND_SOFT, Art.INK, UiKit.OUTLINE_HEAVY, UiKit.PILL) if picked \
		else UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.PILL)
	face.add_theme_stylebox_override("normal", resting)
	face.add_theme_stylebox_override("hover", resting if picked else UiKit.box(Art.PAPER_SOFT, Art.LINE_STRONG, UiKit.OUTLINE, UiKit.PILL))
	face.add_theme_stylebox_override("pressed", UiKit.box(Art.BRAND_SOFT, Art.INK, UiKit.OUTLINE_HEAVY, UiKit.PILL))
	var centre := CenterContainer.new()
	centre.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	centre.mouse_filter = Control.MOUSE_FILTER_IGNORE
	centre.add_child(UiKit.icon(Jobs.JOBS[job_id]["art"], face_size * 0.82))
	face.add_child(centre)
	face.tooltip_text = tr(Jobs.data(job_id)["name"])
	face.pressed.connect(_pick_job.bind(job_id))
	return face


## A weapon type as a coloured tag: 射击, 近战, 区域, 召唤.
func _type_tag(type: String) -> Control:
	var info: Dictionary = Jobs.TYPES[type]
	return UiKit.tag(info["name"], info["fill"], info["ink"])


func _pick_job(job_id: String) -> void:
	if game.state != Game.State.TITLE or not Jobs.can_pick() or not Jobs.is_open(job_id):
		return
	game.set_job(job_id)
	Sound.play("click")
	# Home redrawn with it (its faces, and the chip's face).
	_show_title()


## Arrow keys on the title screen: the open job before or after the picked one.
func _step_job(step: int) -> void:
	var open_jobs := Jobs.open_jobs()
	# Nothing to change outside 测试模式 since 0.4.3: the run is the day's job's.
	if open_jobs.size() < 2 or not Jobs.can_pick():
		return
	var index := open_jobs.find(game.player.job)
	_pick_job(open_jobs[(index + step + open_jobs.size()) % open_jobs.size()])


## Which build this is, in the bottom-right corner of the title, pause and result screens, so a
## phone still on an old one can be told apart at a glance.
func _add_corner_version(overlay: Control) -> void:
	var version := UiKit.label("v" + Telemetry.VERSION, 9, "muted")
	version.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	version.anchor_left = 1.0
	version.anchor_right = 1.0
	version.anchor_top = 1.0
	version.anchor_bottom = 1.0
	version.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	version.grow_vertical = Control.GROW_DIRECTION_BEGIN
	version.offset_right = -8
	version.offset_bottom = -6
	overlay.add_child(version)


## A heading on a highlighter stroke: a yellow pill behind the lower part of the text, a little
## wider than it. Kept to one line, so the stroke is a dash under the words.
func _heading(text: String, font_size: int) -> Control:
	var holder := MarginContainer.new()
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	# The container stretches this to the label's size; the stroke inside is anchored to its
	# bottom edge, which a container child can't be.
	var backdrop := Control.new()
	backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(backdrop)
	var bar := Panel.new()
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_stylebox_override("panel", UiKit.box(Art.BRAND, Color.TRANSPARENT, 0, 3))
	bar.anchor_right = 1.0
	bar.anchor_top = 1.0
	bar.anchor_bottom = 1.0
	backdrop.add_child(bar)
	var label := UiKit.label(text, font_size, "display")
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	holder.add_child(label)
	_size_heading(holder, font_size)
	return holder


func _size_heading(holder: Control, font_size: int) -> void:
	var bar: Control = holder.get_child(0).get_child(0)
	bar.offset_left = -font_size * 0.15
	bar.offset_right = font_size * 0.15
	bar.offset_bottom = -font_size * 0.12
	bar.offset_top = bar.offset_bottom - font_size * 0.36
	(holder.get_child(1) as Label).add_theme_font_size_override("font_size", font_size)


## Shrinks the title when its name in the current language is too wide for one line on this
## screen (Silicon Valley Survivors on an upright phone, the name until 0.7.0).
func _fit_title() -> void:
	if _title_heading == null or not is_instance_valid(_title_heading) or _root.size.x <= 0.0:
		return
	var label: Label = _title_heading.get_child(1)
	var room := minf(_root.size.x - 40.0, 600.0)
	var width := Art.display_font(900).get_string_size(label.atr(label.text), HORIZONTAL_ALIGNMENT_LEFT, -1, TITLE_SIZE).x
	# The badge and its gap scale with the font size too, so the row is the name plus that share.
	width += TITLE_SIZE * (TITLE_BADGE_HEIGHT * _badge_aspect() + TITLE_BADGE_GAP)
	_size_title(TITLE_SIZE if width <= room else floori(TITLE_SIZE * room / width))


## The name at `font_size`, the badge beside it in proportion.
func _size_title(font_size: int) -> void:
	_size_heading(_title_heading, font_size)
	if _title_badge == null or not is_instance_valid(_title_badge):
		return
	var height := font_size * TITLE_BADGE_HEIGHT
	_title_badge.custom_minimum_size = Vector2(height * _badge_aspect(), height)
	(_title_badge.get_parent() as HBoxContainer).add_theme_constant_override("separation", roundi(font_size * TITLE_BADGE_GAP))


## The badge's width over its height (it is taller than wide, lanyard and all).
func _badge_aspect() -> float:
	var picture := Art.texture("logo_badge")
	# The sizes are ints: whole-number division would make it 0.
	return float(picture.get_width()) / picture.get_height()


# --- Level-up ------------------------------------------------------------------------------

## `lucky`: luck added a card (Upgrades.lucky_card), which the line under the title says, with the
## 锦鲤's koi, so players see what luck does. A level-up where the job's own weapon is due
## (Upgrades.JOB_WEAPON_LEVELS, its cards marked `milestone`) says so too, with that weapon.
func _show_level_up(choices: Array, lucky: bool = false) -> void:
	_clear(_cards_holder)
	var portrait := _is_portrait()
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 0)
	_cards_holder.add_child(column)

	# A charged desk's cards (MapObjects, .99) come up on this panel too, worded as the desk's; so
	# from 0.4.0 does a boss's pick (or the meeting room's), in place of the year-end bonus (the user:
	# 干掉 boss 和升级一样，给选择), headed with what was beaten (Game.boss_offer_title).
	var desk := game.desk_offer
	var boss := game.boss_offer
	# The 规则卡 before a run (0.4.5, Game.offer_rule_cards), under the day's 今日武器 (0.13.0; the
	# 今日规则 until then).
	var rules := game.rule_offer
	column.add_child(UiKit.kicker("RULES" if rules else "DESK" if desk else "BOSS DOWN" if boss else "PROMOTED", Art.BRAND_SOFT))
	# Every level-up is a promotion to the next grade (.33). `game.level` already counts the
	# level-ups still banked, so name the one this panel is for.
	var heading := tr("选一张规则卡") if rules else tr("工位充好电了") if desk else game.boss_offer_title if boss \
		else tr("升职！%s") % Maps.rank_with_title(game.level - game.queued_level_ups + 1)
	# The grade's title (0.5.11) makes the heading longer; in English "Promoted! L52 · Financial
	# Freedom" runs past an upright phone at 28, so a heading too wide for the screen is set smaller,
	# just enough to fit (not under 16).
	var heading_width := Art.display_font(900).get_string_size(heading, HORIZONTAL_ALIGNMENT_LEFT, -1, 28).x
	var heading_size := clampi(floori(28.0 * (_root.size.x - 48.0) / maxf(heading_width, 1.0)), 16, 28)
	var title := UiKit.label(heading, heading_size, "display", Art.PAPER)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(title)
	var sub_row := HBoxContainer.new()
	sub_row.alignment = BoxContainer.ALIGNMENT_CENTER
	sub_row.add_theme_constant_override("separation", 4)
	sub_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var milestone: Dictionary = {}
	for choice: Dictionary in choices:
		if choice.get("milestone", false):
			milestone = choice
			break
	if not milestone.is_empty():
		sub_row.add_child(UiKit.icon(milestone["art"], 18))
	if lucky:
		sub_row.add_child(UiKit.icon("koi", 18))
	var sub_text := "选一项带走，这局一直有效" if desk else "这局一直有效，下一局可以换" if rules else "选一张带走"
	if not milestone.is_empty():
		sub_text = "专属武器升级，运气好还多一张！选一张带走" if lucky else "专属武器升级！选一张带走"
	elif lucky:
		sub_text = "运气好，多出一张！选一张带走"
	var standout := lucky or not milestone.is_empty()
	sub_row.add_child(UiKit.label(sub_text, 13, "heavy" if standout else "body", Art.BRAND if standout else Art.BRAND_SOFT))
	column.add_child(sub_row)
	if rules and game.day_weapon != "":
		column.add_child(UiKit.gap(8 if portrait else 6))
		column.add_child(_day_weapon_pill(portrait))
	column.add_child(UiKit.gap(18 if portrait else 12))

	var narrow := not portrait and choices.size() > 3
	var cards: BoxContainer = VBoxContainer.new() if portrait else HBoxContainer.new()
	cards.alignment = BoxContainer.ALIGNMENT_CENTER
	cards.add_theme_constant_override("separation", 12 if portrait else 10)
	column.add_child(cards)
	var recommended := false
	for i in choices.size():
		var card := _make_card(choices[i], i, portrait, narrow, choices.size() > 3)
		cards.add_child(card)
		recommended = recommended or choices[i].get("recommended", false)
		_pop_in(card, i * 0.06)

	var hint_text := "按数字键或点卡片选择"
	if recommended:
		hint_text = "手上不到 3 把武器时，新武器卡会标「推荐」"
	elif Device.is_handheld():
		hint_text = "点一张卡片带走"
	var hint := UiKit.panel(UiKit.box(Color(Art.PAPER, 0.14), Color.TRANSPARENT, 0, UiKit.PILL, Vector4(12, 6, 12, 6)))
	hint.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var hint_row := HBoxContainer.new()
	hint_row.add_theme_constant_override("separation", 6)
	hint_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hint.add_child(hint_row)
	hint_row.add_child(UiKit.icon("ui_info", 14))
	hint_row.add_child(UiKit.label(hint_text, 12, "body", Art.PAPER))
	column.add_child(UiKit.gap(18 if portrait else 12))
	# No 刷新 for a desk's cards or the 规则卡 (Game.can_reroll), so no greyed button either.
	if not desk and not rules:
		column.add_child(_reroll_row())
		column.add_child(UiKit.gap(10 if portrait else 8))
	column.add_child(hint)

	_level_up_overlay.visible = true
	_accept_picks_at = Time.get_ticks_msec() + PICK_DELAY_MS
	_focus(cards.get_child(0))
	_fit_cards.call_deferred(cards)
	_fit_to_screen(_cards_holder)


## A level-up choice: a wide row in portrait, a tall card side by side in landscape (`narrow`
## when four or five share the row). A recommended card has 推荐 on its corner and nothing else
## (0.8.16, the user: 推荐只有推荐两个字，剩下的 UI 一样; it stood on a hard shadow until then, which
## read as one more kind of border beside the rarity's). A card rarer than 普通 has a heavy outline in
## A rarer card's box (0.8.11): `background` (its rarity's tint), a RARITY_CARD_EDGE edge in the
## rarity's colour, and from 史诗 up a glow in that colour.
func _rarity_card_box(rarity: int, background: Color, padding: Vector4) -> StyleBoxFlat:
	var style := UiKit.box(background, Art.RARITY_EDGE[rarity], RARITY_CARD_EDGE, UiKit.RADIUS_CARD, padding)
	if rarity >= RARITY_GLOW_FROM:
		style.shadow_color = Color(Art.RARITY_EDGE[rarity], 0.55)
		style.shadow_size = 10
	return style


## its rarity's colour (Art.RARITY_EDGE), a tag with the rarity's name and a line saying what it
## adds (Upgrades.rarity_line).
func _make_card(choice: Dictionary, index: int, portrait: bool, narrow: bool, crowded: bool) -> Button:
	var kind: String = choice["kind"]
	var level: int = choice["level"]
	var fresh := level == 1 and kind != "heal"
	var recommended: bool = choice.get("recommended", false)
	var rarity: int = choice.get("rarity", 0)
	var inset := 10.0 if crowded else 14.0
	var card := Button.new()
	card.custom_minimum_size = Vector2(minf(328.0, _root.size.x - 32.0), 0.0) if portrait \
		else Vector2(LEVEL_UP_CARD_MIN_WIDTH if narrow else 150.0, 0.0)
	var padding := Vector4.ONE * inset
	var normal := UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_CARD, padding)
	var hover := UiKit.box(Art.PAPER, Art.LINE_STRONG, UiKit.OUTLINE, UiKit.RADIUS_CARD, padding)
	# 0.8.11 (the user: 非普通卡颜色突出一点): a rarer card is filled with its rarity's tint, a
	# thicker edge in its colour, and 史诗 and 传说 glow in it. The rarity wins over 推荐 now (until
	# 0.8.10 a recommended card's ink outline hid its rarity); 推荐 is only its tag on the right.
	if rarity > 0:
		normal = _rarity_card_box(rarity, Art.RARITY_FILL[rarity], padding)
		hover = _rarity_card_box(rarity, Art.RARITY_FILL[rarity].lerp(Art.PAPER, 0.5), padding)
	card.add_theme_stylebox_override("normal", normal)
	card.add_theme_stylebox_override("hover", hover)
	card.add_theme_stylebox_override("pressed", UiKit.box(Art.BRAND_SOFT, Art.INK, UiKit.OUTLINE_HEAVY, UiKit.RADIUS_CARD, padding))
	card.add_theme_stylebox_override("focus", UiKit.focus_ring(UiKit.RADIUS_CARD))
	card.pressed.connect(_pick.bind(index))
	card.mouse_entered.connect(_hover.bind(card, true))
	card.mouse_exited.connect(_hover.bind(card, false))
	card.resized.connect(func() -> void: card.pivot_offset = card.size / 2.0)

	# A Button doesn't lay out its children, so the content sits in a margin of its own, clear of
	# the outline.
	var content := MarginContainer.new()
	content.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var edge := inset + UiKit.OUTLINE_HEAVY
	content.add_theme_constant_override("margin_left", int(edge))
	content.add_theme_constant_override("margin_right", int(edge))
	content.add_theme_constant_override("margin_top", int(edge))
	content.add_theme_constant_override("margin_bottom", int(edge))
	card.add_child(content)

	var fill := Art.MINT_LIGHT if kind in ["passive", "desk"] else Art.PINK_LIGHT if kind == "heal" \
		else Art.BRAND_SOFT if kind == "rule" else Art.SKY_LIGHT if fresh else Art.PAPER_SUNK
	var well := UiKit.well(choice["art"], (48.0 if crowded else 60.0) if portrait else (44.0 if narrow else 52.0), fill)
	var name_label := UiKit.label(_card_name(choice), 17 if portrait else 15, "heavy")
	var badge: Control = null
	if kind == "desk":
		# Not a passive: no slot, no level (Upgrades.desk_choices).
		badge = UiKit.tag("工位", Art.MINT_LIGHT, Art.GREEN_INK)
	elif kind == "rule":
		# A 规则卡 (Rules, 0.4.5): no slot, no level.
		badge = UiKit.tag("规则卡", Art.BRAND_SOFT, Art.INK)
	elif fresh:
		badge = UiKit.tag("新武器", Art.SKY_LIGHT, Art.LINK) if kind == "weapon" else UiKit.tag("被动", Art.MINT_LIGHT, Art.GREEN_INK)
	elif choice.has("branch_level"):
		# A job weapon's direction card: that direction's own level (.35).
		badge = UiKit.level_dots(choice["branch_level"] - 1, Upgrades.BRANCH_MAX, true, 1)
	elif kind != "heal":
		badge = UiKit.level_dots(level - 1, choice["max"], true, 1)
	# What type of weapon it is.
	var type_tag: Control = null
	if kind == "weapon":
		type_tag = _type_tag(choice["type"])
	var description := UiKit.label(choice["text"], 13 if portrait else 11, "muted")
	description.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	# What the card changes in numbers ("伤害 14 → 18"), translated already; none on the fallback card.
	var numbers_text := game.upgrades.numbers(choice)
	var numbers: Label = null
	if numbers_text != "":
		numbers = UiKit.label(numbers_text, 12 if portrait else 10, "strong", Art.LINK)
		numbers.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var rarity_text := Upgrades.rarity_line(choice)
	var rarity_label: Label = null
	if rarity_text != "":
		rarity_label = UiKit.label(rarity_text, 12 if portrait else 10, "heavy", Art.RARITY_INK[rarity])
		rarity_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

	if portrait:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		content.add_child(row)
		row.add_child(well)
		var text_column := VBoxContainer.new()
		text_column.add_theme_constant_override("separation", 2)
		text_column.alignment = BoxContainer.ALIGNMENT_CENTER
		text_column.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		text_column.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(text_column)
		var name_row := HBoxContainer.new()
		name_row.add_theme_constant_override("separation", 8)
		name_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		text_column.add_child(name_row)
		name_row.add_child(name_label)
		# The tags go on a row of their own when the name leaves them no room (0.10.10): in English
		# they pushed the card past the screen, and the whole panel shrank to fit, to 78% at worst.
		# The name is set a little smaller first, which keeps most on one row.
		var name_room := card.custom_minimum_size.x - edge * 2.0 - well.custom_minimum_size.x - 12.0
		var tags_width := 0.0
		for tag: Control in [badge, type_tag]:
			if tag != null:
				tags_width += 8.0 + _tag_width(tag)
		var tag_row := name_row
		if UiKit.text_width(name_label) * CARD_NAME_SMALLER / 17.0 + tags_width <= name_room:
			UiKit.shrink_within(name_label, name_room - tags_width, CARD_NAME_SMALLER)
		else:
			UiKit.shrink_within(name_label, name_room, 13)
			tag_row = HBoxContainer.new()
			tag_row.add_theme_constant_override("separation", 8)
			tag_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
			text_column.add_child(tag_row)
		if badge != null:
			tag_row.add_child(badge)
		if type_tag != null:
			tag_row.add_child(type_tag)
		text_column.add_child(description)
		if numbers != null:
			text_column.add_child(numbers)
		if rarity_label != null:
			text_column.add_child(rarity_label)
	else:
		var column := VBoxContainer.new()
		column.add_theme_constant_override("separation", 4)
		column.mouse_filter = Control.MOUSE_FILTER_IGNORE
		content.add_child(column)
		column.add_child(UiKit.gap(4))
		column.add_child(well)
		name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		# Four or five narrow cards side by side: a long English name takes two lines instead of
		# widening its card.
		name_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		column.add_child(name_label)
		if badge != null:
			badge.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
			column.add_child(badge)
		if type_tag != null:
			type_tag.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
			column.add_child(type_tag)
		description.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		column.add_child(description)
		if numbers != null:
			numbers.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			column.add_child(numbers)
		if rarity_label != null:
			rarity_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			column.add_child(rarity_label)

	# The rarity's name on the top-left corner (推荐 takes the right one).
	if rarity > 0:
		var rarity_corner := UiKit.tag(Upgrades.RARITIES[rarity]["name"], Art.RARITY_FILL[rarity], Art.RARITY_INK[rarity], UiKit.OUTLINE, 14)
		rarity_corner.offset_left = 12
		rarity_corner.offset_top = -13
		card.add_child(rarity_corner)

	if recommended:
		var corner := UiKit.tag("推荐", Art.BRAND, Art.INK, UiKit.OUTLINE, 12)
		corner.anchor_left = 1.0
		corner.anchor_right = 1.0
		corner.grow_horizontal = Control.GROW_DIRECTION_BEGIN
		corner.offset_right = -12
		corner.offset_top = -11
		card.add_child(corner)
	return card


## How wide one of a card's tags (UiKit.tag) or its row of level dots (UiKit.level_dots) draws, before
## it's on screen to be measured.
func _tag_width(tag: Control) -> float:
	var words := tag.get_child(0) as Label
	if words != null:
		return UiKit.text_width(words) + 14.0
	return tag.get_child_count() * 10.0 - 3.0


## A card's name; a job weapon's direction card adds the direction: 「激光笔 · 更宽」.
func _card_name(choice: Dictionary) -> String:
	if not choice.has("branch_name"):
		return choice["name"]
	return "%s · %s" % [tr(choice["name"]), tr(choice["branch_name"])]


## Grows each card to what its text needs once wrapped (a Button doesn't size to its children):
## English runs longer, and the numbers line adds a line or two.
func _fit_cards(cards: Control) -> void:
	if not is_instance_valid(cards):
		return
	for card: Control in cards.get_children():
		var content: Control = card.get_child(0)
		card.custom_minimum_size = card.custom_minimum_size.max(content.get_combined_minimum_size())


func _pick(index: int) -> void:
	if game.state != Game.State.LEVEL_UP or Time.get_ticks_msec() < _accept_picks_at:
		return
	game.choose_upgrade(index)


## The level-up's 刷新 button (.96): 刷新 ×N while the run has some left (R on a keyboard), greyed
## at ×0 (with a line saying 培训 adds more, until 0.4.0).
func _reroll_row() -> Control:
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 8)
	var left := game.player.rerolls
	var text := tr("刷新 ×%d") % left
	if not Device.is_handheld():
		text += "  (R)"
	var button := UiKit.secondary_button(text, _reroll, 36.0, 13)
	button.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	button.icon = Art.texture("reroll")
	button.add_theme_constant_override("icon_max_width", 20)
	button.focus_mode = Control.FOCUS_NONE
	button.disabled = not game.can_reroll()
	# The theme's disabled button is dark grey, lost on the level-up's dark scrim: a sunk paper pill
	# with muted text instead, still readable as 刷新 ×0.
	button.add_theme_stylebox_override("disabled", UiKit.box(Art.PAPER_SUNK, Art.LINE_STRONG, UiKit.OUTLINE, UiKit.PILL, Vector4(14, 0, 14, 0)))
	button.add_theme_color_override("font_disabled_color", Art.INK_MUTED)
	button.add_theme_color_override("icon_disabled_color", Color(1, 1, 1, 0.5))
	row.add_child(button)
	return row


## Redraws the level-up's cards (Game.reroll_upgrade), which shows the panel again; ignored for
## PICK_DELAY_MS after it appears, like a pick, so a tap meant for dodging doesn't spend one.
func _reroll() -> void:
	if game.state != Game.State.LEVEL_UP or Time.get_ticks_msec() < _accept_picks_at:
		return
	game.reroll_upgrade()


func _hover(card: Control, entered: bool) -> void:
	var tween := card.create_tween()
	tween.tween_property(card, "scale", Vector2.ONE * (1.03 if entered else 1.0), 0.15)


# --- Pause ---------------------------------------------------------------------------------

func _show_pause() -> void:
	_clear(_pause_holder)
	var portrait := _is_portrait()
	var dialog := UiKit.panel(UiKit.dialog_box(Vector4(16, 16, 16, 16)))
	# Upright, the card takes the screen like the design; sideways it is a wide card.
	dialog.custom_minimum_size = _root.size - Vector2(32, 48) if portrait else Vector2(minf(600.0, _root.size.x - 40.0), 0.0)
	_pause_holder.add_child(dialog)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12 if portrait else 10)
	dialog.add_child(column)

	var header := HBoxContainer.new()
	header.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(header)
	header.add_theme_constant_override("separation", 8)
	# 带薪摸鱼中 rather than 暂停 (0.5.11, the user: 游戏能多一些梗); the buttons keep plain words.
	var title := UiKit.label("带薪摸鱼中", 22, "heavy")
	header.add_child(title)
	var job_tag := UiKit.tag(Jobs.data(game.player.job)["name"], Art.PAPER_SUNK, Art.INK)
	header.add_child(job_tag)
	header.add_child(UiKit.filler())
	header.add_child(UiKit.label(_clock_text(game.elapsed), 13, "display"))
	# The run's 规则卡 and the day's 今日武器 (0.13.0; the 今日规则 0.4.5–0.12.1).
	column.add_child(_rules_box(dialog.custom_minimum_size.x - 36.0))

	var build := VBoxContainer.new()
	build.add_theme_constant_override("separation", 6)
	build.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var weapon_chips: Array = []
	for weapon in game.player.weapons:
		weapon_chips.append([Upgrades.weapon_name(weapon.id, weapon.evolved), Upgrades.level_text(weapon), weapon.art, weapon.evolved])
	build.add_child(UiKit.label(tr("武器 %d / %d") % [weapon_chips.size(), game.upgrades.weapon_limit()], 12, "strong", Art.INK_MUTED))
	build.add_child(_chip_grid(weapon_chips, Art.SKY_LIGHT))
	var passive_chips: Array = []
	for passive_id: String in game.upgrades.passive_levels:
		var passive: Dictionary = Upgrades.PASSIVES[passive_id]
		passive_chips.append([passive["name"], game.upgrades.passive_levels[passive_id], passive["art"], false])
	build.add_child(UiKit.gap(4))
	build.add_child(UiKit.label(tr("被动 %d / %d") % [passive_chips.size(), game.upgrades.passive_limit()], 12, "strong", Art.INK_MUTED))
	build.add_child(_chip_grid(passive_chips, Art.MINT_LIGHT))

	var player := game.player
	var stats := UiKit.panel(UiKit.box(Art.PAPER_SOFT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(10, 8, 10, 8)))
	var stat_grid := GridContainer.new()
	stat_grid.columns = 3
	stat_grid.add_theme_constant_override("h_separation", 10)
	stat_grid.add_theme_constant_override("v_separation", 6)
	stat_grid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# The minimap's colours sat under the numbers 0.1.0–0.4.5 (Minimap.legend), gone with it.
	stats.add_child(stat_grid)
	# Health as it is now only: the cap shows on the bar under the player anyway.
	for stat: Array in [
		["生命", str(ceili(player.hp))],
		["伤害", "×%.2f" % player.might],
		["冷却", "×%.2f" % player.cooldown_scale],
		["移速", str(roundi(player.move_speed))],
		["拾取", str(roundi(player.pickup_radius))],
		["护甲 · 回血", "%s · %s/s" % [Upgrades._amount_text(player.armor), Upgrades._amount_text(player.regen)]],
		["运气", str(roundi(player.luck))],
		["刷新（本局还剩）", str(player.rerolls)],
		# The picks the bosses (and the meeting room) gave this run (0.4.0), where 返聘 and 加班申请 were.
		["boss 选卡", str(game.boss_picks)],
	]:
		var cell := VBoxContainer.new()
		cell.add_theme_constant_override("separation", 0)
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cell.mouse_filter = Control.MOUSE_FILTER_IGNORE
		cell.add_child(UiKit.label(stat[0], 11, "muted"))
		var value := UiKit.label(stat[1], 15, "display")
		value.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		cell.add_child(value)
		stat_grid.add_child(cell)

	var actions := VBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	var resume := UiKit.primary_button("继续", game.set_paused.bind(false))
	actions.add_child(resume)
	var second_row := HBoxContainer.new()
	second_row.add_theme_constant_override("separation", 8)
	actions.add_child(second_row)
	var restart := UiKit.secondary_button("重新开始", game.restart)
	restart.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	second_row.add_child(restart)
	# Ends the run on the result screen (0.12.1, the user: 所有下班都给结算页): 早退 before the ten
	# minutes are over, 下班 in 加班, as 历史战绩 then lists it (RunHistory.ENDINGS). Back to the title
	# screen until 0.12.1 (.39, the user asked for a way back to the first page; named for the title's
	# 开始搬砖), as the result screen's 回主页 still does.
	var clock_out := UiKit.secondary_button("下班" if game.lasted_shift() else "早退", game.clock_out)
	clock_out.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	second_row.add_child(clock_out)
	var third_row := HBoxContainer.new()
	third_row.add_theme_constant_override("separation", 8)
	actions.add_child(third_row)
	# The run so far as a result image, to show off (or ask for help) mid-run.
	var share := UiKit.secondary_button("分享", _make_share_image)
	share.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	third_row.add_child(share)
	var settings := _settings_button()
	settings.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	third_row.add_child(settings)
	if TestMode.on:
		actions.add_child(_test_buttons())

	if portrait:
		column.add_child(build)
		column.add_child(stats)
		column.add_child(UiKit.filler())
		column.add_child(actions)
	else:
		var body := HBoxContainer.new()
		body.add_theme_constant_override("separation", 18)
		column.add_child(body)
		body.add_child(build)
		var side := VBoxContainer.new()
		side.add_theme_constant_override("separation", 10)
		side.custom_minimum_size = Vector2(250, 0)
		body.add_child(side)
		side.add_child(stats)
		side.add_child(UiKit.filler())
		side.add_child(actions)
	_focus(resume)
	_pop_in(dialog, 0.0)
	_fit_to_screen(_pause_holder)


## Icon, name and level chips two to a row (entries are [name, level, art, evolved]; an evolved
## weapon's chip is yellow), or "none yet".
func _chip_grid(entries: Array, fill: Color) -> Control:
	if entries.is_empty():
		return UiKit.label("还没有", 12, "muted")
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	grid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# Two across the pause card: 32 + 36 px of it are margins upright, and sideways the stats beside
	# the chips leave them 296.
	var chip_width := ((_root.size.x - 68.0 if _is_portrait() else 296.0) - 6.0) / 2.0
	for entry: Array in entries:
		var chip := UiKit.panel(UiKit.box(Art.BRAND_SOFT if entry[3] else fill, Color.TRANSPARENT, 0, 10, Vector4(6, 4, 8, 4)))
		chip.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		chip.custom_minimum_size = Vector2(120, 0)
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 5)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		chip.add_child(row)
		row.add_child(UiKit.icon(entry[2], 18))
		# A size down from the other chips: the icon takes room, and English names run long.
		var name_label := UiKit.label(entry[0], 12, "strong")
		name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		name_label.clip_text = true
		row.add_child(name_label)
		# A level, or a job weapon's two directions already written out ("Lv 2 · 3").
		var level_text: String = "★" if entry[3] else (entry[1] if entry[1] is String else "Lv %d" % entry[1])
		var level_label := UiKit.label(level_text, 11, "display")
		level_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		# Set smaller rather than cut off (0.10.10: 「ANC Headpho」). 42 is the icon, the gaps and the
		# chip's own edges.
		UiKit.shrink_within(name_label, chip_width - 42.0 - UiKit.text_width(level_label), 9)
		row.add_child(level_label)
		grid.add_child(chip)
	return grid


# --- Result --------------------------------------------------------------------------------

func _show_end() -> void:
	# The result page covers the whole screen: no need to keep greying (and copying) what's under it.
	_death_grey.visible = false
	_clear(_end_holder)
	var portrait := _is_portrait()
	var page := _page(Vector4(16, 22, 16, 26) if portrait else Vector4(24, 16, 24, 24))
	_end_holder.add_child(page)
	var left := VBoxContainer.new()
	left.add_theme_constant_override("separation", 10)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var right := left
	if portrait:
		page.add_child(left)
	else:
		var body := HBoxContainer.new()
		body.add_theme_constant_override("separation", 20)
		page.add_child(body)
		body.add_child(left)
		right = VBoxContainer.new()
		right.add_theme_constant_override("separation", 10)
		right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		body.add_child(right)

	# The score is the headline (0.11.0; how long it lasted 0.4.1–0.10.11), after how the run ended
	# (RunHistory.ENDINGS, 0.12.1): nothing more for one laid off (its picture says it), 早退 for one
	# left early, how long 加班 lasted for one down there (0.12.0: 加班 2:34) or left in it (下班 · 加班
	# 2:34), 通宵了！ for one that ran out its time. No GAME OVER / FULL HOUR kicker over it since 0.5.3
	# (the user: 这个页面太多东西了): the title says the run is over.
	var title_text := tr("%s 分") % Leaderboard.score_text(game.score)
	var overtime_text := tr("加班 %s") % _clock_text(game.elapsed - Game.SHIFT_SECONDS)
	match game.ending():
		"left_early":
			title_text = tr("早退") + " · " + title_text
		"burned_out":
			title_text = overtime_text + " · " + title_text
		"clocked_out":
			title_text = tr("下班") + " · " + overtime_text + " · " + title_text
		"all_nighter":
			title_text = tr("通宵了！") + " " + title_text
	var title := UiKit.label(title_text, 30, "heavy")
	title.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	# With the run's soco-st picture before it (0.7.1, the same as the 战绩图's: ShareCard.picture_for),
	# beside the title rather than over it, so the page grows only a little and shrinks no more.
	var title_row := HBoxContainer.new()
	title_row.alignment = BoxContainer.ALIGNMENT_CENTER
	title_row.add_theme_constant_override("separation", 10)
	var picture_height := 56 if portrait else 48
	var picture := UiKit.illustration(ShareCard.picture_for(game), picture_height)
	title_row.add_child(picture)
	title_row.add_child(title)
	# One line: 下班 · 加班 02:34 with five digits is wider than the column.
	UiKit.shrink_within(title, (_root.size.x - 32.0 if portrait else (_root.size.x - 68.0) / 2.0) - picture.custom_minimum_size.x - 10.0, 18)
	left.add_child(title_row)
	# One line since 0.5.3: 第 52 局 · 设计师 · 无人机 · 精简编制. The date went (every run is the
	# day's, 今日局), and the 规则卡 line (0.4.5) folded in by name alone; the day's 今日武器 (0.13.0)
	# right after the job it starts next to (0.4.5–0.12.1 the 今日规则 after the card).
	var sub_parts := PackedStringArray([tr("第 %d 局") % (game.runs_before + 1), tr(Jobs.data(game.player.job)["name"])])
	if game.day_weapon != "":
		sub_parts.append(tr(Upgrades.WEAPONS[game.day_weapon]["name"]))
	if Rules.CARDS.has(game.rules.card):
		sub_parts.append(tr(Rules.CARDS[game.rules.card]["name"]))
	if game.endless:
		sub_parts.append(tr("无尽模式"))
	var sub := UiKit.label(" · ".join(sub_parts), 13, "muted")
	sub.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	left.add_child(sub)

	var stats := HBoxContainer.new()
	stats.add_theme_constant_override("separation", 8)
	left.add_child(stats)
	# The score is the title: the cards are the rest, how long it lasted first (0.11.0).
	# The grade's caption is its title (0.5.11): L12 over 资深.
	for stat: Array in [["存活", _clock_text(game.elapsed)], [Maps.title_of(game.level), Maps.rank_of(game.level)], ["击杀", str(game.kills)], ["打掉 boss", str(game.achievements.boss_kills())]]:
		var card := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(4, 6, 4, 6)))
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var card_column := VBoxContainer.new()
		card_column.add_theme_constant_override("separation", 0)
		card_column.mouse_filter = Control.MOUSE_FILTER_IGNORE
		card.add_child(card_column)
		# 20 since there are four (22 for three).
		var value := UiKit.label(stat[1], 20, "display")
		value.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		value.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		card_column.add_child(value)
		var caption := UiKit.label(stat[0], 12, "muted")
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		card_column.add_child(caption)
		stats.add_child(card)

	# A clear, or (.96) a run that lasted Leaderboard.MIN_SECONDS, goes on the map's board.
	if not Leaderboard.pending.is_empty():
		_board_row = VBoxContainer.new()
		_board_row.add_theme_constant_override("separation", 6)
		left.add_child(_board_row)
		_send_clear()
	elif not TestMode.on:
		# Short of Leaderboard.MIN_SECONDS (0.4.3: two minutes): said, so nobody waits for a rank.
		_board_row = VBoxContainer.new()
		left.add_child(_board_row)
		_show_board_row(tr("撑过 2 分钟才上榜"), false)
	# The 凶手 and the tip share a card since 0.5.3 (were two); the tip alone when the killer isn't
	# an enemy. No 本局收获 line since 0.5.3: an achievement already pops up the moment it's earned.
	var advice := _end_advice()
	var culprit := _culprit_row(advice)
	if culprit != null:
		left.add_child(culprit)
	elif not advice.is_empty():
		left.add_child(_advice_card(advice))
	var feedback := _end_feedback_row()
	if feedback != null:
		left.add_child(feedback)
	var ranking := _damage_ranking()
	if ranking != null:
		right.add_child(ranking)

	right.add_child(UiKit.filler())
	var buttons := HBoxContainer.new()
	buttons.add_theme_constant_override("separation", 10)
	right.add_child(buttons)
	var share := UiKit.secondary_button("生成战绩图", _make_share_image, 50.0, 15)
	share.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	buttons.add_child(share)
	# 回主页 since .46 (was 换职业, the user: 改成类似回到主页的意思): it goes back to the title screen,
	# where the job and the map are picked.
	var change := UiKit.secondary_button("回主页", game.change_job, 50.0, 15)
	change.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	buttons.add_child(change)
	var again := UiKit.primary_button("再来一局", game.restart)
	again.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	again.size_flags_stretch_ratio = 1.3
	buttons.add_child(again)
	_focus(again)
	_pop_in(page, 0.0)
	_fit_to_screen(_end_holder)


## Who ended the run and how, on pink (or, after one that didn't go down: left, or ran out its time,
## who came closest), with the next run's tip (_end_advice) under it when there is one (0.5.3; a
## card of its own until then). One that went down in 加班 (0.12.0) has its 凶手 as any other.
func _culprit_row(advice: Array) -> Control:
	var survived := not ShareCard.ended_down(game.ending())
	var killer := game.telemetry.last_hurt_by
	if not Spawner.ENEMY_TYPES.has(killer):
		return null
	var data: Dictionary = Spawner.ENEMY_TYPES[killer]
	var row_panel := UiKit.panel(UiKit.box(Art.PINK_LIGHT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 8, 12, 8)))
	var rows := VBoxContainer.new()
	rows.add_theme_constant_override("separation", 6)
	rows.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row_panel.add_child(rows)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rows.add_child(row)
	var face := UiKit.panel(UiKit.box(Art.PAPER, Art.BOSS_RED, UiKit.OUTLINE, UiKit.PILL))
	face.custom_minimum_size = Vector2(34, 34)
	face.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var face_centre := CenterContainer.new()
	face_centre.mouse_filter = Control.MOUSE_FILTER_IGNORE
	face.add_child(face_centre)
	face_centre.add_child(UiKit.icon(data["art"], 22))
	row.add_child(face)
	var caption := "差点送走我的" if survived else "凶手"
	row.add_child(UiKit.label(caption, 14, "muted"))
	var name_label := UiKit.label(data["name"], 14, "heavy")
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(name_label)
	if not survived:
		# A boss has the last word (BossKits): 「项目延期，责任在你」.
		var last_word: String = BossKits.KITS[killer]["lines"].get("kill", "") if BossKits.has(killer) else ""
		var how := game.telemetry.last_hurt_how
		var cause: String = tr("「%s」") % tr(last_word) if last_word != "" \
			else tr(KILL_CAUSES.get(how, "被 boss 撞倒" if data.get("elite", false) else "被围殴"))
		var cause_label := UiKit.label(cause, 12, "strong", Art.BOSS_RED)
		# On a line of its own when the three don't fit one (0.10.10): a boss's last words in English
		# widened the card past the screen, and the whole page shrank to fit, to 62% at worst.
		var card_width := _root.size.x - 32.0 if _is_portrait() else (_root.size.x - 68.0) / 2.0
		# The face, the gaps and the card's edges.
		var taken := 34.0 + 10.0 * 3.0 + 24.0
		taken += Art.font().get_string_size(tr(caption), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x + UiKit.text_width(name_label)
		if taken + UiKit.text_width(cause_label) <= card_width:
			row.add_child(cause_label)
		else:
			cause_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			rows.add_child(cause_label)
	if not advice.is_empty():
		rows.add_child(_advice_row(advice))
	return row_panel


## The next run's one tip after a loss, as [headline, detail]: what most likely went wrong (the
## live data's early deaths were mostly one-weapon builds). None when nothing in particular went
## wrong (0.5.3: the catch-all 差一点。试试多拿撸铁或降噪耳机 said little and took a card).
func _end_advice() -> Array:
	# After a run laid off only (0.12.1): going down in 加班 is how such a run ends (0.12.0), and one
	# left early wasn't beaten.
	if game.ending() != "laid_off":
		return []
	var weapons := game.player.weapons.size()
	if weapons <= 2:
		return [tr("只带了 %d 把武器。") % weapons, tr("升级时先拿武器卡，凑够 3–4 把再拿被动。")]
	var bosses := _bosses_out()
	if bosses >= 2:
		return [tr("被 %d 个 boss 围住了。") % bosses, tr("边走边打，别停在原地。")]
	if Spawner.ENEMY_TYPES.get(game.telemetry.last_hurt_by, {}).get("elite", false):
		return [tr("倒在了 boss 的招式下。"), tr("出招前地上会画出范围，看到就往旁边躲。")]
	if game.elapsed < 120.0:
		return [tr("开局要多走动。"), tr("走到星星旁边才能捡到经验升级。")]
	return []


## The tip on a card of its own, for a run the 凶手 card can't show (killed by no enemy).
func _advice_card(advice: Array) -> Control:
	var card := UiKit.panel(UiKit.box(Art.BRAND_SOFT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 10, 12, 10)))
	card.add_child(_advice_row(advice))
	return card


## The tip as a line: a bulb, the headline in bold and the detail under it.
func _advice_row(advice: Array) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var bulb := UiKit.icon("ui_bulb", 18, Art.INK)
	bulb.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	row.add_child(bulb)
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 2)
	lines.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(lines)
	for i in advice.size():
		var line := UiKit.label(advice[i], 13, "heavy" if i == 0 else "body")
		line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		lines.add_child(line)
	return row


func _bosses_out() -> int:
	var count := 0
	for enemy in game.enemies:
		if enemy.is_elite and not enemy.dead:
			count += 1
	return count


## Weapons (and the perks that deal damage) by their share of all damage dealt this run, each with
## its damage per second while the player had it (Game.dps_of, .46, the user: 伤害排行加个每秒伤害),
## or null when nothing dealt any. Every one of them since 0.8.17 (the user: 给出每个武器和被动的伤害，
## 不只是前几个; the top 3 0.5.3–0.8.16, 6 before): each weapon carried, one that hit nothing too (at
## 0%), and each passive that dealt some. (0.8.17–0.10.5 left out 外包团队, which dealt none then.)
func _damage_ranking() -> Control:
	var total := 0.0
	var entries: Array = []
	var listed := {}
	for source: String in game.damage_by_source:
		total += game.damage_by_source[source]
		if Upgrades.WEAPONS.has(source) or Upgrades.PASSIVES.has(source):
			entries.append([source, game.damage_by_source[source]])
			listed[source] = true
	for weapon in game.player.weapons:
		if not listed.has(weapon.id) and Upgrades.WEAPONS.has(weapon.id):
			entries.append([weapon.id, 0.0])
	if entries.is_empty() or total <= 0.0:
		return null
	entries.sort_custom(func(a: Array, b: Array) -> bool: return a[1] > b[1])
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(12, 10, 12, 10)))
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 6)
	list.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(list)
	list.add_child(UiKit.label("伤害排行", 13, "strong", Art.INK_MUTED))
	var names: Array[Label] = []
	for entry: Array in entries:
		var source_name: String = Upgrades.weapon_name(entry[0], game.upgrades.is_evolved(entry[0])) \
			if Upgrades.WEAPONS.has(entry[0]) else Upgrades.PASSIVES[entry[0]]["name"]
		var share: float = entry[1] / total
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var name_label := UiKit.label(source_name, 13, "strong")
		name_label.custom_minimum_size = Vector2(64, 0)
		row.add_child(name_label)
		row.add_child(ShareBar.new(share))
		var per_second := UiKit.label(tr("%d/秒") % roundi(game.dps_of(entry[0])), 12, "display", Art.INK_MUTED)
		per_second.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		per_second.custom_minimum_size = Vector2(52, 0)
		per_second.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		row.add_child(per_second)
		var percent := UiKit.label("%d%%" % roundi(share * 100.0), 13, "display")
		percent.custom_minimum_size = Vector2(36, 0)
		percent.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		row.add_child(percent)
		list.add_child(row)
		names.append(name_label)
	_same_width(names)
	return card


## The names before a list of bars as wide as the widest, so the bars start level (0.10.10: English
## Screensaver pushed its own bar in).
func _same_width(names: Array[Label]) -> void:
	var widest := 0.0
	for name_label in names:
		widest = maxf(widest, UiKit.text_width(name_label))
	for name_label in names:
		name_label.custom_minimum_size.x = maxf(name_label.custom_minimum_size.x, ceilf(widest))


## A share of the whole as a bar: sky fill with an ink edge on a sunk track.
class ShareBar extends Control:
	var share := 0.0

	func _init(value: float) -> void:
		share = value
		custom_minimum_size = Vector2(40, 12)
		size_flags_horizontal = Control.SIZE_EXPAND_FILL
		size_flags_vertical = Control.SIZE_SHRINK_CENTER
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		resized.connect(queue_redraw)

	func _draw() -> void:
		draw_style_box(UiKit.box(Art.PAPER_SUNK, Color.TRANSPARENT, 0, UiKit.PILL), Rect2(Vector2.ZERO, size))
		var width := size.x * clampf(share, 0.0, 1.0)
		if width <= 0.0:
			return
		var fill := UiKit.box(Art.FILL_SKY, Art.INK, 0, UiKit.PILL)
		fill.border_width_right = 2
		draw_style_box(fill, Rect2(Vector2.ZERO, Vector2(maxf(width, size.y), size.y)))


## Renders the result image (ShareCard) and hands it to the page to save or share; elsewhere
## (the editor, the smoke test) it is saved to user://share_card.png.
func _make_share_image(kept_run: Dictionary = {}) -> void:
	if _sharing:
		return
	_sharing = true
	var card := ShareCard.new()
	add_child(card)
	# A run from 历史战绩 (0.8.17: RunHistory.card_facts) as it ended; otherwise this one, which
	# from the pause screen is the run so far.
	# One set of facts for the image and for the text beside it (0.10.2): facts_of draws the roast
	# afresh each time.
	var ongoing := kept_run.is_empty() and game.state != Game.State.ENDED
	var facts := ShareCard.facts_of(game, ongoing) if kept_run.is_empty() else kept_run
	var share_text := ShareCard.text_of(facts, ongoing)
	card.build_from(facts, _root.theme, ongoing)
	var image: Image = await card.capture()
	card.queue_free()
	_sharing = false
	if not OS.has_feature("web"):
		image.save_png("user://share_card.png")
		print("[hud] result image saved to %s" % ProjectSettings.globalize_path("user://share_card.png"))
		print("[hud] result text:\n%s" % share_text)
		return
	var share := JavaScriptBridge.get_interface("survivorsShare")
	if share == null:
		return
	var hint := "长按图片保存，或发给朋友" if Device.is_handheld() else "右键图片可以另存为"
	# The page swaps in the last hint on iPhone / iPad, where saving goes through the share sheet.
	share.show(Marshalls.raw_to_base64(image.save_png_to_buffer()), tr(hint), tr("分享"), tr("保存图片"), tr("关闭"), tr("点「保存图片」，再选「存储图像」存进相册"),
		CjkBreaks.strip(share_text), tr("复制文字"), tr("已复制"))
	# The share funnel's first step; the page reports which of its buttons get used.
	Telemetry.send_event("share", {"action": "open", "where": "history" if not kept_run.is_empty() else "pause" if game.state != Game.State.ENDED else "end"})


# --- Settings ------------------------------------------------------------------------------

func _settings_button() -> Button:
	var button := UiKit.secondary_button("设置", _open_settings)
	button.icon = Art.texture("gear")
	# The SVG imports at 4x; cap it to text height instead of drawing it at texture size.
	button.add_theme_constant_override("icon_max_width", 18)
	return button


## Settings as a page of its own: language, screen orientation (phones), switches for tilt,
## sound and music.
func _open_settings() -> void:
	_settings_open = true
	_clear(_settings_holder)
	var portrait := _is_portrait()
	var page := _page(Vector4(16, 20, 16, 20) if portrait else Vector4(24, 14, 24, 16))
	_settings_holder.add_child(page)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 14 if portrait else 10)
	page.add_child(column)

	var header := HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	column.add_child(header)
	header.add_child(UiKit.round_button("ui_back", _close_settings, 44.0, Art.INK))
	var title := UiKit.label("设置", 22, "heavy")
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	header.add_child(title)

	var general: Array[Control] = []
	general.append(_setting_row("语言", "Language", UiKit.segmented(["中文", "English"], 0 if Lang.current() == "zh" else 1, _on_language_picked, Art.PAPER_SUNK), ""))
	if Device.is_handheld():
		var landscape := Device.prefers_landscape()
		general.append(_setting_row("屏幕方向", "", UiKit.segmented(["跟随手机", "横屏"], 1 if landscape else 0, _on_orientation_picked, Art.PAPER_SUNK), "选「横屏」后竖着拿手机，整个游戏会转 90°"))
	# The cloud save's state, and its own page (存档码, another device's code, deleting); not in a
	# build that doesn't use it.
	# The cloud save's row moved to the 个人 page in .96 (the user: 云存档放个人).
	var cloud := Cloud.shared()
	if cloud != null and cloud.status != Cloud.Status.OFF:
		# 提意见 (.94) goes through the same server, so it shows where the cloud save does.
		var feedback_note := UiKit.label("Bug、太难太简单、想要什么，都可以说。只有开发者能看到", 12, "muted")
		feedback_note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		var write := UiKit.secondary_button("写几句", func() -> void: _ask_feedback("settings", feedback_note), 40.0)
		write.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		var feedback_row := _setting_row("提意见", "Feedback", write, "")
		feedback_row.add_child(feedback_note)
		feedback_row.move_child(feedback_note, feedback_row.get_child_count() - 2)
		general.append(feedback_row)
	# The 陀螺仪 switch and its note went in 0.8.10 (the user: 陀螺仪能力去掉吧，设置也是).
	var switches: Array[Control] = []
	switches.append(_switch_row("音效", "连续捡星星时音调逐个升高", Sound.sfx_enabled(), Sound.set_sfx_enabled))
	switches.append(_switch_row("音乐", "标题和战斗各一首循环曲", Sound.music_enabled(), Sound.set_music_enabled))

	if portrait:
		var rows: Array[Control] = []
		rows.append_array(general)
		rows.append_array(switches)
		column.add_child(_settings_card(rows))
	else:
		var body := HBoxContainer.new()
		body.add_theme_constant_override("separation", 12)
		column.add_child(body)
		var left := _settings_card(general)
		left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		left.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		body.add_child(left)
		var right := _settings_card(switches)
		right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		right.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		body.add_child(right)

	column.add_child(UiKit.filler())
	var done := UiKit.primary_button("完成", _close_settings)
	if not portrait:
		done.custom_minimum_size.x = 200
		done.size_flags_horizontal = Control.SIZE_SHRINK_END
	column.add_child(done)
	_focus(done)
	_fit_to_screen(_settings_holder)


## The 成就 and 个人 pages (one 收藏 page until .96): every achievement (with progress for the
## counted ones), and the player's 生涯, 战绩 and 图鉴 (every landmark too until 0.4.0).
## The 成就 page (.96): the achievements (landmarks on a tab beside them until 0.4.0).
func _open_awards(tab: int = 0) -> void:
	_collection_kind = "awards"
	_open_collection(tab)


## The 个人 page (.96): who the player is and how they've done (生涯), their runs (战绩), the
## 怪物图鉴 and, under 生涯, the cloud save.
func _open_profile() -> void:
	_collection_kind = "profile"
	_open_collection(0)


func _open_history() -> void:
	_collection_kind = "history"
	_open_collection(0)


func _open_collection(tab: int = -1) -> void:
	# Redrawn in place (the cloud bringing progress) it stays scrolled where it was.
	var kept_scroll := 0
	if _collection_open and (tab < 0 or tab == _collection_tab) and is_instance_valid(_collection_scroll):
		kept_scroll = _collection_scroll.scroll_vertical
	if tab >= 0:
		_collection_tab = tab
	_collection_open = true
	_clear(_collection_holder)
	var portrait := _is_portrait()
	var page := _page(Vector4(16, 20, 16, 16) if portrait else Vector4(24, 14, 24, 12))
	_collection_holder.add_child(page)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12 if portrait else 8)
	page.add_child(column)

	var header := HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	column.add_child(header)
	var profile := _collection_kind == "profile"
	# 历史战绩 (0.8.17) is a page of its own off 个人, which doesn't scroll: back goes there.
	var history := _collection_kind == "history"
	var back := UiKit.round_button("ui_back", _open_profile if history else func() -> void: _collection_open = false, 44.0, Art.INK)
	header.add_child(back)
	var title := UiKit.label("历史战绩" if history else "个人" if profile else "成就", 22, "heavy")
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(title)
	# 个人 is one page since 0.4.4 (the user: 个人那里优化下，能删就删): its 战绩 and 怪物图鉴 tabs went.
	if not profile and not history:
		# One tab left once 打卡 went (0.4.0), so no tabs: how many by the title instead. Only the
		# achievements in play (a switched-off feature's one is hidden even if earned).
		var count := UiKit.label("%d/%d" % [Achievements.earned_count(), Achievements.shown().size()], 15, "display", Art.INK_MUTED)
		count.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		count.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		header.add_child(count)

	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 10)
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	# 个人 doesn't scroll (0.8.2, the user: 个人页不要出现上下滚动): it is laid out to fit, and a
	# screen too short for it all the same shrinks the whole page (_fit_to_screen) instead.
	if profile:
		_collection_scroll = null
		column.add_child(body)
		_fill_profile(body, portrait)
	else:
		var scroll := ScrollContainer.new()
		scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		column.add_child(scroll)
		_collection_scroll = scroll
		if kept_scroll > 0:
			_scroll_after_layout(scroll, kept_scroll)
		scroll.add_child(body)
		if history:
			_fill_history(body)
		else:
			_fill_achievements(body, portrait)
	_fit_to_screen(_collection_holder)
	_focus(back)


## The 个人 page (.96; its 生涯 tab until 0.4.4): the 工牌; the longest run, big, with the highest
## grade reached; four totals kept across runs; the latest runs; and the cloud save (moved here from
## 设置, the user: 云存档放个人). The trophy strip, 局数, each job's and each map's longest went in
## 0.4.4 (the user: 能删就删): the title screen has 成就, the 工牌 says how many runs, the job is the
## day's, there is one map.
## Laid out again in 0.9.1 (the user: 个人页排版再优化下，展示哪些也再重新设计下): before, the five
## totals were all the same size and split in two (three beside the 工牌, two under it), on cells
## the colour of the page, and the lower half of an upright screen was empty.
func _fill_profile(body: VBoxContainer, portrait: bool) -> void:
	var cloud := Cloud.shared()
	# The 工牌 top left and the numbers beside it (0.8.4, the user: 个人页布局可以做成环绕的，工牌在左上;
	# 0.8.2 upright was one centred column with the 工牌 on top). Upright what comes after them (the
	# latest runs, the cloud save) goes under both at full width, round the 工牌; sideways (360 high)
	# it stays in the right-hand column (0.8.2, the user: 个人页不要出现上下滚动 / 布局也可以改下), so
	# neither scrolls.
	var sides := HBoxContainer.new()
	sides.add_theme_constant_override("separation", 14 if portrait else 24)
	if not portrait:
		sides.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(sides)
	var badge_side := VBoxContainer.new()
	badge_side.add_theme_constant_override("separation", 10)
	sides.add_child(badge_side)
	var beside := VBoxContainer.new()
	beside.add_theme_constant_override("separation", 8)
	beside.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sides.add_child(beside)
	var rest_side: VBoxContainer = body if portrait else beside
	# The 工牌 (0.8.0, the user: 自选个头像，然后用工牌的形式展示) in place of a card with the day's job's
	# face (the user: 人物头像不要用职业); its photo, and 编辑工牌 under it, open the page that changes it.
	var has_name := Leaderboard.has_name()
	# 210 × 112 in 0.8.0, 160 × 84 (150 × 72 sideways) in 0.8.1 (the user: 个人页工牌有点太大了, then
	# 工牌再小点), 132 × 60 (124 × 52) in 0.8.2, and smaller again in 0.8.10 (工牌再小一点).
	var badge := StaffBadge.new(116.0 if portrait else 108.0, 52.0 if portrait else 46.0)
	badge.set_face(_my_face())
	badge.set_person(cloud.display_name if has_name else "", "还没有昵称")
	badge.set_company(Companies.name_of(Companies.mine()))
	badge.set_lines(_badge_lines())
	badge.photo_pressed.connect(_open_avatar_page.bind("edit"))
	badge_side.add_child(badge)
	# Upright the two share a row under the 工牌 and the numbers, no taller than 编辑工牌 alone was:
	# one under the other, the page with the cloud save's line no longer fitted and shrank. Sideways
	# they go under the 工牌, where there is room.
	var actions: BoxContainer = HBoxContainer.new() if portrait else VBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	(body if portrait else badge_side).add_child(actions)
	# 换头像 until 0.9.1.
	actions.add_child(UiKit.secondary_button("编辑工牌", _open_avatar_page.bind("edit"), 36.0, 13))
	# The company changes here, kept as soon as one is tapped (0.10.8, the user: 跳槽去掉，换公司直接个人页那里换;
	# 排行榜's 大厂 tab and 编辑工牌 both had a button for it before).
	actions.add_child(UiKit.secondary_button("换公司" if Companies.mine() != "" else "选公司", func() -> void:
		_pick_company(Companies.mine(), func(id: String) -> void:
			_keep_company(id, "profile")
			_open_profile()), 36.0, 13))
	for action: Button in actions.get_children():
		action.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	# Picked once (.97): only asked for while there's none.
	if Leaderboard.online() and not has_name:
		badge_side.add_child(UiKit.secondary_button("起昵称", func() -> void:
			_ask_name(func(_answer: Dictionary) -> void: _open_profile()), 36.0, 13))

	var longest := Achievements.longest_seconds()
	var best_score := Achievements.best_score()
	if int(Progress.stat("runs", 0)) <= 0 and longest <= 0:
		# Nobody's numbers yet: a line in place of a hyphen and four noughts.
		beside.add_child(_collection_note("还没上过班，打一局就有数据了"))
	else:
		# 最高分 is what the game is played for (the boards rank by it since 0.11.0), so it leads, - until
		# the first run with one (0.12.1, the user: 个人页那里加个最高分数; 最长存活 stood in for it until
		# then and goes under it now); the grade reached is the other thing a run is remembered by.
		# Sideways the totals go beside it rather than under: the page is 360 high there.
		var numbers: BoxContainer = VBoxContainer.new() if portrait else HBoxContainer.new()
		numbers.add_theme_constant_override("separation", 8)
		beside.add_child(numbers)
		var lead := UiKit.panel(UiKit.box(Art.SKY_LIGHT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 8, 12, 8)))
		lead.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		numbers.add_child(lead)
		var lead_column := VBoxContainer.new()
		lead_column.add_theme_constant_override("separation", 0)
		lead_column.alignment = BoxContainer.ALIGNMENT_CENTER
		lead.add_child(lead_column)
		lead_column.add_child(UiKit.label("最高分", 11, "muted"))
		var lead_number := UiKit.label(Leaderboard.score_text(best_score) if best_score > 0 else "-", 30, "display")
		lead_number.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		lead_column.add_child(lead_number)
		var top_level := Achievements.top_level()
		if top_level > 0:
			var grade := UiKit.label(tr("最高职级 %s") % Maps.rank_with_title(top_level), 12, "strong")
			grade.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			# Wraps rather than widen the page: 「Top grade L52 · Financial Freedom」 is wider than
			# the column beside the 工牌.
			grade.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			lead_column.add_child(grade)
		if longest > 0:
			var lasted := UiKit.label(tr("最长存活 %s") % _clock_text(longest), 12, "strong")
			lasted.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			lead_column.add_child(lasted)
		# Two by two, upright as wide as the column beside the 工牌 (about 215): a row of four
		# across the page would leave each 67 inside, too narrow for 「123 小时 45 分」.
		var totals := GridContainer.new()
		totals.columns = 2
		totals.add_theme_constant_override("h_separation", 8)
		totals.add_theme_constant_override("v_separation", 8)
		totals.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		totals.size_flags_stretch_ratio = 1.6
		numbers.add_child(totals)
		var days := Achievements.days_worked().size()
		var worked := Achievements.worked_seconds()
		for stat: Array in [
			["上班天数", str(days) if days > 0 else "-"],
			["总上班时长", _duration_text(worked) if worked > 0 else "-"],
			["累计击杀", str(int(Progress.stat("kills", 0)))],
			["单局最多击杀", str(Achievements.most_kills())],
		]:
			totals.add_child(_stat_cell(stat[0], stat[1]))

	# The latest runs (0.9.1) where a lone 历史战绩 button was (0.8.17, the user: 个人里面支持查看历史
	# 局的信息): three upright, the newest alone sideways (360 high; two side by side were too
	# narrow for a row's words). Tapping one opens it on the 历史战绩 page, since this one doesn't
	# scroll and a run's details are long.
	var entries := RunHistory.entries()
	if not entries.is_empty():
		var heading := HBoxContainer.new()
		rest_side.add_child(heading)
		var heading_words := UiKit.label("最近战绩", 13, "strong", Art.INK_MUTED)
		heading_words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		heading_words.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		heading.add_child(heading_words)
		heading.add_child(UiKit.secondary_button("全部  ›", _open_history, 30.0, 12))
		var best_run := RunHistory.best_of(entries)
		var latest := VBoxContainer.new()
		latest.add_theme_constant_override("separation", 6)
		rest_side.add_child(latest)
		for entry: Dictionary in entries.slice(0, 3 if portrait else 1):
			latest.add_child(_history_row(entry, entry["id"] == best_run, true))

	if cloud != null and cloud.status != Cloud.Status.OFF:
		# One line since 0.9.1 (a 设置 card before: a heading, the button, then how it stands, about
		# 120 high): with the latest runs above it the page no longer fitted and shrank as a whole.
		var save_row := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, 1, UiKit.RADIUS_MD, Vector4(12, 8, 10, 8)))
		var save_line := HBoxContainer.new()
		save_line.add_theme_constant_override("separation", 10)
		save_row.add_child(save_line)
		var save_words := VBoxContainer.new()
		save_words.add_theme_constant_override("separation", 0)
		save_words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		save_words.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		save_line.add_child(save_words)
		save_words.add_child(UiKit.label("云存档", 13, "heavy"))
		var save_state := UiKit.label(CLOUD_STATUS_TEXT[cloud.status], 11, "muted")
		save_state.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		save_words.add_child(save_state)
		var manage := UiKit.secondary_button("管理存档", _open_save_page, 36.0, 13)
		manage.icon = Art.texture("floppy")
		manage.add_theme_constant_override("icon_max_width", 16)
		manage.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		save_line.add_child(manage)
		rest_side.add_child(save_row)


## A total time in hours and minutes (个人's 总上班时长, 0.8.10): 「12 小时 34 分」, under an hour
## 「34 分」. Said by hand: the number cells aren't translated (_stat_cell).
func _duration_text(total_seconds: int) -> String:
	var minutes := floori(total_seconds / 60.0)
	if minutes < 60:
		return tr("%d 分") % minutes
	return tr("%d 小时 %d 分") % [floori(minutes / 60.0), minutes % 60]


## A number with its caption under it, on a card (the 个人 page's totals). White with a hairline
## since 0.9.1, as the runs listed under them: the soft fill before was the page's own colour, so
## the numbers looked loose on the page.
func _stat_cell(caption: String, value: String) -> Control:
	var cell := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, 1, UiKit.RADIUS_MD, Vector4(10, 6, 10, 6)))
	cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 0)
	column.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cell.add_child(column)
	var number := UiKit.label(value, 15, "display")
	number.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	column.add_child(number)
	column.add_child(UiKit.label(caption, 11, "muted"))
	return cell


func _fill_achievements(body: VBoxContainer, portrait: bool) -> void:
	# The tiers at a glance, hardest first, each with its medal (0.7.1): 白金 0/3, 黄金 1/8, ...
	var tally_note := UiKit.panel(UiKit.box(Art.SKY_LIGHT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 6, 12, 6)))
	# All four on a row, or two and two where they don't fit (0.10.10: English left Bronze alone on
	# the second).
	var tallies := GridContainer.new()
	tallies.columns = 4
	var tallies_width := 0.0
	tallies.add_theme_constant_override("h_separation", 14)
	tallies.add_theme_constant_override("v_separation", 4)
	tally_note.add_child(tallies)
	for count: Array in Achievements.tier_counts():
		var tier: Dictionary = Achievements.TIERS[count[0]]
		var tally := HBoxContainer.new()
		tally.add_theme_constant_override("separation", 4)
		tally.add_child(UiKit.illustration(tier["medal"], 22))
		var tally_label := UiKit.label("%s %d/%d" % [tr(tier["name"]), count[1], count[2]], 12)
		tally_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		tally.add_child(tally_label)
		tallies.add_child(tally)
		tallies_width += 22.0 + 4.0 + Art.font().get_string_size(tally_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x + 14.0
	if tallies_width - 14.0 > _root.size.x - (32.0 if portrait else 48.0) - 24.0 - 8.0:
		tallies.columns = 2
	body.add_child(tally_note)
	for group: String in Achievements.GROUPS:
		# A group with nothing shown gets no heading (职业 since 0.4.6: its 敲钟 and 职业满贯 retired).
		if not Achievements.shown().any(func(entry: Dictionary) -> bool: return entry["group"] == group):
			continue
		# A plain label rather than a kicker: kickers stay Latin and untranslated, these are words.
		body.add_child(UiKit.label(group, 13, "strong", Art.INK_MUTED))
		var grid := GridContainer.new()
		grid.columns = 1 if portrait else 2
		grid.add_theme_constant_override("h_separation", 8)
		grid.add_theme_constant_override("v_separation", 8)
		grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		body.add_child(grid)
		for entry: Dictionary in Achievements.shown():
			if entry["group"] != group:
				continue
			var done := Progress.has_achievement(entry["id"])
			var counted := Achievements.progress(entry["id"])
			# With how many players have it, the way game stores show it.
			var lines := [tr(entry["text"]), Achievements.rate_text(entry["id"])]
			# No 奖金 line since 0.4.0 (the user: 不给任何东西只是成就); ¥ and 已入账 .96–0.3.x.
			var tier := Achievements.tier_of(entry["id"])
			var badge := [tr(tier["name"]), tier["color"], tier["medal"]]
			grid.add_child(_collection_card(entry["art"], tr(entry["name"]), lines, done, counted if not done else [], portrait, badge))


## This player's 工牌 face: theirs, or (before 入职) the one their account would show on the boards.
func _my_face() -> String:
	if not Avatar.mine().is_empty():
		return Avatar.mine()
	var cloud := Cloud.shared()
	return Avatar.encode(Avatar.look_for(cloud.account_id() if cloud != null else ""))


## A face `size` across, just the head on its rounded background (a board row, the home chip).
func _face_icon(code: String, size: float) -> TextureRect:
	var face := TextureRect.new()
	face.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	face.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	face.custom_minimum_size = Vector2(size, size)
	face.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	face.mouse_filter = Control.MOUSE_FILTER_IGNORE
	Avatar.show_in(face, code, Avatar.pixels_for(size), Avatar.VIEW_HEAD)
	return face


## The lines under the 昵称 on the 工牌: how long they've been at it, and their 工号 once they have
## an account. 入职's day is when 第一天上班 was earned (the first run's end; the save keeps the
## earliest time).
func _badge_lines() -> Array:
	var lines := []
	var runs := int(Progress.stat("runs", 0))
	var since := Progress.achievement_time("first_day")
	if since > 0:
		var days := floori((Time.get_unix_time_from_system() - since) / 86400.0) + 1
		lines.append(tr("入职第 %d 天 · 共 %d 局") % [days, runs])
	elif runs > 0:
		lines.append(tr("共 %d 局") % runs)
	else:
		lines.append(tr("入职第 %d 天") % 1)
	var cloud := Cloud.shared()
	var number := Avatar.staff_number(cloud.account_id() if cloud != null else "")
	if not number.is_empty():
		lines.append(tr("工号 %s") % number)
	return lines


## Whether the title screen has to send the player through 入职 first (0.8.0, the user: 进来就要
## “入职”，名字+头像): no face kept yet, or a server to be reached and no 昵称 on it. Not in a test
## (the smoke test's runs, 测试模式), whose saves don't last.
func _needs_join() -> bool:
	if not Progress.to_disk or TestMode.on:
		return false
	if Avatar.mine().is_empty():
		return true
	return Leaderboard.online() and not Leaderboard.has_name()


func _check_join() -> void:
	if game.state == Game.State.TITLE and not _avatar_open and _needs_join():
		_open_avatar_page("join")


## 入职 (`mode` "join") or 换头像 ("edit"), on a face to start from: the player's own, or a random one.
func _open_avatar_page(mode: String) -> void:
	_avatar_mode = mode
	_avatar_open = true
	_avatar_code = Avatar.mine()
	if _avatar_code.is_empty():
		_avatar_code = _shuffled_face("")
	_avatar_gender = Avatar.gender_of(_avatar_code)
	# 入职 comes with a company already filled in (0.9.0: one of the language's own 大厂, at random),
	# so picking one is no extra step; 编辑工牌 only shows the player's (0.10.8: changed on 个人).
	_avatar_company = Companies.mine()
	if _avatar_company.is_empty() and mode == "join":
		_avatar_company = Companies.random_pick()
	Telemetry.send_event("join" if mode == "join" else "avatar", {"action": "open", "named": Leaderboard.has_name(), "cloud": Cloud.status_name()})
	_draw_avatar_page()


## A new random face of `gender` (either, given ""), never the one showing.
func _shuffled_face(gender: String) -> String:
	var rng := RandomNumberGenerator.new()
	rng.randomize()
	var code := Avatar.encode(Avatar.random_look(rng, gender))
	while code == _avatar_code:
		code = Avatar.encode(Avatar.random_look(rng, gender))
	return code


## The page (0.8.1, the user: 选择有点多了 → 都去掉，只支持随机 → 只能选性别; 0.8.0 had an editor
## of every part, whose grid didn't scroll by swiping): the 工牌 showing the face, 男 / 女 and
## 随机换一个 under it, what to do about the 昵称, and 入职 or 保存 at the bottom. Sideways the
## 工牌 is on the left and the rest on the right.
func _draw_avatar_page() -> void:
	_clear(_avatar_holder)
	var portrait := _is_portrait()
	var join := _avatar_mode == "join"
	var page := _page(Vector4(16, 20, 16, 16) if portrait else Vector4(24, 14, 24, 12))
	_avatar_holder.add_child(page)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12 if portrait else 6)
	page.add_child(column)

	var header := HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	column.add_child(header)
	if not join:
		header.add_child(UiKit.round_button("ui_back", func() -> void: _avatar_open = false, 44.0, Art.INK))
	var title := UiKit.label("欢迎入职" if join else "编辑工牌", 22, "heavy")
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(title)
	if join:
		var intro := UiKit.label("先办张工牌：起个昵称，选个头像", 13, "muted")
		intro.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		column.add_child(intro)

	var body: BoxContainer = VBoxContainer.new() if portrait else HBoxContainer.new()
	body.add_theme_constant_override("separation", 14 if portrait else 28)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.alignment = BoxContainer.ALIGNMENT_CENTER
	column.add_child(body)
	var has_name := Leaderboard.has_name()
	var badge := StaffBadge.new(180.0 if portrait else 170.0, 100.0 if portrait else 88.0)
	badge.set_face(_avatar_code)
	badge.set_person(Cloud.shared().display_name if has_name else "", "你的昵称")
	badge.set_company(Companies.name_of(_avatar_company))
	badge.set_lines(_badge_lines())
	badge.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	badge.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	body.add_child(badge)
	# A tap on the photo shuffles too.
	badge.photo_pressed.connect(func() -> void:
		_avatar_code = _shuffled_face(_avatar_gender)
		badge.set_face(_avatar_code))

	var actions := VBoxContainer.new()
	actions.add_theme_constant_override("separation", 10)
	actions.alignment = BoxContainer.ALIGNMENT_CENTER
	actions.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	actions.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	actions.custom_minimum_size = Vector2(220, 0)
	body.add_child(actions)
	# 男 / 女: picking one shuffles to a face of it straight away.
	var genders := [Avatar.MALE, Avatar.FEMALE]
	actions.add_child(UiKit.segmented(["男", "女"], genders.find(_avatar_gender), func(index: int) -> void:
		if genders[index] == _avatar_gender:
			return
		_avatar_gender = genders[index]
		_avatar_code = _shuffled_face(_avatar_gender)
		badge.set_face(_avatar_code), Art.PAPER, 40.0))
	actions.add_child(UiKit.secondary_button("随机换一个", func() -> void:
		_avatar_code = _shuffled_face(_avatar_gender)
		badge.set_face(_avatar_code), 40.0, 14))
	# The company (0.9.0): a tap opens the list; what's picked is kept with 入职. Someone already in
	# changes it on 个人 instead (0.10.8).
	if join:
		var company_button := UiKit.secondary_button(tr("公司：%s") % Companies.name_of(_avatar_company), func() -> void:
			_pick_company(_avatar_company, func(id: String) -> void:
				_avatar_company = id
				_draw_avatar_page()), 40.0, 14)
		company_button.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		actions.add_child(company_button)

	var cloud := Cloud.shared()
	var connecting := cloud != null and cloud.status == Cloud.Status.CONNECTING
	# The 昵称 is picked here only where the server can check it's free; it stays the same after.
	var ready := true
	if not has_name:
		if Leaderboard.online():
			actions.add_child(UiKit.secondary_button("起个昵称", func() -> void:
				_ask_name(func(_answer: Dictionary) -> void: _draw_avatar_page()), 40.0, 14))
			ready = not join
		elif join:
			var note := UiKit.label("正在连接服务器…" if connecting else "现在连不上服务器，昵称下次再起", 12, "muted")
			note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			actions.add_child(note)
			ready = not connecting
	# Someone with a 存档码 from another device shouldn't have to make a second 工牌: 云存档 brings
	# theirs (and on a page that can ask for it, the web's).
	if join and not has_name and cloud != null and cloud.status != Cloud.Status.DISABLED and OS.has_feature("web"):
		var recover := LinkButton.new()
		recover.text = tr("已有存档码？")
		recover.add_theme_font_size_override("font_size", 13)
		recover.add_theme_color_override("font_color", Art.LINK)
		recover.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		recover.pressed.connect(_open_save_page)
		actions.add_child(recover)

	var done := UiKit.primary_button("入职" if join else "保存", func() -> void:
		Avatar.save_mine(_avatar_code)
		if join:
			_keep_company(_avatar_company, "join")
		Telemetry.send_event("join" if join else "avatar", {"action": "done", "named": Leaderboard.has_name(), "avatar": _avatar_code, "gender": _avatar_gender, "company": _avatar_company})
		_avatar_open = false
		if join:
			_show_title()
			_show_toast(tr("入职成功，开始搬砖吧"))
		elif _collection_open:
			_open_collection(), 50.0 if portrait else 44.0, 18)
	done.disabled = not ready
	if not ready:
		done.tooltip_text = tr("先起个昵称")
	column.add_child(done)
	# On a phone held sideways (360 high) the 工牌 pushed 入职 / 保存 off the bottom, out of reach.
	_fit_to_screen(_avatar_holder)


## Keeps `id` as the player's company when it's another one (Companies), picked on `where` (join,
## profile; avatar and board until 0.10.8).
func _keep_company(id: String, where: String) -> void:
	var before := Companies.mine()
	if id.is_empty() or id == before:
		return
	Companies.save_mine(id)
	Telemetry.send_event("company", {"action": "pick", "company": id, "from": before, "where": where})


## The list of companies over the screen (0.9.0, Companies.all: the language's own 大厂 first),
## `current` marked; `picked` gets the one tapped. All of them at once, no scrolling: a grid of
## buttons doesn't scroll by swiping on a phone (0.8.0's 头像 editor).
## Three tabs since 0.10.1 (国内 / 海外 / 其他, Companies.groups): with the companies added then
## there are too many for one screen, and a grid of buttons can't be swiped on a phone, so each
## tab is laid out to fit instead. `tab` is the one shown, the current company's when -1.
func _pick_company(current: String, picked: Callable, tab: int = -1) -> void:
	var cover := ColorRect.new()
	cover.color = Color(Art.INK, 0.45)
	cover.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	cover.mouse_filter = Control.MOUSE_FILTER_STOP
	# Under the screens' root, for its theme and size, and over the 工牌's lanyard (drawn a layer up
	# so its clip covers the card's band).
	cover.z_index = 10
	_root.add_child(cover)
	var portrait := _is_portrait()
	var center := _centered(cover)
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_CARD, Vector4(14, 14, 14, 14)))
	center.add_child(card)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 10 if portrait else 8)
	card.add_child(column)
	var groups := Companies.groups()
	if tab < 0:
		tab = maxi(groups.find(Companies.group_of(current)), 0) if Companies.known(current) else 0
	var tabs := UiKit.segmented(groups.map(func(group: String) -> String: return tr(Companies.GROUPS[group])), tab, func(index: int) -> void:
		Sound.play("click")
		if index == tab:
			return
		cover.queue_free()
		_pick_company(current, picked, index), Art.PAPER_SUNK, 32.0)
	# Sideways (360 high) the heading and the tabs share a line, to leave the grid a row more.
	if portrait:
		column.add_child(UiKit.label("你在哪家搬砖？", 18, "heavy"))
		column.add_child(tabs)
	else:
		var top := HBoxContainer.new()
		top.add_theme_constant_override("separation", 12)
		column.add_child(top)
		var heading := UiKit.label("你在哪家搬砖？", 16, "heavy")
		heading.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		top.add_child(heading)
		tabs.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		top.add_child(tabs)
	var grid := GridContainer.new()
	grid.name = "companies"
	grid.columns = 3 if portrait else 7
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	column.add_child(grid)
	for id: String in Companies.in_group(groups[tab]):
		var pick := func() -> void:
			cover.queue_free()
			picked.call(id)
		var option: Button = UiKit.primary_button(Companies.name_of(id), pick, 32.0, 12) if id == current \
			else UiKit.secondary_button(Companies.name_of(id), pick, 32.0, 12)
		option.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		option.custom_minimum_size.x = 100.0 if portrait else 88.0
		grid.add_child(option)
	var cancel := UiKit.secondary_button("取消", cover.queue_free, 36.0, 14)
	cancel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	column.add_child(cancel)


## The 云存档 page (Cloud), opened from the settings: whether the cloud save is on and synced, this
## account's 存档码 to copy, and on one row entering a code from another device and deleting the
## cloud save (asked twice).
func _open_save_page() -> void:
	# Redrawn in place (after an action, or the cloud's status changing) it stays scrolled where it
	# was; opened afresh, the last message and question are stale.
	var kept_scroll := 0
	if _save_open and is_instance_valid(_save_scroll):
		kept_scroll = _save_scroll.scroll_vertical
	else:
		_save_note = ""
		_confirm_delete = false
		Telemetry.send_event("cloud_action", {"action": "open", "status": Cloud.status_name()})
	_save_open = true
	_clear(_save_holder)
	var portrait := _is_portrait()
	var page := _page(Vector4(16, 20, 16, 16) if portrait else Vector4(24, 14, 24, 12))
	_save_holder.add_child(page)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12 if portrait else 8)
	page.add_child(column)
	var header := HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	column.add_child(header)
	var back := UiKit.round_button("ui_back", _close_save_page, 44.0, Art.INK)
	header.add_child(back)
	var title := UiKit.label("云存档", 22, "heavy")
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	header.add_child(title)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	_save_scroll = scroll
	if kept_scroll > 0:
		_scroll_after_layout(scroll, kept_scroll)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 10)
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(body)
	_fill_save(body, portrait)
	_focus(back)


## Back to the settings, which show the status as it is now.
func _close_save_page() -> void:
	_save_open = false
	if _settings_open:
		_open_settings()


func _redraw_save_page() -> void:
	if _save_open:
		_open_save_page()


func _fill_save(body: VBoxContainer, portrait: bool) -> void:
	var cloud := Cloud.shared()
	var status: Cloud.Status = cloud.status if cloud != null else Cloud.Status.OFF
	body.add_child(_collection_note(tr("进度会自动存到云端。记下存档码，换手机或清了浏览器数据，都能用它找回")))
	if _save_note != "":
		var strip := UiKit.panel(UiKit.box(Art.MINT_LIGHT if _save_note_ok else Art.PINK_LIGHT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 8, 12, 8)))
		var message := UiKit.label(_save_note, 13, "strong", Art.GREEN_INK if _save_note_ok else Art.BOSS_RED)
		message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		strip.add_child(message)
		body.add_child(strip)
	body.add_child(_collection_card("floppy", tr("云存档"), [tr(CLOUD_STATUS_TEXT[status])], status == Cloud.Status.SYNCED, [], portrait))
	if status == Cloud.Status.OFF:
		return
	var disabled := status == Cloud.Status.DISABLED
	if disabled:
		body.add_child(_save_buttons([_save_button("重新开启云存档", func() -> void:
			Telemetry.send_event("cloud_action", {"action": "enable"})
			cloud.enable())]))
	else:
		body.add_child(UiKit.label(tr("存档码"), 13, "strong", Art.INK_MUTED))
		var code_card := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_CARD, Vector4(14, 12, 14, 12)))
		var code_column := VBoxContainer.new()
		code_column.add_theme_constant_override("separation", 10)
		code_card.add_child(code_column)
		body.add_child(code_card)
		if cloud.code != "":
			var shown := UiKit.label(Cloud.format_code(cloud.code), 26, "display")
			shown.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			shown.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			code_column.add_child(shown)
			code_column.add_child(_save_buttons([_save_button("复制", _copy_code)]))
		else:
			var waiting := status == Cloud.Status.SYNCED and not _code_requested
			code_column.add_child(UiKit.label(tr("正在生成…") if waiting or _save_busy else tr("连上云端后才能拿到存档码"), 13, "muted"))
			if waiting:
				_make_code.call_deferred()

	# Entering another device's code and deleting on one row (deleting only while it's on).
	var actions: Array = []
	var field: LineEdit = null
	if OS.has_feature("web"):
		actions.append(_save_button("输入存档码", _ask_code))
	else:
		# A computer build has a keyboard and no page to ask in: the field is on the row.
		field = _code_entry()
		actions.append(_save_button("找回", func() -> void: _redeem_code(_code_field.text)))
	if not disabled and not _confirm_delete:
		actions.append(_save_button("删除云存档", func() -> void:
			_confirm_delete = true
			_open_save_page()
			# The question goes under the row, at the bottom: show all of it.
			_scroll_after_layout(_save_scroll, 1 << 20)))
	var row := _save_buttons(actions)
	if field != null:
		row.add_child(field)
		row.move_child(field, 0)
	body.add_child(row)
	var hint := UiKit.label(tr("换了设备？输入原来的存档码，两边的进度会合并到一起"), 12, "muted")
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	body.add_child(hint)

	if not disabled and _confirm_delete:
		var confirm := UiKit.panel(UiKit.box(Art.PINK_LIGHT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 10, 12, 10)))
		var confirm_column := VBoxContainer.new()
		confirm_column.add_theme_constant_override("separation", 10)
		confirm.add_child(confirm_column)
		var warning := UiKit.label(tr("删除后，云端的存档和存档码都会作废，这台设备上的进度保留。确定吗？"), 13, "strong", Art.BOSS_RED)
		warning.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		confirm_column.add_child(warning)
		confirm_column.add_child(_save_buttons([_save_button("确定删除", _delete_cloud_save), _save_button("取消", func() -> void:
			_confirm_delete = false
			_open_save_page())]))
		body.add_child(confirm)


## The 存档码 field of a computer build.
func _code_entry() -> LineEdit:
	_code_field = LineEdit.new()
	_code_field.placeholder_text = "XXXX-XXXX-XXXX"
	_code_field.custom_minimum_size = Vector2(170, 40)
	_code_field.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_code_field.add_theme_stylebox_override("normal", UiKit.box(Art.PAPER_SUNK, Art.LINE_STRONG, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(12, 0, 12, 0)))
	_code_field.add_theme_stylebox_override("focus", UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(12, 0, 12, 0)))
	_code_field.add_theme_font_override("font", Art.display_font(900))
	_code_field.add_theme_font_size_override("font_size", 16)
	_code_field.add_theme_color_override("font_color", Art.INK)
	_code_field.add_theme_color_override("font_placeholder_color", Art.LINE_STRONG)
	_code_field.add_theme_color_override("caret_color", Art.INK)
	_code_field.text_submitted.connect(_redeem_code)
	return _code_field


## Scrolls once the new list has been laid out: before that it has no height to scroll into, and
## wrapped text settles over a few frames, so it's set again on each of them.
func _scroll_after_layout(scroll: ScrollContainer, scrolled_to: int) -> void:
	for i in 4:
		await get_tree().process_frame
		if not is_instance_valid(scroll):
			return
		scroll.scroll_vertical = scrolled_to


func _save_button(text: String, action: Callable) -> Button:
	var button := UiKit.secondary_button(text, action, 40.0)
	button.disabled = _save_busy
	return button


func _save_buttons(buttons: Array) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	for button: Button in buttons:
		row.add_child(button)
	return row


## Status changes (the settings and the 云存档 page show it), and progress another device added
## (the 成就 and 个人 pages' counts, the title screen's map lock).
func _on_cloud_changed(progress_merged: bool) -> void:
	if progress_merged and game.state == Game.State.TITLE:
		_show_title()
	if _avatar_open:
		# 入职 done for this player on another device (a 存档码 brought their face and 昵称 over).
		if _avatar_mode == "join" and not _needs_join():
			_avatar_open = false
		else:
			_draw_avatar_page()
	else:
		# Connected: a player without a 昵称 gets 入职's page for one.
		_check_join()
	if _collection_open:
		_open_collection()
	if _save_open:
		_open_save_page()
	elif _settings_open:
		_open_settings()


## Runs one of the 云存档 page's actions (a Cloud coroutine) with the page's buttons waiting, and
## hands back what it returned.
func _save_action(action: Callable) -> Variant:
	_save_busy = true
	_redraw_save_page()
	var result: Variant = await action.call()
	_save_busy = false
	return result


func _set_save_note(text: String, ok: bool) -> void:
	_save_note = text
	_save_note_ok = ok
	_redraw_save_page()


func _make_code() -> void:
	if _code_requested or _save_busy:
		return
	_code_requested = true
	var made: String = await _save_action(Cloud.shared().ensure_code)
	Telemetry.send_event("cloud_action", {"action": "code", "result": "offline" if made.is_empty() else "ok"})
	if made.is_empty():
		_set_save_note(tr("没连上云端，稍后再试"), false)
	else:
		_redraw_save_page()


## On the web the page shows the code in a field of its own with a copy button: copying needs the
## tap itself, which the game only sees a frame later; and a long press on the field still copies
## where the browser won't (WeChat's).
func _copy_code() -> void:
	var shown := Cloud.format_code(Cloud.shared().code)
	Telemetry.send_event("cloud_action", {"action": "copy"})
	if OS.has_feature("web"):
		var page := JavaScriptBridge.get_interface("survivorsCode")
		if page != null:
			page.show(shown, tr("存档码"), tr("记在备忘录里，或者截个图。换设备时输入它就能找回进度"), tr("复制"), tr("已复制"), tr("长按上面的码就能复制"), tr("关闭"))
			return
	DisplayServer.clipboard_set(shown)
	_set_save_note(tr("已复制存档码"), true)


## The page asks for the code in a field of its own: the game's text fields don't bring up a
## phone's keyboard on the web.
func _ask_code() -> void:
	var page := JavaScriptBridge.get_interface("survivorsCode")
	if page == null:
		return
	_code_callback = JavaScriptBridge.create_callback(func(args: Array) -> void: _redeem_code(str(args[0])))
	page.ask(tr("输入存档码"), tr("另一台设备上「设置 → 云存档」里的 12 位码"), "XXXX-XXXX-XXXX", tr("找回"), tr("取消"), _code_callback)


func _redeem_code(text: String) -> void:
	if _save_busy:
		return
	# The account the device was on before, to tie it to the one it moves to (the event's account).
	var previous := Cloud.shared().account_id()
	var result: Cloud.Redeem = await _save_action(Cloud.shared().redeem.bind(text))
	Telemetry.send_event("cloud_action", {"action": "redeem", "result": REDEEM_RESULTS[result], "previous": previous})
	_set_save_note(tr(REDEEM_NOTES[result]), result == Cloud.Redeem.OK)


func _delete_cloud_save() -> void:
	_confirm_delete = false
	# Named here: deleting signs the device out, so the page no longer stamps it.
	var account := Cloud.shared().account_id()
	var deleted: bool = await _save_action(Cloud.shared().delete_account)
	Telemetry.send_event("cloud_action", {"action": "delete", "result": "ok" if deleted else "offline", "account": account})
	_set_save_note(tr("云存档已删除，这台设备上的进度还在") if deleted else tr("没连上云端，稍后再试"), deleted)


## 历史战绩 (0.8.17; 个人's 战绩 tab 66–0.4.3): the runs kept (RunHistory), newest first, under a line
## of totals over them; tapping one opens its details.
func _fill_history(body: VBoxContainer) -> void:
	var entries := RunHistory.entries()
	if entries.is_empty():
		body.add_child(_collection_note(tr("还没有战绩：打满 30 秒的局都会记在这里，留最近 %d 局") % Progress.RUNS_KEPT))
		return
	var longest := 0
	var most_kills := 0
	var top_score := -1
	for entry: Dictionary in entries:
		longest = maxi(longest, int(entry.get("seconds", 0)))
		most_kills = maxi(most_kills, int(entry.get("kills", 0)))
		top_score = maxi(top_score, RunHistory.score_of(entry))
	if top_score >= 0:
		body.add_child(_collection_note(tr("最近 %d 局 · 最高 %s 分 · 最多击杀 %d") % [entries.size(), Leaderboard.score_text(top_score), most_kills]))
	else:
		body.add_child(_collection_note(tr("最近 %d 局 · 最长存活 %s · 最多击杀 %d") % [entries.size(), _clock_text(longest), most_kills]))
	var best_run := RunHistory.best_of(entries)
	for entry: Dictionary in entries:
		body.add_child(_history_row(entry, entry["id"] == best_run))


## One run of 历史战绩: the job's face and name (最佳 on the best, RunHistory.best_of), its score, how
## long it lasted and its grade (its kills too for one from before 0.11.0, with no score), how it
## ended and when; opened, its details (_history_details).
## `on_profile` (0.9.1) is the same row among 个人's latest runs: never opened there, and tapping
## it goes to the 历史战绩 page with this run opened.
func _history_row(entry: Dictionary, best: bool, on_profile: bool = false) -> Control:
	var run_id: String = entry["id"]
	var opened: bool = _history_open.has(run_id) and not on_profile
	# A card that grows with what's in it (a Button doesn't), with a see-through button laid over
	# its top line to take the tap (not over the details: they have a button of their own).
	var row := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, 1, UiKit.RADIUS_MD, Vector4(10, 8, 10, 8)))
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 8)
	row.add_child(column)
	var top := Control.new()
	column.add_child(top)
	var line := HBoxContainer.new()
	line.add_theme_constant_override("separation", 10)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	line.set_anchors_preset(Control.PRESET_FULL_RECT)
	top.add_child(line)
	top.custom_minimum_size.y = 36.0
	var job_id := str(entry.get("job", ""))
	var job: Dictionary = Jobs.data(job_id)
	var face := UiKit.well(job["art"], 34.0, Art.PAPER_SUNK, 10)
	face.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line.add_child(face)
	var words := VBoxContainer.new()
	words.add_theme_constant_override("separation", 0)
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	words.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line.add_child(words)
	var heading := HBoxContainer.new()
	heading.add_theme_constant_override("separation", 6)
	heading.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.add_child(heading)
	heading.add_child(UiKit.label(job["name"], 13, "heavy"))
	if best:
		var best_pill := UiKit.panel(UiKit.box(Art.BRAND, Color.TRANSPARENT, 0, UiKit.PILL, Vector4(6, 0, 6, 1)))
		best_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
		best_pill.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		best_pill.add_child(UiKit.label("最佳", 10, "heavy"))
		heading.add_child(best_pill)
	var lasted := _clock_text(int(entry.get("seconds", 0)))
	var grade := Maps.rank_of(int(entry.get("level", 1)))
	var run_score := RunHistory.score_of(entry)
	var numbers := UiKit.label(tr("%s 分 · 存活 %s · %s") % [Leaderboard.score_text(run_score), lasted, grade] if run_score >= 0 \
		else tr("存活 %s · %s · 击杀 %d") % [lasted, grade, int(entry.get("kills", 0))], 11, "muted")
	numbers.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	words.add_child(numbers)
	var ending := VBoxContainer.new()
	ending.add_theme_constant_override("separation", 2)
	ending.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ending.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line.add_child(ending)
	var look: Array = RunHistory.ENDINGS[RunHistory.ending_of(str(entry.get("result", "")), float(entry.get("seconds", 0)))]
	var pill := UiKit.panel(UiKit.box(look[1], Color.TRANSPARENT, 0, UiKit.PILL, Vector4(8, 0, 8, 1)))
	pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill.size_flags_horizontal = Control.SIZE_SHRINK_END
	pill.add_child(UiKit.label(look[0], 11, "heavy", look[2]))
	ending.add_child(pill)
	var date := UiKit.label(RunHistory.date_text(entry), 10, "muted")
	date.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	date.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	ending.add_child(date)
	var tap := Button.new()
	tap.flat = true
	tap.focus_mode = Control.FOCUS_NONE
	tap.set_anchors_preset(Control.PRESET_FULL_RECT)
	for state in ["normal", "hover", "pressed", "focus"]:
		tap.add_theme_stylebox_override(state, StyleBoxEmpty.new())
	tap.pressed.connect(func() -> void:
		# One run open at a time (0.10.3, the user: 点开一个应该折叠其他的): opening one closes the
		# rest, so the list doesn't grow a screen longer with every run looked at. Tapping the open
		# one still closes it.
		_history_open.clear()
		if on_profile:
			_history_open[run_id] = true
			_open_history()
			return
		if not opened:
			_history_open[run_id] = true
		_open_collection(_collection_tab))
	top.add_child(tap)
	if opened:
		column.add_child(_history_details(entry))
	return row


## A kept run's details: who ended it, its rules, what was carried (each with its level), every
## weapon's and passive's share of the damage, and 生成战绩图 (the user: 详情里也能生成战绩图). A run
## kept before 0.8.17 has only some of these.
func _history_details(entry: Dictionary) -> Control:
	var details := VBoxContainer.new()
	details.add_theme_constant_override("separation", 6)
	var lines := PackedStringArray()
	var killer := str(entry.get("killer", ""))
	# Who ended it, for one that went down: down in 加班 too (0.12.1; missing in 0.12.0).
	var ending := RunHistory.ending_of(str(entry.get("result", "")), float(entry.get("seconds", 0)))
	if Spawner.ENEMY_TYPES.has(killer) and ShareCard.ended_down(ending):
		lines.append((tr("加班时被%s放倒") if ending == "burned_out" else tr("被%s裁掉")) % tr(Spawner.ENEMY_TYPES[killer]["name"]))
	# The 规则卡 and the day's 今日武器 (0.13.0). Runs kept before then have a 今日规则 (`rule`) instead,
	# no longer shown since the rules went, and their card goes with it, as it did before.
	if Upgrades.WEAPONS.has(str(entry.get("day_weapon", ""))):
		lines.append(Rules.summary_text(str(entry.get("card", "")), str(entry.get("day_weapon", ""))))
	if not lines.is_empty():
		var words := UiKit.label("\n".join(lines), 12)
		words.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		details.add_child(words)
	var evolved: Array = entry.get("evolved", [])
	var carried: Array = (entry.get("weapons", []) as Array) + (entry.get("passives", []) as Array)
	if not carried.is_empty():
		var build := HFlowContainer.new()
		build.add_theme_constant_override("h_separation", 6)
		build.add_theme_constant_override("v_separation", 4)
		for item: Array in carried:
			var art := RunHistory.source_art(str(item[0]))
			if art == "":
				continue
			var chip := UiKit.panel(UiKit.box(Art.PAPER_SOFT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(4, 2, 6, 2)))
			var chip_row := HBoxContainer.new()
			chip_row.add_theme_constant_override("separation", 3)
			chip.add_child(chip_row)
			chip_row.add_child(UiKit.icon(art, 18))
			var level := UiKit.label("Lv%d" % int(item[1]), 11, "display", Art.INK_MUTED)
			level.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			chip_row.add_child(level)
			build.add_child(chip)
		details.add_child(build)
	var names: Array[Label] = []
	for source: Array in entry.get("damage", []):
		var share_row := HBoxContainer.new()
		share_row.add_theme_constant_override("separation", 8)
		var source_label := UiKit.label(RunHistory.source_name(str(source[0]), evolved), 12, "strong")
		source_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		source_label.custom_minimum_size = Vector2(64, 0)
		share_row.add_child(source_label)
		share_row.add_child(ShareBar.new(int(source[1]) / 100.0))
		var percent := UiKit.label("%d%%" % int(source[1]), 12, "display")
		percent.custom_minimum_size = Vector2(36, 0)
		percent.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		share_row.add_child(percent)
		details.add_child(share_row)
		names.append(source_label)
	_same_width(names)
	var share := UiKit.secondary_button("生成战绩图", _make_share_image.bind(RunHistory.card_facts(entry)), 36.0, 13)
	share.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	details.add_child(share)
	return details


## A line of explanation on a soft blue panel at the top of a tab.
func _collection_note(text: String) -> Control:
	var note := UiKit.panel(UiKit.box(Art.SKY_LIGHT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 8, 12, 8)))
	var label := UiKit.label(text, 12)
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	note.add_child(label)
	return note


## One landmark or achievement: its picture in a well (a grey silhouette until earned), the
## name, a line or two, and a bar for counted progress ([done, goal], or empty).
func _collection_card(art: String, title: String, lines: Array, done: bool, counted: Array, portrait: bool, badge: Array = []) -> Control:
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.INK if done else Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_CARD, Vector4(10, 8, 10, 8)))
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(row)
	var well := UiKit.well(art, 44.0 if portrait else 40.0, Art.BRAND_SOFT if done else Art.PAPER_SUNK)
	if not done:
		# A silhouette: what to look for, not what it looks like yet.
		well.get_child(0).get_child(0).modulate = Color(0, 0, 0, 0.18)
	row.add_child(well)
	var text := VBoxContainer.new()
	text.add_theme_constant_override("separation", 1)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(text)
	var name_label := UiKit.label(title, 14, "strong", Art.INK if done else Art.INK_MUTED)
	# Wrapping, so a long name never makes the page wider than the screen.
	name_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if badge.is_empty():
		text.add_child(name_label)
	else:
		# The name with a small tag after it: an achievement's tier, in its colour (faded until earned).
		var name_row := HBoxContainer.new()
		name_row.add_theme_constant_override("separation", 6)
		name_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		name_row.add_child(name_label)
		var colour: Color = badge[1]
		# The tier's medal before its tag (0.7.1), faded with it until earned.
		if badge.size() > 2:
			name_row.add_child(UiKit.illustration(badge[2], 20, Color.WHITE if done else Color(1, 1, 1, 0.35)))
		name_row.add_child(UiKit.tag(badge[0], colour if done else Color(colour, 0.35), Art.PAPER))
		text.add_child(name_row)
	for line: String in lines:
		var label := UiKit.label(line, 11, "muted")
		label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		text.add_child(label)
	if not counted.is_empty() and counted[1] > 0:
		var bar_row := HBoxContainer.new()
		bar_row.add_theme_constant_override("separation", 6)
		bar_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		text.add_child(bar_row)
		var bar := _progress(Vector2(0, 6), Art.PAPER_SUNK, Art.BRAND)
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		bar.value = float(counted[0]) / counted[1]
		bar_row.add_child(bar)
		var numbers := UiKit.label("%d/%d" % counted, 11, "strong", Art.INK_MUTED)
		numbers.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		bar_row.add_child(numbers)
	return card


## White card holding setting rows with hairlines between them.
func _settings_card(rows: Array[Control]) -> Control:
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_CARD, Vector4(14, 2, 14, 2)))
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 0)
	list.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(list)
	for i in rows.size():
		if i > 0 and not rows[i] is Label:
			var hairline := ColorRect.new()
			hairline.color = Art.LINE
			hairline.custom_minimum_size = Vector2(0, 1)
			hairline.mouse_filter = Control.MOUSE_FILTER_IGNORE
			list.add_child(hairline)
		list.add_child(rows[i])
	return card


## A setting with a choice under its name, and a hint under that.
func _setting_row(title: String, subtitle: String, control: Control, hint: String) -> Control:
	var row := VBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	var name_row := HBoxContainer.new()
	name_row.add_theme_constant_override("separation", 6)
	name_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	name_row.add_child(UiKit.label(title, 15, "strong"))
	# The English name beside the Chinese one; in English the name is that already.
	if subtitle != "" and Lang.current() == "zh":
		var latin := UiKit.label(subtitle, 12, "display", Art.INK_MUTED)
		latin.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		name_row.add_child(latin)
	row.add_child(UiKit.gap(4))
	row.add_child(name_row)
	row.add_child(control)
	if hint != "":
		var hint_label := UiKit.label(hint, 12, "muted")
		hint_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		row.add_child(hint_label)
	row.add_child(UiKit.gap(4))
	return row


## A setting that is on or off: its name and hint, a switch on the right.
func _switch_row(title: String, hint: String, on: bool, setter: Callable) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	var text := VBoxContainer.new()
	text.add_theme_constant_override("separation", 0)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(text)
	text.add_child(UiKit.gap(10))
	text.add_child(UiKit.label(title, 15, "strong"))
	var hint_label := UiKit.label(hint, 12, "muted")
	hint_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	text.add_child(hint_label)
	text.add_child(UiKit.gap(10))
	var switch := UiKit.ToggleSwitch.new(on)
	switch.toggled.connect(setter)
	row.add_child(switch)
	return row


func _close_settings() -> void:
	_settings_open = false
	if game.state == Game.State.PAUSED:
		_show_pause()


func _on_language_picked(index: int) -> void:
	Lang.choose(Lang.LANGUAGES[index])


## "Follow the phone" lays the game out the way the phone is held; "landscape" turns it on an
## upright phone.
func _on_orientation_picked(index: int) -> void:
	Settings.set_value("orientation", "portrait" if index == 0 else "landscape")
	game.apply_orientation()
	# The screens were laid out for the old shape; build them again once the HUD has refitted.
	_reopen_settings.call_deferred()


func _reopen_settings() -> void:
	if game.state == Game.State.PAUSED:
		_show_pause()
	_open_settings()


# --- Helpers -------------------------------------------------------------------------------

## Whether the HUD is laid out tall: an upright phone in portrait. Measured on the layout root
## rather than the viewport, which is also tall while a landscape game is drawn turned.
func _is_portrait() -> bool:
	return _root.size.y > _root.size.x


func _overlay(color: Color) -> Control:
	var overlay := ColorRect.new()
	overlay.color = color
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	overlay.visible = false
	_root.add_child(overlay)
	return overlay


func _centered(parent: Control) -> CenterContainer:
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(center)
	return center


## A full-screen holder for a page (title, result, settings).
func _full(parent: Control) -> Control:
	var holder := Control.new()
	holder.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(holder)
	return holder


## A page's content area: the whole screen inside `margins` (left, top, right, bottom).
func _page(margins: Vector4) -> MarginContainer:
	var page := MarginContainer.new()
	page.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_theme_constant_override("margin_left", int(margins.x))
	page.add_theme_constant_override("margin_top", int(margins.y))
	page.add_theme_constant_override("margin_right", int(margins.z))
	page.add_theme_constant_override("margin_bottom", int(margins.w))
	page.resized.connect(func() -> void: page.pivot_offset = page.size / 2.0)
	return page


## Shrinks a screen that comes out taller or wider than the view (a full build in English on a
## short landscape screen) until it fits, around the screen's centre; `overhang` is height drawn
## outside the screen's own box (none does now; the old funding bag stuck up over its dialog). Wrapped text and fitted cards settle over a
## few frames, so it refits every time the screen's size changes.
func _fit_to_screen(holder: Control, overhang: float = 0.0) -> void:
	holder.scale = Vector2.ONE
	if holder.get_child_count() == 0:
		return
	var screen: Control = holder.get_child(0)
	if not screen.resized.is_connected(_refit):
		screen.resized.connect(_refit.bind(holder, screen, overhang))
	_refit.call_deferred(holder, screen, overhang)


func _refit(holder: Control, screen: Control, overhang: float) -> void:
	if not is_instance_valid(screen) or screen.get_parent() != holder or screen.size.x <= 0.0:
		return
	var room := _root.size - Vector2(FIT_MARGIN * 2.0, FIT_MARGIN * 2.0 + overhang)
	if screen is MarginContainer:
		# A page's margins count as room already.
		room = _root.size
	# Shrink round the screen's centre and put that on the view's (lower by half the overhang,
	# which then has the room above). A dialog's CenterContainer grows with it and keeps it centred,
	# so its centre is the holder's (the dialog's own position lags a frame behind as it re-sorts).
	# A full-page holder (_full) doesn't grow with a page taller than the view: shrinking round the
	# holder's centre pushed the page's bottom (the result page's buttons) off a short phone.
	var box := Rect2(Vector2.ZERO, holder.size) if holder is Container else Rect2(screen.position, screen.size)
	holder.pivot_offset = box.get_center()
	holder.position = _root.size / 2.0 - holder.pivot_offset + Vector2(0.0, overhang / 2.0)
	holder.scale = Vector2.ONE * minf(1.0, minf(room.x / screen.size.x, room.y / screen.size.y))


## Puts the keyboard focus on a screen's main control, on computers only: phones have no keys
## to move it, so there the focus ring would only be a stray blue outline.
func _focus(control: Control) -> void:
	if not Device.is_handheld():
		control.grab_focus()


func _clear(holder: Node) -> void:
	for child in holder.get_children():
		holder.remove_child(child)
		child.queue_free()


func _pop_in(node: Control, delay: float) -> void:
	node.modulate.a = 0.0
	node.scale = Vector2.ONE * 0.9
	var tween := node.create_tween().set_parallel()
	tween.tween_property(node, "modulate:a", 1.0, 0.12).set_delay(delay)
	tween.tween_property(node, "scale", Vector2.ONE, 0.22).set_delay(delay) \
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


## Sends the run just ended to its board (won, or since .96 lasted a minute) when the player has a
## 昵称, and says how it went.
func _send_clear() -> void:
	if not Leaderboard.online():
		_show_board_row(tr("连上云端后才能上排行榜"), false)
		return
	if not Leaderboard.has_name():
		_show_board_row(tr("起个昵称，这次的成绩就能上今日榜和总榜"), true)
		return
	_show_board_row(tr("正在上榜…"), false)
	var answer: Dictionary = await Leaderboard.submit()
	if answer.get("ok", false):
		# 榜上有名 (0.3.18): top 3 on the day's board since 0.4.3 (the job's 0.4.0–0.4.2).
		game.achievements.on_board_rank(Leaderboard.last_rank)
		# Just the two ranks since 0.5.3 (the user: 这个页面太多东西了): the player's best scores are on
		# the 排行榜 page (看榜).
		var total := tr("总榜第 %d 名") % Leaderboard.last_total_rank
		# A run from the day before (past midnight, or held back for a 昵称): its day's board has
		# started over, so only the total took it.
		if Leaderboard.last_rank > 0:
			_show_board_row(tr("今日榜第 %d 名 · %s") % [Leaderboard.last_rank, total], false, _company_result())
		else:
			_show_board_row(total, false)
	else:
		_show_board_row(Leaderboard.error_text(answer), not Leaderboard.has_name())


## The result screen's board line: a note, and the 起个昵称 button while one is wanted.
func _show_board_row(text: String, ask_name: bool, second_line: String = "") -> void:
	if not is_instance_valid(_board_row):
		return
	_clear(_board_row)
	var strip := UiKit.panel(UiKit.box(Art.BRAND_SOFT, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 8, 12, 8)))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	strip.add_child(row)
	row.add_child(UiKit.icon("star_gold", 18))
	var notes := VBoxContainer.new()
	notes.add_theme_constant_override("separation", 2)
	notes.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	notes.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(notes)
	for line: String in [text, second_line]:
		if line.is_empty():
			continue
		var note := UiKit.label(line, 13, "strong", Art.INK)
		note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		note.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		notes.add_child(note)
	if ask_name:
		row.add_child(UiKit.secondary_button("起昵称", func() -> void: _ask_name(_on_end_name), 34.0, 13))
	elif Leaderboard.online():
		row.add_child(UiKit.secondary_button("看榜", _open_board, 34.0, 13))
	_board_row.add_child(strip)


## What the run just sent did for the player's company (0.9.0, Leaderboard.last_company): where the
## company stands on the day's 大厂榜, and whether their best today is over its average or under.
## "" for a player without a company or a server that doesn't say.
func _company_result() -> String:
	var standing := Leaderboard.last_company
	var company_name := Companies.name_of(str(standing.get("id", "")))
	if company_name.is_empty():
		return ""
	var effect := "全厂就你一个，平均全靠你"
	var players := int(standing.get("players", 0))
	if players > 1:
		effect = "你拉高了平均" if int(standing.get("mine_score", 0)) >= int(standing.get("avg_score", 0)) else "你拖了后腿"
		# And the player's place among their own (厂内榜, 0.10.0), when the server says it.
		if int(standing.get("staff_rank", 0)) > 0:
			return tr("%s 大厂榜第 %d · 厂内第 %d/%d · %s") % [company_name, int(standing.get("rank", 0)), int(standing["staff_rank"]), players, tr(effect)]
	return tr("%s 大厂榜第 %d · %s") % [company_name, int(standing.get("rank", 0)), tr(effect)]


func _on_end_name(answer: Dictionary) -> void:
	if answer.get("ok", false):
		_send_clear()
	else:
		_show_board_row(Leaderboard.error_text(answer), true)


## Asks for a 昵称 (the page's own field on the web, where the game's fields bring up no keyboard
## on a phone; a field of the game's elsewhere) and sets it; `done` gets the server's answer once
## it's set. Picked once and for good, unique (.97, the user: 去掉改昵称逻辑，新建昵称需要全局唯一，
## 输入的时候校验): the server is asked as the player types (a pause of NAME_CHECK_DELAY), the line
## under the field says whether it's free, 确定 waits for a yes, and the dialog stays up when the
## server turns it down on 确定 (taken in the meantime), saying why.
func _ask_name(done: Callable) -> void:
	if OS.has_feature("web"):
		var page := JavaScriptBridge.get_interface("survivorsCode")
		if page != null:
			_name_check_callback = JavaScriptBridge.create_callback(func(args: Array) -> void:
				var value := str(args[0])
				var answer: Dictionary = await Leaderboard.check_name(value)
				page.nameStatus(value, _name_status_text(answer), answer.get("ok", false), false))
			_name_callback = JavaScriptBridge.create_callback(func(args: Array) -> void:
				var value := str(args[0])
				var answer: Dictionary = await Leaderboard.set_name(value)
				if answer.get("ok", false):
					page.nameStatus(value, "", true, true)
					done.call(answer)
				else:
					page.nameStatus(value, Leaderboard.error_text(answer), false, false))
			page.askName(tr("起个昵称"), tr("排行榜上显示的名字，2–12 个字，不能和别人重复，起了就不能改"), tr("比如：摸鱼的程序员"),
				tr("确定"), tr("取消"), _name_callback, _name_check_callback)
			return
	_name_dialog(done)


## What the 昵称 dialog says under the field for a check's answer: 可以用, or why not.
func _name_status_text(answer: Dictionary) -> String:
	return tr("可以用") if answer.get("ok", false) else Leaderboard.error_text(answer)


## The result screen's 提意见 line (.94): right after a run is when there's most to say. Null
## where the cloud save isn't in use (nothing to send it through).
func _end_feedback_row() -> Control:
	var cloud := Cloud.shared()
	if cloud == null or cloud.status == Cloud.Status.OFF:
		return null
	var strip := UiKit.panel(UiKit.box(Art.PAPER_SUNK, Color.TRANSPARENT, 0, UiKit.RADIUS_MD, Vector4(12, 6, 12, 6)))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	strip.add_child(row)
	var note := UiKit.label("这局有什么想说的？", 13, "strong", Art.INK)
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	note.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	note.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(note)
	row.add_child(UiKit.secondary_button("提意见", func() -> void: _ask_feedback("end", note), 34.0, 13))
	return strip


## Asks for a few lines of 提意见 (the page's own field on the web, as for the 昵称; a field of the
## game's elsewhere) and sends them; `note` says how it went. Not opened while the cloud save is
## off line, so nothing typed is lost.
func _ask_feedback(where: String, note: Label) -> void:
	if not Feedback.online():
		_set_feedback_note(note, tr(Feedback.ERRORS["offline"]), false)
		Telemetry.send_event("feedback", {"action": "offline", "where": where})
		return
	Telemetry.send_event("feedback", {"action": "open", "where": where})
	var asked := func(text: String) -> void:
		if text.strip_edges() == "":
			return
		_set_feedback_note(note, tr("正在发送…"), true)
		var answer: Dictionary = await Feedback.send(text, where)
		if answer.get("ok", false):
			_set_feedback_note(note, tr("收到了，谢谢！每条都会看"), true)
		else:
			_set_feedback_note(note, tr(Feedback.error_text(answer)), false)
	var title := tr("提意见")
	var hint := tr("Bug、太难太简单、想要什么，都可以说。只有开发者能看到")
	var placeholder := tr("比如：第一个 boss 太难了")
	if OS.has_feature("web"):
		var page := JavaScriptBridge.get_interface("survivorsCode")
		if page != null:
			_feedback_callback = JavaScriptBridge.create_callback(func(args: Array) -> void: asked.call(str(args[0])))
			page.askText(title, hint, placeholder, Feedback.MAX_LENGTH, tr("发送"), tr("取消"), _feedback_callback)
			return
	_feedback_dialog(title, hint, placeholder, asked)


## The 提意见 line's text: sent (ink) or not (red). The page may have been redrawn since.
func _set_feedback_note(note: Label, text: String, ok: bool) -> void:
	if not is_instance_valid(note):
		return
	note.text = text
	note.add_theme_color_override("font_color", Art.INK if ok else Art.BOSS_RED)


## A computer build's 提意见 dialog: a few lines and two buttons over the screen.
func _feedback_dialog(title: String, hint: String, placeholder: String, asked: Callable) -> void:
	var cover := ColorRect.new()
	cover.color = Color(Art.INK, 0.45)
	cover.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	cover.mouse_filter = Control.MOUSE_FILTER_STOP
	# Under the themed root: added to the layer itself, its text came out white (no theme there).
	_root.add_child(cover)
	var center := _centered(cover)
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_CARD, Vector4(18, 16, 18, 16)))
	center.add_child(card)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 10)
	card.add_child(column)
	column.add_child(UiKit.label(title, 18, "heavy"))
	var hint_label := UiKit.label(hint, 12, "muted")
	hint_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint_label.custom_minimum_size.x = 320
	column.add_child(hint_label)
	var field := TextEdit.new()
	field.placeholder_text = placeholder
	field.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	field.custom_minimum_size = Vector2(320, 120)
	# Styled like the 存档码 field (_code_entry): Godot's default TextEdit is dark grey.
	field.add_theme_stylebox_override("normal", UiKit.box(Art.PAPER_SUNK, Art.LINE_STRONG, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 8, 10, 8)))
	field.add_theme_stylebox_override("focus", UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 8, 10, 8)))
	field.add_theme_font_size_override("font_size", 15)
	field.add_theme_color_override("font_color", Art.INK)
	field.add_theme_color_override("font_placeholder_color", Art.LINE_STRONG)
	field.add_theme_color_override("caret_color", Art.INK)
	field.add_theme_color_override("background_color", Color.TRANSPARENT)
	column.add_child(field)
	# TextEdit has no max_length: cut what's past the limit as it's typed.
	field.text_changed.connect(func() -> void:
		if field.text.length() > Feedback.MAX_LENGTH:
			field.text = field.text.left(Feedback.MAX_LENGTH)
			field.set_caret_line(field.get_line_count() - 1)
			field.set_caret_column(field.get_line(field.get_line_count() - 1).length()))
	var buttons := HBoxContainer.new()
	buttons.add_theme_constant_override("separation", 8)
	column.add_child(buttons)
	var send := func() -> void:
		var text := field.text
		cover.queue_free()
		asked.call(text)
	buttons.add_child(UiKit.primary_button("发送", send, 40.0, 15))
	buttons.add_child(UiKit.secondary_button("取消", cover.queue_free, 40.0, 15))
	field.grab_focus.call_deferred()


## A computer build's 昵称 dialog: a field and two buttons over the screen.
func _name_dialog(done: Callable) -> void:
	var cover := ColorRect.new()
	cover.color = Color(Art.INK, 0.45)
	cover.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	cover.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(cover)
	var center := _centered(cover)
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, UiKit.OUTLINE, UiKit.RADIUS_CARD, Vector4(18, 16, 18, 16)))
	center.add_child(card)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 10)
	card.add_child(column)
	column.add_child(UiKit.label("起个昵称", 18, "heavy"))
	var hint := UiKit.label("排行榜上显示的名字，2–12 个字，不能和别人重复，起了就不能改", 12, "muted")
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.custom_minimum_size.x = 240.0
	column.add_child(hint)
	var field := LineEdit.new()
	field.placeholder_text = tr("比如：摸鱼的程序员")
	field.max_length = 12
	field.custom_minimum_size = Vector2(240, 40)
	column.add_child(field)
	var status := UiKit.label("", 12, "strong", Art.INK_MUTED)
	status.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	column.add_child(status)
	var buttons := HBoxContainer.new()
	buttons.add_theme_constant_override("separation", 8)
	column.add_child(buttons)
	var say := func(text: String, good: bool) -> void:
		status.text = text
		status.add_theme_color_override("font_color", Art.GREEN_INK if good else Art.BOSS_RED)
	# Which edit the last check was for: an answer for older text is dropped.
	var edits := [0]
	# Connected below, once `submit` exists (a lambda keeps what a variable held when it was made).
	var ok := UiKit.primary_button("确定", func() -> void: pass, 40.0, 15)
	ok.disabled = true
	var submit := func() -> void:
		if ok.disabled:
			return
		ok.disabled = true
		var answer: Dictionary = await Leaderboard.set_name(field.text)
		if not is_instance_valid(cover):
			return
		if answer.get("ok", false):
			cover.queue_free()
			done.call(answer)
		else:
			say.call(Leaderboard.error_text(answer), false)
	field.text_changed.connect(func(text: String) -> void:
		edits[0] += 1
		var edit: int = edits[0]
		ok.disabled = true
		status.text = ""
		if text.strip_edges() == "":
			return
		await get_tree().create_timer(NAME_CHECK_DELAY, true).timeout
		if edits[0] != edit or not is_instance_valid(cover):
			return
		var answer: Dictionary = await Leaderboard.check_name(text)
		if edits[0] != edit or not is_instance_valid(cover):
			return
		say.call(_name_status_text(answer), answer.get("ok", false))
		ok.disabled = not answer.get("ok", false))
	ok.pressed.connect(submit)
	field.text_submitted.connect(func(_text: String) -> void: submit.call())
	buttons.add_child(ok)
	buttons.add_child(UiKit.secondary_button("取消", cover.queue_free, 40.0, 15))
	field.grab_focus.call_deferred()

## The 排行榜 page: header and back, then a map's board (_fill_board). Redrawn in place as the
## board comes back from the server.
func _open_board() -> void:
	if not _board_open:
		_board_answer = {}
		_board_note = ""
		_board_staff = ""
		_board_map = Maps.current_id
		# The day's board first (0.4.3).
		_board_which = Leaderboard.BOARD_DAY
		Telemetry.send_event("leaderboard", {"action": "open"})
	_board_open = true
	_clear(_board_holder)
	var portrait := _is_portrait()
	var page := _page(Vector4(16, 20, 16, 16) if portrait else Vector4(24, 14, 24, 12))
	_board_holder.add_child(page)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12 if portrait else 8)
	page.add_child(column)
	var header := HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	column.add_child(header)
	var back := UiKit.round_button("ui_back", func() -> void: _board_open = false, 44.0, Art.INK)
	header.add_child(back)
	var title := UiKit.label("排行榜", 22, "heavy")
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	header.add_child(title)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 10)
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(body)
	_fill_board(body, portrait)
	_focus(back)


## The 排行榜 page's body: a map's board (the map in use first) and the player's 昵称 (起昵称 while
## there's none).
func _fill_board(body: VBoxContainer, portrait: bool) -> void:
	if _board_map == "":
		_board_map = Maps.current_id
	# One board a map since 0.3.29 (the 普通 / 无尽 switch of 0.2.0 went with 无尽模式), and one a job
	# (0.3.7); 0.4.0–0.4.2 only the jobs' (the user: 排行榜 只有职业; 新开). Since 0.4.3 (今日局, the user:
	# 去掉职业榜; 总榜记每天最高的时间汇总加起来，这样每天玩的就高) the day's and the total, as two tabs;
	# yesterday's between them since 0.5.3 (the user: 榜单加个昨天).
	# And the companies' since 0.9.0 (the user: 加一个「今日各厂平均存活」榜).
	var boards := [Leaderboard.BOARD_DAY, Leaderboard.BOARD_YESTERDAY, Leaderboard.BOARD_TOTAL, Leaderboard.BOARD_COMPANY]
	body.add_child(UiKit.segmented([tr("今日"), tr("昨天"), tr("总榜"), tr("大厂")], boards.find(_board_which), func(index: int) -> void:
		Sound.play("click")
		# 大厂 tapped again from a company's own list goes back to the companies.
		if _board_which == boards[index] and _board_staff == "":
			return
		_board_which = boards[index]
		_board_staff = ""
		_board_answer = {}
		_open_board(), Art.PAPER_SUNK))
	# No line under the tabs saying what each board is since 0.4.5 (the user: 不用去介绍今天是运维这些，
	# 总榜也是); 0.4.3–0.4.4 the day's said the day, its job and the rules, the total how it adds up.
	var names: Array = []
	for map_id: String in Maps.ORDER:
		names.append(tr(Maps.script_of(map_id).NAME))
	var maps := UiKit.segmented(names, Maps.ORDER.find(_board_map), func(index: int) -> void:
		_board_map = Maps.ORDER[index]
		_board_answer = {}
		_open_board(), Art.PAPER_SUNK)
	# No tabs with a single map on offer (.99): one 硅谷 tab says nothing.
	if Maps.ORDER.size() > 1:
		body.add_child(maps)
	if not Leaderboard.online():
		body.add_child(_collection_note(tr("连上云端后才能看排行榜")))
		return
	if _board_which == Leaderboard.BOARD_COMPANY:
		_fill_company_board(body)
		return
	var name_row := HBoxContainer.new()
	name_row.add_theme_constant_override("separation", 8)
	var name_text := tr("我的昵称：%s") % Cloud.shared().display_name if Leaderboard.has_name() else tr("还没有昵称，起一个才能上榜")
	var name_label := UiKit.label(name_text, 13, "strong", Art.INK)
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	# Wraps (0.6.2, the user's screenshot from Safari in English): on one line the English with its
	# 起昵称 button came to about 450px on an upright phone, and the whole page grew past the screen's
	# right edge, the tabs and the times with it.
	name_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	name_row.add_child(name_label)
	# Picked once (.97): 起昵称 while there's none, nothing after.
	if not Leaderboard.has_name():
		name_row.add_child(UiKit.secondary_button("起昵称", func() -> void:
			_ask_name(func(_answer: Dictionary) -> void:
				_board_note = ""
				_board_answer = {}
				_open_board()), 34.0, 13))
	body.add_child(name_row)
	if _board_note != "":
		body.add_child(_collection_note(_board_note))
	if _board_answer.is_empty():
		body.add_child(_collection_note(tr("正在读取…")))
		_load_board(_board_map, _board_which)
		return
	if _board_answer.has("error"):
		body.add_child(_collection_note(Leaderboard.error_text(_board_answer)))
		return
	# The server leaves `records` out of an empty board (an empty Lua table would come as {}).
	var listed: Variant = _board_answer.get("records", [])
	var records: Array = listed if listed is Array else []
	if records.is_empty():
		var empty_note := {Leaderboard.BOARD_DAY: "今天还没人上榜，第一个就是你", Leaderboard.BOARD_YESTERDAY: "昨天没人上榜"}
		body.add_child(_collection_note(tr(empty_note.get(_board_which, "还没人上榜，第一个就是你"))))
	for record: Dictionary in records:
		body.add_child(_board_line(record))
	var me: Variant = _board_answer.get("me")
	if me is Dictionary and int(me.get("rank", 0)) > records.size():
		body.add_child(UiKit.label("…", 13, "muted"))
		body.add_child(_board_line(me))


## The 大厂 tab (0.9.0): the player's company (changed on 个人 since 0.10.8), the company that led
## yesterday, then the day's companies, each one's players' best today averaged, the highest first.
func _fill_company_board(body: VBoxContainer) -> void:
	if _board_staff != "":
		_fill_company_staff(body)
		return
	var mine := Companies.mine()
	var mine_row := HBoxContainer.new()
	mine_row.add_theme_constant_override("separation", 8)
	var mine_text := tr("我的公司：%s") % Companies.name_of(mine) if mine != "" else tr("还没选公司，去个人页选一家才算进大厂榜")
	var mine_label := UiKit.label(mine_text, 13, "strong", Art.INK)
	mine_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	mine_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mine_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	mine_row.add_child(mine_label)
	body.add_child(mine_row)
	# The company the player's runs count for today: the one the first of them came with (the
	# server's rule), so after a change it is still the one before until tomorrow.
	var counted_for := str(_board_answer.get("mine", ""))
	if counted_for.is_empty():
		counted_for = mine
	# Straight to the player's own company's list (厂内榜, 0.10.0).
	if Companies.known(counted_for):
		mine_row.add_child(UiKit.secondary_button("厂内榜", _open_company_staff.bind(counted_for), 34.0, 13))
	if mine != "" and counted_for != mine:
		body.add_child(_collection_note(tr("今天的成绩还算在 %s，明天起算新公司") % Companies.name_of(counted_for)))
	if _board_answer.is_empty():
		body.add_child(_collection_note(tr("正在读取…")))
		_load_board(_board_map, _board_which)
		return
	if _board_answer.has("error"):
		body.add_child(_collection_note(Leaderboard.error_text(_board_answer)))
		return
	var champion: Variant = _board_answer.get("champion")
	if champion is Dictionary and Companies.known(str(champion.get("id", ""))):
		body.add_child(_collection_note(tr("昨天第一：%s · 平均 %s 分") % [Companies.name_of(str(champion["id"])),
			Leaderboard.score_text(int(champion.get("avg_score", 0)))]))
	# The server leaves `companies` out when there are none (an empty Lua table would come as {}).
	var listed: Variant = _board_answer.get("companies", [])
	var companies: Array = listed if listed is Array else []
	if companies.is_empty():
		body.add_child(_collection_note(tr("今天还没有公司上榜，第一个就是你们厂")))
	for entry: Dictionary in companies:
		if Companies.known(str(entry.get("id", ""))):
			body.add_child(_company_line(entry, str(entry["id"]) == counted_for))


## Opens a company's own list on the 大厂 tab (厂内榜, 0.10.0).
func _open_company_staff(id: String) -> void:
	Sound.play("click")
	_board_staff = id
	_staff_answer = {}
	Telemetry.send_event("leaderboard", {"action": "staff", "company": id, "own": id == Companies.mine()})
	_open_board()


## 厂内榜 (0.10.0, the user: 支持个公司内排名？): on the 大厂 tab in place of the companies, one
## company's players on today's board, the highest first (the first 20, the server's count), lines
## as the day board's; the player's own under them when they count for it further down. Any
## company's can be looked at, not only the player's own. Today's only.
func _fill_company_staff(body: VBoxContainer) -> void:
	var heading := HBoxContainer.new()
	heading.add_theme_constant_override("separation", 8)
	body.add_child(heading)
	var to_companies := UiKit.secondary_button("大厂榜", func() -> void:
		Sound.play("click")
		_board_staff = ""
		_open_board(), 34.0, 13)
	to_companies.icon = Art.texture("ui_back")
	to_companies.add_theme_constant_override("icon_max_width", 14)
	to_companies.add_theme_color_override("icon_normal_color", Art.INK)
	to_companies.add_theme_color_override("icon_hover_color", Art.INK)
	to_companies.add_theme_color_override("icon_pressed_color", Art.INK)
	heading.add_child(to_companies)
	var swatch := UiKit.panel(UiKit.box(Companies.color_of(_board_staff), Art.INK, 2, 4))
	swatch.custom_minimum_size = Vector2(14, 14)
	swatch.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	heading.add_child(swatch)
	var company_name := UiKit.label(Companies.name_of(_board_staff), 15, "heavy", Art.INK)
	company_name.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	company_name.clip_text = true
	company_name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	heading.add_child(company_name)
	if _staff_answer.is_empty():
		body.add_child(_collection_note(tr("正在读取…")))
		_load_company_staff(_board_map, _board_staff)
		return
	if _staff_answer.has("error"):
		body.add_child(_collection_note(Leaderboard.error_text(_staff_answer)))
		return
	# The server leaves `records` out when there are none (an empty Lua table would come as {}).
	var listed: Variant = _staff_answer.get("records", [])
	var records: Array = listed if listed is Array else []
	if records.is_empty():
		body.add_child(_collection_note(tr("这家今天还没人上榜")))
		return
	var place := int(_staff_answer.get("rank", 0))
	var standing := tr("今日大厂榜第 %d · 平均 %s 分 · %d 人") % [place, Leaderboard.score_text(int(_staff_answer.get("avg_score", 0))), int(_staff_answer.get("players", 0))]
	body.add_child(_collection_note(standing))
	for record: Dictionary in records:
		body.add_child(_board_line(record))
	var me: Variant = _staff_answer.get("me")
	if me is Dictionary and int(me.get("rank", 0)) > records.size():
		body.add_child(UiKit.label("…", 13, "muted"))
		body.add_child(_board_line(me))


func _load_company_staff(map_id: String, company: String) -> void:
	var answer: Dictionary = await Leaderboard.company_staff(map_id, company)
	if not _board_open or _board_map != map_id or _board_staff != company:
		return
	_staff_answer = answer if not answer.is_empty() else {"error": "offline"}
	_open_board()


## One line of the 大厂 tab: rank, the company in its colour, how many of its players are on the
## day's board and who scored highest, and their average. Tapping it opens the company's own list
## (厂内榜, 0.10.0), which the › at its end says.
func _company_line(entry: Dictionary, mine: bool) -> Control:
	var id := str(entry.get("id", ""))
	var strip := UiKit.panel(UiKit.box(Art.BRAND_SOFT if mine else Art.PAPER, Art.INK if mine else Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 6, 10, 6)))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	strip.add_child(row)
	# JSON numbers come back as floats: 1, not 1.0.
	var place := int(entry.get("rank", 0))
	if place >= 1 and place <= 3:
		var medal_slot := CenterContainer.new()
		medal_slot.custom_minimum_size.x = 30
		medal_slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
		medal_slot.add_child(UiKit.illustration("medal_rank_%d" % place, 28))
		row.add_child(medal_slot)
	else:
		# A company short of the players it takes to be ranked comes without a place.
		var rank := UiKit.label(str(place) if place > 0 else "-", 15, "display")
		rank.custom_minimum_size.x = 30
		row.add_child(rank)
	var swatch := UiKit.panel(UiKit.box(Companies.color_of(id), Art.INK, 2, 4))
	swatch.custom_minimum_size = Vector2(14, 14)
	swatch.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(swatch)
	var names := VBoxContainer.new()
	names.add_theme_constant_override("separation", 0)
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(names)
	var company_name := UiKit.label(Companies.name_of(id), 14, "strong", Art.INK)
	company_name.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	company_name.clip_text = true
	names.add_child(company_name)
	var detail := UiKit.label(tr("%d 人 · 最高 %s %s") % [int(entry.get("players", 0)), str(entry.get("top_name", "")),
		Leaderboard.score_text(int(entry.get("top_score", 0)))], 11, "muted")
	detail.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	detail.clip_text = true
	# Set smaller before it's cut (0.10.10: the number at its end was gone in English). 160 is the rest
	# of the line and the page's edges, less the average's width.
	var detail_room := _root.size.x - (160.0 if _is_portrait() else 176.0) - Art.display_font(900).get_string_size(
		Leaderboard.score_text(int(entry.get("avg_score", 0))), HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
	var detail_size := 11
	while detail_size > 9 and Art.font().get_string_size(detail.text, HORIZONTAL_ALIGNMENT_LEFT, -1, detail_size).x > detail_room:
		detail_size -= 1
	detail.add_theme_font_size_override("font_size", detail_size)
	names.add_child(detail)
	var average := UiKit.label(Leaderboard.score_text(int(entry.get("avg_score", 0))), 14, "display", Art.INK)
	average.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	row.add_child(average)
	row.add_child(UiKit.label("›", 15, "strong", Art.INK_MUTED))
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# A see-through button over the whole line takes the tap (as 历史战绩's rows).
	var tap := Button.new()
	tap.flat = true
	tap.focus_mode = Control.FOCUS_NONE
	for state: String in ["normal", "hover", "pressed", "focus"]:
		tap.add_theme_stylebox_override(state, StyleBoxEmpty.new())
	tap.pressed.connect(_open_company_staff.bind(id))
	strip.add_child(tap)
	return strip


func _load_board(map_id: String, which: String) -> void:
	var answer: Dictionary = await Leaderboard.board(map_id, which)
	if not _board_open or _board_map != map_id or _board_which != which:
		return
	_board_answer = answer if not answer.is_empty() else {"error": "offline"}
	_open_board()


## One line of a board: rank, face, name, score.
func _board_line(record: Dictionary) -> Control:
	var mine: bool = record.get("me", false)
	var strip := UiKit.panel(UiKit.box(Art.BRAND_SOFT if mine else Art.PAPER, Art.INK if mine else Art.LINE, UiKit.OUTLINE, UiKit.RADIUS_MD, Vector4(10, 6, 10, 6)))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	strip.add_child(row)
	# JSON numbers come back as floats: 1, not 1.0.
	var place := int(record.get("rank", 0))
	if place >= 1 and place <= 3:
		# The top three get soco-st's numbered medal in place of the number (0.7.1, the user: 图都做).
		var medal_slot := CenterContainer.new()
		medal_slot.custom_minimum_size.x = 30
		medal_slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
		medal_slot.add_child(UiKit.illustration("medal_rank_%d" % place, 28))
		row.add_child(medal_slot)
	else:
		var rank := UiKit.label(str(place), 15, "display")
		rank.custom_minimum_size.x = 30
		row.add_child(rank)
	# Its player's 工牌 face (0.8.0, the user: 人物头像不要用职业) in place of the run's job: their
	# own, or one made from their account for a player without (Avatar.code_or_default).
	var face_code := Avatar.code_or_default(str(record.get("avatar", "")), str(record.get("user", "")))
	if mine and not Avatar.mine().is_empty():
		face_code = Avatar.mine()
	row.add_child(_face_icon(face_code, 28.0))
	var shown_name := UiKit.label(str(record.get("name", "")), 14, "strong", Art.INK)
	shown_name.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	shown_name.clip_text = true
	shown_name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(shown_name)
	var points := UiKit.label(Leaderboard.score_text(int(record.get("score", 0))), 14, "display", Art.INK)
	points.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	row.add_child(points)
	# 举报 (.78–.96) is gone with changing names (.97, the user: 去掉).
	return strip


## The ten minutes are over (0.12.0): the clock goes on counting, in red, with 加班 after it in place
## of / 10:00, so the player sees at a glance the run is past its shift and harder for it.
## Every frame in 加班, changing only as the multiplier goes up (every 30 seconds).
func _show_overtime_clock() -> void:
	var times := Spawner.overtime_times(game.elapsed)
	if is_equal_approx(times, _shown_overtime_times):
		return
	if _shown_overtime_times == 0.0:
		for clock_label: Label in [_time_label, _shift_label]:
			clock_label.add_theme_color_override("font_color", Art.BOSS_RED)
	_shown_overtime_times = times
	_shift_label.text = "%s ×%s" % [tr("加班"), UiKit.times_text(times)]
	_clock_balance.custom_minimum_size.x = _shift_label.get_minimum_size().x


func _clock_text(seconds_elapsed: float) -> String:
	var seconds := floori(seconds_elapsed)
	return "%02d:%02d" % [floori(seconds / 60.0), seconds % 60]
