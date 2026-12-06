extends SceneTree
## Renders assets/splash.png, which the web export writes out as index.png: the link preview
## picture (the 官网's og:image; the Dockerfile copies it to the site root too). The boot splash
## that once showed it is off (project.godot's boot_splash/show_image). Since 0.5.8 it is the
## logo's badge and the name over a few of the cast (until then the cast alone, no name). Drawn
## at SCALE times the layout below to stay sharp.
##
## It sets text, which needs a renderer: run it without --headless (the window can sit off screen).
##
##   godot --path . --position -4000,-4000 -s tools/render_splash.gd

const SIZE := Vector2i(600, 340)
const SCALE := 3
## [art, frame height in px, feet position]: the cast along the bottom, the badge's programmer
## being the one in the middle of it all.
const CAST := [
	["palm", 120, Vector2(46, 326)], ["palm", 104, Vector2(556, 322)],
	["bug", 46, Vector2(150, 326)], ["ping", 42, Vector2(210, 318)],
	["meeting", 48, Vector2(270, 328)], ["ghost404", 50, Vector2(330, 322)],
	["mail", 44, Vector2(390, 328)], ["techdebt", 50, Vector2(450, 326)],
]
const BADGE_HEIGHT := 176
const TITLE_SIZE := 64
const TAGLINE := "躲开 Bug、会议和 Deadline，看你能撑多久"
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
	_viewport.add_child(page)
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
	words.add_child(_heading("硅谷幸存者", TITLE_SIZE * SCALE))
	words.add_child(UiKit.gap(8 * SCALE))
	var english := UiKit.kicker("SILICON VALLEY SURVIVORS", Art.INK_MUTED, 15 * SCALE)
	english.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	words.add_child(english)
	words.add_child(UiKit.gap(12 * SCALE))
	words.add_child(UiKit.label(TAGLINE, 17 * SCALE, "muted"))


func _process(_delta: float) -> bool:
	_frames += 1
	# A few frames for the containers to lay out and the viewport to draw.
	if _frames == 4:
		_viewport.get_texture().get_image().save_png("res://assets/splash.png")
		print("wrote assets/splash.png")
		quit()
	return false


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
