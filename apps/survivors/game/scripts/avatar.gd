class_name Avatar
extends RefCounted
## The 工牌's photo (0.8.0, the user: 自选个头像，然后用工牌的形式展示，支持发型切换，眼镜，嘴巴这种): a
## face put together from parts (AvatarParts, the Notion-style pack in assets/avatar-parts), one
## of each kind, plus a hair colour and the photo's background. It goes on the 工牌 (StaffBadge),
## the 排行榜's rows and the home screen's 个人 chip, in place of the day's job (the user: 人物头像
## 不要用职业).
##
## A look is kept as a short code, "n1:" and twelve numbers (each kind's part, then the two
## colours), so it fits the account's avatar field on the server (Cloud.publish_avatar), which
## the boards send with every row. A board row without one (an account from before, or the player
## never got past 入职) gets a face made from its account id, the same on every device.
##
## The parts are SVG drawn as the game runs (Image.load_svg_from_string), so a face is sharp at
## any size; drawing takes a few milliseconds, so the textures are kept, and a page of many
## (a board) has them drawn a few per frame (show_in).
##
## Picking part by part went in 0.8.1 (the user: 选择有点多了 → 都去掉，只支持随机 → 只能选性别):
## the player picks 男 or 女 and shuffles, random_look drawing from that gender's parts (POOLS).
## Codes from 0.8.0's editor still draw as they were; any part can be in a code.

const TAG := "n1"
## Bottom to top, as the parts stack; the code's numbers in this order, then HAIR and BACK.
const KINDS := ["face", "nose", "mouth", "eyes", "eyebrows", "glasses", "hair", "accessories", "details", "beard"]
const HAIR := "hair_color"
const BACK := "back"
## Kinds whose part 0 is nothing at all (no glasses, bald …).
const OPTIONAL := ["glasses", "hair", "accessories", "details", "beard"]
## Hair (and beard) colours: the ink black, browns, blond, red, and a few no one is born with.
const HAIR_COLORS := ["2f3542", "5a3b2e", "8d5a3b", "d9a441", "c0504d", "5b9cff", "ff8fa0", "b8bec9"]
## The photo's background: the game's soft fills.
const BACKS := ["bcdcf2", "f7c948", "bfe3cf", "f6c6cf", "d9d1f2", "f3efe6", "ffd8b5", "e5f0fb"]
## How often a random face goes without each of these (most people wear no beard or earrings).
const NONE_CHANCE := {"glasses": 0.55, "accessories": 0.7, "details": 0.7, "beard": 0.75, "hair": 0.05}
## A random face's hair colour: the natural ones far more often.
const HAIR_WEIGHTS := [5.0, 4.0, 2.0, 1.5, 1.0, 0.4, 0.4, 0.6]
const MALE := "male"
const FEMALE := "female"
## The parts a random face of each gender draws from (0.8.1, sorted by eye from the pack): the
## short hairstyles (and, now and then, none) or the long ones, tied up or down; beards only on
## men; earrings, blush and the heart and lipstick mouths only on women. Kinds not listed draw
## from every part; the eye patch (accessory 10) from neither.
const POOLS := {
	MALE: {
		"hair": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
			31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48],
		"accessories": [0, 11, 12, 13, 14],
		"details": [0, 4, 5, 6, 7, 8, 10, 11, 12],
		"mouth": [0, 1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
	},
	FEMALE: {
		"hair": [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58],
		"accessories": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14],
		"details": [0, 1, 2, 3, 9, 13],
		"beard": [0],
	},
}
const INK := "2f3542"

## Which part of the 1080 canvas to show: all of it; the 工牌's photo (head and shoulders' room);
## just the head, for the small ones (a board row, the chip), where every pixel counts.
const VIEW_FULL := Rect2(0, 0, 1080, 1080)
## 0.8.1 (the user: 头像在左上角有点 cut off 了): from y 100, as the buns and quiffs reach y 120 (the
## head view cut them at 230); the long hair spreading past the sides is cut, as a photo would.
const VIEW_PHOTO := Rect2(90, 100, 900, 900)
const VIEW_HEAD := Rect2(110, 100, 860, 860)
## The background's corner, as a share of its side (matched by the frames drawn round it).
const CORNER := 0.2

## How long drawing may take in a frame when many are waiting (show_in), in microseconds.
const FRAME_BUDGET_USEC := 6000
## Textures kept before the oldest are let go.
const CACHE_SIZE := 400

static var _cache := {}
static var _queue: Array = []
static var _draining := false


## The look in `code`, {} when it isn't one (another version's, or made up).
static func parse(code: String) -> Dictionary:
	if not code.begins_with(TAG + ":"):
		return {}
	var numbers := code.substr(TAG.length() + 1).split(".")
	if numbers.size() != KINDS.size() + 2:
		return {}
	var look := {}
	for i in numbers.size():
		if not numbers[i].is_valid_int():
			return {}
		var kind: String = _all_kinds()[i]
		var value := numbers[i].to_int()
		if value < 0 or value >= count(kind):
			return {}
		look[kind] = value
	return look


static func encode(look: Dictionary) -> String:
	var numbers := PackedStringArray()
	for kind: String in _all_kinds():
		numbers.append(str(int(look.get(kind, 0))))
	return TAG + ":" + ".".join(numbers)


## How many choices `kind` has (a kind of part, HAIR or BACK).
static func count(kind: String) -> int:
	match kind:
		HAIR:
			return HAIR_COLORS.size()
		BACK:
			return BACKS.size()
	return (AvatarParts.PARTS[kind] as Array).size()


## A random face (入职's first one, 随机), mostly as people look: see NONE_CHANCE, HAIR_WEIGHTS; of
## `gender` (MALE or FEMALE, from POOLS), or either at random.
static func random_look(rng: RandomNumberGenerator, gender: String = "") -> Dictionary:
	if gender != MALE and gender != FEMALE:
		gender = MALE if rng.randf() < 0.5 else FEMALE
	var pools: Dictionary = POOLS[gender]
	var look := {}
	for kind: String in KINDS:
		var choices: Array = pools.get(kind, range(count(kind)))
		var some: Array = choices.filter(func(part: int) -> bool: return part != 0) if OPTIONAL.has(kind) else choices
		# Part 0 of an optional kind is "none": taken at its NONE_CHANCE where the pool has it.
		if some.is_empty() or (choices.has(0) and OPTIONAL.has(kind) and rng.randf() < NONE_CHANCE.get(kind, 0.0)):
			look[kind] = 0
		else:
			look[kind] = some[rng.randi_range(0, some.size() - 1)]
	look[HAIR] = rng.rand_weighted(PackedFloat32Array(HAIR_WEIGHTS))
	look[BACK] = rng.randi_range(0, BACKS.size() - 1)
	return look


## A face's gender by its hair (0.8.1's only choice): one of the long hairstyles is 女, else 男.
static func gender_of(code: String) -> String:
	var look := parse(code)
	if look.is_empty():
		return MALE
	return FEMALE if (POOLS[FEMALE]["hair"] as Array).has(int(look["hair"])) else MALE


## The face an account without one of its own gets: the same for `seed_text` (its id) everywhere.
static func look_for(seed_text: String) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(seed_text)
	return random_look(rng)


## The code to draw for a board row or anyone else: theirs when it's a good one, else one from `id`.
static func code_or_default(code: String, id: String) -> String:
	return code if not parse(code).is_empty() else encode(look_for(id))


## The face as one SVG, showing `view` of the canvas, on its background unless `back` is false.
static func svg(look: Dictionary, view: Rect2, back: bool = true) -> String:
	var hair: String = HAIR_COLORS[int(look.get(HAIR, 0))]
	var text := '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%d %d %d %d">' % [view.position.x, view.position.y, view.size.x, view.size.y]
	var frame := '<rect x="%d" y="%d" width="%d" height="%d" rx="%d"' % [view.position.x, view.position.y,
		view.size.x, view.size.y, view.size.x * CORNER]
	# The parts are cut to the background's rounded square (0.8.2, the user: 有些头像都溢出框了): long
	# hair and the shoulders reached into its corners, past the frame drawn round it.
	text += '<defs><clipPath id="frame">%s/></clipPath></defs>' % frame
	if back:
		text += '%s fill="#%s"/>' % [frame, BACKS[int(look.get(BACK, 0))]]
	text += '<g clip-path="url(#frame)">'
	for kind: String in KINDS:
		var part: String = AvatarParts.PARTS[kind][int(look.get(kind, 0))]
		# The face's own shape is filled white (notion-avatar does the same).
		text += ("<g fill='#ffffff'>%s</g>" if kind == "face" else "<g>%s</g>") % part
	text += "</g></svg>"
	return text.replace("{I}", "#" + INK).replace("{H}", "#" + hair)


## The face in `code` drawn `pixels` across, kept for the next time; null for a code that isn't one.
static func texture(code: String, pixels: int, view: Rect2 = VIEW_PHOTO, back: bool = true) -> Texture2D:
	var key := "%s|%d|%s|%s" % [code, pixels, view, back]
	if _cache.has(key):
		return _cache[key]
	var look := parse(code)
	if look.is_empty():
		return null
	var image := Image.new()
	if image.load_svg_from_string(svg(look, view, back), pixels / view.size.x) != OK:
		return null
	var drawn := ImageTexture.create_from_image(image)
	if _cache.size() >= CACHE_SIZE:
		_cache.erase(_cache.keys()[0])
	_cache[key] = drawn
	return drawn


## Puts the face in `code` on `rect`: at once when it's drawn already, else in a few frames (many
## at once share each frame's FRAME_BUDGET_USEC). `pixels` is how big to draw it, which should be
## the size it's shown at times the screen's scale, for sharp lines.
static func show_in(rect: TextureRect, code: String, pixels: int, view: Rect2 = VIEW_PHOTO, back: bool = true) -> void:
	var key := "%s|%d|%s|%s" % [code, pixels, view, back]
	if _cache.has(key):
		rect.texture = _cache[key]
		return
	rect.set_meta("avatar_key", key)
	_queue.append([rect, code, pixels, view, back, key])
	if not _draining:
		_draining = true
		(Engine.get_main_loop() as SceneTree).process_frame.connect(_drain)


static func _drain() -> void:
	var started := Time.get_ticks_usec()
	while not _queue.is_empty() and Time.get_ticks_usec() - started < FRAME_BUDGET_USEC:
		var job: Array = _queue.pop_front()
		# Checked before it is given a type (0.9.2): a freed one assigned to a typed variable is a
		# script error in a debug build, which ended this frame's drawing (a page rebuilt while its
		# faces were still queued, as the title screen is).
		if not is_instance_valid(job[0]):
			continue
		var rect: TextureRect = job[0]
		# Asked for another face since (a board row redrawn).
		if rect.get_meta("avatar_key", "") != job[5]:
			continue
		rect.texture = texture(job[1], job[2], job[3], job[4])
	if _queue.is_empty():
		_draining = false
		(Engine.get_main_loop() as SceneTree).process_frame.disconnect(_drain)


## How many pixels to draw something shown `size` across, for the screen it's on.
static func pixels_for(size: float) -> int:
	var tree := Engine.get_main_loop() as SceneTree
	var scale := 1.0
	if tree != null and tree.root != null:
		scale = maxf(1.0, tree.root.get_final_transform().get_scale().x)
	return ceili(size * scale * 1.5)


## This player's own face (made on 入职 or changed on the 工牌 since), "" before the first.
static func mine() -> String:
	var saved := str(Progress.profile("avatar", ""))
	var code := saved.get_slice(":", 1) + ":" + saved.get_slice(":", 2) if saved.count(":") == 2 else ""
	return code if not parse(code).is_empty() else ""


## Keeps `code` as this player's face (the save, which the cloud save carries to their other
## devices) and puts it on their account for the boards.
static func save_mine(code: String) -> void:
	if parse(code).is_empty():
		return
	Progress.set_profile("avatar", "%d:%s" % [int(Time.get_unix_time_from_system()), code])
	Progress.save()
	if Cloud.shared() != null:
		Cloud.shared().publish_avatar()


## The 工牌's 工号: four digits from the account's id, the same on every device; "" without one.
static func staff_number(account_id: String) -> String:
	if account_id.is_empty():
		return ""
	return "%04d" % (absi(hash(account_id)) % 10000)


static func _all_kinds() -> Array:
	return KINDS + [HAIR, BACK]
