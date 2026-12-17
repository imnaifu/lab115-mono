class_name Snow
extends Control
## Snow over the screen while Season.xmas (0.10.5): FLAKES small six-armed flakes coming down, each
## swaying and turning a little. A decoration, not weather: it touches nothing in the run. One
## Control drawing them all, whose cost doesn't grow with the crowd; where each is comes from the
## clock, so there is nothing to step. Each has a pale blue rim: the lawn and the home screen are too
## light for plain white to show.
##
## Until 0.10.9 they were white dots of radius 1.4–2.8 (the user: 雪不像雪啊，是小圆点？): on the
## home screen's cream only the rim showed, so they read as bubbles.
##
## Every flake is the one small picture (_flake_texture) drawn as a rectangle, which the renderer
## puts into a single draw call. As circles (draw_circle, two a flake) each was a call of its own:
## 88 more a frame, measured, on a frame of about 100.

const FLAKES := 44
## The run's flakes are this share of the home screen's (0.10.9): at full size they were as big as the
## stars to pick up, and hid them and the number on the health bar. At this they cover about what the
## dots did.
const RUN_SCALE := 0.6
const RIM := Color(0.36, 0.61, 1.0, 0.55)
## The flake picture's side in pixels: about the biggest flake's on a phone with three pixels to a
## point.
const TEXTURE_SIZE := 64
## The flake's shape, as shares of an arm's length: half an arm's width, the rim around it, and where
## along the arm its two twigs leave (at 60°) and how long they are.
const ARM_HALF_WIDTH := 0.11
const RIM_WIDTH := 0.12
const TWIG_AT := 0.52
const TWIG_LENGTH := 0.36
## Flakes start this far outside the screen and are gone this far past it, on every side: more than
## the biggest one reaches, so none appears or goes in view.
const OVERSHOOT := 10.0

static var _texture: Texture2D

## Per flake: where it starts (shares of the screen), an arm's length, fall speed, sway width, sway
## speed, sway phase and turning speed (radians a second, either way).
var _flakes: Array[PackedFloat32Array] = []
var _flake_scale := 1.0


func _init(flake_scale := 1.0) -> void:
	_flake_scale = flake_scale
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	# The picture is drawn at half its size and less; without mipmaps the thin arms flicker.
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	# The same sky every time: nothing here is the day's to draw.
	var rng := RandomNumberGenerator.new()
	rng.seed = 1225
	for i in FLAKES:
		_flakes.append(PackedFloat32Array([rng.randf(), rng.randf(), rng.randf_range(4.0, 7.0),
			rng.randf_range(14.0, 34.0), rng.randf_range(4.0, 14.0), rng.randf_range(0.5, 1.3), rng.randf_range(0.0, TAU),
			rng.randf_range(-0.6, 0.6)]))


func _process(_delta: float) -> void:
	if is_visible_in_tree():
		queue_redraw()


func _draw() -> void:
	var seconds := Time.get_ticks_msec() / 1000.0
	var span := size + Vector2(OVERSHOOT, OVERSHOOT) * 2.0
	var picture := _flake_texture()
	for flake in _flakes:
		var at := Vector2(
			fposmod(flake[0] * span.x + sin(seconds * flake[5] + flake[6]) * flake[4], span.x) - OVERSHOOT,
			fposmod(flake[1] * span.y + seconds * flake[3], span.y) - OVERSHOOT)
		# The sway's phase is also the angle it starts at, so they don't all point the same way.
		draw_set_transform(at, flake[6] + seconds * flake[7])
		var reach := flake[2] * _flake_scale * _picture_reach()
		draw_texture_rect(picture, Rect2(-reach, -reach, reach * 2.0, reach * 2.0), false)


## Half the picture's side, in arm lengths: the arm, the round end and rim past its tip, and the
## pixel left clear around them.
static func _picture_reach() -> float:
	return (1.0 + ARM_HALF_WIDTH + RIM_WIDTH) * TEXTURE_SIZE / (TEXTURE_SIZE - 2.0)


## A white flake with RIM around it, soft at the edge, made once.
static func _flake_texture() -> Texture2D:
	if _texture == null:
		# create_empty, not create: the web build's own engine (../engine/build.sh, deprecated=no)
		# has no deprecated API, and with Image.create this script didn't compile there (0.10.5).
		var image := Image.create_empty(TEXTURE_SIZE, TEXTURE_SIZE, false, Image.FORMAT_RGBA8)
		var centre := Vector2(TEXTURE_SIZE, TEXTURE_SIZE) / 2.0
		var arm := TEXTURE_SIZE / 2.0 / _picture_reach()
		var twig_start := Vector2(TWIG_AT * arm, 0.0)
		var twig_end := twig_start + Vector2.from_angle(PI / 3.0) * TWIG_LENGTH * arm
		for y in TEXTURE_SIZE:
			for x in TEXTURE_SIZE:
				var point := Vector2(x + 0.5, y + 0.5) - centre
				# The six arms are one arm turned, and its two sides mirror each other: fold the point
				# onto the one half that has to be measured.
				point = Vector2.from_angle(absf(wrapf(point.angle(), -PI / 6.0, PI / 6.0))) * point.length()
				var distance := minf(
					point.distance_to(Geometry2D.get_closest_point_to_segment(point, Vector2.ZERO, Vector2(arm, 0.0))),
					point.distance_to(Geometry2D.get_closest_point_to_segment(point, twig_start, twig_end)))
				# White inside, the rim's colour between, each edge a pixel soft.
				var pixel := RIM.lerp(Color.WHITE, clampf(ARM_HALF_WIDTH * arm - distance + 0.5, 0.0, 1.0))
				pixel.a *= clampf((ARM_HALF_WIDTH + RIM_WIDTH) * arm - distance + 0.5, 0.0, 1.0)
				image.set_pixel(x, y, pixel)
		image.generate_mipmaps()
		_texture = ImageTexture.create_from_image(image)
	return _texture
