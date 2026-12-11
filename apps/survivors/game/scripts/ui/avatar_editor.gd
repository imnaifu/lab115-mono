class_name AvatarEditor
extends VBoxContainer
## Picking a face for the 工牌 (0.8.0, the user: 支持发型切换，眼镜，嘴巴这种，简单的头像拼接): a row of
## kinds (发型, 发色, 脸型 …) and, under it, every choice of the one picked, each tile the whole face
## with that choice, so it's clear what it changes. On 入职 and on 换头像 (Hud), which show the face
## on a 工牌 beside it and keep it on 入职 / 保存.

signal changed(code: String)
## Another kind's choices shown (Hud keeps it, to show the same after a redraw).
signal kind_picked(kind: String)

## The kinds in the order offered, with their names. 发型 first: it changes a face the most.
const CATEGORIES := [
	["hair", "发型"], [Avatar.HAIR, "发色"], ["face", "脸型"], ["eyes", "眼睛"], ["eyebrows", "眉毛"],
	["nose", "鼻子"], ["mouth", "嘴巴"], ["glasses", "眼镜"], ["beard", "胡子"], ["accessories", "配饰"],
	["details", "脸上"], [Avatar.BACK, "底色"],
]
const TILE := 64.0
const GAP := 8

var code := ""
## The kind whose choices are shown.
var kind := "hair"
var _chips: HBoxContainer
var _grid: GridContainer
var _scroll: ScrollContainer


## Starting on `start_code`, the kind `start_kind` shown (kept by Hud across a redraw).
func _init(start_code: String, start_kind: String = "hair") -> void:
	code = start_code
	kind = start_kind
	add_theme_constant_override("separation", 8)
	size_flags_vertical = Control.SIZE_EXPAND_FILL
	size_flags_horizontal = Control.SIZE_EXPAND_FILL

	var chip_scroll := ScrollContainer.new()
	chip_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	chip_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	chip_scroll.custom_minimum_size.y = 36
	add_child(chip_scroll)
	_chips = HBoxContainer.new()
	_chips.add_theme_constant_override("separation", 6)
	chip_scroll.add_child(_chips)

	_scroll = ScrollContainer.new()
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(_scroll)
	_grid = GridContainer.new()
	_grid.add_theme_constant_override("h_separation", GAP)
	_grid.add_theme_constant_override("v_separation", GAP)
	_grid.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_scroll.add_child(_grid)
	_scroll.resized.connect(_fit_columns)
	_build_chips()
	_build_grid()


## A new random face (随机), shown and said.
func randomize_face() -> void:
	var rng := RandomNumberGenerator.new()
	rng.randomize()
	_set_code(Avatar.encode(Avatar.random_look(rng)))
	_build_grid()


func _set_code(value: String) -> void:
	code = value
	changed.emit(code)


func _build_chips() -> void:
	for child in _chips.get_children():
		child.queue_free()
	for category: Array in CATEGORIES:
		var chip_kind: String = category[0]
		var picked := chip_kind == kind
		var chip := Button.new()
		chip.text = tr(category[1])
		chip.focus_mode = Control.FOCUS_ALL
		chip.custom_minimum_size = Vector2(0, 34)
		chip.add_theme_font_override("font", Art.font(700))
		chip.add_theme_font_size_override("font_size", 13)
		var style := UiKit.box(Art.BRAND if picked else Art.PAPER, Art.INK if picked else Art.LINE, UiKit.OUTLINE, UiKit.PILL, Vector4(14, 4, 14, 4))
		for state: String in ["normal", "hover", "pressed", "focus", "hover_pressed"]:
			chip.add_theme_stylebox_override(state, style)
		for state: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
			chip.add_theme_color_override(state, Art.INK)
		chip.pressed.connect(func() -> void:
			if kind == chip_kind:
				return
			kind = chip_kind
			kind_picked.emit(kind)
			_build_chips()
			_build_grid()
			_scroll.scroll_vertical = 0)
		_chips.add_child(chip)


## Every choice of the kind picked: the whole face with it (a swatch for the colours).
func _build_grid() -> void:
	for child in _grid.get_children():
		child.queue_free()
	var look := Avatar.parse(code)
	var pixels := Avatar.pixels_for(TILE)
	for index in Avatar.count(kind):
		var tried := look.duplicate()
		tried[kind] = index
		var tried_code := Avatar.encode(tried)
		var picked := int(look.get(kind, 0)) == index
		var tile := Button.new()
		tile.custom_minimum_size = Vector2(TILE, TILE)
		tile.focus_mode = Control.FOCUS_ALL
		var style := UiKit.box(Art.BRAND_SOFT if picked else Art.PAPER, Art.INK if picked else Art.LINE, UiKit.OUTLINE_HEAVY if picked else UiKit.OUTLINE, UiKit.RADIUS_MD)
		for state: String in ["normal", "hover", "pressed", "focus", "hover_pressed"]:
			tile.add_theme_stylebox_override(state, style)
		_grid.add_child(tile)
		if kind == Avatar.HAIR or kind == Avatar.BACK:
			var colours: Array = Avatar.HAIR_COLORS if kind == Avatar.HAIR else Avatar.BACKS
			var swatch := UiKit.panel(UiKit.box(Color(colours[index]), Art.INK, UiKit.OUTLINE, UiKit.PILL))
			swatch.mouse_filter = Control.MOUSE_FILTER_IGNORE
			swatch.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
			for side: String in ["left", "top", "right", "bottom"]:
				swatch.set("offset_" + side, 14.0 if side in ["left", "top"] else -14.0)
			tile.add_child(swatch)
		else:
			var face := TextureRect.new()
			face.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
			face.offset_left = 4
			face.offset_top = 4
			face.offset_right = -4
			face.offset_bottom = -4
			face.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			face.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			face.mouse_filter = Control.MOUSE_FILTER_IGNORE
			tile.add_child(face)
			Avatar.show_in(face, tried_code, pixels, Avatar.VIEW_PHOTO, false)
		tile.pressed.connect(func() -> void:
			if code == tried_code:
				return
			_set_code(tried_code)
			_restyle_grid())
	_fit_columns()


## Moves the picked frame to the tile now picked, leaving the drawn faces as they are.
func _restyle_grid() -> void:
	var picked := int(Avatar.parse(code).get(kind, 0))
	var tiles := _grid.get_children()
	for index in tiles.size():
		var on := index == picked
		var style := UiKit.box(Art.BRAND_SOFT if on else Art.PAPER, Art.INK if on else Art.LINE, UiKit.OUTLINE_HEAVY if on else UiKit.OUTLINE, UiKit.RADIUS_MD)
		for state: String in ["normal", "hover", "pressed", "focus", "hover_pressed"]:
			(tiles[index] as Button).add_theme_stylebox_override(state, style)


func _fit_columns() -> void:
	var width := _scroll.size.x
	if width <= 0.0:
		return
	_grid.columns = maxi(3, floori((width + GAP) / (TILE + GAP)))
