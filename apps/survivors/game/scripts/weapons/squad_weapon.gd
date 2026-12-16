class_name SquadWeapon
extends Weapon
## Outsourced workers who walk out to the enemies near the player and hit them: each goes for the
## one nearest itself that no other worker is on, and every ATTACK_GAP hits whatever is within
## HIT_RADIUS of it. (Silicon Valley: 外包团队.)
##
## Since 0.10.6 (the user, after a 15-minute run hardly touched: 外包还是太强了，改成最多两个吧, then
## 这个不太好，去掉拉仇恨这个设定, and of three things it could do instead picked this one). Until
## then (.17–0.10.5) they were decoys: they stood round the player and small enemies within 70 of
## one went for it and not the player, so with one standing nothing small walked into the player;
## they had health (40–80), were knocked down and hired again 4 s later, and until 0.8.17 hit back
## what touched them. Now enemies take no notice of them: they can't be hurt and draw nothing off
## the player. .9–.16 they fought much as now, with health.

## As the decoys' since 0.5.10 (2/3/3/4/5 before). 0.10.6 first cut it to two (the user: 改成最多
## 两个吧), which was about the decoys; once they fought instead: 12233 吧，数值可以调整下.
const COUNT := [1, 2, 2, 3, 3]
## Per hit, to everything within HIT_RADIUS; a level adds a worker or 3 to this, never neither.
## Not measured against the other weapons (the single weapon test): set by the drone's (14–20 a
## bomb over a wider circle, every 1.6 s) and by its share of a run's damage (DESIGN.md 2.2).
const DAMAGE := [8.0, 8.0, 11.0, 11.0, 14.0]
const ATTACK_GAP := 0.6
const HIT_RADIUS := 16.0
## Workers go after enemies this close to the player (the drone's reach), and drop one that gets
## further than LEASH.
const SEEK_RANGE := 150.0
const LEASH := 190.0
const SPEED := 90.0
## A worker stops this far short of its enemy's edge.
const REACH := 4.0
## Idle workers stand this far round the player, slowly turning so they spread out.
const STATION_RADIUS := 30.0
const STATION_SPIN := 0.6
const BODY_RADIUS := 6.0
const SIZE := 16.0


class Worker:
	var sprite: Sprite2D
	var position := Vector2.ZERO
	var attack_left := 0.0
	var target: Enemy


var _workers: Array[Worker] = []
var _clock := 0.0


func _process(delta: float) -> void:
	_clock += delta
	while _workers.size() < stat(COUNT):
		var worker := Worker.new()
		worker.sprite = Art.sprite(art, SIZE)
		game.entity_layer.add_child(worker.sprite)
		worker.position = game.city.resolve(player.position + Vector2.from_angle(TAU * _workers.size() / maxi(stat(COUNT), 1)) * STATION_RADIUS, BODY_RADIUS)
		_workers.append(worker)
	var damage: float = stat(DAMAGE) * damage_scale()
	for i in _workers.size():
		var worker := _workers[i]
		if not _target_still_good(worker):
			worker.target = _pick_target(worker)
		var goal := player.position + Vector2.from_angle(_clock * STATION_SPIN + TAU * i / _workers.size()) * STATION_RADIUS
		var reach := 1.0
		if worker.target != null:
			goal = worker.target.position
			reach = worker.target.radius + REACH
		var to_goal := goal - worker.position
		if to_goal.length() > reach:
			worker.position = game.city.resolve(worker.position + to_goal.normalized() * minf(SPEED * delta, to_goal.length() - reach), BODY_RADIUS)
			if absf(to_goal.x) > 0.5:
				worker.sprite.flip_h = to_goal.x < 0.0
		worker.attack_left -= delta
		if worker.target != null and worker.attack_left <= 0.0 and to_goal.length() <= reach + HIT_RADIUS * 0.5:
			worker.attack_left = ATTACK_GAP
			# No push: shoving the crowd back would keep it off the player, as the decoys did.
			for enemy in game.query_enemies(worker.position, HIT_RADIUS):
				game.damage_enemy(enemy, damage, Vector2.ZERO, id)
		worker.sprite.position = worker.position + Vector2(0, -absf(sin(_clock * 12.0 + i)) * 1.5)


## The enemy nearest the worker among those near the player, leaving the others' to them while
## there's another to go for.
func _pick_target(worker: Worker) -> Enemy:
	var taken: Array[Enemy] = []
	for other in _workers:
		if other != worker and other.target != null:
			taken.append(other.target)
	var best: Enemy = null
	var best_distance := INF
	var shared: Enemy = null
	for enemy in game.query_enemies(player.position, SEEK_RANGE):
		var distance := enemy.position.distance_squared_to(worker.position)
		if taken.has(enemy):
			shared = enemy
		elif distance < best_distance:
			best_distance = distance
			best = enemy
	return best if best != null else shared


func _target_still_good(worker: Worker) -> bool:
	return is_instance_valid(worker.target) and not worker.target.dead and worker.target.ally_left <= 0.0 \
		and worker.target.position.distance_squared_to(player.position) <= LEASH * LEASH
