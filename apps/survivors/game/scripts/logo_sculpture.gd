class_name LogoSculpture
extends Node2D
## A company's big logo standing on a campus lawn (0.8.2, the user: 多一点大厂 logo): its icon, about
## as tall as a person, on a plinth in the company's colour with its name on it in white, like the
## ones by a campus's front door. A company with a badge instead of an icon (LinkedOut) stands as
## the badge, a rounded square with its word in it. Drawn rather than an SVG so the name uses the
## game font. Sits with its foot at the node's origin; walked through, like the stone signs.
## View25D photographs it like the other signs.

const ICON := 40.0
const PLINTH := 15.0
const PADDING := 7.0
const FONT_SIZE := 10
const BADGE_SIZE := 17

## The company's entry of the map's BRANDS (City.brand_entry: its name in the run's language).
var brand: Dictionary = {}


## What _draw covers, around its foot (View25D sizes the sign's picture by it).
func capture_rect() -> Rect2:
	var plinth_width := _width()
	return Rect2(-plinth_width / 2.0 - 2.0, -PLINTH - ICON - 4.0, plinth_width + 4.0, PLINTH + ICON + 4.0)


func _draw() -> void:
	var font := Art.display_font(800)
	var color: Color = brand.get("color", Art.INK)
	var plinth_width := _width()
	var plinth := Rect2(-plinth_width / 2.0, -PLINTH, plinth_width, PLINTH)
	draw_rect(plinth, color)
	draw_rect(plinth, Art.INK, false, 2.0)
	var name_text: String = brand.get("text", "") + brand.get("badge", "")
	var baseline := plinth.position.y + (PLINTH + font.get_ascent(FONT_SIZE) - font.get_descent(FONT_SIZE)) / 2.0
	draw_string(font, Vector2(plinth.position.x, baseline), name_text, HORIZONTAL_ALIGNMENT_CENTER, plinth.size.x, FONT_SIZE, Color.WHITE)
	var logo := Rect2(-ICON / 2.0, -PLINTH - ICON - 2.0, ICON, ICON)
	var icon_art: String = brand.get("icon", "")
	if icon_art != "":
		draw_texture_rect(Art.texture(icon_art), logo, false)
		return
	# A badge: the word in a square of the company's colour.
	var square := StyleBoxFlat.new()
	square.bg_color = color
	square.border_color = Art.INK
	square.set_border_width_all(2)
	square.set_corner_radius_all(7)
	square.anti_aliasing = true
	draw_style_box(square, logo)
	var badge: String = brand.get("badge", "")
	var badge_baseline := logo.get_center().y + (font.get_ascent(BADGE_SIZE) - font.get_descent(BADGE_SIZE)) / 2.0
	draw_string(font, Vector2(logo.position.x, badge_baseline), badge, HORIZONTAL_ALIGNMENT_CENTER, logo.size.x, BADGE_SIZE, Color.WHITE)


## The plinth's width: the name with PADDING either side, and never narrower than the logo.
func _width() -> float:
	var font := Art.display_font(800)
	var name_text: String = brand.get("text", "") + brand.get("badge", "")
	return maxf(font.get_string_size(name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x + PADDING * 2.0, ICON + 8.0)
