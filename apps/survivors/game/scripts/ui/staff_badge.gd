class_name StaffBadge
extends VBoxContainer
## The 工牌 (0.8.0, the user: 自选个头像，然后用工牌的形式展示): a lanyard and clip over a white card with a
## blue band (the logo's badge, logo_badge.svg, made a real one), the player's face (Avatar) as its
## photo, their 昵称 and a line or two under it (入职第几天, 工号). On the 个人 page and on 入职 and
## 换头像, where it follows the face being picked.

signal photo_pressed

## The lanyard and clip, drawn like the face as the game runs, in the logo's colours. Since 0.8.11
## (the user: 网页 favicon 和首页的还有个人的工牌都不一样) the logo's own (logo_badge.svg) in its
## units, where the card is 248 across: the loop as wide as there, a little lower, the clip 60 × 44
## hanging over the card's top (LANYARD_OVERLAP). Until then a small flat loop and a
## clip that stopped short of the card; the box keeps the outline's top inside (0.8.10, the user:
## 工牌上面的拉链被截断了).
const LANYARD_SVG := """<svg xmlns="http://www.w3.org/2000/svg" viewBox="176 10 160 160">
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M236 140 L206 74 Q256 18 306 74 L276 140" stroke="#2f3542" stroke-width="22"/>
<path d="M236 140 L206 74 Q256 18 306 74 L276 140" stroke="#5b9cff" stroke-width="10"/>
</g>
<rect x="226" y="118" width="60" height="44" rx="11" fill="#dfe4ea" stroke="#2f3542" stroke-width="7"/>
</svg>"""
## The lanyard picture's width and height as shares of the card's width (its viewBox over 248).
const LANYARD_SHARE := 160.0 / 248.0
## How much of the lanyard picture's height lies over the card: the 8 empty units under the clip
## and 11 of the clip's 44, which cover the top of the band as on the logo.
const LANYARD_OVERLAP := 0.12
const BORDER := 3

static var _lanyard: Texture2D

var _photo: TextureRect
var _photo_size := 0.0
var _name: Label
var _band: Label
var _lines: VBoxContainer
var _width := 0.0
var _code := ""


## A 工牌 `width` across with a photo `photo_size` across.
func _init(width: float, photo_size: float) -> void:
	_width = width
	_photo_size = photo_size
	add_theme_constant_override("separation", 0)
	size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	mouse_filter = Control.MOUSE_FILTER_IGNORE

	# Room above the card for the part of the lanyard that stands clear of it. The lanyard itself is
	# added to the card at the end of _init, see there.
	var lanyard_size := width * LANYARD_SHARE
	var lanyard_overlap := float(roundi(lanyard_size * LANYARD_OVERLAP))
	var headroom := Control.new()
	headroom.custom_minimum_size = Vector2(lanyard_size, lanyard_size - lanyard_overlap)
	headroom.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	headroom.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(headroom)

	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, BORDER, UiKit.RADIUS_LG))
	card.custom_minimum_size.x = width
	add_child(card)
	var inside := VBoxContainer.new()
	inside.add_theme_constant_override("separation", 0)
	inside.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(inside)

	# The band: the game's name in white on the logo's blue, the card's top corners rounded.
	var band_style := UiKit.box(Art.BLUE, Art.INK, 0, 0, Vector4(10, 6, 10, 6))
	band_style.corner_radius_top_left = UiKit.RADIUS_LG - BORDER
	band_style.corner_radius_top_right = UiKit.RADIUS_LG - BORDER
	band_style.border_width_bottom = BORDER
	var band := UiKit.panel(band_style)
	inside.add_child(band)
	var game_name := UiKit.label("大厂幸存者", 13 if width >= 180.0 else 11, "heavy", Art.PAPER)
	game_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	band.add_child(game_name)
	_band = game_name

	var margins := MarginContainer.new()
	margins.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side: String in ["left", "right", "top", "bottom"]:
		margins.add_theme_constant_override("margin_" + side, _margin())
	inside.add_child(margins)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 4)
	column.mouse_filter = Control.MOUSE_FILTER_IGNORE
	margins.add_child(column)

	# The photo: the face on its background, a frame drawn over it; tapping it is 换头像's way in.
	var frame := Control.new()
	frame.custom_minimum_size = Vector2(photo_size, photo_size)
	frame.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	frame.mouse_filter = Control.MOUSE_FILTER_STOP
	frame.gui_input.connect(func(event: InputEvent) -> void:
		# A touch comes as a mouse click too (the project's emulate_mouse_from_touch).
		if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
			photo_pressed.emit())
	column.add_child(frame)
	_photo = TextureRect.new()
	_photo.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_photo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_photo.stretch_mode = TextureRect.STRETCH_SCALE
	_photo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(_photo)
	var outline := Panel.new()
	outline.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	outline.mouse_filter = Control.MOUSE_FILTER_IGNORE
	outline.add_theme_stylebox_override("panel", UiKit.box(Color.TRANSPARENT, Art.INK, BORDER, roundi(photo_size * Avatar.CORNER)))
	frame.add_child(outline)

	column.add_child(UiKit.gap(4))
	_name = UiKit.label("", 18 if width >= 180.0 else 15, "heavy", Art.INK)
	_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_name.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	column.add_child(_name)
	_lines = VBoxContainer.new()
	_lines.add_theme_constant_override("separation", 0)
	_lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(_lines)

	# The lanyard, hung on the card's top edge and standing up out of it. The card's last child, so
	# it is drawn after the band and its clip covers the band's top, as on the logo. Until 0.10.4 it
	# sat above the card with z_index 1 for that, which also put it over every page opened on top
	# of the badge's own (the user's screenshot: the lanyard across the 云存档 page).
	# `hook` takes the card's whole rect (the card's style has no padding), which leaves the
	# lanyard free of the card's layout to be placed by its anchors.
	var hook := Control.new()
	hook.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(hook)
	var lanyard := TextureRect.new()
	lanyard.texture = _lanyard_texture()
	lanyard.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	lanyard.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	lanyard.mouse_filter = Control.MOUSE_FILTER_IGNORE
	lanyard.anchor_left = 0.5
	lanyard.anchor_right = 0.5
	lanyard.offset_left = -lanyard_size / 2.0
	lanyard.offset_right = lanyard_size / 2.0
	lanyard.offset_top = lanyard_overlap - lanyard_size
	lanyard.offset_bottom = lanyard_overlap
	hook.add_child(lanyard)


## Shows the face in `code` as the photo.
func set_face(code: String) -> void:
	if code == _code:
		return
	_code = code
	_photo.texture = Avatar.texture(code, Avatar.pixels_for(_photo_size))


## The company on the band (0.9.0, Companies: a real 工牌 says whose it is), the game's name for
## a player without one.
func set_company(company_name: String) -> void:
	_band.text = company_name if company_name != "" else tr("大厂幸存者")
	_band.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_band.remove_theme_font_size_override("font_size")
	_band.add_theme_font_size_override("font_size", 13 if _width >= 180.0 else 11)
	# The band's own padding is 10 a side.
	UiKit.shrink_within(_band, _width - 20.0 - BORDER * 2.0, 9)


## The 昵称, or `placeholder` in grey while there is none.
func set_person(display_name: String, placeholder: String = "") -> void:
	var shown := display_name if display_name != "" else tr(placeholder)
	_name.text = shown
	_name.add_theme_color_override("font_color", Art.INK if display_name != "" else Art.INK_MUTED)
	_name.remove_theme_font_size_override("font_size")
	_name.add_theme_font_size_override("font_size", 18 if _width >= 180.0 else 15)
	UiKit.shrink_within(_name, _inner_width(), 11)


## The small lines under the name (already translated, with numbers in them). On a small 工牌 (the
## 个人 page's since 0.8.2) a line too wide for it breaks at its " · " and, still too wide, shrinks.
func set_lines(lines: Array) -> void:
	for child in _lines.get_children():
		child.queue_free()
	for line: String in lines:
		var parts := [line]
		if _text_width(line) > _inner_width() and line.contains(" · "):
			parts = line.split(" · ")
		for part: String in parts:
			var shown := UiKit.label(part, _line_size(), "muted")
			shown.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			shown.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			UiKit.shrink_within(shown, _inner_width(), 9)
			_lines.add_child(shown)


func _line_size() -> int:
	return 12 if _width >= 180.0 else 11


## How wide `text` draws as one of the small lines.
func _text_width(text: String) -> float:
	var probe := UiKit.label(text, _line_size(), "muted")
	var width := UiKit.text_width(probe)
	probe.free()
	return width


## The room inside the card's border and margins, for the name and the lines.
func _inner_width() -> float:
	return _width - _margin() * 2.0 - BORDER * 2.0


## The card's inner margin: tighter on a small 工牌.
func _margin() -> int:
	return 12 if _width >= 150.0 else 8


static func _lanyard_texture() -> Texture2D:
	if _lanyard == null:
		var image := Image.new()
		image.load_svg_from_string(LANYARD_SVG, 3.0)
		_lanyard = ImageTexture.create_from_image(image)
	return _lanyard
