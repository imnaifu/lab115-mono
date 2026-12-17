extends SceneTree
## Renders assets/splash.png, which tools/export_web.sh copies out as index.png (the Godot export
## did, from project.godot's boot_splash/image, until 0.8.4): the link preview picture (the 官网's
## og:image; the Dockerfile copies it to the site root too). The boot splash that once showed it
## is off (project.godot's boot_splash/show_image), and the game doesn't pack it. Since 0.5.8 it is the
## logo's badge and the name over a few of the cast (until then the cast alone, no name). Drawn
## at SCALE times the layout below to stay sharp.
##
## It sets text, which needs a renderer: run it on the virtual screen, which writes the picture
## into OUT_DIR (--out; assets/splash.png without it), then copy that over assets/splash.png:
##
##   tools/godot_xvfb.sh OUT_DIR -s tools/render_splash.gd -- --out=/out/splash.png

const SIZE := Vector2i(600, 340)
const SCALE := 3
## [art, frame height in px, feet position]: the cast along the bottom, the badge's programmer
## being the one in the middle of it all.
const CAST := [
	["bug", 46, Vector2(150, 326)], ["ping", 42, Vector2(210, 318)],
	["meeting", 48, Vector2(270, 328)], ["ghost404", 50, Vector2(330, 322)],
	["mail", 44, Vector2(390, 328)], ["techdebt", 50, Vector2(450, 326)],
]
## soco-st's office block at both ends (0.7.1, the user: 图都做; two palms until then, gone from
## the map in 0.7.0): [height, feet position, mirrored], the left one turned to face the middle.
const OFFICES := [[100, Vector2(66, 330), true], [100, Vector2(536, 330), false]]
const BADGE_HEIGHT := 176
const TITLE_SIZE := 64
const TAGLINE := "躲开 Bug、会议和 Deadline，加班也要拿高分"
## The band the badge and the name are centred in, clear of the cast.
const BRAND_TOP := 26
const BRAND_HEIGHT := 200

var _viewport: SubViewport
var _frames := 0


func _initialize() -> void:
	_viewport = SubViewport.new()
	_viewport.size = SIZE * SCALE
	_viewport.transparent_bg = false
	# Not shown in any container, so it has to be told to draw.
	_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(_viewport)
	var page := ColorRect.new()
	page.color = Art.PAPER_SOFT
	page.size = SIZE * SCALE
	# The game's theme, for its fonts: without it the tagline's Chinese came from the system's
	# fonts on a Mac and was missing on the virtual screen, which has none (0.7.1).
	page.theme = UiKit.build_theme()
	_viewport.add_child(page)
	for office: Array in OFFICES:
		var block := _office(office[0], office[2])
		var block_feet: Vector2 = office[1] * SCALE
		block.position = block_feet - Vector2(block.size.x / 2.0, block.size.y)
		page.add_child(block)
	for member: Array in CAST:
		var picture := _art(member[0], member[1])
		var feet: Vector2 = member[2] * SCALE
		picture.position = feet - Vector2(picture.size.x / 2.0, picture.size.y)
		page.add_child(picture)

	var band := CenterContainer.new()
	band.position = Vector2(0, BRAND_TOP * SCALE)
	band.size = Vector2(SIZE.x, BRAND_HEIGHT) * SCALE
	page.add_child(band)
	var brand := HBoxContainer.new()
	brand.add_theme_constant_override("separation", 26 * SCALE)
	band.add_child(brand)
	var badge := _art("logo_badge", BADGE_HEIGHT)
	badge.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	brand.add_child(badge)
	var words := VBoxContainer.new()
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.add_theme_constant_override("separation", 0)
	brand.add_child(words)
	words.add_child(_heading("大厂幸存者", TITLE_SIZE * SCALE))
	words.add_child(UiKit.gap(8 * SCALE))
	var english := UiKit.kicker("TECH SURVIVORS", Art.INK_MUTED, 15 * SCALE)
	english.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	words.add_child(english)
	words.add_child(UiKit.gap(12 * SCALE))
	words.add_child(UiKit.label(TAGLINE, 17 * SCALE, "muted"))


func _process(_delta: float) -> bool:
	_frames += 1
	# A few frames for the containers to lay out and the viewport to draw.
	if _frames == 4:
		var out := "res://assets/splash.png"
		for argument in OS.get_cmdline_user_args():
			if argument.begins_with("--out="):
				out = argument.trim_prefix("--out=")
		_viewport.get_texture().get_image().save_png(out)
		print("wrote ", out)
		quit()
	return false


## soco-st's office block (Art.ILLUSTRATION_DIR) `height` tall, flipped if `mirrored`.
func _office(height: float, mirrored: bool) -> TextureRect:
	var image := Image.load_from_file(Art.ILLUSTRATION_DIR + "office_campus.png")
	if mirrored:
		image.flip_x()
	var picture := TextureRect.new()
	picture.texture = ImageTexture.create_from_image(image)
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT
	picture.size = Vector2(height * image.get_width() / float(image.get_height()), height) * SCALE
	return picture


## An SVG from assets/art rasterised at its drawn size (not the imported texture, which is only
## 256 px tall and would blur at SCALE).
func _art(art_name: String, height: float) -> TextureRect:
	var svg := FileAccess.get_file_as_string("res://assets/art/%s.svg" % art_name)
	var probe := Image.new()
	probe.load_svg_from_string(svg, 1.0)
	var image := Image.new()
	image.load_svg_from_string(svg, height * SCALE / probe.get_height())
	var picture := TextureRect.new()
	picture.texture = ImageTexture.create_from_image(image)
	picture.custom_minimum_size = image.get_size()
	picture.size = image.get_size()
	return picture


## The name on the highlighter stroke, as the home screen draws it (Hud._heading).
func _heading(text: String, font_size: int) -> Control:
	var holder := MarginContainer.new()
	holder.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var backdrop := Control.new()
	holder.add_child(backdrop)
	var bar := Panel.new()
	bar.add_theme_stylebox_override("panel", UiKit.box(Art.BRAND, Color.TRANSPARENT, 0, 3 * SCALE))
	bar.anchor_right = 1.0
	bar.anchor_top = 1.0
	bar.anchor_bottom = 1.0
	bar.offset_left = -font_size * 0.15
	bar.offset_right = font_size * 0.15
	bar.offset_bottom = -font_size * 0.12
	bar.offset_top = bar.offset_bottom - font_size * 0.36
	backdrop.add_child(bar)
	# Ink by hand: no theme here, and a bare Label's default is white.
	holder.add_child(UiKit.label(text, font_size, "display", Art.INK))
	return holder
