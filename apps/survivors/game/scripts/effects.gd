class_name Effects
extends RefCounted
## Short-lived visual feedback: damage numbers, hit sparks, dust, death puffs and pops,
## lightning strikes, blast rings, bombs going off (a boss's 定点 shapes), the melee weapons'
## lashes and stabs, and short callouts over the world. (The laser pointer's sweep is drawn by
## SwingWeapon itself, as it follows the player; until .62 the PRD roll shed paper scraps.)

const MAX_DAMAGE_NUMBERS := 40
## Hits at least this hard get a bigger, yellow number.
const BIG_HIT := 30.0
## Kills popping at once; past that a kill only puffs (a bomb going off in a crowd).
const MAX_DEATH_POPS := 24
const DEATH_POP_GROUP := "death_pop"
## A bomb's scorch mark sits on the ground: over the town and the stars, under everyone.
const SCORCH_Z := -3

static var _fade_ramp: Gradient
static var _dot: GradientTexture2D


static func damage_number(game: Game, at: Vector2, amount: float) -> void:
	var texts := floating_text(game)
	# Capped because the aura and lightning can land dozens of hits per second.
	if texts.entries.size() >= MAX_DAMAGE_NUMBERS:
		return
	var big := amount >= BIG_HIT
	var entry := FloatingText.Entry.new()
	entry.text = str(roundi(amount))
	entry.font_size = 13 if big else 10
	entry.color = Art.YELLOW if big else Color.WHITE
	entry.outline = 4
	# The middle of the Label each was until 0.5.12: 32 wide and 14 tall (18 for a big one; as tall
	# as its font where that's taller), its corner at (-16, -22) from the hit, a little jitter.
	var tall := maxf(18.0 if big else 14.0, FloatingText.font().get_height(entry.font_size))
	entry.start = at + Vector2(randf_range(-4, 4), -22.0 + tall / 2.0)
	entry.rise = 10.0
	entry.rise_seconds = 0.45
	entry.fade_at = 0.25
	entry.fade_seconds = 0.2
	# Pops in oversized and settles, so a hit lands with a beat instead of a number appearing.
	entry.pop = 1.8 if big else 1.5
	texts.add(entry)


## The game's one node drawing every damage number and callout (FloatingText).
static func floating_text(game: Game) -> FloatingText:
	var layer := game.number_layer.get_node_or_null(^"FloatingText") as FloatingText
	if layer == null:
		layer = FloatingText.new()
		layer.name = "FloatingText"
		# In 2.5D the view draws them over the 3D picture (View25D._draw_numbers).
		layer.drawn_here = game.view_25d == null
		game.number_layer.add_child(layer)
	return layer


## A white star where a hit landed, bigger for a heavy one.
static func spark(game: Game, at: Vector2, big: bool) -> void:
	_bursts(game).add(Bursts.SPARK, at, randf() * TAU, 1.4 if big else 1.0)


## A little cloud of dust kicked up behind something knocked along `direction`.
static func dust(game: Game, at: Vector2, direction: Vector2) -> void:
	_bursts(game).add(Bursts.DUST, at, direction.angle(), 1.0)


## Speed lines thrown out along `direction` from a heavy impact (a train).
static func streaks(game: Game, at: Vector2, direction: Vector2) -> void:
	_bursts(game).add(Bursts.STREAKS, at, direction.angle(), 1.0)


## The game's one node drawing every spark, dust cloud and streak: hits come dozens a second,
## too many for a node each.
static func _bursts(game: Game) -> Bursts:
	var layer := game.effect_layer.get_node_or_null(^"Bursts") as Bursts
	if layer == null:
		layer = Bursts.new()
		layer.name = "Bursts"
		game.effect_layer.add_child(layer)
	return layer


## A killed enemy's last beat: a copy of it flashes white and swells back into its own colours,
## then squashes flat into the ground and fades, so a kill reads as more than the sprite blinking
## out. (Left white throughout, a few kills together read as a cloud.) A boss takes longer.
static func death_pop(game: Game, sprite: Sprite2D, at: Vector2, boss: bool) -> void:
	if game.get_tree().get_node_count_in_group(DEATH_POP_GROUP) >= MAX_DEATH_POPS:
		return
	var corpse := Sprite2D.new()
	corpse.texture = sprite.texture
	corpse.flip_h = sprite.flip_h
	corpse.offset = sprite.offset
	corpse.position = at + sprite.position
	corpse.scale = sprite.scale
	corpse.modulate = Enemy.FLASH_COLOR
	corpse.add_to_group(DEATH_POP_GROUP)
	game.effect_layer.add_child(corpse)
	var base := sprite.scale
	var swell := 1.5 if boss else 1.3
	var seconds := 0.3 if boss else 0.15
	# Squashed towards its feet rather than its middle, as if pressed into the ground.
	var feet := corpse.position.y + sprite.texture.get_height() * base.y / 2.0
	var tween := corpse.create_tween()
	tween.tween_property(corpse, "scale", base * swell, seconds * 0.35).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
	tween.parallel().tween_property(corpse, "modulate", Color.WHITE, seconds * 0.35)
	tween.tween_property(corpse, "scale", Vector2(base.x * swell * 1.2, 0.0), seconds * 0.65).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	tween.parallel().tween_property(corpse, "position:y", feet, seconds * 0.65).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	tween.parallel().tween_property(corpse, "modulate", Color(1, 1, 1, 0), seconds * 0.65)
	tween.tween_callback(corpse.queue_free)


static func poof(game: Game, at: Vector2, color: Color) -> void:
	if _fade_ramp == null:
		_fade_ramp = Gradient.new()
		_fade_ramp.set_color(0, Color.WHITE)
		_fade_ramp.set_color(1, Color(1, 1, 1, 0))
	var particles := CPUParticles2D.new()
	particles.position = at
	particles.texture = _dot_texture()
	particles.one_shot = true
	particles.amount = 8
	particles.lifetime = 0.35
	particles.explosiveness = 1.0
	particles.spread = 180.0
	particles.gravity = Vector2.ZERO
	particles.initial_velocity_min = 25.0
	particles.initial_velocity_max = 60.0
	particles.damping_min = 80.0
	particles.damping_max = 120.0
	particles.scale_amount_min = 0.25
	particles.scale_amount_max = 0.45
	particles.color = color
	particles.color_ramp = _fade_ramp
	particles.finished.connect(particles.queue_free)
	game.effect_layer.add_child(particles)
	particles.emitting = true


## A cloud pops up above the target and drops a bolt on it.
static func lightning(game: Game, target: Vector2, cloud_art: String) -> void:
	var top := target + Vector2(randf_range(-10, 10), -70)
	var cloud := Art.sprite(cloud_art, 26.0)
	cloud.position = top
	game.effect_layer.add_child(cloud)

	var points := PackedVector2Array([top + Vector2(0, 6)])
	var point := points[0]
	# Jagged segments down to the target.
	for step in 5:
		point = point.lerp(target, 1.0 / (5 - step)) + Vector2(randf_range(-6, 6), 0)
		points.append(point)
	points[points.size() - 1] = target
	# A dark stroke under a yellow one gives the bolt the same outline as the drawings.
	var outline := _bolt_line(points, 5.0, Art.INK)
	var core := _bolt_line(points, 2.5, Art.YELLOW)
	game.effect_layer.add_child(outline)
	game.effect_layer.add_child(core)

	for node: CanvasItem in [cloud, outline, core]:
		var tween := node.create_tween()
		tween.tween_interval(0.12)
		tween.tween_property(node, "modulate:a", 0.0, 0.2)
		tween.tween_callback(node.queue_free)
	poof(game, target, Art.YELLOW)


## A blast's reach: a ring at `radius` from the first frame, fading, with a fainter wave running
## out to it, so the player sees how far one reached the moment it hits (the perks' blasts, bombs,
## the screensaver's corner, boss shockwaves). Until .39 the ring grew out from a third of the
## radius as it faded, so a blast that hurt everything at once showed only its middle when it hit.
static func ring(game: Game, at: Vector2, radius: float, color: Color) -> void:
	var blast := BlastRing.new()
	blast.position = at
	blast.radius = radius
	blast.color = color
	game.effect_layer.add_child(blast)


## The screensaver's corner blast (0.8.17, the user: 这个动画效果明显一点): three thick waves running
## from the corner at `at` right across the screen (`reach`, its diagonal), over the small ring
## there. The blast itself lands at once on everything on the screen (the HUD's flash shows that);
## the waves say where it came from.
static func corner_wave(game: Game, at: Vector2, reach: float, color: Color) -> void:
	var wave := CornerWave.new()
	wave.position = at
	wave.reach = reach
	wave.color = color
	game.effect_layer.add_child(wave)


## A bomb going off at `at` (.46: a boss's 定点 shape, BossAttack.impacts; the user wanted a bombing
## where only a red flash and a ring had been): an Explosion over everything, inside `radius` so it
## shows what it reached, and a Scorch left on the ground under it.
static func explosion(game: Game, at: Vector2, radius: float) -> void:
	var blast := Explosion.new()
	blast.position = at
	blast.radius = radius
	game.effect_layer.add_child(blast)
	var scorch := Scorch.new()
	scorch.position = at
	scorch.radius = radius
	scorch.z_index = SCORCH_Z
	game.add_child(scorch)


## A lash or stab: a white bar from `at` along `direction`, `length` long and `width` wide.
static func lash(game: Game, at: Vector2, direction: Vector2, length: float, width: float) -> void:
	var swing := Swoosh.new()
	swing.position = at
	swing.angle = direction.angle()
	swing.reach = length
	swing.width = width
	game.effect_layer.add_child(swing)


## A word or two popping up over the world and drifting up (屏保 hitting a corner, every job's
## trash talk, a car's 砰).
static func callout(game: Game, at: Vector2, text: String, color: Color, size: int = 13) -> void:
	var entry := FloatingText.Entry.new()
	entry.text = text
	entry.font_size = size
	entry.color = color
	entry.outline = 5
	# The middle of the Label each was until 0.5.12: 18 tall (or as tall as its font), its top 30
	# above `at`, centred across.
	entry.start = at + Vector2(0.0, -30.0 + maxf(18.0, FloatingText.font().get_height(size)) / 2.0)
	entry.rise = 16.0
	entry.rise_seconds = 0.8
	entry.fade_at = 0.5
	entry.fade_seconds = 0.3
	floating_text(game).add(entry)


## The promotion's light before a level-up's cards (0.6.0, Game.LEVEL_UP_GLOW_SECONDS): a gold ring
## closing in on the player with sparkles drawn in from around it, then a flash as they land.
## `timer` is the game's standing still meanwhile (Game.freeze), which the light keeps time with.
static func level_up_glow(game: Game, timer: SceneTreeTimer) -> void:
	if timer == null:
		return
	var glow := LevelUpGlow.new()
	glow.game = game
	glow.timer = timer
	glow.seconds = Game.LEVEL_UP_GLOW_SECONDS
	game.effect_layer.add_child(glow)


## The game's one node for the stars' trails as they fly in and the glint as each is picked up
## (0.6.0, PickupGlints): a magnet pulls in hundreds at once.
static func pickup_glints(game: Game) -> PickupGlints:
	var layer := game.effect_layer.get_node_or_null(^"PickupGlints") as PickupGlints
	if layer == null:
		layer = PickupGlints.new()
		layer.name = "PickupGlints"
		layer.game = game
		game.effect_layer.add_child(layer)
	return layer


## A four-pointed star like a hit's spark (Bursts._draw_spark), `reach` from its middle to a point.
static func draw_sparkle(canvas: CanvasItem, at: Vector2, reach: float, fill: Color, alpha: float) -> void:
	var star := PackedVector2Array()
	for point in 8:
		var length := reach if point % 2 == 0 else reach * 0.35
		star.append(at + Vector2.from_angle(TAU * point / 8.0) * length)
	canvas.draw_colored_polygon(star, Color(fill, alpha))
	star.append(star[0])
	canvas.draw_polyline(star, Color(Art.INK, alpha), 1.2, true)


## Damage numbers and callouts, all drawn by this one node (0.5.12): until then each was a Label
## with its own LabelSettings and Tween, about 30 µs to make, and a bomb in a crowd or the aura
## makes dozens at once. Each rises, pops and fades the way those tweens moved it. In 2.5D this
## node is hidden and View25D draws `entries` over the 3D picture instead.
class FloatingText:
	extends Node2D

	## One number or callout: what it says and how, where its middle started and how it moves.
	class Entry:
		var text := ""
		var font_size := 13
		var color := Color.WHITE
		## The ink outline's width.
		var outline := 4
		var start := Vector2.ZERO
		## How far it rises, over how long (easing out).
		var rise := 0.0
		var rise_seconds := 1.0
		## When it starts fading out (seconds old), and over how long.
		var fade_at := 0.0
		var fade_seconds := 0.2
		## How big it starts, settling to 1 over POP_SECONDS with an overshoot (1: no pop).
		var pop := 1.0
		var age := 0.0
		## Where its middle is now, how big and how opaque (_process).
		var middle := Vector2.ZERO
		var scale := 1.0
		var alpha := 1.0
		## From its middle to where its text starts on the baseline, measured once (add).
		var text_offset := Vector2.ZERO

	const POP_SECONDS := 0.1

	var entries: Array[Entry] = []
	## False in 2.5D, where View25D draws the entries.
	var drawn_here := true
	## Whether anything was drawn last frame, so the last one fading still clears.
	var _drawn := false

	static func font() -> Font:
		return Art.display_font(900)

	func add(entry: Entry) -> void:
		var used := font()
		var width := used.get_string_size(entry.text, HORIZONTAL_ALIGNMENT_LEFT, -1, entry.font_size).x
		# Centred across, and the ink centred between ascent and descent, as View25D drew a Label.
		entry.text_offset = Vector2(-width / 2.0, (used.get_ascent(entry.font_size) - used.get_descent(entry.font_size)) / 2.0)
		entry.middle = entry.start
		entry.scale = entry.pop
		entries.append(entry)

	func _process(delta: float) -> void:
		var kept := 0
		for entry in entries:
			entry.age += delta
			if entry.age >= maxf(entry.rise_seconds, entry.fade_at + entry.fade_seconds):
				continue
			# The easings the tweens used: out-quadratic for the rise, out-back (an overshoot) for
			# the pop, linear for the fade.
			var risen := minf(entry.age / entry.rise_seconds, 1.0)
			entry.middle.y = entry.start.y - entry.rise * risen * (2.0 - risen)
			if entry.pop != 1.0:
				var settled := minf(entry.age / POP_SECONDS, 1.0) - 1.0
				entry.scale = lerpf(entry.pop, 1.0, settled * settled * (2.70158 * settled + 1.70158) + 1.0)
			entry.alpha = 1.0 - clampf((entry.age - entry.fade_at) / entry.fade_seconds, 0.0, 1.0)
			# Kept in order, packed to the front: the ones done drop off the end below.
			entries[kept] = entry
			kept += 1
		entries.resize(kept)
		if drawn_here and (_drawn or kept > 0):
			queue_redraw()
		_drawn = kept > 0

	func _draw() -> void:
		for entry in entries:
			draw_set_transform(entry.middle, 0.0, Vector2.ONE * entry.scale)
			draw_entry(self, entry)
		draw_set_transform(Vector2.ZERO)

	## An entry centred on the canvas's origin (its transform set to where and how big it goes):
	## the ink outline, then the fill, both as faded as it is.
	static func draw_entry(canvas: CanvasItem, entry: Entry) -> void:
		var used := font()
		canvas.draw_string_outline(used, entry.text_offset, entry.text, HORIZONTAL_ALIGNMENT_LEFT, -1, entry.font_size,
			entry.outline, Color(Art.INK, Art.INK.a * entry.alpha))
		canvas.draw_string(used, entry.text_offset, entry.text, HORIZONTAL_ALIGNMENT_LEFT, -1, entry.font_size,
			Color(entry.color, entry.color.a * entry.alpha))


## Hit sparks, dust clouds and impact streaks, all drawn by this one node: each is a kind, a
## spot, an angle, a size and an age.
class Bursts:
	extends Node2D

	const SPARK := 0
	const DUST := 1
	const STREAKS := 2
	const LIFETIMES := [0.12, 0.35, 0.22]
	## The oldest go first past this many, so a bomb in a crowd can't pile up hundreds.
	const MAX_BURSTS := 80
	const DUST_COLOR := Color("d9d2c3")

	var _kinds := PackedInt32Array()
	var _spots := PackedVector2Array()
	var _angles := PackedFloat32Array()
	var _sizes := PackedFloat32Array()
	var _ages := PackedFloat32Array()
	## Whether anything was drawn last frame, so the last one fading still clears.
	var _drawn := false

	func add(kind: int, at: Vector2, angle: float, size: float) -> void:
		if _kinds.size() >= MAX_BURSTS:
			_remove(0)
		_kinds.append(kind)
		_spots.append(at)
		_angles.append(angle)
		_sizes.append(size)
		_ages.append(0.0)

	func _process(delta: float) -> void:
		for i in range(_kinds.size() - 1, -1, -1):
			_ages[i] += delta
			if _ages[i] >= LIFETIMES[_kinds[i]]:
				_remove(i)
		if _drawn or not _kinds.is_empty():
			queue_redraw()
		_drawn = not _kinds.is_empty()

	func _remove(index: int) -> void:
		_kinds.remove_at(index)
		_spots.remove_at(index)
		_angles.remove_at(index)
		_sizes.remove_at(index)
		_ages.remove_at(index)

	func _draw() -> void:
		for i in _kinds.size():
			var progress: float = _ages[i] / LIFETIMES[_kinds[i]]
			match _kinds[i]:
				SPARK:
					_draw_spark(_spots[i], _angles[i], _sizes[i], progress)
				DUST:
					_draw_dust(_spots[i], _angles[i], progress)
				STREAKS:
					_draw_streaks(_spots[i], _angles[i], progress)

	## A four-pointed star, inked like the drawings, growing a little as it fades.
	func _draw_spark(at: Vector2, angle: float, size: float, progress: float) -> void:
		var reach := 7.0 * size * (0.8 + 0.5 * progress)
		var star := PackedVector2Array()
		for point in 8:
			var length := reach if point % 2 == 0 else reach * 0.3
			star.append(at + Vector2.from_angle(angle + TAU * point / 8.0) * length)
		var alpha := 1.0 - progress * progress
		draw_colored_polygon(star, Color(1, 1, 1, alpha))
		star.append(star[0])
		draw_polyline(star, Color(Art.INK, alpha), 1.2, true)

	## Three soft puffs behind whatever was knocked, drifting back and spreading.
	func _draw_dust(at: Vector2, angle: float, progress: float) -> void:
		for puff in 3:
			var heading := Vector2.from_angle(angle + PI + (puff - 1) * 0.7)
			var center := at + heading * (4.0 + 10.0 * progress) + Vector2(0.0, 4.0)
			draw_circle(center, 2.5 + 3.0 * progress, Color(DUST_COLOR, 0.8 * (1.0 - progress)))

	## Three inked lines fanned out along the impact, racing outwards and shrinking.
	func _draw_streaks(at: Vector2, angle: float, progress: float) -> void:
		for line in 3:
			var heading := Vector2.from_angle(angle + (line - 1) * 0.35)
			var start := at + heading * (8.0 + 26.0 * progress)
			var finish := start + heading * 16.0 * (1.0 - progress)
			draw_line(start, finish, Art.INK, 4.0, true)
			draw_line(start, finish, Art.PAPER, 2.0, true)


## A lash or stab: drawn once, fading over SECONDS.
class Swoosh:
	extends Node2D

	const SECONDS := 0.15

	var angle := 0.0
	var reach := 50.0
	var width := 12.0
	var _age := 0.0

	func _process(delta: float) -> void:
		_age += delta
		if _age >= SECONDS:
			queue_free()
			return
		modulate.a = 1.0 - _age / SECONDS
		queue_redraw()

	func _draw() -> void:
		var along := Vector2.from_angle(angle)
		var side := along.orthogonal() * width / 2.0
		var tip := along * reach
		var bar := PackedVector2Array([side, tip + side * 0.4, tip - side * 0.4, -side])
		draw_colored_polygon(bar, Color(1, 1, 1, 0.85))
		bar.append(side)
		draw_polyline(bar, Art.INK, 2.0, true)


class BlastRing:
	extends Node2D

	const SECONDS := 0.3

	var radius := 40.0
	var color := Color.WHITE
	var _age := 0.0

	func _process(delta: float) -> void:
		_age += delta
		if _age >= SECONDS:
			queue_free()
			return
		queue_redraw()

	func _draw() -> void:
		var progress := _age / SECONDS
		var fade := 1.0 - progress
		draw_circle(Vector2.ZERO, radius, Color(color, 0.22 * fade))
		draw_arc(Vector2.ZERO, radius, 0.0, TAU, 40, Color(color, 0.9 * fade), 2.5, true)
		# The wave reaches the ring in the first 40% of the time, never past it.
		var wave := minf(progress / 0.4, 1.0)
		if wave < 1.0:
			draw_arc(Vector2.ZERO, radius * (0.4 + 0.6 * wave), 0.0, TAU, 40, Color(color, 0.5 * (1.0 - wave)), 2.0, true)


## Effects.corner_wave: waves a little behind one another, each thinning and fading as it runs out.
class CornerWave:
	extends Node2D

	const SECONDS := 0.55
	const WAVES := 3
	## How far behind the one before each wave starts, as a share of SECONDS.
	const LAG := 0.18

	var reach := 400.0
	var color := Color.WHITE
	var _age := 0.0

	func _process(delta: float) -> void:
		_age += delta
		if _age >= SECONDS:
			queue_free()
			return
		queue_redraw()

	func _draw() -> void:
		for i in WAVES:
			var progress := (_age / SECONDS - LAG * i) / (1.0 - LAG * (WAVES - 1))
			if progress <= 0.0 or progress >= 1.0:
				continue
			# Fast out of the corner, slowing as it crosses the screen.
			var eased := 1.0 - (1.0 - progress) * (1.0 - progress)
			var fade := 1.0 - progress
			draw_arc(Vector2.ZERO, reach * eased, 0.0, TAU, 96, Color(Color.WHITE, 0.55 * fade), 14.0 * fade + 4.0, true)
			draw_arc(Vector2.ZERO, reach * eased, 0.0, TAU, 96, Color(color, 0.95 * fade), 8.0 * fade + 2.0, true)


## A bomb going off (Effects.explosion): a white flash filling it, a fireball swelling and cooling
## from yellow through orange to red round a white-hot core, smoke puffing up and inked bits flung
## out, all inside `radius`.
class Explosion:
	extends Node2D

	const SECONDS := 0.6
	const FLASH_SECONDS := 0.07
	## The share of the time the fireball burns.
	const FIRE_SHARE := 0.55
	const PUFFS := 5
	const BITS := 7
	const FIRE_HOT := Color("ffe9a6")
	const FIRE_ORANGE := Color("ff8a3d")

	var radius := 30.0
	var _age := 0.0
	## Each puff of smoke: its offset from the middle (x, y) and its size as a share of the radius (z).
	var _puffs: Array[Vector3] = []
	var _bits := PackedFloat32Array()

	func _ready() -> void:
		for i in PUFFS:
			var offset := Vector2.from_angle(randf() * TAU) * radius * randf_range(0.1, 0.4)
			_puffs.append(Vector3(offset.x, offset.y, randf_range(0.25, 0.4)))
		for i in BITS:
			_bits.append(TAU * (i + randf() * 0.7) / BITS)

	func _process(delta: float) -> void:
		_age += delta
		if _age >= SECONDS:
			queue_free()
			return
		queue_redraw()

	func _draw() -> void:
		var progress := _age / SECONDS
		# Smoke under the fire, swelling and drifting up a little, fading the whole time.
		for puff in _puffs:
			draw_circle(Vector2(puff.x, puff.y - radius * 0.2 * progress), radius * puff.z * (0.7 + 0.7 * progress),
				Color(Art.INK, 0.4 * (1.0 - progress)))
		var fire := progress / FIRE_SHARE
		if fire < 1.0:
			var swell := 1.0 - pow(1.0 - fire, 3.0)
			var heat := Art.YELLOW.lerp(FIRE_ORANGE, minf(fire * 2.0, 1.0)).lerp(Art.BOSS_RED, maxf(fire * 2.0 - 1.0, 0.0))
			draw_circle(Vector2.ZERO, radius * (0.5 + 0.45 * swell), Color(heat, 0.9 * (1.0 - fire)))
			draw_circle(Vector2.ZERO, radius * (0.3 + 0.2 * swell), Color(FIRE_HOT, 0.95 * pow(1.0 - fire, 2.0)))
		# Bits of whatever it hit, flung fast to the edge, slowing.
		var travel := radius * 0.9 * (1.0 - pow(1.0 - progress, 2.0))
		for heading in _bits:
			var bit := Vector2.from_angle(heading) * travel
			draw_circle(bit, 2.2, Color(Art.INK, 1.0 - progress))
			draw_circle(bit, 1.3, Color(FIRE_ORANGE, 1.0 - progress))
		if _age < FLASH_SECONDS:
			draw_circle(Vector2.ZERO, radius * 0.95, Color(Color.WHITE, 0.8 * (1.0 - _age / FLASH_SECONDS)))


## The dark mark a bomb leaves on the ground (Effects.explosion), fading.
class Scorch:
	extends Node2D

	const SECONDS := 1.2

	var radius := 30.0
	var _age := 0.0

	func _process(delta: float) -> void:
		_age += delta
		if _age >= SECONDS:
			queue_free()
			return
		queue_redraw()

	func _draw() -> void:
		var fade := 1.0 - _age / SECONDS
		draw_circle(Vector2.ZERO, radius * 0.75, Color(Art.INK, 0.28 * fade))
		draw_circle(Vector2.ZERO, radius * 0.45, Color(Art.INK, 0.2 * fade))


static func _bolt_line(points: PackedVector2Array, width: float, color: Color) -> Line2D:
	var line := Line2D.new()
	line.points = points
	line.width = width
	line.default_color = color
	line.joint_mode = Line2D.LINE_JOINT_ROUND
	line.begin_cap_mode = Line2D.LINE_CAP_ROUND
	line.end_cap_mode = Line2D.LINE_CAP_ROUND
	return line


## A soft-edged white disc for particles, so puffs are round dots instead of square pixels.
static func _dot_texture() -> GradientTexture2D:
	if _dot == null:
		var gradient := Gradient.new()
		gradient.offsets = PackedFloat32Array([0.0, 0.8, 1.0])
		gradient.colors = PackedColorArray([Color.WHITE, Color.WHITE, Color(1, 1, 1, 0)])
		_dot = GradientTexture2D.new()
		_dot.gradient = gradient
		_dot.fill = GradientTexture2D.FILL_RADIAL
		_dot.fill_from = Vector2(0.5, 0.5)
		_dot.fill_to = Vector2(1.0, 0.5)
		_dot.width = 16
		_dot.height = 16
	return _dot


## The promotion's light (Effects.level_up_glow): the game stands still meanwhile (Game.freeze), so it
## runs on that wait's timer (real time, as the frames step: in step with the cards coming up), and
## goes on through the level-up's pause to free itself. In 2D it draws
## itself round the player; in 2.5D over the player's card on the overlay (View25D.UPRIGHT_GROUP),
## the ring square to the screen like a halo.
class LevelUpGlow:
	extends Node2D

	## The ring's radius at the start and as it closes; how far the sparkles start out.
	const RING_FROM := 52.0
	const RING_TO := 14.0
	const SPARKLES := 8
	## The share of the time spent closing in; the rest is the flash.
	const CLOSING := 0.7
	## How far the flash's ring spreads.
	const BURST_TO := 44.0

	var game: Game
	var timer: SceneTreeTimer
	var seconds := 0.35
	var _angles := PackedFloat32Array()

	func _ready() -> void:
		process_mode = Node.PROCESS_MODE_ALWAYS
		# Evenly round, each nudged a little (cosmetic: the global random, not the run's).
		for i in SPARKLES:
			_angles.append(TAU * i / SPARKLES + randf_range(-0.25, 0.25))
		if game.view_25d != null:
			add_to_group(View25D.UPRIGHT_GROUP)

	func _progress() -> float:
		return 1.0 - timer.time_left / seconds

	func _process(_delta: float) -> void:
		if _progress() >= 1.0:
			queue_free()
			return
		if game.view_25d == null:
			position = game.player.position
			queue_redraw()

	func _draw() -> void:
		if game.view_25d == null:
			_draw_glow(self, Vector2.ZERO)

	func draw_upright(view: View25D, canvas: CanvasItem) -> void:
		# The middle of the player's body, standing.
		var at := view.over(game.player, Vector2.ZERO)
		if at.is_finite():
			_draw_glow(canvas, at)

	func _draw_glow(canvas: CanvasItem, at: Vector2) -> void:
		var progress := _progress()
		if progress >= 1.0:
			return
		if progress < CLOSING:
			var closing := progress / CLOSING
			var eased := closing * closing * (3.0 - 2.0 * closing)
			var alpha := clampf(closing / 0.25, 0.0, 1.0)
			var radius := lerpf(RING_FROM, RING_TO, eased)
			canvas.draw_arc(at, radius, 0.0, TAU, 48, Color(Art.INK, alpha), 5.0, true)
			canvas.draw_arc(at, radius, 0.0, TAU, 48, Color(Art.BRAND, alpha), 3.0, true)
			# Drawn in, gathering speed, swirling a little on the way.
			var pulled := closing * closing
			for angle in _angles:
				var spot := at + Vector2.from_angle(angle + pulled * 1.2) * lerpf(RING_FROM * 1.15, 4.0, pulled)
				Effects.draw_sparkle(canvas, spot, lerpf(6.0, 3.5, pulled), Art.BRAND, alpha)
			return
		var burst := (progress - CLOSING) / (1.0 - CLOSING)
		var spread := 1.0 - (1.0 - burst) * (1.0 - burst)
		var fade := 1.0 - burst
		canvas.draw_circle(at, lerpf(RING_TO, 4.0, burst), Color(Art.PAPER, 0.85 * fade))
		canvas.draw_arc(at, lerpf(RING_TO, BURST_TO, spread), 0.0, TAU, 48, Color(Art.BRAND, fade), 3.0, true)


## The stars' trails as they fly to the player, and a glint at the player as each is picked up
## (Effects.pickup_glints). In 2D it draws in world pixels (it stays at the effect layer's origin);
## in 2.5D on the overlay over the cards (View25D.UPRIGHT_GROUP), from each one's card.
class PickupGlints:
	extends Node2D

	## A trail's length at full pull (TRAIL_FULL_SPEED and over); shorter while it gathers speed.
	const TRAIL_LENGTH := 14.0
	const TRAIL_FULL_SPEED := 300.0
	const TRAIL_WIDTH := 3.0
	## From the star's middle, so the trail starts behind it rather than across it.
	const TRAIL_GAP := 4.0
	## Past this many flying at once (a magnet), the rest go without.
	const MAX_TRAILS := 60
	const GLINT_SECONDS := 0.2
	## Glints at once: a magnet's stars arrive dozens a second, and past a few they'd only blur.
	const MAX_GLINTS := 8

	var game: Game
	## Each glint: where, relative to the player (they move on), and how old.
	var _glint_offsets := PackedVector2Array()
	var _glint_ages := PackedFloat32Array()
	var _drawn := false

	func _ready() -> void:
		if game.view_25d != null:
			add_to_group(View25D.UPRIGHT_GROUP)

	## A star picked up `offset` from the player.
	func collected(offset: Vector2) -> void:
		if _glint_ages.size() >= MAX_GLINTS:
			return
		_glint_offsets.append(offset)
		_glint_ages.append(0.0)

	func _process(delta: float) -> void:
		for i in range(_glint_ages.size() - 1, -1, -1):
			_glint_ages[i] += delta
			if _glint_ages[i] >= GLINT_SECONDS:
				_glint_ages.remove_at(i)
				_glint_offsets.remove_at(i)
		if game.view_25d != null:
			return
		var busy := not _glint_ages.is_empty() or _any_flying()
		if busy or _drawn:
			queue_redraw()
		_drawn = busy

	func _any_flying() -> bool:
		for pickup in game.pickups:
			if pickup.pull_speed() > 0.0:
				return true
		return false

	## How long a trail is behind a pickup pulled at `speed`.
	static func trail_length(speed: float) -> float:
		return clampf(speed / TRAIL_FULL_SPEED, 0.0, 1.0) * TRAIL_LENGTH

	func _draw() -> void:
		if game.view_25d != null:
			return
		var player_at := game.player.position
		var drawn := 0
		for pickup in game.pickups:
			var length := trail_length(pickup.pull_speed())
			if length < 1.0:
				continue
			var away := (pickup.position - player_at).normalized()
			_draw_trail(self, pickup.position + away * TRAIL_GAP, away, length)
			drawn += 1
			if drawn >= MAX_TRAILS:
				break
		for i in _glint_ages.size():
			_draw_glint(self, player_at + _glint_offsets[i], _glint_ages[i] / GLINT_SECONDS)

	func draw_upright(view: View25D, canvas: CanvasItem) -> void:
		var player_at := view.over(game.player, Vector2.ZERO)
		if not player_at.is_finite():
			return
		var drawn := 0
		for pickup in game.pickups:
			var length := trail_length(pickup.pull_speed())
			if length < 1.0:
				continue
			var head := view.over(pickup, Vector2.ZERO)
			if not head.is_finite():
				continue
			# Flying straight at the player, so on screen too it comes from the side away from them.
			var away := (head - player_at).normalized()
			_draw_trail(canvas, head + away * TRAIL_GAP, away, length)
			drawn += 1
			if drawn >= MAX_TRAILS:
				break
		for i in _glint_ages.size():
			_draw_glint(canvas, player_at + Vector2(_glint_offsets[i].x, 0.0), _glint_ages[i] / GLINT_SECONDS)

	## Gold at the star fading out to nothing at the tail, tapering to a point.
	static func _draw_trail(canvas: CanvasItem, head: Vector2, away: Vector2, length: float) -> void:
		var side := away.orthogonal() * TRAIL_WIDTH / 2.0
		canvas.draw_polygon(PackedVector2Array([head + side, head - side, head + away * length]),
			PackedColorArray([Color(Art.BRAND, 0.9), Color(Art.BRAND, 0.9), Color(Art.BRAND, 0.0)]))

	## A white ring spreading and a small gold sparkle shrinking, both fading.
	static func _draw_glint(canvas: CanvasItem, at: Vector2, progress: float) -> void:
		var fade := 1.0 - progress
		canvas.draw_arc(at, lerpf(3.0, 12.0, 1.0 - fade * fade), 0.0, TAU, 24, Color(Art.PAPER, fade), 2.0, true)
		Effects.draw_sparkle(canvas, at, 5.0 * fade + 1.0, Art.BRAND, fade)
