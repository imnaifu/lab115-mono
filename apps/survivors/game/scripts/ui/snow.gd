class_name Snow
extends Control
## Snow over the screen while Season.xmas (0.10.5): FLAKES small white dots coming down, each
## swaying a little. A decoration, not weather: it touches nothing in the run. One Control drawing
## them all, whose cost doesn't grow with the crowd; where each is comes from the clock, so there
## is nothing to step. Each has a pale blue rim: the lawn and the home screen are too light for
## plain white to show.
##
## Every flake is the one small picture (_flake_texture) drawn as a rectangle, which the renderer
## puts into a single draw call. As circles (draw_circle, two a flake) each was a call of its own:
## 88 more a frame, measured, on a frame of about 100.

const FLAKES := 44
const RIM := Color(0.36, 0.61, 1.0, 0.4)
## The flake picture's side in pixels, and how much of its radius is the rim.
const TEXTURE_SIZE := 24
const RIM_SHARE := 0.28

static var _texture: Texture2D
## Flakes start this far above the screen and are gone this far below it.
const OVERSHOOT := 6.0

## Per flake: where it starts (shares of the screen), its radius, fall speed, sway width, sway
## speed and sway phase.
var _flakes: Array[PackedFloat32Array] = []


func _init() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	# The same sky every time: nothing here is the day's to draw.
	var rng := RandomNumberGenerator.new()
	rng.seed = 1225
	for i in FLAKES:
		_flakes.append(PackedFloat32Array([rng.randf(), rng.randf(), rng.randf_range(1.4, 2.8),
			rng.randf_range(14.0, 34.0), rng.randf_range(4.0, 14.0), rng.randf_range(0.5, 1.3), rng.randf_range(0.0, TAU)]))


func _process(_delta: float) -> void:
	if is_visible_in_tree():
		queue_redraw()


func _draw() -> void:
	var seconds := Time.get_ticks_msec() / 1000.0
	var fall := size.y + OVERSHOOT * 2.0
	for flake in _flakes:
		var at := Vector2(
			fposmod(flake[0] * size.x + sin(seconds * flake[5] + flake[6]) * flake[4], size.x),
			fposmod(flake[1] * fall + seconds * flake[3], fall) - OVERSHOOT)
		# The picture's disc is the flake with its rim around it.
		var radius := flake[2] / (1.0 - RIM_SHARE)
		draw_texture_rect(_flake_texture(), Rect2(at - Vector2(radius, radius), Vector2(radius, radius) * 2.0), false)


## A white disc with RIM around it, soft at the edge, made once.
static func _flake_texture() -> Texture2D:
	if _texture == null:
		# create_empty, not create: the web build's own engine (../engine/build.sh, deprecated=no)
		# has no deprecated API, and with Image.create this script didn't compile there (0.10.5).
		var image := Image.create_empty(TEXTURE_SIZE, TEXTURE_SIZE, false, Image.FORMAT_RGBA8)
		var centre := Vector2(TEXTURE_SIZE, TEXTURE_SIZE) / 2.0
		var outer := TEXTURE_SIZE / 2.0 - 1.0
		var inner := outer * (1.0 - RIM_SHARE)
		for y in TEXTURE_SIZE:
			for x in TEXTURE_SIZE:
				var distance := (Vector2(x + 0.5, y + 0.5) - centre).length()
				# White inside, the rim's colour between, each edge a pixel soft.
				var pixel := RIM.lerp(Color.WHITE, clampf(inner - distance + 0.5, 0.0, 1.0))
				pixel.a *= clampf(outer - distance + 0.5, 0.0, 1.0)
				image.set_pixel(x, y, pixel)
		_texture = ImageTexture.create_from_image(image)
	return _texture
