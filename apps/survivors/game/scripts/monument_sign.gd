class_name MonumentSign
extends Node2D
## A company's low stone sign on a campus lawn by the road (0.7.0, the user: 多加一些大厂特色): its
## icon and name on a pale slab on a grey plinth, the building's number under them ("12 号楼" /
## "Bldg 12"). Drawn rather than an SVG so the text uses the game font. Sits with its foot at the
## node's origin; walked through, like the street signs. View25D photographs it like the other signs.

const FONT_SIZE := 12
const NUMBER_SIZE := 9
const HEIGHT := 32.0
const PLINTH := 5.0
const PADDING := 8.0
const ICON := 13.0
const STONE := Color("efe9dc")
const PLINTH_COLOR := Color("a9b3c4")

## The company's entry of the map's BRANDS: name, colour and an optional icon or badge.
var brand: Dictionary = {}
## The building's number, already in the run's language (City).
var building := ""

static var _slab: StyleBoxFlat


## What _draw covers, around its foot (View25D sizes the sign's picture by it).
func capture_rect() -> Rect2:
	var slab_width := _width()
	return Rect2(-slab_width / 2.0 - 4.0, -PLINTH - HEIGHT - 1.0, slab_width + 8.0, PLINTH + HEIGHT + 1.0)


func _draw() -> void:
	var font := Art.display_font(800)
	var slab_width := _width()
	var plinth := Rect2(-slab_width / 2.0 - 3.0, -PLINTH, slab_width + 6.0, PLINTH)
	draw_rect(plinth, PLINTH_COLOR)
	draw_rect(plinth, Art.INK, false, 1.5)
	var slab := Rect2(-slab_width / 2.0, -PLINTH - HEIGHT, slab_width, HEIGHT)
	draw_style_box(_slab_style(), slab)
	var name_text: String = brand.get("text", "") + brand.get("badge", "")
	var icon_art: String = brand.get("icon", "")
	var name_width := font.get_string_size(name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x
	var row_width := name_width + (ICON + 3.0 if icon_art != "" else 0.0)
	var x := -row_width / 2.0
	var baseline := slab.position.y + 5.0 + font.get_ascent(FONT_SIZE)
	if icon_art != "":
		draw_texture_rect(Art.texture(icon_art), Rect2(x, baseline - font.get_ascent(FONT_SIZE) + 0.5, ICON, ICON), false)
		x += ICON + 3.0
	draw_string(font, Vector2(x, baseline), name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE, brand.get("color", Art.INK))
	var number_baseline := slab.end.y - 5.0
	draw_string(font, Vector2(slab.position.x, number_baseline), building, HORIZONTAL_ALIGNMENT_CENTER, slab.size.x, NUMBER_SIZE, Art.INK_MUTED)


## The slab's width: the wider of the name row and the number, with PADDING either side.
func _width() -> float:
	var font := Art.display_font(800)
	var name_text: String = brand.get("text", "") + brand.get("badge", "")
	var name_width := font.get_string_size(name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x
	if brand.get("icon", "") != "":
		name_width += ICON + 3.0
	var number_width := font.get_string_size(building, HORIZONTAL_ALIGNMENT_LEFT, -1, NUMBER_SIZE).x
	return maxf(name_width, number_width) + PADDING * 2.0


static func _slab_style() -> StyleBoxFlat:
	if _slab == null:
		_slab = StyleBoxFlat.new()
		_slab.bg_color = STONE
		_slab.border_color = Art.INK
		_slab.set_border_width_all(2)
		_slab.corner_radius_top_left = 5
		_slab.corner_radius_top_right = 5
		_slab.anti_aliasing = true
	return _slab
