class_name Billboard
extends Node2D
## A billboard on two posts beside the 园区大道 (0.7.0, where the freeways' green signs stood; the
## user: 多加一些大厂特色): a parody ad, the company's icon and name on a coloured band over one line
## in the run's language. Drawn rather than an SVG so the text uses the game font. Sits with its
## posts' feet at the node's origin. View25D photographs it like the other signs.

const FONT_SIZE := 11
const BRAND_SIZE := 8
const BAND := 13.0
const HEIGHT := 38.0
const POST := 24.0
const PADDING := 8.0
const ICON := 10.0
const MIN_WIDTH := 100.0

## The ad's line, already in the run's language (City translates it).
var text := ""
## The company's entry of the map's BRANDS: name, colour and an optional icon or badge.
var brand: Dictionary = {}

static var _board: StyleBoxFlat


## The board's width: the line with PADDING either side, MIN_WIDTH at least (City lines it up by it).
func width() -> float:
	var font := Art.display_font(800)
	return maxf(MIN_WIDTH, font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x + PADDING * 2.0)


## What _draw covers, around the posts' feet (View25D sizes the sign's picture by it): the board
## with its outline, and the posts down to the ground.
func capture_rect() -> Rect2:
	var board_width := width()
	return Rect2(-board_width / 2.0 - 2.0, -POST - HEIGHT - 2.0, board_width + 4.0, POST + HEIGHT + 2.0)


func _draw() -> void:
	var font := Art.display_font(800)
	var board_width := width()
	var board := Rect2(-board_width / 2.0, -POST - HEIGHT, board_width, HEIGHT)
	for post_x in [board.position.x + 16.0, board.end.x - 16.0]:
		draw_line(Vector2(post_x, -POST), Vector2(post_x, 0.0), Art.INK, 2.5)
	draw_style_box(_board_style(), board)
	# The company's band along the top, inside the outline.
	var color: Color = brand.get("color", Art.INK)
	var band := Rect2(board.position + Vector2(2.0, 2.0), Vector2(board.size.x - 4.0, BAND))
	draw_rect(band, color)
	var name_text: String = brand.get("text", "") + brand.get("badge", "")
	var icon_art: String = brand.get("icon", "")
	var name_width := font.get_string_size(name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, BRAND_SIZE).x
	var row_width := name_width + (ICON + 3.0 if icon_art != "" else 0.0)
	var x := band.position.x + (band.size.x - row_width) / 2.0
	var band_baseline := band.position.y + (BAND + font.get_ascent(BRAND_SIZE) - font.get_descent(BRAND_SIZE)) / 2.0
	if icon_art != "":
		# On a white chip, so a dark icon still shows on the company's colour.
		var chip := Rect2(x, band.position.y + (BAND - ICON) / 2.0, ICON, ICON)
		draw_rect(chip.grow(0.5), Color.WHITE)
		draw_texture_rect(Art.texture(icon_art), chip, false)
		x += ICON + 3.0
	draw_string(font, Vector2(x, band_baseline), name_text, HORIZONTAL_ALIGNMENT_LEFT, -1, BRAND_SIZE, Color.WHITE)
	# The line, centred in what's left under the band.
	var below := Rect2(board.position.x, band.end.y, board.size.x, board.end.y - band.end.y)
	var baseline := below.position.y + (below.size.y + font.get_ascent(FONT_SIZE) - font.get_descent(FONT_SIZE)) / 2.0
	draw_string(font, Vector2(below.position.x, baseline), text, HORIZONTAL_ALIGNMENT_CENTER, below.size.x, FONT_SIZE, Art.INK)


static func _board_style() -> StyleBoxFlat:
	if _board == null:
		_board = StyleBoxFlat.new()
		_board.bg_color = Art.PAPER
		_board.border_color = Art.INK
		_board.set_border_width_all(2)
		_board.set_corner_radius_all(3)
		_board.anti_aliasing = true
	return _board
