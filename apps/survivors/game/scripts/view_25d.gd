class_name View25D
extends Node3D
## The 2.5D view (0.5.0): the game seen through a tilted perspective camera. On for everyone;
## ?view=2d in the page's address (or --view=2d on the command line) shows the old flat view.
## Play itself stays in Game's 2D world (positions, collisions, hits); this redraws it:
##
## - Flat things (ground, roads, water, weapon rings, telegraphs, glows, shadows, weather) keep
##   being drawn by their own 2D code, into a SubViewport that shares the main viewport's
##   World2D. That texture is laid on a ground plane that follows the player.
## - Things that stand (player, enemies, buildings, trees, pickups, projectiles, signs) are
##   mirrored as Sprite3D cards facing the camera, re-placed every frame from their Sprite2D.
## - Damage numbers, callouts and the boss pointers are drawn on a screen-space overlay, and so,
##   since 0.5.5, is what was drawn flat but should stand (UPRIGHT_GROUP): the health bars, a
##   boss's speech bubble, the 大招 countdowns, the map's labels, boss bullets and falling bombs.
## The main viewport's canvas skips the 2D world (canvas_cull_mask), so the HUD is all that's
## drawn over the 3D view.
##
## A logical position is where the thing touches the ground: a character's feet are at its
## position (in 2D its sprite was centred there), scenery's at the bottom of its art.
##
## What's on screen is no longer a box round the player but the ground the camera sees, wider
## and deeper ahead (north) than behind: Game asks here (sees, exit_distance, inner_half).

static var on := true
## The view in the tree, else null: what UPRIGHT_GROUP's members check to leave their upright parts
## out of their flat drawing.
static var live: View25D
## 测试模式 with ?meter=1 (or --meter): a Meter prints the frame's costs, in 2D as in 2.5D.
static var metering := false
static var _checked := false

## How far the camera looks down from level, and its field of view from the game's top edge to its
## bottom (a phone turned sideways included). The camera's distance is set so one world pixel at
## the player is one logical pixel on screen, as in 2D.
## 45° and 45° in 0.5.2 (the user: 进去还是 2D → picked 俯角 45°、视角 45° of four shots): 50° and
## 30° in 0.5.0–0.5.1 looked nearly flat on open ground, the far edge only 1.6 times as wide as
## the near one (2.4 at 45°). Since 0.5.3 (the user: 2.5D 还是有点奇怪 → 参考歧路旅人) the view is
## narrow, 20°, from farther off, as HD-2D games frame it: the far edge about 1.4 times the near,
## so what's far off no longer shrinks away, and the shadows (SHADOW_*) do the standing on the ground.
const PITCH_DEGREES := 45.0
const FOV_DEGREES := 20.0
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
## The camera's angles and the shadows, from the constants; on a computer --pitch=N, --fov=N and
## --shadows=0 change them for one run, to compare screenshots (0.5.3).
static var pitch_degrees : float = PITCH_DEGREES
static var fov_degrees : float = FOV_DEGREES
static var shadows := true
## Canvas visibility layers: the whole 2D world carries BIT_WORLD, which the main viewport skips
## and the ground viewport draws; mirrored sprites and the damage numbers carry only BIT_HIDDEN,
## which neither draws. A top_level item hangs straight off the canvas, out of the world's reach,
## so each one in the world carries BIT_WORLD (or BIT_HIDDEN as a card) itself (0.5.1: the ops'
## walls, the drones (无人机) and the data scientist's drop were drawn a second time, flat, on the
## main viewport).
const BIT_DEFAULT := 1
const BIT_WORLD := 1 << 1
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
## The ground texture reaches this far past the screen's edges (camera shake, tall art's feet).
const GROUND_MARGIN := 48.0
## Texture pixels per world pixel for the ground, capped so a phone isn't drawing a huge texture.
const GROUND_SCALE_MAX := 2.0
const GROUND_SCALE_MAX_HANDHELD := 1.5
## Cards standing this far outside the ground seen are skipped: art is at most about this wide
## and tall, so nothing further off can reach into view (the near side's tall art leans in).
const CULL_SIDE := 400.0
const CULL_FAR := 60.0
const CULL_NEAR := 450.0
## Drawn signs (brand, freeway, billboard, stone sign, logo) are photographed once into a texture to
## stand up (_photograph):
## the most texture pixels per world pixel (a phone's screen has about 3 per world pixel).
const SIGN_SCALE := 3.0
## Photographs of signs taken as they come kept for signs to come back to, the most recently used
## (0.5.4): on 硅谷 with no edge the companies' stone signs differ by their building numbers (and
## every street corner's sign by its street names until the street signs went in 0.8.6), so a long
## walk would otherwise keep piling up textures. One still hanging on a sign is kept; a dropped one
## is taken again if its sign comes back.
const SIGN_SHOTS_KEPT := 120

enum Kind { CHARACTER, SCENERY, FLYING }

## One Sprite2D and the card that stands in for it.
class Card:
	var sprite: Sprite2D
	var mirror: Sprite3D
	var root: Node2D
	var kind: int
	## The sprite-space y (relative to the root, world pixels) that sits on the ground; NAN until
	## the sprite first has a texture.
	var ground_y := NAN
	## Half the width of its shadow (SHADOW_*), world pixels: 0 for none, -1 until worked out.
	var shadow := -1.0
	## Whether it lays its own outline on the ground as its shadow (SCENERY_SHADOW_ALPHA): the
	## scenery's cards and the signs' photographs; that shadow's canvas item once made, whether it's
	## showing, and the light it was laid in (View25D._shadow_light).
	var casts := false
	var shadow_item := RID()
	var shadow_shown := false
	var shadow_light := -1
	var on_exit: Callable
	## What the mirror was last placed from (_update, 0.5.12): while none of it changes (a building,
	## a tree, a star lying still) the placing is skipped.
	var placed_texture: Texture2D
	var placed_root := Vector2(NAN, NAN)
	var placed_drawn := Transform2D()
	var placed_offset := Vector2.ZERO

var game: Game
var camera: Camera3D
var _ground_view: SubViewport
var _ground: MeshInstance3D
## The ground region, relative to the player: its top-left corner and its size, in world pixels.
var _ground_offset := Vector2.ZERO
var _ground_size := Vector2.ZERO
var _ground_scale := 1.0
var _distance := 600.0
## Half the ground seen, as a box around the player (the far side sees further than the near).
var _half := Vector2(320.0, 180.0)
## Half of the biggest box round the player that's on screen all over.
var _inner_half := Vector2(270.0, 180.0)
## The ground seen, relative to the player: a convex quad, kept as its edges' outward normals
## and distances from the player ([Vector2, float] pairs), so n·p <= d inside.
var _edges: Array = []
## World pixels the cards are kept for this frame (CULL_*).
var _keep := Rect2()
## Whether the game is drawn turned a quarter turn on an upright phone (Game.screen_turned).
var _turned := false
var _cards: Array[Card] = []
## Time spent placing the camera, ground and cards since the Meter last read it.
var sync_usec := 0
var _by_sprite := {}
var _spare: Array[Sprite3D] = []
## Screen-space layer under the HUD: numbers, callouts and boss pointers. Turned with the HUD
## on a turned screen, so its coordinates are the game's landscape ones.
var _overlay_layer: CanvasLayer
var _overlay: Node2D
## Draws the characters' shadows into the 2D world (so onto the ground texture only).
var _shadow_layer: Node2D
var _shadow_texture: GradientTexture2D
## The light the scenery's shadows are laid in (DayLight, moved on in SHADOW_LIGHT_STEPs) and its
## count, which a card's shadow_light is checked against.
var _shadow_reach := Vector2.ZERO
var _shadow_strength := 0.0
var _shadow_light := 0
## The haze (HAZE_SHARE), its gradient, and the colour and screen size it was last drawn for.
var _haze: Node2D
var _haze_texture: GradientTexture2D
var _haze_drawn_color := Color.TRANSPARENT
var _haze_drawn_size := Vector2.ZERO
## Signs' photographs by what they show (_sign_key): {texture, offset, scale, studio, hung} (_photograph),
## the most recently used last. The map's brand and freeway signs are in _sign_kept instead.
var _sign_shots := {}
## The map's brand and freeway signs' photographs, taken before the run (_photograph_map_signs).
var _sign_kept := {}
## The camera's axes before any turn: cards are drawn in the plane of _right and _up, square
## to the view, and stay upright in the world however the camera is turned.
var _right := Vector3.RIGHT
var _up := Vector3.UP
var _back := Vector3.BACK


## Reads the switch once per page load, like TestMode.
static func check() -> void:
	if _checked:
		return
	_checked = true
	var args := OS.get_cmdline_user_args()
	on = not args.has("--view=2d")
	metering = args.has("--meter")
	for arg in args:
		if arg.begins_with("--pitch="):
			pitch_degrees = float(arg.trim_prefix("--pitch="))
		elif arg.begins_with("--fov="):
			fov_degrees = float(arg.trim_prefix("--fov="))
		elif arg == "--shadows=0":
			shadows = false
	if OS.has_feature("web"):
		var query: Variant = JavaScriptBridge.eval("location.search", true)
		if query is String:
			on = on and not (query as String).contains("view=2d")
			metering = metering or (query as String).contains("meter=1")


func _ready() -> void:
	# Keeps following the player while paused, so the title screen shows the town behind it.
	process_mode = Node.PROCESS_MODE_ALWAYS
	var pitch := Basis(Vector3.RIGHT, -deg_to_rad(pitch_degrees))
	_right = pitch.x
	_up = pitch.y
	_back = pitch.z
	camera = Camera3D.new()
	camera.fov = fov_degrees
	camera.far = 6000.0
	add_child(camera)
	camera.current = true

	_ground_view = SubViewport.new()
	_ground_view.world_2d = get_viewport().world_2d
	_ground_view.disable_3d = true
	_ground_view.canvas_cull_mask = BIT_DEFAULT | BIT_WORLD
	_ground_view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	# The same filtering the main viewport's 2D gets (project setting: linear with mipmaps).
	_ground_view.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	add_child(_ground_view)
	_ground = MeshInstance3D.new()
	_ground.mesh = PlaneMesh.new()
	var ground_material := StandardMaterial3D.new()
	ground_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ground_material.albedo_texture = _ground_view.get_texture()
	ground_material.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
	_ground.material_override = ground_material
	add_child(_ground)

	_overlay_layer = CanvasLayer.new()
	# Under the HUD (layer 1); the world's own canvas isn't drawn on this viewport at all.
	_overlay_layer.layer = 0
	add_child(_overlay_layer)
	# Before the overlay, so under the numbers and bars it draws.
	_haze_texture = _make_haze_texture()
	_haze = Node2D.new()
	_haze.draw.connect(_draw_haze)
	_overlay_layer.add_child(_haze)
	_overlay = Node2D.new()
	# The upright things first, so the damage numbers go over them.
	_overlay.draw.connect(_draw_uprights)
	_overlay.draw.connect(_draw_numbers)
	_overlay_layer.add_child(_overlay)
	# The boss pointers point from the screen's edge, so they move to the screen layer.
	for child in game.number_layer.get_children():
		if child is BossPointers:
			child.reparent(_overlay_layer, false)

	# A child of the game, so it's part of the 2D world the ground texture shows and the main
	# viewport skips (the game's BIT_WORLD covers its children).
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

	# Hide the 2D world from the main viewport; the numbers from both (the overlay draws them).
	game.visibility_layer = BIT_WORLD
	get_viewport().canvas_cull_mask = get_viewport().canvas_cull_mask & ~(BIT_WORLD | BIT_HIDDEN)
	game.number_layer.visibility_layer = BIT_HIDDEN

	_fit()
	get_tree().root.size_changed.connect(_fit)
	_photograph_map_signs()
	get_tree().node_added.connect(_on_node_added)
	_scan(game)
	live = self


func _exit_tree() -> void:
	# A new run's view can be ready before the old one leaves.
	if live == self:
		live = null
	for card in _cards:
		_free_shadow(card)


## Where a point `height` up a card standing at `point` (world pixels) shows on the overlay; not
## finite when it is behind the camera. Up the card, not straight up, so a bar over a head stays
## on the head's card at any distance.
func card_point(point: Vector2, height := 0.0) -> Vector2:
	var spot := Vector3(point.x, 0.0, point.y) + _up * height
	if camera.is_position_behind(spot):
		return Vector2(NAN, NAN)
	return _overlay_layer.transform.affine_inverse() * camera.unproject_position(spot)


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
	# Across is the same on the ground as up the card (_right is level).
	return card_point(root.global_position + Vector2(offset.x, 0.0), ground_y - offset.y)


## Half the ground seen, as a box around the player (Game.view_half): everything outside it is
## off screen.
func view_half() -> Vector2:
	return _half


## Half of a box round the player that's on screen all over (Game.view_inner).
func inner_half() -> Vector2:
	return _inner_half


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


## Where a world point (at `height` over the ground) is on the overlay, in the game's screen
## pixels (landscape ones on a turned screen).
func to_screen(point: Vector2, height := 0.0) -> Vector2:
	var at := camera.unproject_position(Vector3(point.x, height, point.y))
	return _overlay_layer.transform.affine_inverse() * at


## The way a world direction from `from` towards `to` points on the overlay (unit vector): taken
## next to `from`, so it holds even for points behind the camera.
func screen_direction(from: Vector2, to: Vector2) -> Vector2:
	var step := (to - from).normalized() * 4.0
	return (to_screen(from + step) - to_screen(from)).normalized()


## The overlay's size, in the game's screen pixels.
func screen_size() -> Vector2:
	var view := get_viewport().get_visible_rect().size
	return Vector2(view.y, view.x) if _turned else view


## Sets the camera for the screen's size and how it's held, then finds the ground it sees (the
## four corners' rays down to the ground): the boxes, the edges, and the ground texture's size.
## A turned screen (an upright phone playing landscape) turns the camera a quarter turn, so the
## game's top is the phone's right edge as in 2D, and sizes the view by the phone's width.
func _fit() -> void:
	var view := get_viewport().get_visible_rect().size
	_turned = game.screen_turned
	var short_side := view.x if _turned else view.y
	camera.keep_aspect = Camera3D.KEEP_WIDTH if _turned else Camera3D.KEEP_HEIGHT
	camera.rotation = Vector3(-deg_to_rad(pitch_degrees), 0.0, PI / 2.0 if _turned else 0.0)
	_overlay_layer.transform = Transform2D(PI / 2.0, Vector2(view.x, 0.0)) if _turned else Transform2D.IDENTITY
	_distance = (short_side / 2.0) / tan(deg_to_rad(fov_degrees) / 2.0)
	_place_camera(Vector2.ZERO)
	var corners: Array[Vector2] = []
	for corner: Vector2 in [Vector2.ZERO, Vector2(view.x, 0.0), view, Vector2(0.0, view.y)]:
		var from := camera.project_ray_origin(corner)
		var toward := camera.project_ray_normal(corner)
		# Every corner looks down (the top edge is PITCH - FOV/2 below level), so each ray meets
		# the ground.
		var hit := from + toward * (-from.y / toward.y)
		corners.append(Vector2(hit.x, hit.z))
	var low := Vector2(INF, INF)
	var high := Vector2(-INF, -INF)
	_edges.clear()
	for i in corners.size():
		low = low.min(corners[i])
		high = high.max(corners[i])
		var along := corners[(i + 1) % corners.size()] - corners[i]
		var normal := along.orthogonal().normalized()
		var distance := normal.dot(corners[i])
		# Outward: the player (the origin here) is inside.
		if distance < 0.0:
			normal = -normal
			distance = -distance
		_edges.append([normal, distance])
	_half = Vector2(maxf(-low.x, high.x), maxf(-low.y, high.y))
	_inner_half = _inner_box()
	_ground_offset = low - Vector2.ONE * GROUND_MARGIN
	_ground_size = (high - low) + Vector2.ONE * GROUND_MARGIN * 2.0
	var window_scale := float(get_window().size.x if _turned else get_window().size.y) / short_side
	var scale_cap := GROUND_SCALE_MAX_HANDHELD if Device.is_handheld() else GROUND_SCALE_MAX
	_ground_scale = clampf(window_scale, 1.0, scale_cap)
	_ground_view.size = Vector2i((_ground_size * _ground_scale).ceil())
	(_ground.mesh as PlaneMesh).size = _ground_size


## The biggest box round the player whose four corners are all in view: as tall as the nearer of
## the far and near edges allow, then as wide as every edge allows at that height.
func _inner_box() -> Vector2:
	var half_y := INF
	for edge: Array in _edges:
		var normal: Vector2 = edge[0]
		if absf(normal.y) > 0.0001:
			half_y = minf(half_y, (edge[1] as float) / absf(normal.y))
	var half_x := INF
	for edge: Array in _edges:
		var normal: Vector2 = edge[0]
		if absf(normal.x) < 0.0001:
			continue
		for side in [-1.0, 1.0]:
			half_x = minf(half_x, ((edge[1] as float) - normal.y * side * half_y) / absf(normal.x))
	return Vector2(half_x, half_y)


func _place_camera(at: Vector2) -> void:
	camera.position = Vector3(at.x, 0.0, at.y) + _back * _distance


func _process(_delta: float) -> void:
	var player := game.player
	if player == null:
		return
	if game.screen_turned != _turned:
		_fit()
	var started := Time.get_ticks_usec()
	_place_camera(player.position)
	# The 2D camera's shake, in screen pixels: one world pixel is about one screen pixel here.
	var camera_2d: Variant = player.get("_camera")
	if camera_2d is Camera2D:
		camera.h_offset = (camera_2d as Camera2D).offset.x
		camera.v_offset = -(camera_2d as Camera2D).offset.y
	# Whole world pixels, so the ground texture doesn't shimmer as the region slides.
	var corner := (player.position + _ground_offset).round()
	_ground_view.canvas_transform = Transform2D(0.0, Vector2.ONE * _ground_scale, 0.0, -corner * _ground_scale)
	_ground.position = Vector3(corner.x + _ground_size.x / 2.0, 0.0, corner.y + _ground_size.y / 2.0)
	_keep = Rect2(corner, _ground_size).grow_individual(CULL_SIDE, CULL_FAR, CULL_SIDE, CULL_NEAR)
	var reach := DayLight.shadow_offset(game.elapsed)
	var strength := DayLight.shadow_strength(game.elapsed)
	if reach.distance_to(_shadow_reach) > SHADOW_LIGHT_STEP or absf(strength - _shadow_strength) > SHADOW_LIGHT_STEP:
		_shadow_reach = reach
		_shadow_strength = strength
		_shadow_light += 1
	for card in _cards:
		_update(card)
	_overlay.queue_redraw()
	if _shadow_layer != null:
		_shadow_layer.queue_redraw()
	# Only when it changed: the light moves slowly, and most frames it's the same.
	var haze := DayLight.haze(game.elapsed)
	var screen := screen_size()
	if not haze.is_equal_approx(_haze_drawn_color) or screen != _haze_drawn_size:
		_haze_drawn_color = haze
		_haze_drawn_size = screen
		_haze.queue_redraw()
	sync_usec += Time.get_ticks_usec() - started


## How many cards are standing right now (for the Meter).
func cards_shown() -> int:
	var shown := 0
	for card in _cards:
		if card.mirror.visible:
			shown += 1
	return shown


## The ground viewport, for the Meter to time.
func ground_view() -> SubViewport:
	return _ground_view


# --- Cards -----------------------------------------------------------------------------------

func _scan(node: Node) -> void:
	_on_node_added(node)
	for child in node.get_children():
		_scan(child)


func _on_node_added(node: Node) -> void:
	if node is Sprite2D:
		_consider(node as Sprite2D)
	elif (node is BrandSign or node is FreewaySign or node is Billboard or node is MonumentSign \
			or node is LogoSculpture) and game.entity_layer.is_ancestor_of(node):
		_stand_up(node as Node2D)
	# A top_level item escapes the game's BIT_WORLD (its parent on the canvas is the canvas
	# itself), so it would show flat on the main viewport too: keep it to the ground, unless it
	# just became a card.
	if node is CanvasItem and (node as CanvasItem).top_level and game.is_ancestor_of(node) \
			and (node as CanvasItem).visibility_layer != BIT_HIDDEN:
		(node as CanvasItem).visibility_layer = BIT_WORLD


## Mirrors a sprite that stands, if it is one: anything in the entity, pickup or effect layers or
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
	card.casts = kind == Kind.SCENERY or parent is FreewaySign or parent is Billboard \
			or parent is MonumentSign or parent is LogoSculpture
	card.mirror = _spare.pop_back() if not _spare.is_empty() else _new_mirror()
	# Bound to the id, not the card: a card holding a callable that holds the card never frees.
	card.on_exit = _release.bind(sprite.get_instance_id())
	sprite.tree_exiting.connect(card.on_exit)
	sprite.visibility_layer = BIT_HIDDEN
	_by_sprite[sprite.get_instance_id()] = card
	_cards.append(card)


func _new_mirror() -> Sprite3D:
	var mirror := Sprite3D.new()
	mirror.pixel_size = 1.0
	mirror.shaded = false
	mirror.double_sided = true
	# Cards are sorted back to front by where they stand (their origin is square to the view
	# from their feet), like the 2D layer's y-sort; no depth test, so nothing clips into the ground.
	mirror.no_depth_test = true
	mirror.sorting_use_aabb_center = false
	mirror.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	add_child(mirror)
	return mirror


func _release(sprite_id: int) -> void:
	var card: Card = _by_sprite.get(sprite_id)
	if card == null:
		return
	var sprite := card.sprite
	if sprite.tree_exiting.is_connected(card.on_exit):
		sprite.tree_exiting.disconnect(card.on_exit)
	sprite.visibility_layer = BIT_DEFAULT
	_by_sprite.erase(sprite.get_instance_id())
	_cards.erase(card)
	_free_shadow(card)
	card.mirror.visible = false
	card.mirror.texture = null
	_spare.append(card.mirror)


func _update(card: Card) -> void:
	var sprite := card.sprite
	var mirror := card.mirror
	var texture := sprite.texture
	var root_at := card.root.global_position
	# Far off screen (most of the streamed town, the crowd behind): nothing to place.
	if texture == null or not _keep.has_point(root_at) or not sprite.is_visible_in_tree():
		mirror.visible = false
		if card.shadow_shown:
			RenderingServer.canvas_item_set_visible(card.shadow_item, false)
			card.shadow_shown = false
		return
	var drawn := sprite.global_transform
	var offset := sprite.offset
	# The placing is most of a card's cost, so it's redone only when something it reads changed
	# (0.5.12): the town, and the stars on the ground, mostly stand still. (Writing an unchanged
	# value to the mirror is cheap: Godot skips it. Working the value out is what costs.)
	var moved := texture != card.placed_texture or root_at != card.placed_root or drawn != card.placed_drawn \
			or offset != card.placed_offset
	if moved:
		card.placed_texture = texture
		card.placed_root = root_at
		card.placed_drawn = drawn
		card.placed_offset = offset
		_place(card, texture, root_at, drawn, offset)
	if card.casts and _shadow_layer != null:
		_lay_shadow(card, moved or mirror.flip_h != sprite.flip_h)
	mirror.flip_h = sprite.flip_h
	mirror.flip_v = sprite.flip_v
	_paint(card)
	mirror.visible = true


## Stands the card where its sprite is drawn (_update).
func _place(card: Card, texture: Texture2D, root_at: Vector2, drawn: Transform2D, offset: Vector2) -> void:
	var mirror := card.mirror
	if mirror.texture != texture:
		mirror.texture = texture
		# A sign's photograph is a studio's texture, which has no mipmaps (_photograph): asking for
		# them could leave it blank on some browsers.
		mirror.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR if texture is ViewportTexture \
			else BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var size := texture.get_size()
	var center := offset + (Vector2.ZERO if card.sprite.centered else size / 2.0)
	# The middle of the drawing, relative to the root, in world pixels (y down = up the card).
	var from_root := drawn * center - root_at
	if is_nan(card.ground_y):
		card.ground_y = _ground_y(card, size, from_root)
	var feet := Vector3(root_at.x, 0.0, root_at.y + (card.ground_y if card.kind == Kind.SCENERY else 0.0))
	var origin := feet + _right * from_root.x + _up * (card.ground_y - from_root.y)
	# The sprite's 2D axes (rotation, squash, flip by scale) carried onto the card's plane.
	var axis_x := _right * drawn.x.x - _up * drawn.x.y
	var axis_y := -_right * drawn.y.x + _up * drawn.y.y
	mirror.transform = Transform3D(Basis(axis_x, axis_y, _back), origin)


## The card's colour (its sprite's own and every parent's modulate) and its order among cards at the
## same spot (the 2D way: the effect layer over the entities, a higher z on top; its z_index added
## up through relative parents, ±30 at most), worked out in one walk up the parents (0.5.12;
## _tint and _z walked them once each): a building fades while the player is behind it, a parcel
## changes z as it lands.
func _paint(card: Card) -> void:
	var sprite := card.sprite
	var color := sprite.self_modulate * sprite.modulate
	var z := sprite.z_index
	var relative := sprite.z_as_relative
	var node := sprite.get_parent()
	while node != game and node is CanvasItem:
		var item := node as CanvasItem
		color *= item.modulate
		if relative:
			z += item.z_index
			relative = item.z_as_relative
		node = node.get_parent()
	card.mirror.modulate = color
	card.mirror.sorting_offset = clampi(z, -30, 30) * 0.05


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
			# The building's art, not the sign on its roof, says where the feet are.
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
## (The scenery's are canvas items of their own, _lay_shadow.)
func _draw_shadows() -> void:
	for card in _cards:
		if card.kind != Kind.CHARACTER or card.casts or not card.mirror.visible:
			continue
		if card.shadow < 0.0:
			card.shadow = _shadow_half(card)
		if card.shadow <= 0.0:
			continue
		var half := Vector2(card.shadow, card.shadow * SHADOW_SQUASH)
		var color := Color(Art.INK, SHADOW_ALPHA * card.mirror.modulate.a)
		_shadow_layer.draw_texture_rect(_shadow_texture, Rect2(card.root.global_position - half, half * 2.0), false, color)


## A standing card's own picture laid on the ground as its shadow, in a canvas item of its own under
## the shadow layer (SCENERY_SHADOW_ALPHA): (re)recorded when the card moved or flipped (`moved`) or
## the light changed, else only shown. Each point of the drawing stands at some height over the
## card's foot line, and its shadow falls that height times the reach further on: an affine map of
## the 2D drawing onto the ground, so one textured rect.
func _lay_shadow(card: Card, moved: bool) -> void:
	var server := RenderingServer
	if not card.shadow_item.is_valid():
		card.shadow_item = server.canvas_item_create()
		server.canvas_item_set_parent(card.shadow_item, _shadow_layer.get_canvas_item())
		# The shadow material, which keeps only the picture's outline.
		server.canvas_item_set_use_parent_material(card.shadow_item, true)
		moved = true
	if not card.shadow_shown:
		server.canvas_item_set_visible(card.shadow_item, true)
		card.shadow_shown = true
	if not moved and card.shadow_light == _shadow_light:
		return
	card.shadow_light = _shadow_light
	var sprite := card.sprite
	var texture := sprite.texture
	var root_at := card.root.global_position
	# Where the foot line is on the ground, and the 2D y that's at height 0 on the card (_place):
	# the same for scenery, the root's own y for a sign standing as a character.
	var feet_z := root_at.y + (card.ground_y if card.kind == Kind.SCENERY else 0.0)
	var feet_y := root_at.y + card.ground_y
	var reach := _shadow_reach
	var laid := Transform2D(Vector2(1.0, 0.0), -reach, Vector2(reach.x * feet_y, feet_z + reach.y * feet_y))
	var size := texture.get_size()
	var rect := Rect2(sprite.offset - (size / 2.0 if sprite.centered else Vector2.ZERO), size)
	if sprite.flip_h:
		rect = Rect2(rect.position.x + rect.size.x, rect.position.y, -rect.size.x, rect.size.y)
	server.canvas_item_set_transform(card.shadow_item, laid * sprite.global_transform)
	server.canvas_item_clear(card.shadow_item)
	server.canvas_item_add_texture_rect(card.shadow_item, rect, texture.get_rid(), false,
		Color(Art.INK, SCENERY_SHADOW_ALPHA * _shadow_strength))


func _free_shadow(card: Card) -> void:
	if card.shadow_item.is_valid():
		RenderingServer.free_rid(card.shadow_item)
		card.shadow_item = RID()
		card.shadow_shown = false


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
	sign.visibility_layer = BIT_HIDDEN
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


## Every brand and freeway sign the map can put up, its billboards (0.7.0, in the run's language,
## as City puts them up) and its companies' big logos (0.8.2), photographed as the game loads (0.5.12), so a run takes no photographs of
## them: a few dozen, against the companies' stone signs with their building numbers on a map with
## no edge (those are taken as they come).
func _photograph_map_signs() -> void:
	var constants: Dictionary = Maps.current.get_script_constant_map()
	var samples: Array[Node2D] = []
	for brand: Dictionary in constants.get("BRANDS", {}).values():
		var brand_sign := BrandSign.new()
		brand_sign.brand = brand
		samples.append(brand_sign)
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
	# The companies' big logos (0.8.2), one each.
	for id: String in constants.get("MONUMENT_BRANDS", []):
		var entry: Dictionary = City.brand_entry(id)
		if (entry.has("icon") or entry.has("badge")) and City.shows_brand(id):
			var sculpture := LogoSculpture.new()
			sculpture.brand = entry
			samples.append(sculpture)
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
		if camera.is_position_behind(Vector3(entry.middle.x, NUMBER_HEIGHT, entry.middle.y)):
			continue
		_overlay.draw_set_transform(to_screen(entry.middle, NUMBER_HEIGHT), 0.0, Vector2.ONE * entry.scale)
		Effects.FloatingText.draw_entry(_overlay, entry)
	_overlay.draw_set_transform(Vector2.ZERO)


# --- Meter -----------------------------------------------------------------------------------

## Prints what a frame costs every METER_FRAMES frames (测试模式 + meter, see View25D.metering):
## the slowest script frame (Godot's TIME_PROCESS is the worst of the last second), the main viewport's render time (CPU, and GPU where the platform can time it),
## draw calls, and in 2.5D the card sync and the ground viewport's render time. The web build
## prints to the browser console.
class Meter:
	extends Node

	const METER_FRAMES := 240

	var game: Game
	var _frames := 0
	var _render_cpu_ms := 0.0
	var _render_gpu_ms := 0.0
	var _ground_cpu_ms := 0.0
	var _draw_calls := 0.0
	var _worst_process_ms := 0.0

	func _ready() -> void:
		process_mode = Node.PROCESS_MODE_ALWAYS
		RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)

	func _process(_delta: float) -> void:
		var view := game.view_25d
		if _frames == 0 and view != null:
			RenderingServer.viewport_set_measure_render_time(view.ground_view().get_viewport_rid(), true)
		var main_rid := get_viewport().get_viewport_rid()
		var process_ms := Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0
		_frames += 1
		_worst_process_ms = maxf(_worst_process_ms, process_ms)
		_render_cpu_ms += RenderingServer.viewport_get_measured_render_time_cpu(main_rid)
		_render_gpu_ms += RenderingServer.viewport_get_measured_render_time_gpu(main_rid)
		_draw_calls += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
		if view != null:
			_ground_cpu_ms += RenderingServer.viewport_get_measured_render_time_cpu(view.ground_view().get_viewport_rid())
		if _frames < METER_FRAMES:
			return
		var line := "[meter] %s %s fps=%d enemies=%d script_worst=%.2fms render_cpu=%.2fms render_gpu=%.2fms draws=%d" % [
			"25d" if view != null else "2d", "%02d:%02d" % [int(game.elapsed) / 60, int(game.elapsed) % 60],
			Engine.get_frames_per_second(), game.enemies.size(), _worst_process_ms,
			_render_cpu_ms / _frames, _render_gpu_ms / _frames, roundi(_draw_calls / _frames)]
		if view != null:
			line += " cards=%d sync=%.2fms ground_cpu=%.2fms" % [view.cards_shown(), view.sync_usec / 1000.0 / _frames,
				_ground_cpu_ms / _frames]
			view.sync_usec = 0
		print(line)
		_frames = 0
		_worst_process_ms = 0.0
		_render_cpu_ms = 0.0
		_render_gpu_ms = 0.0
		_ground_cpu_ms = 0.0
		_draw_calls = 0.0
