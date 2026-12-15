class_name View25D
extends Node
## The 2.5D view (0.5.0): the game seen from a camera tilted down at it. Off since 0.8.16 (the user,
## shown the two side by side: 2d 了怎么圈圈还是椭圆的 → 现在也没有立体感 → 没差别，改成平面吧): the
## game is the flat view from straight above, where a circle on the ground is a circle; ?view=25d
## in the page's address (or --view=25d on the command line) still shows this one (0.5.0–0.8.15 it
## was on for everyone and ?view=2d showed the flat view). Play itself
## stays in Game's 2D world (positions, collisions, hits); this only changes how it's drawn.
##
## Since 0.8.13 with no perspective (the user: 去掉透视，改成正交视角 → 改 1 用 B), so it is all
## 2D drawing: the whole world is drawn north to south squashed (the viewport's canvas transform,
## _follow), which is the tilted camera's view of the ground, and
##
## - flat things (ground, roads, water, weapon rings, telegraphs, glows, shadows, weather) are
##   drawn by their own 2D code as they are;
## - things that stand (player, enemies, buildings, trees, pickups, projectiles, signs) keep their
##   Sprite2D, with a material that stands the picture up again on its spot (STAND_SHADER), on
##   the graphics card: no script places them as they move;
## - damage numbers, callouts and the boss pointers are drawn on a screen-space overlay, and so,
##   since 0.5.5, is what was drawn flat but should stand (UPRIGHT_GROUP): the health bars, a
##   boss's speech bubble, the 大招 countdowns, the map's labels, boss bullets and falling bombs.
##
## Until 0.8.13 this was a perspective camera in 3D: the 2D world drawn into a texture laid on a
## ground plane, and every standing Sprite2D mirrored as a Sprite3D card placed by script each
## frame. That placing cost about 1 ms a frame with 200 enemies in the web build, a quarter of
## the frame apart from the engine's own share (headless Chrome, 0.8.12); this way ran about a
## third faster there (132 → 177 fps uncapped with 200-260 enemies).
##
## A logical position is where the thing touches the ground: a character's feet are at its
## position (in 2D its sprite was centred there), scenery's at the bottom of its art.
##
## What's on screen is a box round the player, deeper than the screen is tall by the squash:
## Game asks here (sees, exit_distance, view_half, inner_half).

static var on := false
## The view in the tree, else null: what UPRIGHT_GROUP's members check to leave their upright parts
## out of their flat drawing.
static var live: View25D
## 测试模式 with ?meter=1 (or --meter): a Meter prints the frame's costs, in 2D as in 2.5D.
static var metering := false
static var _checked := false

## How far the camera looks down from level: the ground is drawn north to south the sine of it
## as long (0.71 at 45°), and one world pixel across is one logical pixel on screen, as in 2D.
## 45° since 0.5.2 (the user picked 俯角 45° of four shots). Until 0.8.13 the camera also had a
## field of view (45°, then 20° since 0.5.3 for an HD-2D framing), which went with the perspective.
const PITCH_DEGREES := 45.0
## Each character's shadow on the ground (0.5.3): a soft ellipse under its feet, so a card looks
## stood on the ground rather than pasted over it. This share of the body wide, this much flatter
## than wide on the ground (the camera flattens it further), and this dark at the middle.
const SHADOW_WIDTH := 0.9
const SHADOW_SQUASH := 0.45
const SHADOW_ALPHA := 0.4
## Over City's ground (z -10), under everything else laid on it (rings, telegraphs, glows).
const SHADOW_Z := -9
## The scenery's shadows (0.6.0): each building, tree, car and street or freeway sign lays its own
## outline on the ground, away from the sun (DayLight.shadow_offset: longer as the run's afternoon
## goes on, faint at night), this dark by day. Flat: the shadow material keeps only the picture's
## outline, in the draw's colour (SHADOW_SHADER), so pale walls don't show through. Each is a canvas
## item of its own under the shadow layer, recorded when its card moves or the light has changed by
## SHADOW_LIGHT_STEP (_lay_shadow), not every frame: drawn every frame, a town's worth cost 0.7-1 ms
## of CPU a frame (headless 3-minute runs, 0.6.0).
const SCENERY_SHADOW_ALPHA := 0.26
const SHADOW_LIGHT_STEP := 0.01
const SHADOW_SHADER := """shader_type canvas_item;
varying vec4 shade;
void vertex() {
	shade = COLOR;
}
void fragment() {
	COLOR = vec4(shade.rgb, shade.a * texture(TEXTURE, UV).a);
}
"""
## The haze over the far side (0.6.0): from the top of the screen, fading out this far down, in the
## run's light (DayLight.haze: pale blue by day, gold, pink, deep blue at night), so what's far off
## sits back. Drawn over the cards and under the numbers and bars.
const HAZE_SHARE := 0.45
## The camera's angle and the shadows, from the constants; on a computer --pitch=N and
## --shadows=0 change them for one run, to compare screenshots (0.5.3).
static var pitch_degrees : float = PITCH_DEGREES
static var shadows := true
## The canvas visibility layer the damage numbers' own layer carries, which the viewport skips
## (the overlay draws them standing).
const BIT_HIDDEN := 1 << 2
## Things whose words, bars and flying bits were drawn flat in the 2D world, so lay on the ground
## slanted in 2.5D (0.5.5, the user: 文字之类的都是斜着的 / boss 的子弹也是). Each member has
## draw_upright(view: View25D, canvas: CanvasItem), drawing those parts on the overlay at
## card_point / over, the same size as in 2D, and leaves them out of its own _draw while `live`.
const UPRIGHT_GROUP := &"upright_25d"
## What's flying (projectiles, thrown mail) is held at about chest height, never lower.
const BODY_HEIGHT := 12.0
## Damage numbers and callouts float this high over the spot they were put at.
const NUMBER_HEIGHT := 30.0
## Standing things this far outside the ground seen get no blot of shadow drawn: art is at most
## about this wide and tall, so nothing further off can reach into view.
const CULL_SIDE := 400.0
const CULL_FAR := 60.0
const CULL_NEAR := 450.0
## Drawn signs (freeway, billboard; the brand and stone signs and the logos until 0.8.11) are photographed once into a texture to
## stand up (_photograph):
## the most texture pixels per world pixel (a phone's screen has about 3 per world pixel).
const SIGN_SCALE := 3.0
## Photographs of signs taken as they come kept for signs to come back to, the most recently used
## (0.5.4): on 硅谷 with no edge the companies' stone signs differ by their building numbers (and
## every street corner's sign by its street names until the street signs went in 0.8.6), so a long
## walk would otherwise keep piling up textures. One still hanging on a sign is kept; a dropped one
## is taken again if its sign comes back.
const SIGN_SHOTS_KEPT := 120

## The z every standing sprite is drawn at, over everything flat (the rings, telegraphs and fog
## carry z up to about 20 for the 2D view's sake): among themselves they go back to front by where
## they stand (_ready's y-sorting). What flies is one higher, over whoever stands at the same spot.
const CARD_Z := 50

enum Kind { CHARACTER, SCENERY, FLYING }

## Stands a drawing up again on the squashed ground: every point keeps its distance from the ground
## line it stands on (the item's origin plus `foot`), `lift` higher. Worked out on the graphics
## card from the item's own transform, so nothing is placed by script as things move.
const STAND_SHADER := """shader_type canvas_item;
render_mode skip_vertex_transform;
uniform float foot = 0.0;
uniform float lift = 0.0;
const float STRETCH = %f;
void vertex() {
	vec2 world = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy;
	float ground = MODEL_MATRIX[3].y + foot;
	world.y = ground + (world.y - ground - lift) * STRETCH;
	VERTEX = world;
}
"""

## One standing Sprite2D.
class Card:
	var sprite: Sprite2D
	var root: Node2D
	var kind: int
	## The sprite-space y (relative to the root, world pixels) that sits on the ground; NAN until
	## the sprite first has a texture.
	var ground_y := NAN
	## Half the width of its shadow (SHADOW_*), world pixels: 0 for none.
	var shadow := 0.0
	var casts := false
	var shadow_item := RID()
	var shadow_light := -1
	var on_exit: Callable
	var placed_drawn := Transform2D()
	var placed_flip := false

var game: Game
## How much shorter the ground is drawn north to south (the sine of the pitch), and how much of a
## height straight up shows (its cosine).
var _squash := 1.0
var _rise := 0.0
var _half := Vector2(320.0, 180.0)
var _edges: Array = []
var _keep := Rect2()
var _turned := false
var _cards: Array[Card] = []
## Cards waiting for their sprite's texture, the ones with a blot of shadow under them, and the
## ones laying their own outline on the ground.
var _pending: Array[Card] = []
var _shadowed: Array[Card] = []
var _casting: Array[Card] = []
var sync_usec := 0
var _by_sprite := {}
var _stand_shader: Shader
## The standing material for each foot and lift in use (to half a pixel): sprites of a kind share
## one. (Per-instance shader values ran out of room on the web after a few minutes.)
var _stand_materials := {}
## World pixels to the overlay's (the game's screen pixels), this frame.
var _to_overlay := Transform2D()
var _overlay_layer: CanvasLayer
var _overlay: Node2D
var _shadow_layer: Node2D
var _shadow_texture: GradientTexture2D
var _shadow_reach := Vector2.ZERO
var _shadow_strength := 0.0
var _shadow_light := 0
var _haze: Node2D
var _haze_texture: GradientTexture2D
var _haze_drawn_color := Color.TRANSPARENT
var _haze_drawn_size := Vector2.ZERO
var _sign_shots := {}
var _sign_kept := {}


## Reads the switch once per page load, like TestMode.
static func check() -> void:
	if _checked:
		return
	_checked = true
	var args := OS.get_cmdline_user_args()
	on = args.has("--view=25d")
	metering = args.has("--meter")
	for arg in args:
		if arg.begins_with("--pitch="):
			pitch_degrees = float(arg.trim_prefix("--pitch="))
		elif arg == "--shadows=0":
			shadows = false
	if OS.has_feature("web"):
		var query: Variant = JavaScriptBridge.eval("location.search", true)
		if query is String:
			on = on or (query as String).contains("view=25d")
			metering = metering or (query as String).contains("meter=1")


func _ready() -> void:
	# Keeps following the player while paused, so the title screen shows the town behind it.
	process_mode = Node.PROCESS_MODE_ALWAYS
	_squash = sin(deg_to_rad(pitch_degrees))
	_rise = cos(deg_to_rad(pitch_degrees))
	_stand_shader = Shader.new()
	_stand_shader.code = STAND_SHADER % (1.0 / _squash)

	# A canvas layer on the world's own layer (0, under the HUD's 1) is drawn after the world when
	# it isn't its parent's first child (the tie goes by that index), hence the spacer.
	add_child(Node.new())
	_overlay_layer = CanvasLayer.new()
	_overlay_layer.layer = 0
	add_child(_overlay_layer)
	_haze_texture = _make_haze_texture()
	_haze = Node2D.new()
	_haze.draw.connect(_draw_haze)
	_overlay_layer.add_child(_haze)
	_overlay = Node2D.new()
	_overlay.draw.connect(_draw_uprights)
	_overlay.draw.connect(_draw_numbers)
	_overlay_layer.add_child(_overlay)
	for child in game.number_layer.get_children():
		if child is BossPointers:
			child.reparent(_overlay_layer, false)

	if shadows:
		_shadow_texture = _make_shadow_texture()
		_shadow_layer = Node2D.new()
		_shadow_layer.z_index = SHADOW_Z
		var shadow_material := ShaderMaterial.new()
		shadow_material.shader = Shader.new()
		shadow_material.shader.code = SHADOW_SHADER
		_shadow_layer.material = shadow_material
		_shadow_layer.draw.connect(_draw_shadows)
		game.add_child(_shadow_layer)

	# What stands is drawn back to front by where it stands, whichever layer it is in (the 2D view
	# sorts only the entity layer: stars and the map's things lie under everyone there). Godot
	# sorts the children of y-sorted nodes together down through y-sorted children, so the game
	# and these layers are. Not the effect layer: an effect's sprites can sit far from its node.
	game.y_sort_enabled = true
	game.pickup_layer.y_sort_enabled = true
	game.map_objects.y_sort_enabled = true

	# The numbers are drawn by the overlay, standing.
	get_viewport().canvas_cull_mask = get_viewport().canvas_cull_mask & ~BIT_HIDDEN
	game.number_layer.visibility_layer = BIT_HIDDEN
	# This view puts the world on the screen itself (_process), not the player's camera.
	var camera_2d: Variant = game.player.get("_camera")
	if camera_2d is Camera2D:
		(camera_2d as Camera2D).enabled = false

	_fit()
	_follow()
	get_tree().root.size_changed.connect(_fit)
	_photograph_map_signs()
	get_tree().node_added.connect(_on_node_added)
	_scan(game)
	live = self


func _exit_tree() -> void:
	if live == self:
		live = null
	for card in _cards:
		_free_shadow(card)


## Where a point `height` up a card standing at `point` (world pixels) shows on the overlay.
func card_point(point: Vector2, height := 0.0) -> Vector2:
	return _to_overlay * point - Vector2(0.0, height)


## Where a spot `offset` from `root` (its own 2D drawing's coordinates: y down) shows on the overlay
## once `root` stands as a card: a character was drawn centred on its position, so its feet are
## `ground_y` below it, and anything above them goes up the card that far.
func over(root: Node2D, offset: Vector2) -> Vector2:
	var ground_y := 0.0
	var body: Variant = root.get("_sprite")
	if body is Sprite2D:
		var card: Card = _by_sprite.get((body as Sprite2D).get_instance_id())
		if card != null and not is_nan(card.ground_y):
			ground_y = card.ground_y
	return card_point(root.global_position + Vector2(offset.x, 0.0), ground_y - offset.y)


## Half the ground seen, as a box around the player (Game.view_half): everything outside it is
## off screen.
func view_half() -> Vector2:
	return _half


## The biggest box round the player that's all in view (Game asks for both): with no perspective,
## the same box.
func inner_half() -> Vector2:
	return _half


## Whether a world point's ground is in view, counting `margin` past the edges as in (a
## negative margin keeps it that far inside).
func sees(point: Vector2, margin := 0.0) -> bool:
	var offset := point - game.player.position
	for edge: Array in _edges:
		if (edge[0] as Vector2).dot(offset) > (edge[1] as float) + margin:
			return false
	return true


## How far from the player, along `heading` (a unit vector), the ground seen ends, plus `margin`
## past its edge.
func exit_distance(heading: Vector2, margin := 0.0) -> float:
	var distance := INF
	for edge: Array in _edges:
		var toward := (edge[0] as Vector2).dot(heading)
		if toward > 0.0001:
			distance = minf(distance, ((edge[1] as float) + margin) / toward)
	return distance


## Where a world point (straight up `height` over the ground) is on the overlay, in the game's
## screen pixels (landscape ones on a turned screen).
func to_screen(point: Vector2, height := 0.0) -> Vector2:
	return _to_overlay * point - Vector2(0.0, height * _rise)


## The way a world direction from `from` towards `to` points on the overlay (unit vector): taken
## next to `from`, so it holds even for points behind the camera.
func screen_direction(from: Vector2, to: Vector2) -> Vector2:
	var step := (to - from).normalized() * 4.0
	return (to_screen(from + step) - to_screen(from)).normalized()


## The overlay's size, in the game's screen pixels.
func screen_size() -> Vector2:
	var view := get_viewport().get_visible_rect().size
	return Vector2(view.y, view.x) if _turned else view


## The ground seen round the player: as wide as the screen, deeper by the squash.
func _fit() -> void:
	var view := get_viewport().get_visible_rect().size
	_turned = game.screen_turned
	_overlay_layer.transform = Transform2D(PI / 2.0, Vector2(view.x, 0.0)) if _turned else Transform2D.IDENTITY
	var screen := screen_size()
	_half = Vector2(screen.x / 2.0, screen.y / 2.0 / _squash)
	_edges = [[Vector2.RIGHT, _half.x], [Vector2.LEFT, _half.x], [Vector2.DOWN, _half.y], [Vector2.UP, _half.y]]


## Puts the world on the screen round the player: one world pixel across is one screen pixel,
## north to south `_squash` of one.
func _follow() -> void:
	var player := game.player
	var shake := Vector2.ZERO
	var camera_2d: Variant = player.get("_camera")
	if camera_2d is Camera2D:
		shake = (camera_2d as Camera2D).offset
	var at := player.position
	_to_overlay = Transform2D(Vector2(1.0, 0.0), Vector2(0.0, _squash), screen_size() / 2.0 - shake - Vector2(at.x, at.y * _squash))
	get_viewport().canvas_transform = _overlay_layer.transform * _to_overlay
	_keep = Rect2(at - _half, _half * 2.0).grow_individual(CULL_SIDE, CULL_FAR, CULL_SIDE, CULL_NEAR)


func _process(_delta: float) -> void:
	if game.player == null:
		return
	if game.screen_turned != _turned:
		_fit()
	var started := Time.get_ticks_usec()
	_follow()
	var reach := DayLight.shadow_offset(game.elapsed)
	var strength := DayLight.shadow_strength(game.elapsed)
	if reach.distance_to(_shadow_reach) > SHADOW_LIGHT_STEP or absf(strength - _shadow_strength) > SHADOW_LIGHT_STEP:
		_shadow_reach = reach
		_shadow_strength = strength
		_shadow_light += 1
	for i in range(_pending.size() - 1, -1, -1):
		if _settle(_pending[i]):
			_pending.remove_at(i)
	if _shadow_layer != null:
		for card in _casting:
			_lay_shadow(card)
		_shadow_layer.queue_redraw()
	_overlay.queue_redraw()
	var haze := DayLight.haze(game.elapsed)
	var screen := screen_size()
	if not haze.is_equal_approx(_haze_drawn_color) or screen != _haze_drawn_size:
		_haze_drawn_color = haze
		_haze_drawn_size = screen
		_haze.queue_redraw()
	sync_usec += Time.get_ticks_usec() - started


## How many sprites are standing right now (for the Meter).
func cards_shown() -> int:
	return _cards.size()


# --- Cards -----------------------------------------------------------------------------------

func _scan(node: Node) -> void:
	_on_node_added(node)
	for child in node.get_children():
		_scan(child)


func _on_node_added(node: Node) -> void:
	if node is Sprite2D:
		_consider(node as Sprite2D)
	elif (node is FreewaySign or node is Billboard or node is BrandSign) and game.entity_layer.is_ancestor_of(node):
		_stand_up(node as Node2D)


## Stands a sprite up, if it is one that stands: anything in the entity, pickup or effect layers or
## among the map's things, but not the glows (they lie on the ground) or art laid flat (the plane
## on the runway).
func _consider(sprite: Sprite2D) -> void:
	if _by_sprite.has(sprite.get_instance_id()):
		return
	if sprite.texture == Pickup.halo_texture():
		return
	var root: Node = sprite
	var container: Node = sprite.get_parent()
	while container != null and container != game:
		if container == game.entity_layer or container == game.pickup_layer or container == game.effect_layer \
				or container == game.map_objects:
			break
		root = container
		container = container.get_parent()
	if container == null or container == game:
		return
	var kind := Kind.CHARACTER
	if container == game.effect_layer:
		kind = Kind.FLYING
	elif container == game.entity_layer and root.get_script() == null:
		# City's buildings, trees, props and traffic: plain nodes with their art's feet as the
		# bottom of the drawing.
		kind = Kind.SCENERY
		if root is Sprite2D and not is_zero_approx((root as Sprite2D).rotation):
			return
	if kind == Kind.CHARACTER and root != sprite:
		var body: Variant = root.get("_sprite")
		if body is Sprite2D and body != sprite:
			# A weapon's walls, needle or drones riding on the player: they're over the ground
			# where they are, not parts of the player's card (a wall flying north would rise).
			root = sprite
			kind = Kind.FLYING
	var card := Card.new()
	card.sprite = sprite
	card.root = root as Node2D
	card.kind = kind
	var parent := sprite.get_parent()
	card.casts = kind == Kind.SCENERY or parent is FreewaySign or parent is Billboard or parent is BrandSign
	# Bound to the id, not the card: a card holding a callable that holds the card never frees.
	card.on_exit = _release.bind(sprite.get_instance_id())
	sprite.tree_exiting.connect(card.on_exit)
	# Over everything flat, whatever z the 2D view gave it (CARD_Z).
	sprite.z_as_relative = false
	sprite.z_index = CARD_Z + 1 if kind == Kind.FLYING else CARD_Z
	_by_sprite[sprite.get_instance_id()] = card
	_cards.append(card)
	_pending.append(card)


func _release(sprite_id: int) -> void:
	var card: Card = _by_sprite.get(sprite_id)
	if card == null:
		return
	var sprite := card.sprite
	if sprite.tree_exiting.is_connected(card.on_exit):
		sprite.tree_exiting.disconnect(card.on_exit)
	_by_sprite.erase(sprite_id)
	_cards.erase(card)
	_pending.erase(card)
	_shadowed.erase(card)
	_casting.erase(card)
	_free_shadow(card)


## Once the sprite has its picture: where it stands (the shader's foot and lift), room for the
## stood-up picture in what the renderer keeps on screen, and its shadow. False while it has none.
func _settle(card: Card) -> bool:
	var sprite := card.sprite
	var texture := sprite.texture
	if texture == null:
		return false
	var size := texture.get_size()
	var drawn := sprite.global_transform
	var root_at := card.root.global_position
	var center := sprite.offset + (Vector2.ZERO if sprite.centered else size / 2.0)
	var from_root := drawn * center - root_at
	card.ground_y = _ground_y(card, size, from_root)
	var scenery := card.kind == Kind.SCENERY
	var foot := root_at.y - drawn.origin.y + (card.ground_y if scenery else 0.0)
	var lift := 0.0 if scenery else card.ground_y
	sprite.material = _stand_material(foot, lift)
	# The renderer drops what its own rect says is off screen; the picture is drawn taller and
	# higher than that rect, so the rect is made tall enough for it (with room to spare, for
	# pictures that grow).
	var tall := size.y * drawn.y.length()
	var margin := (tall + absf(lift) + absf(foot)) / _squash * 1.5 / maxf(drawn.y.length(), 0.01)
	var rect := Rect2(center - size / 2.0, size).grow_individual(0.0, margin, 0.0, margin)
	RenderingServer.canvas_item_set_custom_rect(sprite.get_canvas_item(), true, rect)
	if card.kind == Kind.CHARACTER and not card.casts:
		card.shadow = _shadow_half(card)
		if card.shadow > 0.0:
			_shadowed.append(card)
	if card.casts:
		_casting.append(card)
	return true


## The material that stands a drawing `foot` under its origin, `lift` higher (STAND_SHADER).
func _stand_material(foot: float, lift: float) -> ShaderMaterial:
	var key := Vector2i(roundi(foot * 2.0), roundi(lift * 2.0))
	var material: ShaderMaterial = _stand_materials.get(key)
	if material == null:
		material = ShaderMaterial.new()
		material.shader = _stand_shader
		material.set_shader_parameter(&"foot", key.x / 2.0)
		material.set_shader_parameter(&"lift", key.y / 2.0)
		_stand_materials[key] = material
	return material


## The sprite-space y that stands on the ground (see Card.ground_y).
func _ground_y(card: Card, size: Vector2, from_root: Vector2) -> float:
	var root := card.root
	match card.kind:
		Kind.CHARACTER:
			# Characters were drawn centred on their position: the bottom of their body (at its
			# resting size, not mid-squash or mid-hop) goes on the ground.
			var size_value: Variant = root.get("_size")
			if size_value is float:
				return size_value / 2.0
			if root is Player:
				return Player.SIZE / 2.0
			var body: Variant = root.get("_sprite")
			var main: Sprite2D = body if body is Sprite2D else card.sprite
			return _bottom(main, root)
		Kind.SCENERY:
			# The building's art says where the feet are (and not the sign on its roof, until 0.8.11).
			var main: Sprite2D = root as Sprite2D if root is Sprite2D else _first_sprite(root)
			return _bottom(main if main != null else card.sprite, root)
	# Flying: the middle of the drawing at least BODY_HEIGHT up.
	var height := size.y * card.sprite.global_transform.y.length()
	return from_root.y + maxf(height / 2.0, BODY_HEIGHT)


## The bottom edge of a sprite's drawing, relative to `root`, in world pixels.
func _bottom(sprite: Sprite2D, root: Node2D) -> float:
	var size := sprite.texture.get_size() if sprite.texture != null else Vector2.ZERO
	var center := sprite.offset + (Vector2.ZERO if sprite.centered else size / 2.0)
	var drawn := sprite.global_transform
	return (drawn * (center + Vector2(0.0, size.y / 2.0)) - root.global_position).y


func _first_sprite(root: Node) -> Sprite2D:
	for child in root.get_children():
		if child is Sprite2D:
			return child
	return null


# --- Shadows ---------------------------------------------------------------------------------

## A round soft blot, dark in the middle and gone at the rim, stretched into each shadow.
func _make_shadow_texture() -> GradientTexture2D:
	var gradient := Gradient.new()
	gradient.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
	gradient.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.75), Color(1, 1, 1, 0)])
	var texture := GradientTexture2D.new()
	texture.gradient = gradient
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(0.5, 0.5)
	texture.fill_to = Vector2(1.0, 0.5)
	texture.width = 64
	texture.height = 64
	return texture


## Every character standing in view gets its shadow at its feet, faded with it (a dying enemy's).
func _draw_shadows() -> void:
	for card in _shadowed:
		var at := card.root.global_position
		if not _keep.has_point(at) or not card.sprite.is_visible_in_tree():
			continue
		var half := Vector2(card.shadow, card.shadow * SHADOW_SQUASH)
		var alpha := card.sprite.modulate.a * card.root.modulate.a
		_shadow_layer.draw_texture_rect(_shadow_texture, Rect2(at - half, half * 2.0), false, Color(Art.INK, SHADOW_ALPHA * alpha))


## A standing card's own picture laid on the ground as its shadow, in a canvas item of its own under
## the shadow layer: recorded again only when the card moved or flipped or the light changed.
func _lay_shadow(card: Card) -> void:
	var sprite := card.sprite
	var texture := sprite.texture
	if texture == null:
		return
	var server := RenderingServer
	var drawn := sprite.global_transform
	var fresh := not card.shadow_item.is_valid()
	if fresh:
		card.shadow_item = server.canvas_item_create()
		server.canvas_item_set_parent(card.shadow_item, _shadow_layer.get_canvas_item())
		server.canvas_item_set_use_parent_material(card.shadow_item, true)
	if not fresh and card.shadow_light == _shadow_light and drawn == card.placed_drawn and sprite.flip_h == card.placed_flip:
		return
	card.shadow_light = _shadow_light
	card.placed_drawn = drawn
	card.placed_flip = sprite.flip_h
	var root_at := card.root.global_position
	var feet_z := root_at.y + (card.ground_y if card.kind == Kind.SCENERY else 0.0)
	var feet_y := root_at.y + card.ground_y
	var reach := _shadow_reach
	var laid := Transform2D(Vector2(1.0, 0.0), -reach, Vector2(reach.x * feet_y, feet_z + reach.y * feet_y))
	var size := texture.get_size()
	var rect := Rect2(sprite.offset - (size / 2.0 if sprite.centered else Vector2.ZERO), size)
	if sprite.flip_h:
		rect = Rect2(rect.position.x + rect.size.x, rect.position.y, -rect.size.x, rect.size.y)
	server.canvas_item_set_transform(card.shadow_item, laid * drawn)
	server.canvas_item_clear(card.shadow_item)
	server.canvas_item_add_texture_rect(card.shadow_item, rect, texture.get_rid(), false,
		Color(Art.INK, SCENERY_SHADOW_ALPHA * _shadow_strength))


func _free_shadow(card: Card) -> void:
	if card.shadow_item.is_valid():
		RenderingServer.free_rid(card.shadow_item)
		card.shadow_item = RID()


## Top (the far side) to bottom: the haze's colour, then nothing (its colour comes from the draw).
func _make_haze_texture() -> GradientTexture2D:
	var gradient := Gradient.new()
	gradient.offsets = PackedFloat32Array([0.0, 0.35, 1.0])
	gradient.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.45), Color(1, 1, 1, 0)])
	var texture := GradientTexture2D.new()
	texture.gradient = gradient
	texture.fill_from = Vector2(0.5, 0.0)
	texture.fill_to = Vector2(0.5, 1.0)
	texture.width = 4
	texture.height = 64
	return texture


func _draw_haze() -> void:
	var screen := screen_size()
	_haze.draw_texture_rect(_haze_texture, Rect2(0.0, 0.0, screen.x, screen.y * HAZE_SHARE), false, _haze_drawn_color)


## Half a character's shadow width: from its body's resting size, for the card of its body only
## (not the parts riding on it), and only for those walking the town (the entity layer: no
## shadow for stars and parcels lying on the ground).
func _shadow_half(card: Card) -> float:
	var root := card.root
	if not game.entity_layer.is_ancestor_of(root):
		return 0.0
	var body: Variant = root.get("_sprite")
	if body is Sprite2D and body != card.sprite:
		return 0.0
	var size_value: Variant = root.get("_size")
	if size_value is float:
		return size_value * SHADOW_WIDTH / 2.0
	# The player and the turrets have a SIZE constant instead.
	var root_script: Script = root.get_script()
	var size_constant: Variant = root_script.get_script_constant_map().get("SIZE") if root_script != null else null
	if size_constant is float:
		return size_constant * SHADOW_WIDTH / 2.0
	return 0.0


# --- Signs -----------------------------------------------------------------------------------

## A drawn sign would lie flat on the ground texture; instead it's photographed once (a copy
## drawn in a SubViewport of its own) and the photograph hangs on it as a Sprite2D, which then
## stands up like any other art. Signs showing the same thing share one photograph.
func _stand_up(sign: Node2D) -> void:
	# Only the photograph hung on it (its child) shows: the sign's own flat drawing is see-through.
	sign.self_modulate.a = 0.0
	var key := _sign_key(sign)
	var shot: Dictionary = _sign_kept.get(key, {})
	if shot.is_empty():
		shot = _sign_shots.get(key, {})
		if shot.is_empty():
			shot = _photograph(sign)
		# Moved to the back: the dictionary keeps its keys in the order put in, oldest first.
		_sign_shots.erase(key)
		_sign_shots[key] = shot
		_drop_old_shots()
	_hang_shot(sign, shot)


## What a sign shows: its script and every value its drawing reads (its script variables).
func _sign_key(sign: Node2D) -> String:
	var parts: Array[String] = [(sign.get_script() as Script).resource_path]
	for property in sign.get_property_list():
		if property["usage"] & PROPERTY_USAGE_SCRIPT_VARIABLE:
			parts.append(var_to_str(sign.get(property["name"])))
	return "|".join(parts)


## A copy of the sign drawn in a SubViewport (a studio) just big enough for it (its capture_rect),
## once, whose texture is the photograph. Until 0.5.12 the studio's picture was read back from the
## graphics card, cropped and given mipmaps, and the studio thrown away: the read waits for the
## card to finish the frame, which on a phone cost a frame each time a new corner came into
## view. Now the studio stays (freed with its photograph) and its texture is used as it is: with
## no mipmaps, so it's drawn at about the screen's own pixels per world pixel (no more, or it
## would shimmer as it shrinks).
func _photograph(sign: Node2D) -> Dictionary:
	var drawn: Rect2 = sign.call(&"capture_rect")
	var shot_scale := _sign_scale()
	# Whole texture pixels, with one spare all round for the smoothing at the edges.
	var corner := (drawn.position * shot_scale).floor() - Vector2.ONE
	var far_corner := (drawn.end * shot_scale).ceil() + Vector2.ONE
	var studio := SubViewport.new()
	studio.transparent_bg = true
	studio.disable_3d = true
	studio.gui_disable_input = true
	studio.size = Vector2i(far_corner - corner)
	studio.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	studio.render_target_update_mode = SubViewport.UPDATE_ONCE
	var copy := (sign.get_script() as GDScript).new() as Node2D
	for property in sign.get_property_list():
		if property["usage"] & PROPERTY_USAGE_SCRIPT_VARIABLE:
			copy.set(property["name"], sign.get(property["name"]))
	copy.position = -corner
	copy.scale = Vector2.ONE * shot_scale
	studio.add_child(copy)
	add_child(studio)
	return {"texture": studio.get_texture(), "offset": corner, "scale": shot_scale, "studio": studio, "hung": []}


## Texture pixels per world pixel for a photograph: the screen's (its pixels over the world's
## pixels across it), a quarter more for a sign nearer the camera than the player, in half steps,
## from 1.5 up to SIGN_SCALE.
func _sign_scale() -> float:
	var world_across := get_viewport().get_visible_rect().size.x
	var pixels_across := float(get_window().size.x)
	if world_across <= 0.0 or pixels_across <= 0.0:
		return SIGN_SCALE
	return clampf(ceilf(pixels_across / world_across * 1.25 * 2.0) / 2.0, 1.5, SIGN_SCALE)


## Every freeway sign the map can put up and its billboards (0.7.0, in the run's language, as City
## puts them up), photographed as the game loads (0.5.12), so a run takes no photographs of them.
## (The companies' roof signs and big logos were photographed here too, and their stone signs as
## they came, until those went in 0.8.11.)
func _photograph_map_signs() -> void:
	var constants: Dictionary = Maps.current.get_script_constant_map()
	var samples: Array[Node2D] = []
	for freeway: Dictionary in constants.get("FREEWAYS", {}).values():
		for north: bool in [true, false]:
			var freeway_sign := FreewaySign.new()
			freeway_sign.number = freeway["number"]
			freeway_sign.north = north
			freeway_sign.toward_north = freeway["north"]
			freeway_sign.toward_south = freeway["south"]
			samples.append(freeway_sign)
	for ad: Dictionary in constants.get("BILLBOARDS", []):
		# Only the language's own companies' (City.shows_brand, 0.8.8): the others never go up, and
		# should the language change mid-run, _stand_up photographs what comes as it comes.
		if not City.shows_brand(ad["brand"]):
			continue
		var billboard := Billboard.new()
		billboard.text = TranslationServer.translate(ad["text"])
		billboard.brand = City.brand_entry(ad["brand"])
		samples.append(billboard)
	for sample in samples:
		_sign_kept[_sign_key(sample)] = _photograph(sample)
		sample.free()


## Past SIGN_SHOTS_KEPT, the least recently used photographs no sign is showing are let go.
func _drop_old_shots() -> void:
	var extra := _sign_shots.size() - SIGN_SHOTS_KEPT
	if extra <= 0:
		return
	for key: String in _sign_shots.keys():
		var shot: Dictionary = _sign_shots[key]
		var showing := false
		for hung: WeakRef in shot["hung"]:
			if hung.get_ref() != null:
				showing = true
				break
		if showing:
			continue
		(shot["studio"] as Node).queue_free()
		_sign_shots.erase(key)
		extra -= 1
		if extra == 0:
			return


func _hang_shot(sign: Node2D, shot: Dictionary) -> void:
	if not sign.is_inside_tree():
		return
	var proxy := Sprite2D.new()
	proxy.texture = shot["texture"]
	proxy.centered = false
	proxy.offset = shot["offset"]
	proxy.scale = Vector2.ONE / shot["scale"]
	# Over the building it stands on (a tie at the same spot goes to the higher z).
	proxy.z_index = 1
	# A studio's texture has no mipmaps (_photograph): asking for them could leave it blank.
	proxy.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	# The signs showing it (freed with their block), so _drop_old_shots keeps it while one is up;
	# only the ones still up, so the list doesn't grow with every sign that came and went.
	var hung: Array = shot["hung"]
	hung.assign(hung.filter(func(ref: WeakRef) -> bool: return ref.get_ref() != null))
	hung.append(weakref(sign))
	# Deferred: this can run while the sign is still entering the tree.
	sign.add_child.call_deferred(proxy)


# --- Numbers ---------------------------------------------------------------------------------

## UPRIGHT_GROUP's members, each drawing its upright parts, in tree order: the characters' (bars,
## bubbles, countdowns, their falling bombs), then the boss bullets, then the map's labels over the
## rest, as in 2D (the numbers' z).
func _draw_uprights() -> void:
	for node in get_tree().get_nodes_in_group(UPRIGHT_GROUP):
		var item := node as CanvasItem
		if item == null or not item.is_visible_in_tree():
			continue
		item.call(&"draw_upright", self, _overlay)
		_overlay.draw_set_transform(Vector2.ZERO)


## Damage numbers and callouts (Effects.FloatingText; Labels in Game.number_layer until 0.5.12), in
## world pixels; each is drawn here, the same size as in 2D, over the spot it was put at (upright
## on a turned screen too: the overlay turns with the HUD).
func _draw_numbers() -> void:
	var texts := game.number_layer.get_node_or_null(^"FloatingText") as Effects.FloatingText
	if texts == null:
		return
	for entry in texts.entries:
		_overlay.draw_set_transform(to_screen(entry.middle, NUMBER_HEIGHT), 0.0, Vector2.ONE * entry.scale)
		Effects.FloatingText.draw_entry(_overlay, entry)
	_overlay.draw_set_transform(Vector2.ZERO)


# --- Meter -----------------------------------------------------------------------------------

## Prints what a frame costs every METER_FRAMES frames (测试模式 + meter, see View25D.metering):
## the slowest script frame (Godot's TIME_PROCESS is the worst of the last second), the main viewport's render time (CPU, and GPU where the platform can time it),
## draw calls, and in 2.5D how many sprites stand and the view's own script time. The web build
## prints to the browser console.
class Meter:
	extends Node

	const METER_FRAMES := 240

	var game: Game
	var _frames := 0
	var _render_cpu_ms := 0.0
	var _render_gpu_ms := 0.0
	var _draw_calls := 0.0
	var _worst_process_ms := 0.0

	func _ready() -> void:
		process_mode = Node.PROCESS_MODE_ALWAYS
		RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)

	func _process(_delta: float) -> void:
		var view := game.view_25d
		var main_rid := get_viewport().get_viewport_rid()
		var process_ms := Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0
		_frames += 1
		_worst_process_ms = maxf(_worst_process_ms, process_ms)
		_render_cpu_ms += RenderingServer.viewport_get_measured_render_time_cpu(main_rid)
		_render_gpu_ms += RenderingServer.viewport_get_measured_render_time_gpu(main_rid)
		_draw_calls += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
		if _frames < METER_FRAMES:
			return
		var line := "[meter] %s %s fps=%d enemies=%d script_worst=%.2fms render_cpu=%.2fms render_gpu=%.2fms draws=%d" % [
			"25d" if view != null else "2d", "%02d:%02d" % [int(game.elapsed) / 60, int(game.elapsed) % 60],
			Engine.get_frames_per_second(), game.enemies.size(), _worst_process_ms,
			_render_cpu_ms / _frames, _render_gpu_ms / _frames, roundi(_draw_calls / _frames)]
		if view != null:
			line += " cards=%d sync=%.2fms" % [view.cards_shown(), view.sync_usec / 1000.0 / _frames]
			view.sync_usec = 0
		print(line)
		_frames = 0
		_worst_process_ms = 0.0
		_render_cpu_ms = 0.0
		_render_gpu_ms = 0.0
		_draw_calls = 0.0
