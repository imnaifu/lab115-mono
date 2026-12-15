class_name Rules
extends RefCounted
## 规则卡 and 今日规则 (0.4.5, the user: 规则都做). Two kinds of rule change a run, both from the day:
## - 今日规则 (RULES): the day's twist on the world, one a day (rule_for), the same for everyone that
##   day: more enemies and more stars, the bosses early but weaker, twice the desks… each gives
##   something and takes something (the user's 有得有失). Home says which it is under 今日局.
## - 规则卡 (CARDS): after 开始搬砖 the run waits on three of them, drawn from the day's seed (card_ids),
##   and the player takes one for the run (Game.offer_rule_cards; again each run, 再来一局 too). Each
##   trades one thing for another. The five that only move numbers are within ±0.3 logit of a plain
##   run by the balance formula (DESIGN.md 2.8); all eleven were measured with the balance bot and
##   four of them changed after it (DESIGN.md 2.18).
## Neither is on the boards (the user: 榜不显示卡); both are in the run's data (Telemetry: `card`,
## `rule`), on the pause and result screens and on the share image.
##
## The numbers each one changes are in its entry (the keys apply_card and the getters below read),
## its text written to match them: change one, change the other.

## The 规则卡: `name`, `art`, `text` (the card's line, as the level-up's), and what it changes:
## `might` added to the damage multiplier, `max_hp` / `armor` / `speed` added, `cooldown` /
## `pickup` / `speed_times` multiplying, `rerolls` added, `xp` multiplying every star, `weapons`
## the most a run carries, `extra_cards` more on every level-up / boss / desk offer with `flat` all
## of them 普通, `vest_at` the run time at which `vest_might` more damage comes, `okr_seconds` how
## long a boss may stay before it counts as late (`okr_late_damage` times its damage from then on;
## down before then, one more pick).
const CARDS := {
	"solo": {"name": "单兵作战", "art": "ach_crosshair", "text": "伤害 +25%，生命 −40",
		"might": 0.25, "max_hp": -40.0},
	# 0.8.8 renamed three for jokes any big-tech worker gets (the user: 大厂梗找那种通用的): 铁饭碗 →
	# 带薪养老 (retired in place), 润 → 快速迭代 (move fast and break things), and 期权画饼 → 熬到兑现
	# (a vesting cliff; not 画饼 twice, the user: 不要叫画饼了，重复了, 老板画饼 being a boss).
	"iron_bowl": {"name": "带薪养老", "art": "ach_shield_heart", "text": "护甲 +3，伤害 −15%",
		"armor": 3.0, "might": -0.15},
	"layoff": {"name": "裁员优化", "art": "layoff", "text": "冷却 −20%，生命 −30",
		"cooldown": 0.8, "max_hp": -30.0},
	"lie_flat": {"name": "躺平", "art": "nap", "text": "生命 +30，移速 −10",
		"max_hp": 30.0, "speed": -10.0},
	"run": {"name": "快速迭代", "art": "move_fast", "text": "移速 +12，生命 −20",
		"speed": 12.0, "max_hp": -20.0},
	"lean": {"name": "精简编制", "art": "reorg", "text": "最多带 4 把武器（平时 6 把），伤害 +15%",
		"weapons": 4, "might": 0.15},
	"remote": {"name": "远程办公", "art": "timezone_call", "text": "拾取范围 ×1.5，移速 −15%",
		"pickup": 1.5, "speed_times": 0.85},
	"flat": {"name": "扁平化管理", "art": "committee", "text": "升级、boss、工位的卡全是普通，每次多一张",
		"extra_cards": 1, "flat": true},
	"vesting": {"name": "熬到兑现", "art": "icon_lock", "text": "5:00 前伤害 −10%，之后 +30%",
		"might": -0.1, "vest_at": 300.0, "vest_might": 0.4},
	"job_hop": {"name": "跳槽", "art": "headhunter", "text": "刷新 +3，经验 −15%",
		"rerolls": 3, "xp": 0.85},
	# DDL since 0.8.17 (OKR until then, with the KPI enemy's picture: the enemy is OKR now, the user:
	# 规则里面 okr 重复了，换一下); its id and keys keep the old name.
	"okr": {"name": "DDL", "art": "deadline", "text": "boss 出场 60 秒内打掉多选一次；超过 60 秒它打你 ×1.5",
		"okr_seconds": 60.0, "okr_late_damage": 1.5},
}
## The order the 官网 lists them in, and the pool card_ids draws from.
const CARD_ORDER := ["solo", "iron_bowl", "layoff", "lie_flat", "run", "lean", "remote", "flat", "vesting", "job_hop", "okr"]
## How many 规则卡 a run picks from.
const CARD_CHOICES := 3

## The 今日规则: `name`, `art`, `text` (one line, on home and the pause screen), and what it changes:
## `spawn` times the crowd's spawns, `xp` times every star, `mob_speed` / `mob_hp` times a regular
## enemy's speed and health, `no_heal` no 外卖 (the 珍珠奶茶's, the parcels' until 0.8.17), `parcel_every` / `room_every` /
## `desk_every` seconds between each coming by the player (MapObjects' PARCEL_EVERY / ROOM_EVERY /
## DESK_EVERY otherwise; 0.4.5 `parcels`, `rooms` and `desks`, how many lay about the map from the
## start: parcels 15 for 10, rooms 6 for 3, desks 6 for 3), `ring` times each ring's enemies
## with `ring_magnet` a magnet by the player as one closes in, `boss_early` seconds sooner for
## every boss (0.8.9: until then `boss_at`, the first four's times; the ones past 8:00 came as ever)
## with `boss_hp` times their health.
const RULES := {
	"involution": {"name": "内卷", "art": "juanwang", "text": "怪多 30%，经验也多 30%",
		"spawn": 1.3, "xp": 1.3},
	"scope_change": {"name": "需求变更", "art": "scope_change", "text": "小怪移速 +15%，血量 −20%",
		"mob_speed": 1.15, "mob_hp": 0.8},
	# The 外卖 doesn't come (0.8.17: it holds the 珍珠奶茶 now) and the parcels come every 40 s where
	# they come every 60 (until then: none in the parcels, which came every 20 s for 30).
	"no_boba": {"name": "奶茶断供", "art": "boba", "text": "今天不送外卖，快递从每分钟一个变成每 40 秒一个",
		"no_heal": true, "parcel_every": 40.0},
	"double_ring": {"name": "合围加倍", "art": "at_here", "text": "合围的怪翻倍，每次合围身边掉一个磁铁",
		"ring": 2, "ring_magnet": true},
	"all_hands": {"name": "天天开会", "art": "meeting", "text": "会议室从每 3 分钟一间变成每 1.5 分钟一间",
		"room_every": 90.0},
	"inspection": {"name": "老板视察", "art": "inspection", "text": "每个 boss 都提前 30 秒来，血量 −20%",
		"boss_early": 30.0, "boss_hp": 0.8},
	"desks": {"name": "工位翻倍", "art": "monitors", "text": "工位从每 3 分钟一个变成每 1.5 分钟一个",
		"desk_every": 90.0},
}
## The days' rotation (rule_for) and the 官网's order.
const RULE_ORDER := ["involution", "scope_change", "no_boba", "double_ring", "all_hands", "inspection", "desks"]
## Where the magnet a ring brings lands (`ring_magnet`): this far above the player.
const RING_MAGNET_OFFSET := Vector2(0.0, -60.0)

var _game: Game
## The day's 今日规则 (RULES), settled as the scene is laid out.
var rule := ""
## The 规则卡 taken this run (CARDS), "" until one is.
var card := ""
## Whether 期权画饼's later damage (`vest_might`) has come.
var _vested := false
## The XP a multiplier left over (stars are whole), carried to the next star.
var _xp_carry := 0.0


func _init(game: Game) -> void:
	_game = game
	rule = rule_today()


## The 今日规则 a day has: each once every RULE_ORDER.size() days, never two days running
## (Daily.rotation). Only the date decides it, like the day's job.
static func rule_for(day_number: int) -> String:
	return Daily.rotation(RULE_ORDER, "rules", day_number)


## Today's (rule_for); a test's --rule=ID (Settings.overrides) instead, --rule=none for none at all
## (the balance bot's plain run to measure the rules against).
static func rule_today() -> String:
	if Settings.overrides.get("rule", "") == "none":
		return ""
	if Settings.overrides.has("rule") and RULES.has(Settings.overrides["rule"]):
		return Settings.overrides["rule"]
	return rule_for(Daily.today())


## The CARD_CHOICES 规则卡 on offer today, drawn from the day's seed (Daily.stream). A test's
## --card=ID (Settings.overrides) is always among them, in the first place.
static func card_ids() -> Array[String]:
	var pool: Array = CARD_ORDER.duplicate()
	var generator := Daily.stream("rule_cards")
	var picked: Array[String] = []
	while picked.size() < CARD_CHOICES:
		picked.append(pool.pop_at(generator.randi() % pool.size()))
	var forced: String = Settings.overrides.get("card", "")
	if CARDS.has(forced) and not picked.has(forced):
		picked[0] = forced
	elif CARDS.has(forced):
		picked.erase(forced)
		picked.push_front(forced)
	return picked


## The cards for the level-up panel (Hud): kind "rule", no level, no rarity.
static func card_choices() -> Array:
	var choices := []
	for card_id in card_ids():
		var entry: Dictionary = CARDS[card_id]
		choices.append({"kind": "rule", "id": card_id, "level": 0, "max": 0, "rarity": 0,
			"name": entry["name"], "art": entry["art"], "text": entry["text"]})
	return choices


## A card or rule by id, as one line: 「单兵作战 · 伤害 +40%，生命 -40」. Translated.
static func line_of(entry: Dictionary) -> String:
	return "%s · %s" % [TranslationServer.translate(entry["name"]), TranslationServer.translate(entry["text"])]


## The run's 规则卡 and the day's 今日规则 as one line, by name: 规则卡「单兵作战」· 今日规则「内卷」 (the
## result screen, the share image). Translated.
static func summary_text(card_id: String, rule_id: String) -> String:
	var rule_name: String = TranslationServer.translate(RULES[rule_id]["name"]) if RULES.has(rule_id) else "-"
	if not CARDS.has(card_id):
		return TranslationServer.translate("今日规则「%s」") % rule_name
	return TranslationServer.translate("规则卡「%s」· 今日规则「%s」") % [TranslationServer.translate(CARDS[card_id]["name"]), rule_name]


## Takes `card_id` for the run: what it changes on the player goes on now; the rest is read as the
## run goes (the getters below).
func take_card(card_id: String) -> void:
	card = card_id
	var entry: Dictionary = CARDS[card_id]
	var player := _game.player
	player.might += entry.get("might", 0.0)
	player.armor += entry.get("armor", 0.0)
	player.cooldown_scale *= entry.get("cooldown", 1.0)
	player.pickup_radius *= entry.get("pickup", 1.0)
	player.move_speed = (player.move_speed + entry.get("speed", 0.0)) * entry.get("speed_times", 1.0)
	player.rerolls += entry.get("rerolls", 0)
	if entry.has("max_hp"):
		player.max_hp += entry["max_hp"]
		# The run hasn't started: health is the new full.
		player.hp = player.max_hp
	player.queue_redraw()


func _card_value(key: String, default: Variant) -> Variant:
	return CARDS[card].get(key, default) if CARDS.has(card) else default


func _rule_value(key: String, default: Variant) -> Variant:
	return RULES[rule].get(key, default) if RULES.has(rule) else default


## Every frame of play (Game._process): 期权画饼's later damage when its time comes.
func tick() -> void:
	if _vested or not CARDS.has(card) or not CARDS[card].has("vest_at"):
		return
	if _game.elapsed >= CARDS[card]["vest_at"]:
		_vested = true
		_game.player.might += CARDS[card]["vest_might"]
		_game.announce(TranslationServer.translate("期权兑现！伤害 +%d%%") % roundi((CARDS[card]["vest_might"] + CARDS[card]["might"]) * 100.0))


## `amount` of XP after the card's and the rule's multipliers, whole stars, the fractions carried.
func scaled_xp(amount: int) -> int:
	var times: float = _card_value("xp", 1.0) * _rule_value("xp", 1.0)
	if is_equal_approx(times, 1.0):
		return amount
	_xp_carry += amount * times
	var whole := floori(_xp_carry)
	_xp_carry -= whole
	return whole


## The crowd's spawns times this (Spawner.spawn_rate).
func spawn_times() -> float:
	return _rule_value("spawn", 1.0)


## When the `order`-th boss of the run comes (Spawner, 0.8.9): one every Spawner.ENDLESS_BOSS_EVERY
## from the first of BossKits.SLOT_AT, the day's rule's `boss_early` sooner.
func boss_time(order: int) -> float:
	return BossKits.SLOT_AT[0] + order * Spawner.ENDLESS_BOSS_EVERY - _rule_value("boss_early", 0.0)


## Each ring's enemies times this (Spawner).
func ring_times() -> int:
	return _rule_value("ring", 1)


## Seconds between one `kind` (parcel, room, desk) coming by the player and the next: the rule's
## (`<kind>_every`), or `base` (MapObjects' EVERY).
func seconds_between(kind: String, base: float) -> float:
	return _rule_value(kind + "_every", base)


## Whether the 外卖 comes with its 珍珠奶茶 (MapObjects; the parcels' until 0.8.17).
func parcels_heal() -> bool:
	return not _rule_value("no_heal", false)


## The most weapons the run may carry: the card's, or `base` (Upgrades.weapon_limit).
func weapon_limit(base: int) -> int:
	return mini(base, _card_value("weapons", base))


## More cards on every offer (扁平化管理), and whether they're all 普通.
func extra_cards() -> int:
	return _card_value("extra_cards", 0)


func flat_cards() -> bool:
	return _card_value("flat", false)


## A ring closing in (Spawner): the rule's magnet by the player.
func on_ring() -> void:
	if not _rule_value("ring_magnet", false):
		return
	var player := _game.player
	_game.drop(Pickup.Kind.MAGNET, _game.city.resolve(player.position + RING_MAGNET_OFFSET, 6.0), 1)


## An enemy just spawned (Game.spawn_enemy): the rule's change to a regular one's speed and health,
## or a boss's health; and OKR's clock on a boss.
func on_spawned(enemy: Enemy) -> void:
	if enemy.is_elite:
		var boss_hp: float = _rule_value("boss_hp", 1.0)
		enemy.max_hp *= boss_hp
		enemy.hp = enemy.max_hp
		if CARDS.has(card) and CARDS[card].has("okr_seconds"):
			# Pausable: the clock stops with the game (a level-up, the pause screen).
			# The boss's id, not the boss: one killed and freed before the clock runs out can't be
			# passed as an Enemy any more, and the call failed with an engine error before reaching
			# _okr_late's own check.
			_game.get_tree().create_timer(CARDS[card]["okr_seconds"], false).timeout.connect(_okr_late.bind(enemy.get_instance_id()))
		return
	enemy.speed *= _rule_value("mob_speed", 1.0)
	enemy.max_hp *= _rule_value("mob_hp", 1.0)
	enemy.hp = enemy.max_hp


## OKR's time up on a boss still standing: it hurts more from now on, and the player is told.
func _okr_late(boss_id: int) -> void:
	var boss := instance_from_id(boss_id) as Enemy
	if boss == null or boss.dead:
		return
	boss.okr_late = true
	var boss_name := TranslationServer.translate(Spawner.ENEMY_TYPES[boss.type_name]["name"])
	_game.announce(TranslationServer.translate("OKR 没完成！%s打你 ×%s") % [boss_name, str(CARDS[card]["okr_late_damage"])])


## Whether a boss going down earns OKR's extra pick: the card taken, the boss down in time.
func okr_hit(boss: Enemy) -> bool:
	return CARDS.has(card) and CARDS[card].has("okr_seconds") and not boss.okr_late


## Damage to the player from `by` (an enemy type) times this: OKR's on a late boss of that type.
func damage_times(by: String) -> float:
	if not CARDS.has(card) or not CARDS[card].has("okr_late_damage"):
		return 1.0
	for enemy in _game.enemies:
		if enemy.is_elite and enemy.okr_late and not enemy.dead and enemy.type_name == by:
			return CARDS[card]["okr_late_damage"]
	return 1.0
