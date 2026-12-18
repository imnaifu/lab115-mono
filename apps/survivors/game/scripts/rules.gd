class_name Rules
extends RefCounted
## 规则卡 (0.4.5, the user: 规则都做): after 开始搬砖 the run waits on three of them, drawn from the day's
## seed (card_ids), and the player takes one for the run (Game.offer_rule_cards; again each run, 再来一局
## too). Each trades one thing for another. The five that only move numbers are within ±0.3 logit of a
## plain run by the balance formula (DESIGN.md 2.8); all eleven were measured with the balance bot and
## four of them changed after it (DESIGN.md 2.18). Not on the boards (the user: 榜不显示卡); in the run's
## data (Telemetry: `card`), on the pause and result screens.
##
## 0.4.5–0.12.1 there was a 今日规则 too, one a day for everyone (more enemies, bosses early, twice the
## desks…). 0.13.0 took all seven out (the user: 去掉影响的规则): with the boards ranking points since
## 0.11.0, four of them changed what a day's run could score (内卷 30% more enemies, 合围加倍 twice the
## rings, 需求变更 weaker enemies, 老板视察 every boss 30 s early and weaker), so a best score kept for
## good (总榜) went to whoever played on the right day. The day's 今日武器 (Daily.weapon) took the
## rule's place.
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

var _game: Game
## The 规则卡 taken this run (CARDS), "" until one is.
var card := ""
## Whether 期权画饼's later damage (`vest_might`) has come.
var _vested := false
## The XP a multiplier left over (stars are whole), carried to the next star.
var _xp_carry := 0.0


func _init(game: Game) -> void:
	_game = game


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


## A card (or the pause screen's 今日武器, in the same shape) as one line: 「单兵作战 · 伤害 +25%，生命 -40」.
## Translated.
static func line_of(entry: Dictionary) -> String:
	return "%s · %s" % [TranslationServer.translate(entry["name"]), TranslationServer.translate(entry["text"])]


## A run's 规则卡 and the day's 今日武器 as one line, by name: 规则卡「单兵作战」· 今日武器「无人机」 (a kept
## run on 个人's list). Either may be missing (no card in a test; runs before 0.13.0 had no 今日武器).
## Translated.
static func summary_text(card_id: String, weapon_id: String) -> String:
	var parts := PackedStringArray()
	if CARDS.has(card_id):
		parts.append(TranslationServer.translate("规则卡「%s」") % TranslationServer.translate(CARDS[card_id]["name"]))
	if Upgrades.WEAPONS.has(weapon_id):
		parts.append(TranslationServer.translate("今日武器「%s」") % TranslationServer.translate(Upgrades.WEAPONS[weapon_id]["name"]))
	return " · ".join(parts)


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


## Every frame of play (Game._process): 期权画饼's later damage when its time comes.
func tick() -> void:
	if _vested or not CARDS.has(card) or not CARDS[card].has("vest_at"):
		return
	if _game.elapsed >= CARDS[card]["vest_at"]:
		_vested = true
		_game.player.might += CARDS[card]["vest_might"]
		_game.announce(TranslationServer.translate("期权兑现！伤害 +%d%%") % roundi((CARDS[card]["vest_might"] + CARDS[card]["might"]) * 100.0))


## `amount` of XP after the card's multiplier (跳槽), whole stars, the fractions carried.
func scaled_xp(amount: int) -> int:
	var times: float = _card_value("xp", 1.0)
	if is_equal_approx(times, 1.0):
		return amount
	_xp_carry += amount * times
	var whole := floori(_xp_carry)
	_xp_carry -= whole
	return whole


## The most weapons the run may carry: the card's, or `base` (Upgrades.weapon_limit).
func weapon_limit(base: int) -> int:
	return mini(base, _card_value("weapons", base))


## More cards on every offer (扁平化管理), and whether they're all 普通.
func extra_cards() -> int:
	return _card_value("extra_cards", 0)


func flat_cards() -> bool:
	return _card_value("flat", false)



## An enemy just spawned (Game.spawn_enemy): DDL's clock on a boss.
func on_spawned(enemy: Enemy) -> void:
	if enemy.is_elite and CARDS.has(card) and CARDS[card].has("okr_seconds"):
		# Pausable: the clock stops with the game (a level-up, the pause screen).
		# The boss's id, not the boss: one killed and freed before the clock runs out can't be
		# passed as an Enemy any more, and the call failed with an engine error before reaching
		# _okr_late's own check.
		_game.get_tree().create_timer(CARDS[card]["okr_seconds"], false).timeout.connect(_okr_late.bind(enemy.get_instance_id()))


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
