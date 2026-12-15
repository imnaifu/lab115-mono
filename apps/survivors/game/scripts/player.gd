class_name Player
extends Node2D
## The one you play, as one of the Jobs. Reads movement input, carries the weapons and the stats
## that passives modify, and takes contact damage from enemies (Game decides who is touching).

signal died

const HURT_RADIUS := 6.0
## How wide the player is to buildings and trees.
const BODY_RADIUS := 7.0
const INVULN_SECONDS := 0.5
const HIT_FLASH_SECONDS := 0.12
const SHAKE_SECONDS := 0.15
const SIZE := 30.0
const SQUASH := 0.06
## Starting pickup range, kept so cards can show what passives have added (the starting speed
## depends on the job: base_move_speed). 50 since 0.1.2 (the user, after a live run levelling slowly
## with the crowd's health ×1.25: 加一下初始的捡经验范围吧，先 50); 45 from .85 (初始拾取范围加一点),
## 40 before. 人脉名片, 培训, the landmarks and the desks multiply it, so they grow with it.
const BASE_PICKUP_RADIUS := 50.0
## The health bar under the player, tall enough to hold the HP number inside it.
const HP_BAR_SIZE := Vector2(38.0, 11.0)
const HP_FONT_SIZE := 8
## How tall the digits stand, as a share of the font size (Nunito's are 705-713 units of 1000):
## the HP is centred on that. Centred on the font's ascent and descent instead, it sat half a
## pixel low, touching the bar's bottom edge.
const DIGIT_HEIGHT := 0.71
## Flashes per second of the health bar at the low-health line and at almost nothing left.
const LOW_HP_FLASH_SLOW := 3.0
const LOW_HP_FLASH_FAST := 6.0
## After traffic shoves the player (Traffic), this long before it can again, so two cars in a row
## don't bat them about; and how fast the push dies away.
const SHOVE_COOLDOWN := 1.0
const SHOVE_DECAY := 8.0
## Taking a hit: the sprite is pressed flat for HURT_SQUASH_SECONDS and the screen's edges flash
## red for HURT_GLOW_SECONDS (Hud).
const HURT_SQUASH := 0.3
const HURT_SQUASH_SECONDS := 0.18
const HURT_GLOW_SECONDS := 0.3
## Shoved by traffic: leans over (up to TILT radians) and back upright.
const TILT := 0.5
const TILT_SECONDS := 0.4
## Walking (0.6.0): leans up to LEAN radians the way they're going across, easing into it at
## LEAN_RATE. Stopping: lands squashed and springs back (SETTLE, over about SETTLE_SECONDS).
## Standing: breathes, BREATH taller and back every BREATH_SECONDS. All pivot on the feet, so the
## feet stay where they are on the ground.
const LEAN := 0.12
const LEAN_RATE := 10.0
const SETTLE := 0.12
const SETTLE_SECONDS := 0.3
const BREATH := 0.025
const BREATH_SECONDS := 1.6
## Going down (0.6.0, Game.DEATH_SECONDS): tips over backwards about the heel over FALL_SECONDS of
## real time (whatever the slow motion), then bounces once on the ground.
const FALL_SECONDS := 0.4
const FALL_BOUNCE_SECONDS := 0.18

var game: Game
var job := Jobs.DEFAULT
var max_hp := 100.0
var hp := 100.0
var base_move_speed := 62.0
var move_speed := 62.0
var pickup_radius := BASE_PICKUP_RADIUS
var armor := 0.0
var regen := 0.0
var might := 1.0
var cooldown_scale := 1.0
## 运气: makes rarer level-up cards and an extra card likelier (Upgrades.luck_factor,
## extra_card_chance). Only from the 锦鲤 passive since 0.8.7 (a desk's card gave some until then;
## 打卡's luck landmarks and 培训 until 0.4.0).
## No cap since 0.8.7 (the user: 运气上限去掉; 170 from .60 to 0.8.6, so 优秀 never passed 普通):
## five 锦鲤 levels are all there is, 265 at most (five 传说 cards, Upgrades.STAT_STEPS), about 160 as
## a rule, and the tiers keep their order (普通 ≥ 优秀 ≥ … ≥ 传说) until about 425.
var luck := 0.0
## 刷新 (.96): how many more times this run a level-up's cards can be redrawn (Game.reroll_upgrade).
## BASE_REROLLS a run (培训 added one a rank until 0.4.0).
const BASE_REROLLS := 1
var rerolls := BASE_REROLLS
var velocity := Vector2.ZERO
var facing := Vector2.RIGHT
## Set by the smoke-test bot to steer without a keyboard; null means read real input.
var input_override: Variant = null
## The on-screen joystick's direction, set by the HUD while a finger (or mouse) drags.
var touch_direction := Vector2.ZERO
var weapons: Array[Weapon] = []

var _invuln_left := 0.0
## The product manager's 大招 (今天必须上线, Ultimates): untouchable and faster for this long.
var boost_left := 0.0
## The 茶水间's lift (0.8.17, MapObjects.PANTRY_*): `rush_speed` times as fast while `rush_left` lasts.
var rush_left := 0.0
var rush_speed := 1.0
## What the lift looks like (0.8.19, the user: 茶水间移动速度快的时候加些特效之类的): fading copies of
## the player left behind every RUSH_GHOST_GAP while moving, dust at the heels, and a light tint.
const RUSH_GHOST_GAP := 0.07
const RUSH_GHOST_SECONDS := 0.4
const RUSH_DUST_GAP := 0.16
const RUSH_COLOR := Color("7fd6e0")
var _rush_ghost_left := 0.0
var _rush_dust_left := 0.0
## A hit the 大招 stops says 免疫 over the player (.93: the user couldn't tell it was doing
## anything), at most once every IMMUNE_NOTE_EVERY: touching a crowd tries to hurt every frame.
const IMMUNE_NOTE_EVERY := 0.4
var _immune_note_left := 0.0
var _shake_left := 0.0
var _walk_phase := 0.0
var _base_scale := 1.0
var _sprite: Sprite2D
var _camera: Camera2D
var _bar_track: StyleBoxFlat
var _bar_fill: StyleBoxFlat
var _bar_outline: StyleBoxFlat
## Seconds spent under the low-health line, for the health bar's flashing.
var _low_hp_clock := 0.0
## A push from traffic, added to the walk and dying away; no damage comes with it.
var _shove := Vector2.ZERO
## Carried along this frame by something outside the player (a boss's pull, the sandstorm's wind),
## pixels per second; used up by the next move.
var _drift := Vector2.ZERO
var _shove_cooldown := 0.0
var _hurt_left := 0.0
var _tilt_left := 0.0
var _tilt_way := 1.0
var _shake_strength := 2.0
var _lean := 0.0
var _was_walking := false
var _settle_clock := SETTLE_SECONDS
var _idle_clock := 0.0
## Going down: seconds of real time since it began, -1 while standing; and the side fallen to.
var _fall_clock := -1.0
var _fall_way := -1.0


## The health bar stands under the card in 2.5D (View25D.UPRIGHT_GROUP); here, not in _ready,
## so the 复制图层 copy (its own _ready) gets it too.
func _enter_tree() -> void:
	add_to_group(View25D.UPRIGHT_GROUP)


func _ready() -> void:
	_sprite = Art.sprite(Jobs.data(job)["art"], SIZE)
	_base_scale = _sprite.scale.x
	add_child(_sprite)
	_camera = Camera2D.new()
	add_child(_camera)
	_camera.make_current()


## Takes on a job's build (health, armor, speed and look). Weapons are Game's to hand out.
func setup_job(job_id: String) -> void:
	job = job_id
	var job_data := Jobs.data(job_id)
	max_hp = job_data["hp"]
	hp = max_hp
	armor = job_data["armor"]
	base_move_speed = job_data["speed"]
	move_speed = base_move_speed
	if _sprite != null:
		_sprite.texture = Art.texture(job_data["art"])
		_base_scale = Art.scale_for(job_data["art"], SIZE)
		_sprite.scale = Vector2.ONE * _base_scale
	queue_redraw()


func _process(delta: float) -> void:
	if _fall_clock >= 0.0:
		_tick_fall(delta)
		return
	var direction: Vector2
	if input_override != null:
		direction = input_override
	else:
		var keys := Input.get_vector("move_left", "move_right", "move_up", "move_down")
		direction = (keys + touch_direction).limit_length(1.0)
	velocity = direction * move_speed * (Ultimates.BOOST_SPEED if boost_left > 0.0 else 1.0) * (rush_speed if rush_left > 0.0 else 1.0)
	boost_left = maxf(0.0, boost_left - delta)
	rush_left = maxf(0.0, rush_left - delta)
	if rush_left > 0.0 and direction != Vector2.ZERO:
		_tick_rush_trail(direction, delta)
	_immune_note_left -= delta
	position = game.city.resolve(position + (velocity + _shove + _drift) * delta, BODY_RADIUS)
	_drift = Vector2.ZERO
	_shove = _shove.lerp(Vector2.ZERO, minf(1.0, SHOVE_DECAY * delta))
	_shove_cooldown = maxf(0.0, _shove_cooldown - delta)

	var walking := direction.length_squared() > 0.01
	if walking:
		facing = direction.normalized()
		if absf(direction.x) > 0.01:
			_sprite.flip_h = direction.x < 0.0
		_walk_phase += delta * 14.0
		var hop := absf(sin(_walk_phase))
		_sprite.position = Vector2(0.0, -hop * 2.0)
		var squash := (hop - 0.5) * 2.0 * SQUASH
		_sprite.scale = Vector2(_base_scale * (1.0 - squash), _base_scale * (1.0 + squash))
		_idle_clock = 0.0
	else:
		if _was_walking:
			_settle_clock = 0.0
		_settle_clock += delta
		_idle_clock += delta
		# Taller is positive. Landing from the walk: pressed down, up past upright, settled (a damped
		# spring); then the breathing, which starts from upright as the landing dies away.
		var stretch := 0.0
		if _settle_clock < SETTLE_SECONDS:
			stretch = -SETTLE * cos(_settle_clock * TAU / (SETTLE_SECONDS * 0.75)) * exp(-_settle_clock * 12.0)
		stretch += BREATH * sin(_idle_clock * TAU / BREATH_SECONDS) * smoothstep(0.0, SETTLE_SECONDS, _idle_clock)
		_sprite.scale = Vector2(_base_scale * (1.0 - stretch * 0.5), _base_scale * (1.0 + stretch))
		# Pivoting on the feet: the middle goes up by half of what the body grew.
		_sprite.position = Vector2(0.0, -stretch * _drawn_size().y / 2.0)
	_was_walking = walking
	_sprite.scale *= _hurt_shape(delta)
	_lean = lerpf(_lean, direction.x * LEAN if walking else 0.0, minf(1.0, LEAN_RATE * delta))
	var angle := _tilt_angle(delta) + _lean
	_sprite.rotation = angle
	# Turning about the middle swings the feet the other way; this puts them back under it.
	var half_height := _drawn_size().y / 2.0
	_sprite.position += Vector2(sin(angle) * half_height, (1.0 - cos(angle)) * half_height)

	if regen > 0.0 and hp < max_hp:
		heal(regen * delta)

	_invuln_left = maxf(0.0, _invuln_left - delta)
	var blinking := _invuln_left > 0.0 and fmod(_invuln_left, 0.1) < 0.05
	_sprite.modulate = Color(1, 0.45, 0.45) if _invuln_left > INVULN_SECONDS - HIT_FLASH_SECONDS \
		else Color(1, 1, 1, 0.5 if blinking else 1.0)
	# Gold while 今天必须上线 lasts, flickering in its last second.
	if boost_left > 0.0 and (boost_left > 1.0 or fmod(boost_left, 0.2) < 0.1):
		_sprite.modulate = Color(1.0, 0.85, 0.35)
	# Light blue while the 茶水间's lift lasts, flickering in its last two seconds (the hurt flash
	# and the gold above still show through).
	elif rush_left > 0.0 and _invuln_left <= 0.0 and (rush_left > 2.0 or fmod(rush_left, 0.3) < 0.15):
		_sprite.modulate = Color(0.75, 0.95, 1.0)

	if _shake_left > 0.0:
		_shake_left -= delta
		var reach := _shake_strength
		_camera.offset = Vector2(randf_range(-reach, reach), randf_range(-reach, reach)) if _shake_left > 0.0 else Vector2.ZERO

	# The bar flashes while health is low, so it has to be redrawn every frame then.
	if hp > 0.0 and hp / max_hp < Hud.LOW_HP_RATIO:
		_low_hp_clock += delta
		queue_redraw()


## The health bar's fill: green when full, yellow at half, red at the low-health line (the one
## the screen's red edges and the heartbeat start at), and under it flashing against the white
## track, faster the lower it gets.
func _hp_fill_color(ratio: float) -> Color:
	if ratio >= 0.5:
		return Art.YELLOW.lerp(Art.GREEN, (ratio - 0.5) / 0.5)
	if ratio >= Hud.LOW_HP_RATIO:
		return Art.HP_RED.lerp(Art.YELLOW, (ratio - Hud.LOW_HP_RATIO) / (0.5 - Hud.LOW_HP_RATIO))
	var flashes_per_second := lerpf(LOW_HP_FLASH_FAST, LOW_HP_FLASH_SLOW, ratio / Hud.LOW_HP_RATIO)
	return Art.HP_RED if fmod(_low_hp_clock * flashes_per_second, 1.0) < 0.6 else Art.PAPER


func _draw() -> void:
	# In 2.5D the overlay draws the bar, standing (draw_upright). None once down.
	if View25D.live == null and _fall_clock < 0.0:
		_draw_hp_bar(self)


## The health bar just under the feet, on the 2.5D overlay (View25D.UPRIGHT_GROUP).
func draw_upright(view: View25D, canvas: CanvasItem) -> void:
	if _fall_clock >= 0.0:
		return
	var feet := Vector2(0.0, SIZE / 2.0)
	var at := view.over(self, feet)
	if at.is_finite():
		canvas.draw_set_transform(at - feet)
		_draw_hp_bar(canvas)


## On `canvas`, in this node's 2D coordinates (moved by the canvas's draw transform in 2.5D).
func _draw_hp_bar(canvas: CanvasItem) -> void:
	# A pill like the HUD's: white track, a fill coloured by how much health is left, an ink
	# outline over both, and the HP as it is now inside it (just the current value: the bar
	# already shows how full it is). Ink reads on the green, yellow, red and white alike, so the
	# digits need no outline.
	var bar := Rect2(-HP_BAR_SIZE.x / 2.0, SIZE / 2.0 + 2.0, HP_BAR_SIZE.x, HP_BAR_SIZE.y)
	if _bar_track == null:
		_bar_track = _pill_style(Art.PAPER, 0)
		_bar_fill = _pill_style(Art.HP_RED, 0)
		_bar_outline = _pill_style(Color.TRANSPARENT, 2)
		_bar_outline.draw_center = false
	canvas.draw_style_box(_bar_track, bar)
	var ratio := clampf(hp / max_hp, 0.0, 1.0)
	var fill_width := bar.size.x * ratio
	_bar_fill.bg_color = _hp_fill_color(ratio)
	if fill_width > 0.0:
		# Never thinner than it is tall, so the rounded ends stay round as it runs out.
		canvas.draw_style_box(_bar_fill, Rect2(bar.position, Vector2(maxf(fill_width, bar.size.y), bar.size.y)))
	canvas.draw_style_box(_bar_outline, bar)
	var text := str(ceili(hp))
	var font := Art.display_font(900)
	var width := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, HP_FONT_SIZE).x
	var baseline := Vector2(-width / 2.0, bar.get_center().y + HP_FONT_SIZE * DIGIT_HEIGHT / 2.0)
	canvas.draw_string(font, baseline, text, HORIZONTAL_ALIGNMENT_LEFT, -1, HP_FONT_SIZE, Art.INK)


static func _pill_style(color: Color, border: int) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = color
	style.border_color = Art.INK
	style.set_border_width_all(border)
	style.set_corner_radius_all(99)
	style.anti_aliasing = true
	return style


## Turns the camera a quarter turn while the game is drawn sideways on an upright phone
## (Game.apply_orientation), matching the HUD.
func set_screen_turned(turned: bool) -> void:
	_camera.ignore_rotation = not turned
	_camera.rotation = -PI / 2.0 if turned else 0.0


func add_weapon(weapon: Weapon) -> void:
	weapon.game = game
	weapon.player = self
	weapons.append(weapon)
	add_child(weapon)


## The lift's trail: a copy of the sprite as it is now, fading where it stood, and now and then a
## puff of dust behind the heels.
func _tick_rush_trail(direction: Vector2, delta: float) -> void:
	_rush_ghost_left -= delta
	if _rush_ghost_left <= 0.0:
		_rush_ghost_left = RUSH_GHOST_GAP
		var ghost := Sprite2D.new()
		ghost.texture = _sprite.texture
		ghost.scale = _sprite.scale
		ghost.flip_h = _sprite.flip_h
		ghost.offset = _sprite.offset
		ghost.centered = _sprite.centered
		ghost.modulate = Color(RUSH_COLOR, 0.7)
		# Under the player: in the map's own layer, drawn before whatever stands on it.
		ghost.z_index = -1
		get_parent().add_child(ghost)
		ghost.global_position = _sprite.global_position
		var fade := ghost.create_tween()
		fade.tween_property(ghost, "modulate:a", 0.0, RUSH_GHOST_SECONDS)
		fade.tween_callback(ghost.queue_free)
	_rush_dust_left -= delta
	if _rush_dust_left <= 0.0:
		_rush_dust_left = RUSH_DUST_GAP
		Effects.dust(game, position + Vector2(0.0, SIZE * 0.35) - direction * 6.0, -direction)


## Faster by `times` for `seconds` (the 茶水间): a second one starts the time over, it doesn't add up.
func rush(times: float, seconds: float) -> void:
	rush_speed = times
	rush_left = seconds


func get_weapon(weapon_id: String) -> Weapon:
	for weapon in weapons:
		if weapon.id == weapon_id:
			return weapon
	return null


func take_damage(amount: float) -> void:
	if boost_left > 0.0 and hp > 0.0:
		if _immune_note_left <= 0.0:
			_immune_note_left = IMMUNE_NOTE_EVERY
			Effects.callout(game, position + Vector2(randf_range(-20.0, 20.0), 4.0), tr("免疫"), UltimateTimer.SHIELD_COLOR, 14)
		return
	if _invuln_left > 0.0 or hp <= 0.0:
		return
	var lost := minf(hp, maxf(1.0, amount - armor))
	hp -= lost
	_invuln_left = INVULN_SECONDS
	_hurt_left = HURT_GLOW_SECONDS
	Sound.play("hurt")
	shake(SHAKE_SECONDS, 2.0)
	queue_redraw()
	game.perks.on_hurt(lost)
	if hp <= 0.0:
		died.emit()


## Carried along at `carried` (pixels per second) for this frame, on top of walking: a boss's pull,
## the sandstorm's wind. Several add up.
func drift(carried: Vector2) -> void:
	_drift += carried


## Knocked aside by a car or a train: pushed, never hurt. Whether it took (not within
## SHOVE_COOLDOWN of the last one).
func shove(push: Vector2) -> bool:
	if _shove_cooldown > 0.0:
		return false
	_shove_cooldown = SHOVE_COOLDOWN
	_shove += push
	shake(0.12, 2.0)
	_tilt_left = TILT_SECONDS
	_tilt_way = -1.0 if push.x < 0.0 else 1.0
	return true


## Knocked away by a boss whose touch just hurt them (.39, the user's call: a boss walking into
## the player stayed on them, hurting them every INVULN_SECONDS until they died). Unlike a shove
## it comes with every such hit, never held back by SHOVE_COOLDOWN.
func knock_back(push: Vector2) -> void:
	_shove += push
	_tilt_left = TILT_SECONDS
	_tilt_way = -1.0 if push.x < 0.0 else 1.0


## How strongly the screen's edges flash red for a hit just taken: 1 right after it, down to 0.
func hurt_glow() -> float:
	return clampf(_hurt_left / HURT_GLOW_SECONDS, 0.0, 1.0)


## The hurt squash this frame, as a scale on the sprite: flattened, springing back a little
## past its shape, settling. Counts down the red edges' time too.
func _hurt_shape(delta: float) -> Vector2:
	if _hurt_left <= 0.0:
		return Vector2.ONE
	_hurt_left = maxf(0.0, _hurt_left - delta)
	var progress := (HURT_GLOW_SECONDS - _hurt_left) / HURT_SQUASH_SECONDS
	if progress >= 1.0:
		return Vector2.ONE
	var amount := HURT_SQUASH * cos(progress * PI * 1.5) * (1.0 - progress)
	return Vector2(1.0 + amount, 1.0 - amount)


## The body's size as drawn at rest (its art in the SIZE box).
func _drawn_size() -> Vector2:
	return _sprite.texture.get_size() * _base_scale if _sprite.texture != null else Vector2.ONE * SIZE


## Goes down (Game._on_player_died): falls over backwards, the way they aren't facing.
func fall() -> void:
	_fall_clock = 0.0
	_fall_way = 1.0 if _sprite.flip_h else -1.0
	_camera.offset = Vector2.ZERO
	_shake_left = 0.0
	queue_redraw()


## A frame of falling over: about the heel on the falling side, so the body ends lying on the ground
## beside the feet rather than half in it, eased in like something toppling; then a little bounce.
func _tick_fall(delta: float) -> void:
	# Real time: the game around is in slow motion meanwhile.
	var landed_before := _fall_clock >= FALL_SECONDS
	_fall_clock += delta / maxf(Engine.time_scale, 0.01)
	var progress := clampf(_fall_clock / FALL_SECONDS, 0.0, 1.0)
	var angle := _fall_way * PI / 2.0 * progress * progress
	var size := _drawn_size()
	var heel := Vector2(_fall_way * size.x / 2.0, size.y / 2.0)
	_sprite.rotation = angle
	_sprite.scale = Vector2.ONE * _base_scale
	_sprite.position = heel + (-heel).rotated(angle)
	# The killing hit's red flash fades back to its own colours (the rest of _process is skipped).
	_sprite.modulate = Color(1, 0.45, 0.45).lerp(Color.WHITE, clampf(_fall_clock / HIT_FLASH_SECONDS, 0.0, 1.0))
	var bounce := (_fall_clock - FALL_SECONDS) / FALL_BOUNCE_SECONDS
	if bounce > 0.0 and bounce < 1.0:
		_sprite.position.y -= sin(bounce * PI) * 3.0
	# A puff of dust each side as the body hits the ground.
	if not landed_before and _fall_clock >= FALL_SECONDS:
		Effects.dust(game, position + Vector2(_fall_way * size.y / 2.0, size.y / 2.0), Vector2(-_fall_way, 0.0))
		Effects.dust(game, position + Vector2(_fall_way * size.y / 4.0, size.y / 2.0), Vector2(_fall_way, 0.0))


## How far over a shove has tipped the player: out and back upright.
func _tilt_angle(delta: float) -> float:
	if _tilt_left <= 0.0:
		return 0.0
	_tilt_left = maxf(0.0, _tilt_left - delta)
	return _tilt_way * TILT * sin(PI * (1.0 - _tilt_left / TILT_SECONDS))


## Shakes the camera for a moment (`strength` pixels each way).
func shake(seconds: float, strength: float) -> void:
	if seconds >= _shake_left:
		_shake_strength = strength
	_shake_left = maxf(_shake_left, seconds)


func heal(amount: float) -> void:
	hp = minf(max_hp, hp + amount)
	queue_redraw()
