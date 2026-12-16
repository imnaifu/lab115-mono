class_name City
extends Node2D
## The Bay Area around the player: a grid of roads with real street names, districts with
## their own buildings (BayArea), landmarks, parody company signs, the freeways and Caltrain,
## and the water round the peninsula (the Golden Gate, the Pacific and the Bay). Everything is derived from a hash of the block (or cell) coordinates, so the layout
## never visibly repeats and is the same when you walk back.
##
## Ground, roads, rails, salt ponds, the runway and water are flat, so this node draws them
## itself under everything. Buildings, trees, props and signs stand up, so they are spawned per block into
## Game's y-sorted entity layer, where the player walks behind or in front of them.
##
## A map may be open ground instead (its OPEN_GROUND and BOUNDS, 硅谷 since .52): only its landmarks
## stand, trees don't block, and past its BOUNDS (which it reports as water) City draws the map's
## edge rather than the sea.
##
## 硅谷 since 0.7.0 is nothing of the Bay Area's (BayArea): a campus everywhere, with a 园区大道 in
## place of the freeways (a FREEWAYS entry with `avenue`: painted as a campus road, billboards
## beside it), no railway, campus scenery on the lawns. The companies' stone signs, big logos,
## roof signs and shuttle colours went in 0.8.11 (the user: 大厂那些标都去掉，分辨率太低了，加一些办公楼，
## 小房子之类的): a smaller building stands where a big logo did (_place_lawn_building).
##
## The base of each building, tree trunks and the water are solid: resolve() pushes a body out
## of them. Only a building's base blocks, so you can walk behind the rest of it (it fades
## while you do). Solids are filed in a coarse grid so each body checks only the few near it.

## soco-st drawings are 1080px canvases; one scale for all keeps their relative sizes.
const BUILDING_SCALE := 0.22

const BLOCK := Vector2(560.0, 400.0)
const ROAD_HALF := 18.0
const SIDEWALK := 8.0
const ASPHALT := Color("c9cdd3")
const PAVEMENT := Color("eef0e8")
const WATER := Color("8fcbe8")
const SAND := Color("f3e5b5")
const SALT_PONDS := [Color("f2a7b8"), Color("f5c28a"), Color("c98a6a"), Color("b8dca0")]
## Freeways are wider and darker than streets, with a double yellow line down the middle.
const FREEWAY_HALF := 34.0
const FREEWAY_ASPHALT := Color("b4b9c1")
const FREEWAY_YELLOW := Color("f2c230")
## The railway beside its street: two rails on sleepers, this far east of the street's centre.
const RAILWAY_OFFSET := 44.0
const RAILWAY_HALF := 9.0
const SLEEPER := Color("a0785a")
const RAIL := Color("6b7280")
## Painted route shields on the freeway, one per block.
const SHIELD_SIZE := 22.0
## The airport's runway, across the middle of its block.
const RUNWAY_HALF := 26.0
const RUNWAY := Color("8e949e")
## The sand between land and water.
const SAND_EDGE := 12.0
## The 园区大道 (0.7.0): a planted strip down the middle and a green bike lane along each side, inside
## the same width as a freeway (the cars keep to Traffic.LANE_OFFSET either side of the middle).
const MEDIAN_HALF := 4.0
const MEDIAN := Color("8cc47a")
const BIKE_LANE := 6.0
const BIKE_LANE_COLOR := Color("a8d8a0")
## Campus scenery (0.7.0) stands at least this far from the block's tree and from each other, so
## none hides another.
const SCENE_CLEARANCE := 70.0
## A lawn building (0.8.11, _place_lawn_building): how far above the lawn's area its roof may still
## reach, and the share of its drawing above its feet that counts (the soco-st canvases have air
## at the top).
const LAWN_TOP_MARGIN := 40.0
const LAWN_DRAWN_SHARE := 0.8
## A company's headquarters ("hq:<brand>" in a map's LANDMARKS, .77) and its campus
## ("brand_row:<brand>") went in 0.8.11 with the companies' signs; no map had one since 0.7.0.

## How likely a row of buildings is to have a prop on the sidewalk in front of its west half,
## and its east half (.37: more of them, the user wanted each map's character to show on its
## streets; it was one prop, half the time).
const PROP_CHANCES := [0.75, 0.4]

const DECOR_CELL := 32.0
const DECOR_CHANCE := 0.07

## A building the player stands behind fades to this alpha so they never lose sight of it.
const BEHIND_ALPHA := 0.4
## Blocks are kept around the view with this margin, so tall buildings rooted below the screen
## still show their tops.
const BLOCK_MARGIN := 220.0
## Our drawings have a little air around the shape; trim it off their solid rect.
const ART_INSET := 0.08
## How deep a building's solid base is, whatever its height: the strip along its front wall.
## Everything above it is scenery you can walk behind.
const FOOTPRINT_DEPTH := 24.0
## Solid rects are filed in cells of this size, padded by the biggest body radius, so a lookup
## needs only the cell the body's centre is in.
const SOLID_CELL := 64.0
const SOLID_PAD := 20.0
const TRUNK := Vector2(8.0, 7.0)
## How deep a campus scene's solid foot is (a desk, a ping-pong table: SOLID_SCENERY).
const SCENE_FOOT_DEPTH := 8.0
## Buildings bunch up round the check-in landmarks and thin out away from them (.39, the user's
## call): a block's density is 1 on a landmark's block and the ring round it, DENSITY_FALLOFF of
## that on the next ring, 0 farther out. A dense block is rarely a park and its buildings stand
## close; a sparse one is often a park and they stand wide apart. Districts that are all open
## ground (water, beach: park_chance 1) stay as they are.
const DENSITY_FALLOFF := 0.5
const DENSE_PARK_SHARE := 0.3
const SPARSE_PARK_EXTRA := 0.4
const SPARSE_PARK_MAX := 0.9
const DENSE_GAP_SCALE := 0.6
const SPARSE_GAP_SCALE := 2.2
## The narrowest gap left between two buildings: the biggest boss still squeezes through.
const MIN_GAP := 36.0
## An open map's edge (_draw_edge): the ground past it, the hatching on that, and the fence along
## the line, a post every EDGE_POST_GAP.
const OUT_OF_BOUNDS := Color("d6d0bd")
const EDGE_HATCH := 28.0
const EDGE_POST_GAP := 36.0

var game: Game
var follow: Node2D
var seed_value := 0

var _drawn_cell := Vector2i(1 << 30, 0)
var _drawn_view := Vector2.ZERO
var _block_range := Rect2i()
## block -> {"nodes": [...], "solids": [Rect2...], "fading": [[node, drawn rect]...]}
var _blocks := {}
var _fading: Array = []
var _solid_cells := {}
var _missing_warned := false
var _traffic: Traffic
## The plane towing a banner while one is up (0.7.0, the map's BANNERS), how many have flown,
## which says whose banner is next, and the parcels waiting for one (send_parcel, 0.8.11: each
## [where its fall starts, what lets it go]). Until 0.8.11 one flew at 0:45 and every 80 seconds,
## bringing nothing.
var _plane: BannerPlane
var _planes_flown := 0
var _deliveries: Array = []
## The current map's check-in landmark blocks (Maps.current.STAMPS), for _density.
var _stamp_blocks: Array[Vector2i] = []
## Whether the current map is open ground (OPEN_GROUND), and its edge (BOUNDS), or null for a map
## bounded by its sea. Read off the map's script, since only open maps have them.
var _open_ground := false
## Whether what stands on a lawn (its building, trees, campus scenery) is solid: always but on open
## ground, and there too when the map says so (SOLID_SCENERY, 硅谷 since 0.8.17).
var _solid_lawns := true
var _bounds: Variant = null


func _ready() -> void:
	var constants: Dictionary = Maps.current.get_script_constant_map()
	_open_ground = constants.get("OPEN_GROUND", false)
	_solid_lawns = not _open_ground or constants.get("SOLID_SCENERY", false)
	_bounds = constants.get("BOUNDS", null)


func _process(delta: float) -> void:
	var view_half := game.view_half()
	var cell := Vector2i((follow.position / DECOR_CELL).floor())
	if cell != _drawn_cell or view_half != _drawn_view:
		_drawn_cell = cell
		_drawn_view = view_half
		queue_redraw()
	_update_blocks(view_half)
	_fade_buildings(delta)
	if _traffic == null:
		_traffic = Traffic.new(self, game.entity_layer)
	_traffic.tick(delta, Rect2(follow.position - view_half, view_half * 2.0))
	_fly_plane(delta)


## A parcel for the banner plane to bring (MapObjects, 0.8.11): its fall starts at `drop_from`,
## `on_drop` lets it go. One plane at a time; the next waits for the sky to clear.
func send_parcel(drop_from: Vector2, on_drop: Callable) -> void:
	_deliveries.append([drop_from, on_drop])


## The banner plane (BannerPlane): flies only while the run is being played, so it waits out the
## pauses and the level-up cards with everything else; one for each parcel (send_parcel).
func _fly_plane(delta: float) -> void:
	if game.state != Game.State.PLAYING:
		return
	if _plane != null:
		if not _plane.tick(delta):
			_plane.queue_free()
			_plane = null
		return
	if _deliveries.is_empty():
		return
	var delivery: Array = _deliveries.pop_front()
	var banners: Array = Maps.current.get_script_constant_map().get("BANNERS", [])
	if banners.is_empty():
		# A map with no banners has no plane: the parcel just falls.
		(delivery[1] as Callable).call()
		return
	_plane = BannerPlane.new()
	game.effect_layer.add_child(_plane)
	_plane.start(game, tr(banners[_planes_flown % banners.size()]), delivery[0], delivery[1])
	_planes_flown += 1


# --- Collision -----------------------------------------------------------------------------

## Where a round body of `radius` centred at `point` ends up once pushed out of buildings,
## trunks and the water. A push out of one rect can land in a neighbour (a trunk beside a
## building), so it repeats until nothing moves.
func resolve(point: Vector2, radius: float) -> Vector2:
	var resolved := point
	for attempt in 3:
		var before := resolved
		resolved = _resolve_once(resolved, radius)
		if resolved == before:
			break
	return resolved


func _resolve_once(point: Vector2, radius: float) -> Vector2:
	# An open map's edge is a plain rectangle: clamping into it is exact, even from past a corner,
	# where pushing out of its strips one at a time can bounce between them.
	var resolved := point.clamp(_bounds.position + Vector2(radius, radius), _bounds.end - Vector2(radius, radius)) \
		if _bounds is Rect2 else _out_of_water(point, radius)
	var bucket = _solid_cells.get(Vector2i((resolved / SOLID_CELL).floor()))
	if bucket == null:
		return resolved
	for rect: Rect2 in bucket:
		var closest := resolved.clamp(rect.position, rect.end)
		var offset := resolved - closest
		var distance_sq := offset.length_squared()
		if distance_sq >= radius * radius:
			continue
		if distance_sq > 0.0001:
			resolved = closest + offset / sqrt(distance_sq) * radius
		else:
			resolved = _leave_vertically(rect, resolved, radius)
	return resolved


func is_water(point: Vector2) -> bool:
	return Maps.current.is_water(point)


## Pushes a body off the water: out through the nearest shore, whichever way that is.
func _out_of_water(point: Vector2, radius: float) -> Vector2:
	var reach := Rect2(point - Vector2(radius, radius), Vector2(radius, radius) * 2.0)
	if not (Maps.current.is_water(reach.position) or Maps.current.is_water(reach.end) \
			or Maps.current.is_water(Vector2(reach.position.x, reach.end.y)) or Maps.current.is_water(Vector2(reach.end.x, reach.position.y)) \
			or Maps.current.is_water(point)):
		return point
	var resolved := point
	for water: Rect2 in Maps.current.water_rects(reach.grow(Maps.current.BLOCK_SIZE.x)):
		var closest := resolved.clamp(water.position, water.end)
		var offset := resolved - closest
		var distance_sq := offset.length_squared()
		if distance_sq >= radius * radius:
			continue
		if distance_sq > 0.0001:
			resolved = closest + offset / sqrt(distance_sq) * radius
		else:
			# Inside: out through the nearest edge.
			var exits := [Vector2(water.position.x - radius, resolved.y), Vector2(water.end.x + radius, resolved.y),
				Vector2(resolved.x, water.position.y - radius), Vector2(resolved.x, water.end.y + radius)]
			var best: Vector2 = exits[0]
			for exit: Vector2 in exits:
				if exit.distance_squared_to(resolved) < best.distance_squared_to(resolved):
					best = exit
			resolved = best
	return resolved


## Every solid rect (building bases, tree trunks) of the loaded blocks that touches `area`,
## for FlowField to mark as walls. The water isn't among them; see Maps.current.water_rects.
func solids_in(area: Rect2) -> Array[Rect2]:
	var found: Array[Rect2] = []
	for content: Dictionary in _blocks.values():
		for rect: Rect2 in content["solids"]:
			if rect.intersects(area):
				found.append(rect)
	return found


## A centre already inside a rect (spawned there, or shoved in by the crowd) leaves through the
## nearer of its top and bottom. Never sideways: buildings in a row stand side by side, so a
## sideways exit is the likeliest to land inside the next one.
func _leave_vertically(rect: Rect2, point: Vector2, radius: float) -> Vector2:
	if point.y - rect.position.y < rect.end.y - point.y:
		return Vector2(point.x, rect.position.y - radius)
	return Vector2(point.x, rect.end.y + radius)


func _file_solid(rect: Rect2, add: bool) -> void:
	var padded := rect.grow(SOLID_PAD)
	var first := Vector2i((padded.position / SOLID_CELL).floor())
	var last := Vector2i((padded.end / SOLID_CELL).floor())
	for cell_x in range(first.x, last.x + 1):
		for cell_y in range(first.y, last.y + 1):
			var cell := Vector2i(cell_x, cell_y)
			if add:
				if not _solid_cells.has(cell):
					_solid_cells[cell] = []
				_solid_cells[cell].append(rect)
			elif _solid_cells.has(cell):
				_solid_cells[cell].erase(rect)
				if _solid_cells[cell].is_empty():
					_solid_cells.erase(cell)


# --- Flat ground ---------------------------------------------------------------------------

func _draw() -> void:
	var area := Rect2(follow.position - _drawn_view, _drawn_view * 2.0).grow(DECOR_CELL * 2.0)
	var first := Vector2i((area.position / BLOCK).floor())
	var last := Vector2i((area.end / BLOCK).floor())
	var road_reach := ROAD_HALF + SIDEWALK

	# Each district's ground colour, block by block.
	for block_x in range(first.x, last.x + 1):
		for block_y in range(first.y, last.y + 1):
			var district: Dictionary = Maps.current.DISTRICTS[Maps.current.district_of(Vector2i(block_x, block_y))]
			draw_rect(Rect2(Vector2(block_x, block_y) * BLOCK, BLOCK), district["ground"])

	_draw_salt_ponds(area, first.y, last.y)
	_draw_runways(first, last)

	# Sidewalks first, then asphalt on top, so crossings join up cleanly. Roads run everywhere;
	# the water is drawn over them afterwards.
	for fill: Array in [[road_reach, PAVEMENT], [ROAD_HALF, ASPHALT]]:
		for row in range(first.y, last.y + 1):
			draw_rect(Rect2(area.position.x, row * BLOCK.y - fill[0], area.size.x, fill[0] * 2.0), fill[1])
		for column in range(first.x, last.x + 1):
			draw_rect(Rect2(column * BLOCK.x - fill[0], area.position.y, fill[0] * 2.0, area.size.y), fill[1])

	# Outlines and lane dashes, broken at every crossing.
	for row in range(first.y, last.y + 1):
		for column in range(first.x - 1, last.x + 1):
			var from := column * BLOCK.x + _road_reach_at(column, row)
			var to := (column + 1) * BLOCK.x - _road_reach_at(column + 1, row)
			if from >= to:
				continue
			var y := row * BLOCK.y
			for edge in [-road_reach, -ROAD_HALF, ROAD_HALF, road_reach]:
				draw_line(Vector2(from, y + edge), Vector2(to, y + edge), Art.INK, 2.0)
			for x in range(int(from) + 10, int(to) - 20, 30):
				draw_rect(Rect2(x, y - 1.5, 15, 3), Color.WHITE)
	for column in range(first.x, last.x + 1):
		var x := column * BLOCK.x
		for row in range(first.y - 1, last.y + 1):
			var from := row * BLOCK.y + road_reach
			var to := (row + 1) * BLOCK.y - road_reach
			var freeway: Dictionary = Maps.freeway_at(column, row)
			if freeway.is_empty():
				for edge in [-road_reach, -ROAD_HALF, ROAD_HALF, road_reach]:
					draw_line(Vector2(x + edge, from), Vector2(x + edge, to), Art.INK, 2.0)
				for y in range(int(from) + 10, int(to) - 20, 30):
					draw_rect(Rect2(x - 1.5, y, 3, 15), Color.WHITE)
			elif freeway.get("avenue", false):
				_draw_avenue(x, row)
			else:
				_draw_freeway(x, row, freeway)
			if Maps.railway_at(column, row):
				_draw_railway(x + RAILWAY_OFFSET, row * BLOCK.y + road_reach, (row + 1) * BLOCK.y - road_reach)

	if _bounds is Rect2:
		_draw_edge(area, _bounds)
	else:
		_draw_water(area)

	# Flowers and grass on the lawns.
	var first_cell := Vector2i((area.position / DECOR_CELL).floor())
	var last_cell := Vector2i((area.end / DECOR_CELL).ceil())
	for cell_x in range(first_cell.x, last_cell.x + 1):
		for cell_y in range(first_cell.y, last_cell.y + 1):
			var roll := _noise(cell_x, cell_y, 1)
			if roll >= DECOR_CHANCE:
				continue
			var spot := (Vector2(cell_x, cell_y) + Vector2(_noise(cell_x, cell_y, 2), _noise(cell_x, cell_y, 3))) * DECOR_CELL
			var block := Vector2i((spot / BLOCK).floor())
			if _near_road(spot, road_reach + 8.0) or Maps.current.district_of(block) == "bay" or Maps.current.is_water(spot) \
					or (Maps.current.RUNWAYS.has(block) and absf(spot.y - (block.y + 0.5) * BLOCK.y) < RUNWAY_HALF + 8.0):
				continue
			var district: Dictionary = Maps.current.DISTRICTS[Maps.current.district_of(block)]
			var choices: Array = district["decor"]
			# Reuse the roll to pick the variant so each cell needs one more hash at most.
			var decor: Array = choices[floori(roll / DECOR_CHANCE * choices.size())]
			var texture := Art.texture(decor[0])
			var height: float = decor[1]
			var draw_size := Vector2(texture.get_width(), texture.get_height()) * (height / texture.get_height())
			draw_texture_rect(texture, Rect2(spot - draw_size / 2.0, draw_size), false)


## How far a north-south road's surface reaches either side of its centre line on a row (a
## freeway's further), so the east-west road markings stop at its edge.
func _road_reach_at(column: int, row: int) -> float:
	return FREEWAY_HALF + SIDEWALK if not Maps.freeway_at(column, row).is_empty() else ROAD_HALF + SIDEWALK


## A freeway's block-long segment: wider, darker asphalt carried over the crossings at either
## end (it reads as an overpass), white lane dashes either side of a double yellow line, and
## the route shield painted on each carriageway.
func _draw_freeway(x: float, row: int, freeway: Dictionary) -> void:
	var top := row * BLOCK.y
	var bottom := (row + 1) * BLOCK.y
	var reach := FREEWAY_HALF + SIDEWALK
	draw_rect(Rect2(x - reach, top - ROAD_HALF, reach * 2.0, BLOCK.y + ROAD_HALF * 2.0), PAVEMENT)
	draw_rect(Rect2(x - FREEWAY_HALF, top - ROAD_HALF, FREEWAY_HALF * 2.0, BLOCK.y + ROAD_HALF * 2.0), FREEWAY_ASPHALT)
	var edge_from := top + ROAD_HALF + SIDEWALK
	var edge_to := bottom - ROAD_HALF - SIDEWALK
	for edge in [-reach, -FREEWAY_HALF, FREEWAY_HALF, reach]:
		draw_line(Vector2(x + edge, edge_from), Vector2(x + edge, edge_to), Art.INK, 2.0)
	for side in [-2.5, 2.5]:
		draw_line(Vector2(x + side, top - ROAD_HALF), Vector2(x + side, bottom + ROAD_HALF), FREEWAY_YELLOW, 2.0)
	for lane in [-FREEWAY_HALF / 2.0, FREEWAY_HALF / 2.0]:
		for y in range(int(edge_from) + 10, int(edge_to) - 20, 30):
			draw_rect(Rect2(x + lane - 1.5, y, 3, 15), Color.WHITE)
	var middle := (edge_from + edge_to) / 2.0
	for lane in [-FREEWAY_HALF / 2.0, FREEWAY_HALF / 2.0]:
		_draw_shield(Vector2(x + lane, middle), freeway)


## The 园区大道's block-long segment (0.7.0): as wide as a freeway and carried over the crossings the
## same way, in the ordinary roads' asphalt, with a planted strip down the middle (broken at the
## crossings) and a green bike lane along each kerb. No shields: it has no route number.
func _draw_avenue(x: float, row: int) -> void:
	var top := row * BLOCK.y
	var bottom := (row + 1) * BLOCK.y
	var reach := FREEWAY_HALF + SIDEWALK
	draw_rect(Rect2(x - reach, top - ROAD_HALF, reach * 2.0, BLOCK.y + ROAD_HALF * 2.0), PAVEMENT)
	draw_rect(Rect2(x - FREEWAY_HALF, top - ROAD_HALF, FREEWAY_HALF * 2.0, BLOCK.y + ROAD_HALF * 2.0), ASPHALT)
	var edge_from := top + ROAD_HALF + SIDEWALK
	var edge_to := bottom - ROAD_HALF - SIDEWALK
	for side in [-1.0, 1.0]:
		var lane := Rect2(x + side * FREEWAY_HALF - (BIKE_LANE if side > 0.0 else 0.0), edge_from, BIKE_LANE, edge_to - edge_from)
		draw_rect(lane, BIKE_LANE_COLOR)
		var inner_x: float = x + side * (FREEWAY_HALF - BIKE_LANE)
		draw_line(Vector2(inner_x, edge_from), Vector2(inner_x, edge_to), Color.WHITE, 1.5)
	var median := Rect2(x - MEDIAN_HALF, edge_from + 6.0, MEDIAN_HALF * 2.0, edge_to - edge_from - 12.0)
	draw_rect(median, MEDIAN)
	draw_rect(median, Art.INK, false, 1.5)
	for edge in [-reach, -FREEWAY_HALF, FREEWAY_HALF, reach]:
		draw_line(Vector2(x + edge, edge_from), Vector2(x + edge, edge_to), Art.INK, 2.0)


func _draw_shield(center: Vector2, freeway: Dictionary) -> void:
	var texture := Art.texture(freeway["shield"])
	draw_texture_rect(texture, Rect2(center - Vector2.ONE * SHIELD_SIZE / 2.0, Vector2.ONE * SHIELD_SIZE), false)
	var font := Art.display_font(800)
	var text: String = freeway["number"]
	var font_size := 9
	var width := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	# Longer numbers (London's A100) shrink to fit inside the shield.
	while width > SHIELD_SIZE - 4.0 and font_size > 6:
		font_size -= 1
		width = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	# Black on the US route shield, yellow on the UK's green primary-route one (as the real
	# signs have it), white on the rest.
	var color: Color = {"shield_us": Art.INK, "shield_uk": FREEWAY_YELLOW}.get(freeway["shield"], Color.WHITE)
	draw_string(font, center + Vector2(-width / 2.0, 5.0), text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, color)


## Caltrain's track between two crossings: sleepers, then two rails over them.
func _draw_railway(x: float, from: float, to: float) -> void:
	draw_rect(Rect2(x - RAILWAY_HALF - 3.0, from, (RAILWAY_HALF + 3.0) * 2.0, to - from), Color(Art.INK, 0.12))
	for y in range(int(from) + 3, int(to), 9):
		draw_rect(Rect2(x - RAILWAY_HALF - 2.0, y, (RAILWAY_HALF + 2.0) * 2.0, 3.0), SLEEPER)
	for side in [-RAILWAY_HALF + 2.0, RAILWAY_HALF - 2.0]:
		draw_line(Vector2(x + side, from), Vector2(x + side, to), RAIL, 2.0)


## SFO's runway (Maps.current.RUNWAYS): a long grey strip across its block with a dashed centre
## line, threshold bars at both ends and the runway number.
func _draw_runways(first: Vector2i, last: Vector2i) -> void:
	for block: Vector2i in Maps.current.RUNWAYS:
		if block.x < first.x or block.x > last.x or block.y < first.y or block.y > last.y:
			continue
		var origin := Vector2(block) * BLOCK
		var runway := Rect2(origin.x + ROAD_HALF + SIDEWALK + 10.0, origin.y + BLOCK.y / 2.0 - RUNWAY_HALF,
			BLOCK.x - (ROAD_HALF + SIDEWALK + 10.0) * 2.0, RUNWAY_HALF * 2.0)
		draw_rect(runway.grow(2.0), Art.INK)
		draw_rect(runway, RUNWAY)
		var middle := runway.get_center().y
		for x in range(int(runway.position.x) + 50, int(runway.end.x) - 50, 28):
			draw_rect(Rect2(x, middle - 1.5, 16, 3), Color.WHITE)
		for end_x in [runway.position.x + 8.0, runway.end.x - 32.0]:
			for i in 5:
				draw_rect(Rect2(end_x, runway.position.y + 5.0 + i * 9.6, 24, 5), Color.WHITE)
		var font := Art.display_font(800)
		draw_string(font, Vector2(runway.position.x + 38.0, middle + 6.0), "28R", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)
		draw_string(font, Vector2(runway.end.x - 70.0, middle + 6.0), "10L", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color.WHITE)


## The South Bay's colourful salt ponds, between the shore road and the water, on the rows
## where the Bay still has them (not the waterfront of San Francisco and the airport).
func _draw_salt_ponds(area: Rect2, first_row: int, last_row: int) -> void:
	var pond_height := 90.0
	for row in range(first_row, last_row + 1):
		var column = Maps.current.east_shore_column(row)
		if column == null or row < Maps.current.SALT_POND_FROM_ROW:
			continue
		var from: float = column * BLOCK.x + ROAD_HALF + SIDEWALK + 10.0
		var to: float = Maps.current.east_water_x(row) - 14.0
		if area.end.x < from or area.position.x > to:
			continue
		var row_top := row * BLOCK.y + ROAD_HALF + SIDEWALK + 6.0
		var row_bottom := (row + 1) * BLOCK.y - ROAD_HALF - SIDEWALK - 6.0
		var count := floori((row_bottom - row_top) / pond_height)
		for index in count:
			var top := row_top + index * (row_bottom - row_top) / count
			var pond := Rect2(from, top + 4.0, to - from, (row_bottom - row_top) / count - 8.0)
			var color: Color = SALT_PONDS[floori(_noise(row * 8 + index, 0, 11) * SALT_PONDS.size())]
			draw_rect(pond.grow(2.0), Art.INK)
			draw_rect(pond, color)


## The water round the peninsula. Drawn in three passes over all of it, so the shore gets a sand
## edge and an ink line while the seams between the water's rects don't show: sand grown out,
## then ink grown a little, then the water itself on top.
func _draw_water(area: Rect2) -> void:
	var rects: Array[Rect2] = Maps.current.water_rects(area.grow(SAND_EDGE + 2.0))
	if rects.is_empty():
		return
	for water: Rect2 in rects:
		draw_rect(water.grow(SAND_EDGE), SAND)
	for water: Rect2 in rects:
		draw_rect(water.grow(2.0), Art.INK)
	for water: Rect2 in rects:
		draw_rect(water, WATER)
	# Little wave ticks scattered on a grid.
	var first := Vector2i((area.position / 48.0).floor())
	var last := Vector2i((area.end / 48.0).ceil())
	for cell_x in range(first.x, last.x + 1):
		for cell_y in range(first.y, last.y + 1):
			if _noise(cell_x, cell_y, 12) > 0.35:
				continue
			var at := Vector2(cell_x, cell_y) * 48.0 + Vector2(_noise(cell_x, cell_y, 13), _noise(cell_x, cell_y, 14)) * 30.0
			if not (Maps.current.is_water(at + Vector2(-8, -8)) and Maps.current.is_water(at + Vector2(16, 8))):
				continue
			draw_arc(at, 5.0, PI * 1.15, PI * 1.85, 8, Color.WHITE, 1.6, true)
			draw_arc(at + Vector2(8, 0), 5.0, PI * 1.15, PI * 1.85, 8, Color.WHITE, 1.6, true)


## An open map's edge (.52): the ground past BOUNDS (Maps.current.water_rects) a flat muted colour
## hatched across, and a fence of posts along the line itself, so it reads as the end of the map
## rather than as water.
func _draw_edge(area: Rect2, bounds: Rect2) -> void:
	var outside: Array[Rect2] = Maps.current.water_rects(area)
	if outside.is_empty():
		return
	for rect: Rect2 in outside:
		draw_rect(rect, OUT_OF_BOUNDS)
		# Diagonal hatching, each line clipped to the rect: x - y runs over every EDGE_HATCH.
		var first := floori((rect.position.x - rect.end.y) / EDGE_HATCH)
		var last := ceili((rect.end.x - rect.position.y) / EDGE_HATCH)
		for index in range(first, last + 1):
			var offset := index * EDGE_HATCH
			var from := Vector2(maxf(rect.position.x, rect.position.y + offset), 0.0)
			from.y = from.x - offset
			var to := Vector2(minf(rect.end.x, rect.end.y + offset), 0.0)
			to.y = to.x - offset
			if from.y < rect.position.y or to.y > rect.end.y or from.x >= to.x:
				continue
			draw_line(from, to, Color(Art.INK, 0.12), 2.0)
	# The fence: a rail along the edge and a post every EDGE_POST_GAP, where the view can see it.
	var visible := bounds.grow(4.0).intersection(area)
	draw_rect(bounds, Art.INK, false, 3.0)
	for side: Array in [[bounds.position, Vector2.RIGHT, bounds.size.x], [Vector2(bounds.position.x, bounds.end.y), Vector2.RIGHT, bounds.size.x],
			[bounds.position, Vector2.DOWN, bounds.size.y], [Vector2(bounds.end.x, bounds.position.y), Vector2.DOWN, bounds.size.y]]:
		var start: Vector2 = side[0]
		var along: Vector2 = side[1]
		for step in range(0, int(side[2] / EDGE_POST_GAP) + 1):
			var post: Vector2 = start + along * step * EDGE_POST_GAP
			if not visible.has_point(post):
				continue
			draw_rect(Rect2(post - Vector2(4.0, 4.0), Vector2(8.0, 8.0)), Art.INK)
			draw_rect(Rect2(post - Vector2(2.0, 2.0), Vector2(4.0, 4.0)), Art.PAPER)


func _near_road(point: Vector2, reach: float) -> bool:
	var off_x := absf(point.x - roundf(point.x / BLOCK.x) * BLOCK.x)
	var off_y := absf(point.y - roundf(point.y / BLOCK.y) * BLOCK.y)
	return off_x < reach or off_y < reach


# --- Standing things, per block ------------------------------------------------------------

func _update_blocks(view_half: Vector2) -> void:
	var area := Rect2(follow.position - view_half, view_half * 2.0).grow(BLOCK_MARGIN)
	var wanted := Rect2i(Vector2i((area.position / BLOCK).floor()), Vector2i.ZERO)
	wanted.end = Vector2i((area.end / BLOCK).floor()) + Vector2i.ONE
	if wanted == _block_range:
		return
	_block_range = wanted
	for block: Vector2i in _blocks.keys():
		if not wanted.has_point(block):
			_clear_block(_blocks[block])
			_blocks.erase(block)
	for block_x in range(wanted.position.x, wanted.end.x):
		for block_y in range(wanted.position.y, wanted.end.y):
			var block := Vector2i(block_x, block_y)
			if not _blocks.has(block):
				_blocks[block] = _populate(block)


func _clear_block(content: Dictionary) -> void:
	for node: Node2D in content["nodes"]:
		node.queue_free()
	for rect: Rect2 in content["solids"]:
		_file_solid(rect, false)
	for entry: Array in content["fading"]:
		_fading.erase(entry)


## The spot in front of the landmark on `block`: at the foot of a landmark drawing, by a campus's
## mascot on the lawn, or else by its sign. Worked out the way _populate places them, without
## building the block. Where a check-in happened until 0.4.0 (Stamps); since then MapObjects keeps
## its rooms off it, the landmarks being scenery.
func stamp_spot(block: Vector2i) -> Vector2:
	var origin := Vector2(block) * BLOCK
	var lawn_top := origin.y + ROAD_HALF + SIDEWALK + 50.0
	if Maps.current.LAWN_LANDMARKS.has(block):
		return Vector2(origin.x + BLOCK.x * 0.62, lawn_top + 90.0)
	return Vector2(origin.x + BLOCK.x / 2.0, origin.y + BLOCK.y - ROAD_HALF - SIDEWALK - 2.0)


## How built up `block` is, 0 to 1, by how near it is to a check-in landmark (see DENSITY_FALLOFF).
func _density(block: Vector2i) -> float:
	if _stamp_blocks.is_empty():
		for id: String in Maps.current.STAMPS:
			_stamp_blocks.append(Maps.current.STAMPS[id]["block"])
	var nearest := 1 << 30
	for stamp in _stamp_blocks:
		nearest = mini(nearest, maxi(absi(block.x - stamp.x), absi(block.y - stamp.y)))
	if nearest <= 1:
		return 1.0
	return DENSITY_FALLOFF if nearest == 2 else 0.0


## A block's chance of being a park with no buildings, its district's moved by its density.
func _park_chance(district: Dictionary, density: float) -> float:
	var chance: float = district["park_chance"]
	if chance >= 1.0:
		return chance
	return lerpf(minf(SPARSE_PARK_MAX, chance + SPARSE_PARK_EXTRA), chance * DENSE_PARK_SHARE, density)


## Builds one block: a row of buildings (or a landmark) along its bottom road with trees in the
## gaps and props on the sidewalk, and bushes and trees dotted over the lawn behind. Some blocks
## are parks with no buildings. No street sign at its corner since 0.8.6 (the user: 街道路牌都去掉，
## 不用这个); placing one drew nothing from `rng`, so the blocks are laid out as before.
func _populate(block: Vector2i) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = int(_noise(block.x, block.y, 7) * 2147483647.0) + seed_value
	var content := {"nodes": [], "solids": [], "fading": []}
	var district: Dictionary = Maps.current.DISTRICTS[Maps.current.district_of(block)]
	var origin := Vector2(block) * BLOCK
	var inner_left := origin.x + _road_reach_at(block.x, block.y) + 14.0
	if Maps.railway_at(block.x, block.y):
		inner_left += RAILWAY_OFFSET + RAILWAY_HALF
	var inner_right := origin.x + BLOCK.x - _road_reach_at(block.x + 1, block.y) - 14.0
	var street_y := origin.y + BLOCK.y - ROAD_HALF - SIDEWALK - 2.0
	var lawn_top := origin.y + ROAD_HALF + SIDEWALK + 50.0
	var tallest := 0.0
	var density := _density(block)
	var is_park: bool = rng.randf() < _park_chance(district, density) or Maps.current.RUNWAYS.has(block)

	# Lawn things keep east of a billboard on the block's west edge.
	var lawn_left := maxf(inner_left, _place_freeway_sign(content, block) + 12.0)

	var landmark: String = Maps.current.LANDMARKS.get(block, "")
	if landmark.begins_with("art:"):
		tallest = _place_landmark(content, landmark.trim_prefix("art:"), Vector2(origin.x + BLOCK.x / 2.0, street_y))
	elif not is_park and inner_right > inner_left and not _open_ground:
		# Open ground (.52) has no rows of ordinary buildings, only its landmarks.
		tallest = _place_row(content, rng, district, inner_left, inner_right, street_y, density)
	var lawn_landmark: String = Maps.current.LAWN_LANDMARKS.get(block, "")
	if lawn_landmark != "":
		_place_landmark(content, lawn_landmark, Vector2(origin.x + BLOCK.x * 0.62, lawn_top + 90.0))
	if Maps.current.RUNWAYS.has(block):
		# Seen from above and lying flat on the runway, nose west like a plane lining up on 28R.
		var plane := Art.sprite("plane", Maps.current.HEIGHTS["plane"])
		plane.position = origin + Vector2(BLOCK.x * 0.62, BLOCK.y / 2.0)
		plane.rotation = -PI / 2.0
		content["nodes"].append(_place(plane))

	var lawn_bottom := street_y - tallest - 12.0
	var constants: Dictionary = Maps.current.get_script_constant_map()
	var scene_spots: Array[Vector2] = []
	if lawn_bottom - lawn_top > 30.0 and inner_right > lawn_left + 60.0:
		scene_spots = _place_campus_scenes(content, rng, constants, Rect2(lawn_left + 30.0, lawn_top + 30.0,
			inner_right - lawn_left - 60.0, lawn_bottom - lawn_top - 30.0))
	if lawn_bottom - lawn_top > 30.0 and inner_right > lawn_left + 60.0:
		_place_lawn_building(content, rng, constants, Rect2(lawn_left + 30.0, lawn_top + 50.0,
			inner_right - lawn_left - 60.0, lawn_bottom - lawn_top - 50.0), scene_spots)
	if lawn_bottom - lawn_top > 30.0 and inner_right > inner_left:
		for i in rng.randi_range(district["bushes"][0], district["bushes"][1]):
			var spot := Vector2(rng.randf_range(inner_left, inner_right), rng.randf_range(lawn_top, lawn_bottom))
			# Nothing grows past an open map's edge.
			if not Maps.current.is_water(spot):
				content["nodes"].append(_place_art("bush", Maps.current.HEIGHTS["bush"], spot, true))
		var tree: String = district["tree"] if district["tree"] != "" else "palm"
		# Trees would hide a lawn landmark; bushes are low enough.
		var tree_count := 0 if Maps.current.LAWN_LANDMARKS.has(block) else rng.randi_range(district["lawn_trees"][0], district["lawn_trees"][1])
		for i in tree_count:
			var spot := Vector2(rng.randf_range(lawn_left, inner_right), rng.randf_range(lawn_top + 40.0, lawn_bottom))
			# Clear of the block's campus scenery (0.7.0): a few tries, then wherever it fell.
			for retry in 3:
				if _clear_of(spot, scene_spots):
					break
				spot = Vector2(rng.randf_range(lawn_left, inner_right), rng.randf_range(lawn_top + 40.0, lawn_bottom))
			# On open ground trees were scenery to walk past, never in the way (.52: 哪里都能走), until
			# the map made its lawns solid (_solid_lawns).
			if not Maps.current.is_water(spot):
				_place_tree(content, tree, spot, _solid_lawns)
	return content


## A row of structures along the street, gaps between them, the district's tree in wide gaps,
## and a prop on the sidewalk now and then. Returns the tallest height, so the lawn behind
## knows where it ends.
func _place_row(content: Dictionary, rng: RandomNumberGenerator, district: Dictionary, left: float, right: float, street_y: float, density: float) -> float:
	var structures: Array = district["structures"]
	if structures.is_empty():
		return 0.0
	var tallest := 0.0
	var cursor := left + rng.randf_range(0.0, 20.0)
	while true:
		var spec: String = structures[rng.randi() % structures.size()]
		var texture := _structure_texture(spec)
		if texture == null:
			break
		var size := _structure_size(spec, texture)
		if cursor + size.x > right:
			break
		# No company sign on the roof since 0.8.11 (the district's `brands` and `brand_chance`).
		_place_structure(content, spec, texture, size, Vector2(cursor + size.x / 2.0, street_y), [])
		tallest = maxf(tallest, size.y)
		var gap: float = maxf(MIN_GAP, rng.randf_range(district["gap"][0], district["gap"][1]) * lerpf(SPARSE_GAP_SCALE, DENSE_GAP_SCALE, density))
		if district["tree"] != "" and gap > 24.0 and rng.randf() < 0.7:
			# Not solid: a trunk in the middle of a gap split it into two slits nobody fit
			# through, walling off the whole row. You pass in front of or behind it instead.
			_place_tree(content, district["tree"], Vector2(cursor + size.x + gap / 2.0, street_y + 1.0), false)
		cursor += size.x + gap
	var props: Array = district["props"]
	if not props.is_empty():
		var middle := (left + right) / 2.0
		for half in PROP_CHANCES.size():
			if rng.randf() >= PROP_CHANCES[half]:
				continue
			var prop: String = props[rng.randi() % props.size()]
			var spot := Vector2(rng.randf_range(left, middle) if half == 0 else rng.randf_range(middle, right), street_y + SIDEWALK + 2.0)
			content["nodes"].append(_place_art(prop, Maps.current.HEIGHTS[prop], spot, true))
	return tallest




## A green overhead-style sign beside the freeway every other block, pointing each way; beside the
## 园区大道 a billboard instead (0.7.0, _place_billboard). Returns how far east what it put up reaches
## (-INF for nothing), so the lawn's things keep clear of it.
func _place_freeway_sign(content: Dictionary, block: Vector2i) -> float:
	var freeway: Dictionary = Maps.freeway_at(block.x, block.y)
	if freeway.is_empty() or posmod(block.y, 2) != 0:
		return -INF
	if freeway.get("avenue", false):
		return _place_billboard(content, block)
	# Below where the street sign stood at the corner (until 0.8.6).
	var at := Vector2(block.x * BLOCK.x + FREEWAY_HALF + SIDEWALK + 44.0, block.y * BLOCK.y + 150.0)
	if Maps.current.is_water(at):
		return -INF
	var sign := FreewaySign.new()
	sign.number = freeway["number"]
	sign.north = posmod(block.y, 4) == 0
	sign.toward_north = freeway["north"]
	sign.toward_south = freeway["south"]
	sign.position = at
	content["nodes"].append(_place(sign))
	return at.x + FreewaySign.SIZE.x / 2.0


## Whether a company is one the run's language shows (the map's BRANDS_BY_LANGUAGE, 0.8.8: 国内大厂
## in Chinese, 海外大厂 in English); every company on a map without that list.
static func shows_brand(id: String) -> bool:
	var by_language: Dictionary = Maps.current.get_script_constant_map().get("BRANDS_BY_LANGUAGE", {})
	return by_language.is_empty() or (by_language.get(Lang.current(), []) as Array).has(id)


## A billboard beside the 园区大道 (0.7.0, the map's BILLBOARDS), near the block's corner: the
## block's own ad, the same one whenever the block comes back. Returns its east edge.
func _place_billboard(content: Dictionary, block: Vector2i) -> float:
	var ads: Array = (Maps.current.get_script_constant_map().get("BILLBOARDS", []) as Array).filter(
		func(ad: Dictionary) -> bool: return City.shows_brand(ad["brand"]))
	if ads.is_empty():
		return -INF
	var ad: Dictionary = ads[floori(_noise(block.x, block.y, 31) * ads.size())]
	var billboard := Billboard.new()
	billboard.text = tr(ad["text"])
	billboard.brand = City.brand_entry(ad["brand"])
	var width := billboard.width()
	billboard.position = Vector2(block.x * BLOCK.x + FREEWAY_HALF + SIDEWALK + 16.0 + width / 2.0, block.y * BLOCK.y + 150.0)
	content["nodes"].append(_place(billboard))
	return billboard.position.x + width / 2.0


## The map's CAMPUS_SCENES on a block's lawn (0.7.0): each of CAMPUS_SCENE_CHANCES in turn
## puts one more there (stopping at the first that doesn't), somewhere in `area` and clear of the
## ones already up, no two the same, walked through like the other scenery. Returns where
## they stand.
func _place_campus_scenes(content: Dictionary, rng: RandomNumberGenerator, constants: Dictionary, area: Rect2) -> Array[Vector2]:
	var spots: Array[Vector2] = []
	var scenes: Array = constants.get("CAMPUS_SCENES", [])
	if scenes.is_empty():
		return spots
	var used: Array[String] = []
	for chance: float in constants.get("CAMPUS_SCENE_CHANCES", []):
		if rng.randf() >= chance:
			break
		var art: String = scenes[rng.randi() % scenes.size()]
		# The next one along instead of a repeat (CAMPUS_SCENES outnumber the chances).
		while used.has(art):
			art = scenes[(scenes.find(art) + 1) % scenes.size()]
		var spot := Vector2(rng.randf_range(area.position.x, area.end.x), rng.randf_range(area.position.y, area.end.y))
		for retry in 3:
			if _clear_of(spot, spots):
				break
			spot = Vector2(rng.randf_range(area.position.x, area.end.x), rng.randf_range(area.position.y, area.end.y))
		if Maps.current.is_water(spot) or not _clear_of(spot, spots):
			continue
		used.append(art)
		spots.append(spot)
		# What stands there today (Season: a tree for the coffee cart…), chosen after the draws
		# above so the lawn is laid out the same in and out of season.
		var shown := Season.scene(art)
		var scene := _place_art(shown, Maps.current.HEIGHTS[shown], spot, not _solid_lawns)
		content["nodes"].append(scene)
		if _solid_lawns:
			# Solid at its foot, as a building is at its front wall: the strip its drawing stands on.
			var width := scene.texture.get_width() * scene.scale.x * (1.0 - 2.0 * ART_INSET)
			var foot := Rect2(spot.x - width / 2.0, spot.y - SCENE_FOOT_DEPTH, width, SCENE_FOOT_DEPTH)
			content["solids"].append(foot)
			_file_solid(foot, true)
	return spots


## A smaller building on the lawn behind the row (0.8.11, where a company's big logo stood since
## 0.8.2; the user: 大厂那些标都去掉，分辨率太低了，加一些办公楼，小房子之类的), on LAWN_BUILDING_CHANCE of
## the blocks: one of LAWN_BUILDINGS at LAWN_BUILDING_SCALE, somewhere in `area` clear of the
## lawn's scenery, its feet low enough that it stays on the lawn. On open ground (硅谷) it blocked
## nothing until 0.8.17, like the trees there (.52, the user: 哪里都能走); now its base is solid
## (_solid_lawns): you walk behind it and it fades, but not through it.
## Draws from `rng` as the logo did, chance, kind, then the spot and its retries, so the lawn's
## bushes and trees after it fall where they did.
func _place_lawn_building(content: Dictionary, rng: RandomNumberGenerator, constants: Dictionary, area: Rect2, spots: Array[Vector2]) -> void:
	var kinds: Array = constants.get("LAWN_BUILDINGS", [])
	if kinds.is_empty() or rng.randf() >= constants.get("LAWN_BUILDING_CHANCE", 0.0):
		return
	var spec: String = kinds[rng.randi() % kinds.size()]
	var feet := Vector2(rng.randf_range(area.position.x, area.end.x), rng.randf_range(area.position.y, area.end.y))
	for retry in 3:
		if _clear_of(feet, spots):
			break
		feet = Vector2(rng.randf_range(area.position.x, area.end.x), rng.randf_range(area.position.y, area.end.y))
	var texture := _structure_texture(spec)
	if texture == null or Maps.current.is_water(feet) or not _clear_of(feet, spots):
		return
	var size := _structure_size(spec, texture) * float(constants.get("LAWN_BUILDING_SCALE", 1.0))
	# Kept off the road behind the lawn: its roof may reach the lawn's top edge, not past it.
	feet.y = maxf(feet.y, area.position.y - LAWN_TOP_MARGIN + size.y * LAWN_DRAWN_SHARE)
	if feet.y > area.end.y:
		return
	feet.x = clampf(feet.x, area.position.x + size.x * 0.3, area.end.x - size.x * 0.3)
	spots.append(feet)
	_place_structure(content, spec, texture, size, feet, [], _solid_lawns, _roof_brand(spec, feet, constants))


## The company whose sign goes on a lawn building's roof ("" for none): on the map's
## SIGNED_BUILDINGS, one of the run's language's companies, picked by where the
## building stands (not from the block's rng, so the lawn's scenery falls where it did).
func _roof_brand(spec: String, feet: Vector2, constants: Dictionary) -> String:
	if not (constants.get("SIGNED_BUILDINGS", []) as Array).has(spec):
		return ""
	var brands: Array = Maps.current.BRANDS.keys().filter(shows_brand)
	if brands.is_empty():
		return ""
	return brands[absi(hash(Vector2i(feet))) % brands.size()]


## The map's BRANDS entry `id` with its name in the run's language (0.8.2: the Chinese companies'
## names have English ones, TenCents, AliPapa …; the rest are the same in both).
static func brand_entry(id: String) -> Dictionary:
	var entry: Dictionary = (Maps.current.BRANDS[id] as Dictionary).duplicate()
	entry["text"] = TranslationServer.translate(entry["text"])
	return entry


## Whether `spot` is at least SCENE_CLEARANCE from every one of `spots`.
static func _clear_of(spot: Vector2, spots: Array[Vector2]) -> bool:
	for other in spots:
		if spot.distance_to(other) < SCENE_CLEARANCE:
			return false
	return true


func _place_landmark(content: Dictionary, art: String, feet: Vector2) -> float:
	var spec := "art:" + art
	var texture := _structure_texture(spec)
	var size := _structure_size(spec, texture)
	_place_structure(content, spec, texture, size, feet, Maps.current.SOLID_SPANS.get(art, []))
	return size.y


func _structure_texture(spec: String) -> Texture2D:
	var file_name := spec.get_slice(":", 1)
	if spec.begins_with("art:"):
		return Art.texture(file_name)
	if ResourceLoader.exists(Art.BUILDING_DIR + file_name + ".png"):
		return Art.building(file_name)
	if not _missing_warned:
		_missing_warned = true
		push_warning("soco-st buildings missing from assets/soco-st/ (tools/fetch_soco_st.sh re-downloads them)")
	return null


func _structure_size(spec: String, texture: Texture2D) -> Vector2:
	var natural := texture.get_size()
	if spec.begins_with("soco:"):
		return natural * BUILDING_SCALE
	return natural * (Maps.current.HEIGHTS[spec.get_slice(":", 1)] / natural.y)


## Puts a building or landmark down with its base centre at `feet`, makes its base solid (the
## whole width, or only the `solid_spans` fractions of it), and stands `brand`'s sign on its
## roof if given (BrandSign: 0.8.14, see _roof_brand; another kind until 0.8.11).
func _place_structure(content: Dictionary, spec: String, texture: Texture2D, size: Vector2, feet: Vector2, solid_spans: Array, solid := true, brand := "") -> void:
	var holder := Node2D.new()
	holder.position = feet
	var sprite := Sprite2D.new()
	sprite.texture = texture
	sprite.scale = Vector2.ONE * (size.y / texture.get_size().y)
	# Anchored at the bottom centre so y-sorting uses the building's base.
	sprite.offset = Vector2(0, -texture.get_size().y / 2.0)
	holder.add_child(sprite)
	if brand != "":
		var brand_sign := BrandSign.new()
		brand_sign.brand = brand_entry(brand)
		# Its foot a little into the roof's outline (the building's picture is cropped to its drawing).
		brand_sign.position = Vector2(0, -size.y + 2.0)
		holder.add_child(brand_sign)
	content["nodes"].append(_place(holder))

	var drawn := Rect2(feet.x - size.x / 2.0, feet.y - size.y, size.x, size.y)
	var spans: Array = solid_spans if not solid_spans.is_empty() else [[0.0, 1.0]]
	var inset := ART_INSET if spec.begins_with("art:") else 0.0
	# Not `solid` (0.8.11's lawn buildings on open ground): drawn and fading, blocking nothing.
	for span: Array in (spans if solid else []):
		var from: float = drawn.position.x + size.x * maxf(span[0], inset)
		var to: float = drawn.position.x + size.x * minf(span[1], 1.0 - inset)
		var depth := minf(FOOTPRINT_DEPTH, size.y)
		var footprint := Rect2(from, drawn.end.y - depth, to - from, depth)
		content["solids"].append(footprint)
		_file_solid(footprint, true)
	# With a sign on the roof, the player's head is behind the sign before it is behind the wall:
	# the building fades for the sign's height too.
	var hides := drawn.grow_individual(0.0, BrandSign.HEIGHT / BrandSign.DETAIL, 0.0, 0.0) if brand != "" else drawn
	var entry := [holder, hides]
	content["fading"].append(entry)
	_fading.append(entry)


## Trees are solid only at the trunk, so you can walk behind the crown; street trees between
## buildings aren't solid at all (see _place_row).
func _place_tree(content: Dictionary, tree: String, feet: Vector2, solid := true) -> void:
	content["nodes"].append(_place_art(tree, Maps.current.HEIGHTS[tree], feet, not solid))
	if not solid:
		return
	var trunk := Rect2(feet.x - TRUNK.x / 2.0, feet.y - TRUNK.y, TRUNK.x, TRUNK.y)
	content["solids"].append(trunk)
	_file_solid(trunk, true)


## Places art standing on `feet` (bottom centre), in the y-sorted entity layer. The layer sorts
## scenery by its base but the player and enemies by their centre, so art they can walk into
## (`walk_through`) sorts half a player higher, drawing unmoved: a player whose feet are past
## its base is in front. Solid trees keep their base, since a player touching the trunk from
## behind is only 14 px (trunk + body radius) above it and would pop in front of the crown.
func _place_art(art_name: String, size: float, feet: Vector2, walk_through := false) -> Sprite2D:
	var node := Art.sprite(art_name, size)
	var sort_lift := Player.SIZE / 2.0 if walk_through else 0.0
	# offset is in texture pixels, before the sprite's scale.
	node.offset = Vector2(0, -node.texture.get_height() / 2.0 + sort_lift / node.scale.y)
	node.position = feet - Vector2(0, sort_lift)
	_place(node)
	return node


func _place(node: Node2D) -> Node2D:
	game.entity_layer.add_child(node)
	return node


## Fades whatever the player is standing behind. Solids keep their centre out, but their
## sprite still tucks behind a roof they walk up to from the north.
func _fade_buildings(delta: float) -> void:
	var player_at := follow.position
	for entry: Array in _fading:
		var holder: Node2D = entry[0]
		var drawn: Rect2 = entry[1]
		var behind := _hidden_behind(player_at, drawn)
		holder.modulate.a = move_toward(holder.modulate.a, BEHIND_ALPHA if behind else 1.0, delta * 4.0)


## Whether the player at `player_at` is behind a building drawn over `drawn` (its feet on its
## bottom edge). In 2D, inside that box; in 2.5D (0.8.11, with buildings on 硅谷's lawns) where
## the building stands up on the screen: north of its feet and within its picture there, which
## reaches further back than the box (the ground is foreshortened, the building isn't).
func _hidden_behind(player_at: Vector2, drawn: Rect2) -> bool:
	if player_at.y >= drawn.end.y:
		return false
	var view := View25D.live
	if view == null:
		return player_at.y + Player.SIZE / 2.0 > drawn.position.y \
			and player_at.x > drawn.position.x and player_at.x < drawn.end.x
	var feet := Vector2(drawn.get_center().x, drawn.end.y)
	var base := view.to_screen(feet)
	var top := view.to_screen(feet, drawn.size.y)
	var half_width := absf(view.to_screen(feet + Vector2(drawn.size.x / 2.0, 0.0)).x - base.x)
	var body := view.to_screen(player_at, Player.SIZE / 2.0)
	return absf(body.x - base.x) < half_width and body.y > top.y and body.y < base.y


## _noise for the moving scenery (Traffic).
func noise(cell_x: int, cell_y: int, salt: int) -> float:
	return _noise(cell_x, cell_y, salt)


## Deterministic pseudo-random value in [0, 1) for integer coordinates (wraps on overflow).
func _noise(cell_x: int, cell_y: int, salt: int) -> float:
	var mixed := cell_x * 374761393 + cell_y * 668265263 + (seed_value + salt * 7919) * 2654435761
	mixed = (mixed ^ (mixed >> 13)) * 1274126177
	mixed = mixed ^ (mixed >> 16)
	return float(mixed & 0xFFFF) / 65536.0
