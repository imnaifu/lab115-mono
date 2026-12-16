class_name MapObjects
extends Node2D
## Things laid about the map at random each run (.99, the user: 参考 Megabonk，给地图更多随机的设定;
## picked 快递, 紧急会议室, 加班申请 and 工位充电 from its pots and shrines; 加班申请 went in 0.4.0 with
## the 年终奖 and 红包 it made richer, the user: 加班去掉):
## - 快递 (parcels): walking into one opens it (the user: 纸箱碰一下就开), and it always holds stars
##   and one thing (the user: 100% 有掉落), drawn by PARCEL_LOOT; the map's only 珍珠奶茶 since .99
##   (the user: 奶茶放到快递里面，boss 不用了).
## - 紧急会议室 (meeting rooms): standing in one's ring for ROOM_ENTER starts a meeting:
##   ROOM_ELITES gilded elites of the crowd of the moment (Enemy.make_champion) close in, and
##   clearing them within ROOM_SECONDS earns a pick like a boss's (Game.open_meeting_bonus; a
##   year-end bonus until 0.4.0). Too slow, and the meeting ends with them still out and nothing for it.
## - 工位 (desks, some golden): standing in one's ring for DESK_CHARGE all told (running back down
##   outside it, like a landmark's) offers three stat cards to pick one from (Game.offer_desk,
##   Upgrades.desk_choices), a golden desk's all 史诗 or 传说.
## Nothing lies on the map at the start since 0.4.6: all three come on the clock, by the player (the
## user: 快递改成定时空降 → 其他的也改成动态刷，不要一开局就定死 → 快递改成 30s 一个，一个持续 30s). Each
## kind's first comes at its FIRST and one more every EVERY after (the day's rule may make one more
## often: 奶茶断供, 全员开会, 工位翻倍; Rules.seconds_between), within the screen (_drop_spot), and waits
## its WAITS before it goes, blinking its last BLINK_SECONDS; a room's or a desk's clock stops while
## the player stands in it. A parcel first falls for PARCEL_DROP_WARN over a ring of PARCEL_DROP_RING
## on the ground (the parcels' warm yellow, not a boss move's red); since 0.8.11 (the user: 快递跟着
## 飞机一起，带个降落伞，让飞机扔下来 / 广告飞机取消，快递就用广告那个飞机) the banner plane brings it
## first (City.send_parcel, state "aloft", nothing shown on the ground yet) and lets it go over its
## spot, and it comes down under a parachute (parcel_parachute), drifting a little, landing as a
## plain parcel. Its spot is drawn when it's due, as before, so the day's draws are the same. .99–0.4.5 all were laid about the
## map at the start, apart from each other, the landmarks and the start: ten parcels (another turning
## up 60 seconds after one was opened, at least 500 from the player), three rooms and three desks,
## and a golden desk more in a quarter of the runs. Drawn on the ground (rings and labels), the thing
## itself just above it, the crowd over both.

## When each comes. No two at the same moment since 0.10.7 (the user: 外卖工位之类的时间都错开): the
## parcels and takeouts have every :30 and :00, so the four that come every 3 minutes sit at :45 and
## :15 between them (desk 0:45, 茶水间 1:45, room 2:45, 午休 3:15; a quarter of a minute off what they
## were, when each of them came right with a parcel or a takeout). Moving one, keep a room's and a
## desk's time + 90 s free of the other three's too: 天天开会 and 工位翻倍 bring those every 90 s.
##
## A parcel and a takeout a minute each, half a minute apart, since 0.8.17 (the user: 快递和外卖每分钟
## 一个，岔开 30s): parcels at 0:30, 1:30…, takeouts at 1:00, 2:00… (a parcel every 30 s until then).
const PARCEL_FIRST := 30.0
const PARCEL_EVERY := 60.0
const PARCEL_WAITS := 30.0
## 外卖 (0.8.17, the user: 地图上的东西加上外卖，奶茶放外卖): a bag set down by the player, walked into
## like a parcel, holding the map's only 珍珠奶茶 (the parcels' until then). None on 奶茶断供's days.
const TAKEOUT_FIRST := 60.0
const TAKEOUT_EVERY := 60.0
const TAKEOUT_WAITS := 30.0
const TAKEOUT_SIZE := 24.0
## 茶水间 (0.8.17, the user: 新加个茶水间，进去 5s 后移动速度加快 30s): standing in its ring for
## PANTRY_CHARGE all told makes the player PANTRY_SPEED times as fast for PANTRY_SECONDS
## (Player.rush). How much faster and how often it comes weren't said: 30%, and every 3 minutes
## from 1:45 (1:30 until 0.10.7), between the desks (0:45) and the rooms (2:45).
const PANTRY_FIRST := 105.0
const PANTRY_EVERY := 180.0
const PANTRY_WAITS := 60.0
const PANTRY_RADIUS := 50.0
const PANTRY_CHARGE := 5.0
const PANTRY_SPEED := 1.3
const PANTRY_SECONDS := 30.0
const PANTRY_SIZE := 36.0
const ROOM_FIRST := 165.0
const ROOM_EVERY := 180.0
const ROOM_WAITS := 60.0
const DESK_FIRST := 45.0
const DESK_EVERY := 180.0
const DESK_WAITS := 90.0
## Each desk is golden at this chance (0.4.6: about a quarter of the runs see one by 10:00, as
## the extra golden desk of a quarter of the runs did before).
const DESK_GOLDEN_CHANCE := 0.1
## Where each comes (_drop_spot): DROP_NEAREST to DROP_FARTHEST from the player, the farthest kept
## DROP_MARGIN inside the screen's nearer edge, a ring's rim at least RING_CLEAR off the player (so a
## room never comes with the player already in it).
const DROP_NEAREST := 90.0
const DROP_FARTHEST := 160.0
const DROP_MARGIN := 40.0
const RING_CLEAR := 40.0
## The whole ring (or box) on screen, this far inside its edges: a room coming at the side had half
## its ring and its label cut off.
const RING_EDGE := 8.0
## And at least this far from another's ring or box.
const DROP_APART := 20.0
## A label kept this far inside the screen's left and right edges (_draw_labels).
const LABEL_EDGE := 6.0
## 2.0 since 0.8.11 (a parachute floats down; 1.5 falling before).
const PARCEL_DROP_WARN := 2.0
const PARCEL_DROP_RING := 18.0
## How high above its spot a falling parcel starts, how tall it is with its parachute, and how far
## it drifts either side as it comes down (0.8.11).
const PARCEL_FALL_HEIGHT := 160.0
const PARCEL_CHUTE_SIZE := 52.0
const PARCEL_SWAY := 6.0
const BLINK_SECONDS := 10.0
## The blinking's on-off cycle, in seconds.
const BLINK_GAP := 0.3
## Opened when the player comes this close.
const PARCEL_REACH := 20.0
const PARCEL_SIZE := 24.0
## A parcel says what it is only this close (0.3.11): ten of them labelled at once would clutter.
const PARCEL_LABEL_REACH := 160.0
## What a parcel holds besides its stars: [kind, weight], one drawn every time. Since 0.3.11 (the
## user: 快递经验必给，其他按概率给 → 经验必给，再必给一样别的) the stars always come and one of these with
## them: 40 / 30 / 30% since 0.4.0, when the 红包 (weight 40, the likeliest: the user: 红包多一点)
## went; until 0.3.11 just one thing, the stars one of five at 10%.
## Only the magnet since 0.8.17 (the user: 快递只出个什么东西，然后功能和磁铁一样): the 珍珠奶茶 moved
## to the 外卖, and the 午休 no longer comes from anything on the map (heal 20 / magnet 15 / nap 15
## until then).
const PARCEL_LOOT := [["magnet", 1.0]]
## 午休 as a thing on the map (0.8.17, the user: 午休做成个开关，也是碰一下触发，每五分钟搞个，怪停 10s):
## walked into like a parcel, every enemy stops for NAP_SECONDS (Game.take_nap). Then, the same
## day: 午休改成 3min 一个，每个停 5s, and kills drop none any more (Game), so this is the only one.
const NAP_FIRST := 195.0
const NAP_EVERY := 180.0
const NAP_WAITS := 60.0
const NAP_SECONDS := 5.0
const NAP_SIZE := 30.0
## A parcel's stars: this much XP plus this much a minute into the run.
const PARCEL_XP := 4
const PARCEL_XP_PER_MINUTE := 2
# 50 since 0.8.19, like the desk's and the 茶水间's (the user: 紧急会议也是; 60 before).
const ROOM_RADIUS := 50.0
const ROOM_ENTER := 1.0
const ROOM_ELITES := 10
const ROOM_SECONDS := 30.0
const ROOM_ELITE_HEALTH := 3.0
## The elites come in from a ring this far round the player.
const ROOM_CLOSE_IN := 230.0
const ROOM_SIZE := 44.0
# 50 since 0.8.19, the 茶水间's (the user: 工位的圈小一点，和茶水间一样; 70 before).
const DESK_RADIUS := 50.0
const DESK_CHARGE := 8.0
const DESK_SIZE := 34.0
const GOLD := Color(1.0, 0.8, 0.25)
## A glow under each thing (0.3.10, the user: 快递什么的加个发光之类的明显一点 → 快递那些加发光), the soft disc
## the pickups lie on (Pickup.halo_texture): GLOW_SCALE times the thing's size, its kind's colour
## (the minimap's until 0.4.6, a little lighter; a golden desk's gold), swelling and shrinking by GLOW_PULSE and
## brightening and dimming between GLOW_ALPHA, GLOW_SPEED radians a second; and every GLOW_FLASH_EVERY
## seconds the thing itself flashes brighter for a moment, like the pickups' twinkle. Each its own
## phase, so they don't pulse in step.
const GLOW_SCALE := 2.6
const GLOW_PULSE := 0.12
const GLOW_ALPHA := Vector2(0.65, 1.0)
const GLOW_SPEED := 2.4
const GLOW_FLASH_EVERY := 3.0
const GLOW_FLASH_SECONDS := 0.3
const GLOW_COLORS := {"parcel": Color("ffc46b"), "room": Color("7fb2ff"), "desk": Color("6fd68a"),
	"takeout": Color("ff9ec4"), "pantry": Color("7fd6e0"), "nap": Color("ffd25e")}
const PANTRY_INK := Color("2a8f9c")
const FONT_SIZE := 13
const LABEL_DROP := 34.0
const TRIES := 80

var game: Game
## Every thing on the map: {kind: parcel / room / desk, at, sprite, held (seconds stood in
## its ring), `expires` (seconds till it goes unused, WAITS), and for a room `state` (idle / on),
## `left` (the meeting's seconds) and `elites`; for a parcel `state` (falling / down) and `left`
## (seconds till it lands); a desk `golden`}.
var _things: Array[Dictionary] = []
## Seconds of play, for the glows (GLOW_SPEED).
var _glow_clock := 0.0
## Each kind's clock this run: {kind: {first, every (seconds, the day's rule's or EVERY), next (the
## run time the next comes at)}}.
var plans := {}
## How many of each kind came this run, used or not (the run's data: `parcels_dropped`).
var appeared := {"parcel": 0, "room": 0, "desk": 0, "takeout": 0, "pantry": 0, "nap": 0}
## Desks charged while something else held the game (Game.offer_desk), offered in turn.
var desk_waiting: Array[bool] = []
var parcels_opened := 0
var takeouts_opened := 0
var pantries_used := 0
var rooms_won := 0
var rooms_lost := 0
var _labels: Node2D
var _label_queue: Array = []


func _init() -> void:
	# On the ground, like the landmarks' rings: under the pickups and everyone.
	z_index = -6
	_labels = Node2D.new()
	# Relative to this node's -6: 20 overall, the damage numbers' layer.
	_labels.z_index = 26
	_labels.draw.connect(_draw_labels)
	add_child(_labels)
	# In 2.5D the labels stand on the overlay (draw_upright); the rings stay on the ground.
	add_to_group(View25D.UPRIGHT_GROUP)


func _ready() -> void:
	# The day's rule may bring one kind more often (奶茶断供, 全员开会, 工位翻倍; Rules, 0.4.5).
	plans = {
		"parcel": {"first": PARCEL_FIRST, "every": game.rules.seconds_between("parcel", PARCEL_EVERY)},
		"room": {"first": ROOM_FIRST, "every": game.rules.seconds_between("room", ROOM_EVERY)},
		"desk": {"first": DESK_FIRST, "every": game.rules.seconds_between("desk", DESK_EVERY)},
		"pantry": {"first": PANTRY_FIRST, "every": PANTRY_EVERY},
		"nap": {"first": NAP_FIRST, "every": NAP_EVERY},
	}
	# No 外卖 on 奶茶断供's days: it is the only thing that holds a 珍珠奶茶.
	if game.rules.parcels_heal():
		plans["takeout"] = {"first": TAKEOUT_FIRST, "every": TAKEOUT_EVERY}
	for kind: String in plans:
		plans[kind]["next"] = plans[kind]["first"]


## Everything on the map now (read only; the smoke test's, the minimap's until 0.4.6).
func things() -> Array[Dictionary]:
	return _things


func _process(_delta: float) -> void:
	queue_redraw()
	_labels.queue_redraw()


## Game._process, while a run is on.
func tick(delta: float) -> void:
	if not desk_waiting.is_empty():
		game.offer_desk(desk_waiting.pop_front())
	for kind: String in plans:
		var plan: Dictionary = plans[kind]
		if game.elapsed >= plan["next"]:
			_come(kind)
			# The next on the clock: one at a time even when a test starts the run late (--from).
			plan["next"] = plan["first"] + (floorf((game.elapsed - plan["first"]) / plan["every"]) + 1.0) * plan["every"]
	_glow_clock += delta
	for thing in _things:
		_tick_glow(thing)
	var player_at := game.player.position
	for i in range(_things.size() - 1, -1, -1):
		var thing := _things[i]
		var distance := player_at.distance_to(thing["at"])
		match thing["kind"]:
			"parcel":
				if _tick_parcel(thing, distance, delta):
					_remove(i)
			"desk":
				var inside := distance <= DESK_RADIUS
				if _stand(thing, inside, delta) >= DESK_CHARGE:
					Effects.ring(game, thing["at"], DESK_RADIUS, GOLD if thing["golden"] else Art.GREEN)
					_remove(i)
					if thing["golden"]:
						game.achievements.on_golden_desk()
					game.offer_desk(thing["golden"])
				elif _wait(thing, inside, delta):
					_remove(i)
			"room":
				if _tick_room(thing, distance, delta):
					_remove(i)
			"takeout":
				if distance <= PARCEL_REACH:
					takeouts_opened += 1
					Sound.play("pick")
					Effects.poof(game, thing["at"], GLOW_COLORS["takeout"])
					game.drop(Pickup.Kind.HEAL, thing["at"], 1)
					_remove(i)
				elif _wait(thing, false, delta):
					_remove(i)
			"nap":
				if distance <= PARCEL_REACH:
					Effects.poof(game, thing["at"], GLOW_COLORS["nap"])
					game.take_nap(NAP_SECONDS)
					_remove(i)
				elif _wait(thing, false, delta):
					_remove(i)
			"pantry":
				var in_pantry := distance <= PANTRY_RADIUS
				if _stand(thing, in_pantry, delta) >= PANTRY_CHARGE:
					pantries_used += 1
					Sound.play("pick")
					Effects.ring(game, thing["at"], PANTRY_RADIUS, GLOW_COLORS["pantry"])
					Effects.callout(game, game.player.position, tr("续上了！移速 +%d%% · %d 秒") % [roundi((PANTRY_SPEED - 1.0) * 100.0), roundi(PANTRY_SECONDS)], GLOW_COLORS["pantry"], 15)
					game.player.rush(PANTRY_SPEED, PANTRY_SECONDS)
					_remove(i)
				elif _wait(thing, in_pantry, delta):
					_remove(i)


## Seconds stood in a ring so far: up while inside, back down as fast outside (as a landmark's).
func _stand(thing: Dictionary, inside: bool, delta: float) -> float:
	thing["held"] = thing["held"] + delta if inside else maxf(0.0, thing["held"] - delta)
	return thing["held"]


## Counts a thing's WAITS down while the player isn't in its ring (a parcel's all along). True once
## it's up: gone unused, with a puff.
func _wait(thing: Dictionary, inside: bool, delta: float) -> bool:
	if not inside:
		thing["expires"] -= delta
	if thing["expires"] > 0.0:
		return false
	Effects.poof(game, thing["at"], Art.INK_MUTED)
	return true


## A room's meeting: waits for the player to stand in (ROOM_WAITS at most), then runs ROOM_SECONDS.
## True once it's over, or gone unused.
func _tick_room(room: Dictionary, distance: float, delta: float) -> bool:
	if room["state"] == "idle":
		var inside := distance <= ROOM_RADIUS
		if _stand(room, inside, delta) >= ROOM_ENTER:
			_start_meeting(room)
			return false
		return _wait(room, inside, delta)
	room["left"] -= delta
	var out := _elites_left(room)
	if out == 0:
		rooms_won += 1
		Sound.play("payout")
		# Said by the bonus's cut-in now (Game.open_meeting_bonus, 0.3.19), not a line at the top.
		Effects.ring(game, room["at"], ROOM_RADIUS * 2.0, Art.BRAND)
		# The first boss's year-end bonus (its pay and an upgrade), opened like one.
		game.open_meeting_bonus()
		return true
	if room["left"] <= 0.0:
		rooms_lost += 1
		game.announce(tr("会没开完…精英还在"))
		return true
	return false


func _start_meeting(room: Dictionary) -> void:
	room["state"] = "on"
	room["left"] = ROOM_SECONDS
	var elites := []
	for i in ROOM_ELITES:
		var direction := Vector2.from_angle(TAU * i / ROOM_ELITES)
		var enemy := game.spawn_enemy(game.spawner.crowd_type(), game.player.position + direction * ROOM_CLOSE_IN)
		enemy.make_champion(ROOM_ELITE_HEALTH)
		elites.append(enemy)
	room["elites"] = elites
	Sound.play("alarm")
	# A cut-in since 0.3.20 (the user picked 紧急会议开始), the line at the top when one can't play.
	if not game.play_cut_in("meeting_room", tr("紧急会议！"), tr("%d 秒内打掉围上来的 %d 个精英，打完选一张卡") % [roundi(ROOM_SECONDS), ROOM_ELITES]):
		game.announce(tr("紧急会议！%d 秒内打掉 %d 个精英") % [roundi(ROOM_SECONDS), ROOM_ELITES])


## A room's elites still against the player: not dead, not turned to the player's side.
func _elites_left(room: Dictionary) -> int:
	var count := 0
	# Untyped: a killed elite is freed a frame later, and a typed loop variable can't hold a freed one.
	for enemy in room["elites"]:
		if is_instance_valid(enemy) and not enemy.dead and enemy.ally_left <= 0.0:
			count += 1
	return count


## A parcel's fall, its time on the ground and its opening. True once it's gone, opened or left.
func _tick_parcel(parcel: Dictionary, distance: float, delta: float) -> bool:
	if parcel["state"] == "aloft":
		# Still on the plane (City's BannerPlane lets it go: _let_go).
		return false
	if parcel["state"] == "falling":
		parcel["left"] -= delta
		if parcel["left"] > 0.0:
			return false
		parcel["state"] = "down"
		var sprite: Sprite2D = parcel["sprite"]
		sprite.texture = Art.texture("parcel")
		sprite.scale = Vector2.ONE * Art.scale_for("parcel", PARCEL_SIZE)
		sprite.position = parcel["at"]
		# In 2.5D every standing sprite keeps the view's own z (View25D.CARD_Z), in the air or down.
		if View25D.live == null:
			sprite.z_index = 1
		Effects.poof(game, parcel["at"], Color("c8a06a"))
		Sound.play("click")
	if distance <= PARCEL_REACH:
		_open_parcel(parcel)
		return true
	return _wait(parcel, false, delta)


func _open_parcel(parcel: Dictionary) -> void:
	parcels_opened += 1
	Sound.play("pick")
	Effects.poof(game, parcel["at"], Color("c8a06a"))
	drop_loot(parcel["at"])


## A parcel's stars (PARCEL_XP) and its magnet (PARCEL_LOOT's one thing since 0.8.17), side by side
## `at`; which thing it was. A parcel's (and 0.3.0–0.3.38 a landmark checked in at's too).
func drop_loot(at: Vector2) -> String:
	# No stars with it since 0.8.17 (the user: 快递只有磁铁; PARCEL_XP + PARCEL_XP_PER_MINUTE a minute before).
	game.drop(Pickup.Kind.MAGNET, at, 1)
	return "magnet"


## One `kind` coming by the player on its clock (plans): a parcel falls, a room or a desk turns up
## with a ring, a desk golden at DESK_GOLDEN_CHANCE.
func _come(kind: String) -> void:
	var golden := kind == "desk" and game.object_rng.randf() < DESK_GOLDEN_CHANCE
	var thing := _add(kind, golden, _drop_spot(_radius_of(kind)))
	appeared[kind] += 1
	if kind == "parcel":
		# The banner plane brings it (0.8.11); with no city (a test's bare game) it just falls.
		if game.city != null:
			game.city.send_parcel(thing["at"] - Vector2(0.0, PARCEL_FALL_HEIGHT), _let_go.bind(thing))
		else:
			_let_go(thing)
	else:
		Effects.ring(game, thing["at"], _radius_of(kind), GOLD if golden else GLOW_COLORS[kind])
		Sound.play("click")


## How far a `kind` reaches round its spot: a room's or a desk's ring, a parcel's box.
static func _radius_of(kind: String) -> float:
	match kind:
		"room":
			return ROOM_RADIUS
		"desk":
			return DESK_RADIUS
		"pantry":
			return PANTRY_RADIUS
	return PARCEL_SIZE / 2.0


## Lays a `kind` down at `at` with its picture, and returns it; a parcel waits on the plane
## (_come, "aloft") till it's let go over there (_let_go).
func _add(kind: String, golden: bool, at: Vector2) -> Dictionary:
	var waits: float = {"parcel": PARCEL_WAITS, "room": ROOM_WAITS, "desk": DESK_WAITS, "takeout": TAKEOUT_WAITS, "pantry": PANTRY_WAITS, "nap": NAP_WAITS}[kind]
	var thing := {"kind": kind, "at": at, "held": 0.0, "golden": golden, "state": "idle", "left": 0.0,
		"elites": [], "expires": waits}
	if kind == "parcel":
		thing["state"] = "aloft"
		thing["left"] = PARCEL_DROP_WARN
	var sprite: Sprite2D
	var size := PARCEL_SIZE
	match kind:
		"parcel":
			sprite = Art.sprite("parcel", PARCEL_SIZE)
		"room":
			sprite = Art.sprite("meeting_room", ROOM_SIZE)
			size = ROOM_SIZE
		"desk":
			sprite = Art.sprite("monitors", DESK_SIZE)
			size = DESK_SIZE
			if golden:
				sprite.modulate = GOLD
		"takeout":
			sprite = Art.sprite("takeout", TAKEOUT_SIZE)
			size = TAKEOUT_SIZE
		"nap":
			sprite = Art.sprite("nap", NAP_SIZE)
			size = NAP_SIZE
		"pantry":
			sprite = Art.sprite("pantry", PANTRY_SIZE)
			size = PANTRY_SIZE
	# The glow (GLOW_SCALE): over the rings drawn on this node, under the thing (added first, same z).
	var halo := Sprite2D.new()
	halo.texture = Pickup.halo_texture()
	halo.modulate = GOLD if golden else GLOW_COLORS[kind]
	halo.position = at
	halo.z_index = 1
	add_child(halo)
	thing["halo"] = halo
	thing["glow_scale"] = size * GLOW_SCALE / halo.texture.get_height()
	thing["glow_phase"] = game.object_rng.randf() * TAU
	thing["tint"] = sprite.modulate
	sprite.position = at
	# Just over the rings drawn on this node; a parcel in the air over everyone (20 overall) till it lands.
	sprite.z_index = 26 if thing["state"] == "aloft" else 1
	if thing["state"] == "aloft":
		sprite.modulate.a = 0.0
	add_child(sprite)
	thing["sprite"] = sprite
	_things.append(thing)
	return thing


## The plane lets a parcel go over its spot (City.send_parcel): it starts coming down under its
## parachute, its ring on the ground.
func _let_go(parcel: Dictionary) -> void:
	if not _things.has(parcel) or parcel["state"] != "aloft":
		return
	parcel["state"] = "falling"
	parcel["left"] = PARCEL_DROP_WARN
	var sprite: Sprite2D = parcel["sprite"]
	sprite.texture = Art.texture("parcel_parachute")
	sprite.scale = Vector2.ONE * Art.scale_for("parcel_parachute", PARCEL_CHUTE_SIZE)
	sprite.position = parcel["at"] - Vector2(0.0, PARCEL_FALL_HEIGHT)


func _remove(index: int) -> void:
	var sprite: Sprite2D = _things[index]["sprite"]
	sprite.queue_free()
	(_things[index]["halo"] as Sprite2D).queue_free()
	_things.remove_at(index)


## A thing's glow this frame (GLOW_SCALE): the halo swelling and brightening, the thing flashing now and then.
func _tick_glow(thing: Dictionary) -> void:
	var phase: float = thing["glow_phase"]
	var wave := sin(_glow_clock * GLOW_SPEED + phase)
	var halo: Sprite2D = thing["halo"]
	halo.scale = Vector2.ONE * float(thing["glow_scale"]) * (1.0 + GLOW_PULSE * wave)
	halo.modulate.a = lerpf(GLOW_ALPHA.x, GLOW_ALPHA.y, (wave + 1.0) / 2.0)
	var since := fmod(_glow_clock + phase, GLOW_FLASH_EVERY)
	var flash := clampf(1.0 - absf(since - GLOW_FLASH_SECONDS / 2.0) / (GLOW_FLASH_SECONDS / 2.0), 0.0, 1.0)
	var tint: Color = thing["tint"]
	var sprite: Sprite2D = thing["sprite"]
	sprite.modulate = tint.lerp(Color(tint.r * 1.7, tint.g * 1.7, tint.b * 1.7, tint.a), flash)
	if thing["kind"] == "parcel" and thing["state"] == "aloft":
		sprite.modulate.a = 0.0
		halo.modulate.a = 0.0
		return
	if thing["kind"] == "parcel" and thing["state"] == "falling":
		# Under its parachute (0.8.11): down at an even pace (1 at the top to 0 on the ground),
		# drifting either side less as it nears the ground, the box's feet landing on the spot; no
		# glow yet. (Until 0.8.11 it fell faster as it came, squared.)
		var height: float = thing["left"] / PARCEL_DROP_WARN
		var sway := sin(_glow_clock * 3.0 + phase) * PARCEL_SWAY * height
		var hang := (PARCEL_CHUTE_SIZE - PARCEL_SIZE) / 2.0
		sprite.position = thing["at"] + Vector2(sway, -PARCEL_FALL_HEIGHT * height - hang)
		halo.modulate.a = 0.0
		return
	if _blink_off(thing):
		sprite.modulate.a = 0.3
		halo.modulate.a *= 0.3


## Whether a thing about to go (its last BLINK_SECONDS) is in the off half of its blink: not while
## a parcel falls or a meeting runs.
func _blink_off(thing: Dictionary) -> bool:
	if thing["state"] in ["aloft", "falling", "on"] or thing["expires"] >= BLINK_SECONDS:
		return false
	return fmod(thing["expires"], BLINK_GAP) < BLINK_GAP / 2.0


## Where the next of a kind reaching `radius` comes (DROP_*): a random direction from the player,
## its whole ring on screen (RING_EDGE), its rim off the player, pushed out of buildings and the
## map's edge (City.resolve), not in water and clear of the others; after TRIES, the last one tried.
func _drop_spot(radius: float) -> Vector2:
	var nearest := maxf(DROP_NEAREST, radius + RING_CLEAR)
	# The box that's on screen all over (in 2.5D the near side of the view is narrower).
	var view := game.view_inner()
	var half := view - Vector2.ONE * DROP_MARGIN
	var farthest := clampf(minf(half.x, half.y), nearest, maxf(DROP_FARTHEST, nearest))
	var player_at := game.player.position
	var spot := player_at
	for attempt in TRIES:
		var direction := Vector2.from_angle(game.object_rng.randf() * TAU)
		var distance := lerpf(nearest, farthest, game.object_rng.randf())
		spot = game.city.resolve(player_at + direction * distance, radius)
		# A push out of a building may bring it close: still clear of the player, a ring's rim off them.
		if game.city.is_water(spot) or spot.distance_to(player_at) < maxf(nearest / 2.0, radius + PARCEL_REACH):
			continue
		if not game.on_screen(spot, -(radius + RING_EDGE)):
			continue
		if _things.all(func(thing: Dictionary) -> bool:
				return spot.distance_to(thing["at"]) >= radius + _radius_of(thing["kind"]) + DROP_APART):
			return spot
	return spot


func _draw() -> void:
	_label_queue.clear()
	if game.state == Game.State.TITLE:
		return
	var reach := game.view_half() + Vector2.ONE * (DESK_RADIUS + 40.0)
	# The parcel's label first: 外卖 and 茶水间 have theirs under the same match below.
	for thing in _things:
		var offset: Vector2 = thing["at"] - game.player.position
		if absf(offset.x) > reach.x or absf(offset.y) > reach.y:
			continue
		# Each says what it is and what it's for, on two lines (0.3.11, the user: 紧急会议室是干啥的，地图上都标清楚).
		match thing["kind"]:
			"parcel":
				if thing["state"] == "falling":
					_draw_drop(thing)
				# Nothing on the ground while it's still on the plane (0.8.11).
				elif thing["state"] == "down" and offset.length() <= PARCEL_LABEL_REACH:
					_label(thing["at"], PARCEL_SIZE * 0.5 + 12.0, tr("快递 · 碰一下就开") + "\n" + tr("一块磁铁"), Color("a8743a"))
			"nap":
				if offset.length() <= PARCEL_LABEL_REACH:
					_label(thing["at"], NAP_SIZE * 0.5 + 12.0, tr("午休 · 碰一下") + "\n" + tr("所有怪停 %d 秒") % roundi(NAP_SECONDS), Color("a8743a"))
			"takeout":
				if offset.length() <= PARCEL_LABEL_REACH:
					_label(thing["at"], TAKEOUT_SIZE * 0.5 + 12.0, tr("外卖 · 碰一下就拿") + "\n" + tr("一杯珍珠奶茶"), Color("c2527f"))
			"pantry":
				if not _blink_off(thing):
					_draw_ring(thing["at"], PANTRY_RADIUS, thing["held"] / PANTRY_CHARGE, PANTRY_INK, GLOW_COLORS["pantry"].lightened(0.5))
				_label(thing["at"], PANTRY_RADIUS, tr("茶水间 · 接水 %d/%d") % [floori(thing["held"]), roundi(PANTRY_CHARGE)] + "\n" \
					+ tr("站满 %d 秒，移速 +%d%% 持续 %d 秒") % [roundi(PANTRY_CHARGE), roundi((PANTRY_SPEED - 1.0) * 100.0), roundi(PANTRY_SECONDS)], PANTRY_INK)
			"room":
				_draw_room(thing)
			"desk":
				var color: Color = GOLD if thing["golden"] else Art.GREEN
				if not _blink_off(thing):
					_draw_ring(thing["at"], DESK_RADIUS, thing["held"] / DESK_CHARGE, color, Art.MINT_LIGHT)
				var name := tr("金色工位") if thing["golden"] else tr("工位")
				var what := tr("站满 %d 秒选一张史诗 / 传说属性卡") if thing["golden"] else tr("站满 %d 秒选一张属性卡")
				_label(thing["at"], DESK_RADIUS, tr("%s · 充电 %d/%d") % [name, floori(thing["held"]), roundi(DESK_CHARGE)] + "\n" \
					+ what % roundi(DESK_CHARGE), Art.GREEN_INK)


func _draw_room(room: Dictionary) -> void:
	if room["state"] == "idle":
		if not _blink_off(room):
			_draw_ring(room["at"], ROOM_RADIUS, room["held"] / ROOM_ENTER, Art.LINK, Art.SKY_LIGHT)
		_label(room["at"], ROOM_RADIUS, tr("紧急会议室 · 站进圈开会") + "\n" \
			+ tr("%d 秒内打完 %d 个精英，选一张卡") % [roundi(ROOM_SECONDS), ROOM_ELITES], Art.LINK)
		return
	# The meeting on: the ring empties as the time runs out.
	_draw_ring(room["at"], ROOM_RADIUS, room["left"] / ROOM_SECONDS, Art.BOSS_RED, Art.PINK_LIGHT)
	_label(room["at"], ROOM_RADIUS, tr("会议中 %d 秒 · 还剩 %d 个") % [ceili(room["left"]), _elites_left(room)], Art.BOSS_RED)


## Where a falling parcel will land (PARCEL_DROP_RING): a warm ring, its disc filling in as it comes.
func _draw_drop(parcel: Dictionary) -> void:
	var color: Color = GLOW_COLORS["parcel"]
	var landed: float = 1.0 - parcel["left"] / PARCEL_DROP_WARN
	draw_circle(parcel["at"], PARCEL_DROP_RING * (0.3 + 0.7 * landed), Color(color, 0.25 + 0.35 * landed))
	draw_arc(parcel["at"], PARCEL_DROP_RING, 0.0, TAU, 32, Color(color.darkened(0.25), 0.9), 2.0, true)


## A ring on the ground, its rim filled `ratio` of the way round from the top.
func _draw_ring(center: Vector2, radius: float, ratio: float, color: Color, fill: Color) -> void:
	draw_circle(center, radius, Color(fill, 0.45))
	draw_arc(center, radius, 0.0, TAU, 48, Color(color, 0.9), 3.0, true)
	if ratio > 0.0:
		draw_arc(center, radius - 4.0, -PI / 2.0, -PI / 2.0 + TAU * minf(ratio, 1.0), 48, color, 6.0, true)


func _label(center: Vector2, radius: float, text: String, color: Color) -> void:
	_label_queue.append([center + Vector2(0.0, radius + LABEL_DROP - 20.0), text, color])


func _draw_labels() -> void:
	if View25D.live != null:
		return
	# Each line kept on screen (LABEL_EDGE; the camera sits on the player): a thing near the side
	# had its label run off it.
	var left := game.player.position.x - game.view_inner().x + LABEL_EDGE
	var right := game.player.position.x + game.view_inner().x - LABEL_EDGE
	for label: Array in _label_queue:
		_draw_label(_labels, label[0], label[1], label[2], left, right)


## The labels on the 2.5D overlay (View25D.UPRIGHT_GROUP), each standing on its spot on the ground
## and kept inside the screen's sides. _draw refills the queue every frame; read before it, it's
## last frame's, one frame behind at most.
func draw_upright(view: View25D, canvas: CanvasItem) -> void:
	var right := view.screen_size().x - LABEL_EDGE
	for label: Array in _label_queue:
		var at := view.card_point(label[0])
		if at.is_finite():
			_draw_label(canvas, at, label[1], label[2], LABEL_EDGE, right)


## One label's lines at `at` (the first line's baseline middle) on `canvas`, each kept between
## `left` and `right`.
func _draw_label(canvas: CanvasItem, at: Vector2, text: String, color: Color, left: float, right: float) -> void:
	var font := Art.font(700)
	# Line by line, each centred (0.3.11: a name line and a what-it's-for line).
	var lines: PackedStringArray = text.split("\n")
	for i in lines.size():
		var line := lines[i]
		var size := FONT_SIZE if i == 0 else FONT_SIZE - 2
		var width := font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
		var baseline := at + Vector2(-width / 2.0, i * (FONT_SIZE + 3.0))
		baseline.x = clampf(baseline.x, left, maxf(left, right - width))
		canvas.draw_string_outline(font, baseline, line, HORIZONTAL_ALIGNMENT_LEFT, -1, size, 4, Art.PAPER)
		canvas.draw_string(font, baseline, line, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)
