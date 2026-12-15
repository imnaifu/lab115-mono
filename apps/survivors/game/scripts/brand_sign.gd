class_name BrandSign
extends Node2D
## A company's sign on a roof (0.8.14, the user: 能做一下高清大厂 logo 加到楼顶吗 → 加上文字呀 →
## logo 就和大厂类似，大厂是文字): the parody company's name as a wordmark in the colours of the
## company it mocks, on a plate, with an icon beside it for the few whose mark is a picture.
## The name uses the game font, so this is drawn here rather than baked into an SVG. Sits with
## the plate's foot at the node's origin. View25D photographs it like the other signs.
##
## The first roof signs (0.7.0–0.8.10) went in 0.8.11 for being blurry (the user: 大厂那些标都去掉，
## 分辨率太低了): their icons were 16 px textures. Words are drawn at the screen's own sharpness,
## and the icons here from 256 px textures.

## Everything is drawn DETAIL times as big and scaled back down (the user: 还是很模糊): Godot makes
## a letter's picture at the font size asked for, and View25D's photograph and the screen then
## stretch it (3 pixels to a world pixel on a phone), so letters asked for at 14 came out soft.
## The sizes below are in those bigger units.
const DETAIL := 4.0
const FONT_SIZE := 56
const HEIGHT := 84.0
const PADDING := 24.0
const ICON := 60.0
const GAP := 12.0
const BORDER := 8
const CORNER := 20

## An entry of the map's BRANDS (City.brand_entry): `text`, `color`, an optional `badge` (a second
## word in a box of the colour), and `sign`, how the wordmark looks: `plate` and `ink` (the board's
## and the letters' colours; paper and `color` without), `letters` (a colour for each letter in
## turn), `icon` (art drawn before the name), `smile` (a curve of that colour under the name).
var brand: Dictionary

static var _plates := {}


func _draw() -> void:
	var font := Art.display_font(800)
	var look: Dictionary = brand.get("sign", {})
	var text: String = brand["text"]
	var ink: Color = look.get("ink", brand["color"])
	var letters: Array = look.get("letters", [])
	var badge: String = brand.get("badge", "")
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE / DETAIL)
	var plate := Rect2(-_width(font) / 2.0, -HEIGHT, _width(font), HEIGHT)
	draw_style_box(_plate_style(look.get("plate", Art.PAPER)), plate)
	var x := plate.position.x + PADDING
	if look.has("icon"):
		draw_texture_rect(Art.texture(look["icon"]), Rect2(x, plate.position.y + (HEIGHT - ICON) / 2.0, ICON, ICON), false)
		x += ICON + GAP
	# Centres the text's ink between ascent and descent rather than on the baseline.
	var baseline := plate.position.y + (HEIGHT + font.get_ascent(FONT_SIZE) - font.get_descent(FONT_SIZE)) / 2.0
	var text_from := x
	for i in text.length():
		var letter := text[i]
		draw_string(font, Vector2(x, baseline), letter, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE,
			letters[i % letters.size()] if not letters.is_empty() else ink)
		x += font.get_string_size(letter, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x
	if look.has("smile"):
		draw_arc(Vector2((text_from + x) / 2.0, baseline - 36.0), 44.0, PI * 0.3, PI * 0.7, 16, look["smile"], 6.5, true)
	if badge != "":
		x += 8.0
		var badge_width := font.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x + 20.0
		draw_rect(Rect2(x, plate.position.y + 14.0, badge_width, HEIGHT - 28.0), ink)
		draw_string(font, Vector2(x + 10.0, baseline), badge, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE, Color.WHITE)


## The plate's width in the bigger units (DETAIL): the letters one by one, as _draw lays them.
func _width(font: Font) -> float:
	var look: Dictionary = brand.get("sign", {})
	var text: String = brand["text"]
	var width := PADDING * 2.0
	for i in text.length():
		width += font.get_string_size(text[i], HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x
	if look.has("icon"):
		width += ICON + GAP
	var badge: String = brand.get("badge", "")
	if badge != "":
		width += 8.0 + font.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x + 20.0 + 8.0 - PADDING
	return width


## What _draw covers, around the plate's foot (View25D sizes the picture by it).
func capture_rect() -> Rect2:
	var width := _width(Art.display_font(800)) / DETAIL
	var height := HEIGHT / DETAIL
	return Rect2(-width / 2.0 - 1.0, -height - 1.0, width + 2.0, height + 2.0)


static func _plate_style(color: Color) -> StyleBoxFlat:
	if not _plates.has(color):
		var style := StyleBoxFlat.new()
		style.bg_color = color
		style.border_color = Art.INK
		style.set_border_width_all(BORDER)
		style.set_corner_radius_all(CORNER)
		style.anti_aliasing = true
		_plates[color] = style
	return _plates[color]
