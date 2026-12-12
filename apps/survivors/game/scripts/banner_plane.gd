class_name BannerPlane
extends Node2D
## A little plane crossing the sky, towing a banner (0.7.0, the user: 多加一些大厂特色): the map's
## BANNERS in turn, in the run's language. Scenery only, nothing touches it. Since 0.8.11 it is
## what brings the parcels (the user: 广告飞机取消，快递就用广告那个飞机，带横幅的，然后扔快递下来): City
## sends one for each parcel that's due (City.send_parcel) instead of one at 0:45 and every 80
## seconds; it comes in at the screen's right edge, crosses to the left at SPEED screen pixels a
## second whatever the player does (it's far up: the sky moves with the camera), and lets the
## parcel go (`on_drop`) once it is over the spot the parcel falls from (`drop_from`), at the
## latest as it leaves; City frees it once the banner is off the left edge (tick). It flies a
## little above that spot (DROP_BELOW), easing up or down as the player moves (CLIMB), between
## SKY_TOP and SKY_BOTTOM of the way down the screen. Flying over the ground in 2.5D, its far side
## seen narrower, it crossed in about three seconds, too quick to read.
## In 2D it draws itself, over everything (Game.effect_layer, kept on the player); in 2.5D it's
## drawn on the overlay (View25D.UPRIGHT_GROUP), over the cards.

const SPEED := 95.0
## banner_plane.svg drawn this wide; the rope from its tail to the banner, and the banner's height.
const PLANE_WIDTH := 48.0
const ROPE := 20.0
const CLOTH_HEIGHT := 18.0
const CLOTH_PADDING := 9.0
const FONT_SIZE := 11
## How far down the screen it may fly (clear of the HUD's top rows, SKY_SHARE until 0.8.11), past
## either edge it starts and ends, how far over the parcel's spot it flies, and how fast it eases
## up or down to that (screen pixels a second).
const SKY_TOP := 0.14
const SKY_BOTTOM := 0.6
const MARGIN := 20.0
const DROP_BELOW := 50.0
const CLIMB := 40.0

## The banner's line, already in the run's language (City).
var text := ""
var _game: Game
var _clock := 0.0
## Screen pixels flown since it came in.
var _flown := 0.0
## The parcel it brings (0.8.11): the world point its fall starts from, what lets it go, and
## whether it has; and the plane's height on the screen (screen pixels from the top).
var _drop_from := Vector2.ZERO
var _on_drop := Callable()
var _dropped := true
var _sky_y := -1.0


func _ready() -> void:
	add_to_group(View25D.UPRIGHT_GROUP)


func start(game: Game, banner: String, drop_from: Vector2, on_drop: Callable) -> void:
	_game = game
	text = banner
	_drop_from = drop_from
	_on_drop = on_drop
	_dropped = not on_drop.is_valid()
	_steer(0.0)
	_follow()


## Flies on, letting the parcel go over its spot; false once the banner's tail is past the
## screen's left edge (it's done, the parcel let go by then whatever happened).
func tick(delta: float) -> bool:
	_clock += delta
	_flown += SPEED * delta
	var over := _steer(delta)
	_follow()
	queue_redraw()
	var flying := _flown < _screen_width() + PLANE_WIDTH + ROPE + _cloth_width() + MARGIN * 2.0
	if not _dropped and (_on_screen(_screen_size()).x <= over.x or not flying):
		_dropped = true
		_on_drop.call()
	return flying


## Eases the plane's height towards DROP_BELOW over where the parcel's fall starts (all the way at
## once when `delta` is 0, as it comes in), and returns that spot on the screen.
func _steer(delta: float) -> Vector2:
	var size := _screen_size()
	var over := _to_screen(_drop_from)
	var wanted := clampf(over.y - DROP_BELOW, size.y * SKY_TOP, size.y * SKY_BOTTOM)
	if _dropped and _sky_y >= 0.0:
		return over
	_sky_y = wanted if delta <= 0.0 or _sky_y < 0.0 else move_toward(_sky_y, wanted, CLIMB * delta)
	return over


## A world point on the screen: the 2.5D overlay's, or the 2D view's (the camera on the player).
func _to_screen(point: Vector2) -> Vector2:
	if View25D.live != null:
		return View25D.live.to_screen(point)
	return point - (_game.player.position - _game.view_half())


func _screen_size() -> Vector2:
	if View25D.live != null:
		return View25D.live.screen_size()
	return _game.view_half() * 2.0


## In 2D, over the spot on the screen it has reached (the camera is on the player).
func _follow() -> void:
	var half := _game.view_half()
	position = _game.player.position - half + _on_screen(half * 2.0)


## The plane's middle on a screen `size` across: in from the right edge by what it has flown, at
## its height (_steer).
func _on_screen(size: Vector2) -> Vector2:
	return Vector2(size.x + MARGIN + PLANE_WIDTH / 2.0 - _flown, _sky_y if _sky_y >= 0.0 else size.y * SKY_TOP)


## The screen's width in the world's pixels (the 2.5D overlay's, or the 2D view's).
func _screen_width() -> float:
	return _screen_size().x


func _draw() -> void:
	if View25D.live == null:
		_draw_at(self, Vector2.ZERO)


func draw_upright(view: View25D, canvas: CanvasItem) -> void:
	_draw_at(canvas, _on_screen(view.screen_size()))


## The plane centred on `at`, nose west, the banner trailing east, rippling a little.
func _draw_at(canvas: CanvasItem, at: Vector2) -> void:
	var texture := Art.texture("banner_plane")
	var plane_size := Vector2(PLANE_WIDTH, PLANE_WIDTH * texture.get_height() / texture.get_width())
	var tail := at + Vector2(PLANE_WIDTH / 2.0 - 4.0, -2.0)
	var cloth_left := at.x + PLANE_WIDTH / 2.0 + ROPE
	var cloth_width := _cloth_width()
	var middle_y := at.y + 1.0
	canvas.draw_line(tail, Vector2(cloth_left, middle_y), Art.INK, 1.2, true)
	# The cloth's top and bottom edges as gentle waves travelling back along it.
	var outline := PackedVector2Array()
	var steps := 8
	for i in steps + 1:
		var x := cloth_left + cloth_width * i / steps
		outline.append(Vector2(x, middle_y - CLOTH_HEIGHT / 2.0 + _wave(i)))
	for i in range(steps, -1, -1):
		var x := cloth_left + cloth_width * i / steps
		outline.append(Vector2(x, middle_y + CLOTH_HEIGHT / 2.0 + _wave(i)))
	canvas.draw_colored_polygon(outline, Art.PAPER)
	outline.append(outline[0])
	canvas.draw_polyline(outline, Art.INK, 1.5, true)
	var font := Art.display_font(800)
	var baseline := middle_y + (font.get_ascent(FONT_SIZE) - font.get_descent(FONT_SIZE)) / 2.0 + _wave(4)
	canvas.draw_string(font, Vector2(cloth_left, baseline), text, HORIZONTAL_ALIGNMENT_CENTER, cloth_width, FONT_SIZE, Art.INK)
	canvas.draw_texture_rect(texture, Rect2(at - plane_size / 2.0, plane_size), false)


## How far the cloth's edge is pushed down at step `i` of 8 along it, more towards its free end.
func _wave(i: int) -> float:
	return sin(_clock * 6.0 - i * 0.9) * (0.4 + i * 0.25)


func _cloth_width() -> float:
	return Art.display_font(800).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, FONT_SIZE).x + CLOTH_PADDING * 2.0
