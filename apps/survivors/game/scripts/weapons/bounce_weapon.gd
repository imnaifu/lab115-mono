class_name BounceWeapon
extends Weapon
## Logos bouncing round the screen for good, off its edges like an old
## screensaver, going through everything they touch; the same enemy can be hit again every REHIT
## seconds. A logo that bounces right into a corner of the screen blasts everything on the screen.
## (Silicon Valley: 屏保.) Vampire Survivors' Runetracer, made permanent: it used to fly a couple
## of seconds and vanish, and the user wanted them "never gone, just bouncing all over".
## 动态壁纸 (evolved with 降噪耳机): every bounce off an edge blasts the enemies near it too.
##
## A square tile since .74 (the user: 屏保可以略大一点，然后做成正方形，这样才能完美贴边): SIZE 18 → 24,
## the drawing fills its square, it turns back the moment its side meets the screen's edge and
## hits whatever overlaps the square. Until then a round-ish logo that rocked from side to side,
## bounced and hit by a circle of radius 9 round its middle, so it turned short of the edge.

## Logos out at once.
const COUNT := [1, 1, 2, 2, 3]
## 0.3.9 (the user: 屏保成长伤害加一下 / 复制粘贴穿透改成无限 / 机械键盘初始削弱一点，成长加一点 / 云端部署改 2.2 秒 / 拉会半径大一点 / 无人机伤害加一点 / 邮件伤害加一点):
## growth +6 / +6 / +9 (+4 / +4 / +6 until then), the opening 12 the same.
const DAMAGE := [12.0, 18.0, 18.0, 24.0, 33.0]
## 0.3.32 (the user: 屏保速度慢一点 → go): 20% slower, 120 / 120 / 135 / 135 / 150 (150 / 150 / 170 / 170 / 190
## before); it sweeps less and reaches a corner less often. 0.3.33 (the user: 屏保速度慢 40% → 比最早慢 40%):
## 90 / 90 / 102 / 102 / 114.
const SPEED := [90.0, 90.0, 102.0, 102.0, 114.0]
const REHIT := 0.5
## The tile's side, as drawn and as it hits and bounces.
const SIZE := 24.0
## A bounce this close to both edges at a corner counts as hitting the corner.
const CORNER_SNAP := 14.0
## The ring drawn where it hit (only drawn: the blast is the whole screen).
const CORNER_RADIUS := 60.0
## Corner blast damage, in multiples of the logo's own, to everything on the screen (0.3.26, the
## user: 改成全屏，伤害是一倍; bosses too). Until then ×3 within CORNER_RADIUS of the corner.
## 0.6 since 0.3.35 (the user: 屏保伤害调低一点 → picked 只降撞角).
const CORNER_DAMAGE := 0.6
const EDGE_BLAST_RADIUS := 30.0
const EDGE_BLAST_DAMAGE := 0.6


class Logo:
	var sprite: Sprite2D
	var position := Vector2.ZERO
	var velocity := Vector2.ZERO
	## Enemy instance id -> the weapon's clock when this logo last hit it.
	var hit_at := {}


var _logos: Array[Logo] = []
var _clock := 0.0


func _process(delta: float) -> void:
	_clock += delta
	# Launched from the player, one more whenever a level adds one; never taken back.
	while _logos.size() < stat(COUNT):
		_launch()
	var damage: float = stat(DAMAGE) * damage_scale()
	var speed: float = stat(SPEED)
	# Where the tile's middle turns back: its side on the screen's edge.
	var half := game.view_inner() - Vector2.ONE * SIZE / 2.0
	for logo in _logos:
		# Levels speed them up as they go.
		logo.velocity = logo.velocity.normalized() * speed
		logo.position += logo.velocity * delta
		# Only off the screen's edges (.39): it bounced off buildings too, but only their solid
		# footing counted (and water), while the logo is drawn over the whole building, so it went
		# through what showed and turned at lines nobody could see.
		var bounced := _bounce_off_screen(logo, half)
		logo.sprite.position = logo.position
		if bounced:
			_on_edge_bounce(logo, half, damage)
		# Everything the square overlaps: candidates within its corner's reach, then the square.
		for enemy in game.query_enemies(logo.position, SIZE * 0.71):
			var gap := (enemy.position - logo.position).abs() - Vector2.ONE * (SIZE / 2.0 + enemy.hit_radius)
			if gap.x > 0.0 or gap.y > 0.0:
				continue
			var key := enemy.get_instance_id()
			if _clock - logo.hit_at.get(key, -INF) < REHIT:
				continue
			logo.hit_at[key] = _clock
			game.damage_enemy(enemy, damage, logo.velocity.normalized() * 30.0, id)
		# Forget enemies not hit for a while: a logo now lives the whole run.
		if logo.hit_at.size() > 100:
			for key in logo.hit_at.keys():
				if _clock - logo.hit_at[key] > REHIT:
					logo.hit_at.erase(key)


## A new logo off the player, diagonal-ish like the screensaver: never close to straight along an
## axis, or it would shuttle between two edges without sweeping the screen.
func _launch() -> void:
	var logo := Logo.new()
	var quarter := game.rng.randi_range(0, 3)
	var heading := PI / 2.0 * quarter + deg_to_rad(game.rng.randf_range(25.0, 65.0))
	logo.velocity = Vector2.from_angle(heading) * stat(SPEED)
	logo.position = player.position
	logo.sprite = Art.sprite(art, SIZE)
	logo.sprite.position = logo.position
	game.effect_layer.add_child(logo.sprite)
	_logos.append(logo)


## Turns the logo back at the screen's edges (the screen follows the player, so it is measured
## from them). Whether it bounced.
func _bounce_off_screen(logo: Logo, half: Vector2) -> bool:
	var offset := logo.position - player.position
	var bounced := false
	if (offset.x < -half.x and logo.velocity.x < 0.0) or (offset.x > half.x and logo.velocity.x > 0.0):
		logo.velocity.x = -logo.velocity.x
		bounced = true
	if (offset.y < -half.y and logo.velocity.y < 0.0) or (offset.y > half.y and logo.velocity.y > 0.0):
		logo.velocity.y = -logo.velocity.y
		bounced = true
	return bounced


func _on_edge_bounce(logo: Logo, half: Vector2, damage: float) -> void:
	var offset := (logo.position - player.position).abs()
	if half.x - offset.x <= CORNER_SNAP and half.y - offset.y <= CORNER_SNAP:
		# The moment everyone watching a screensaver waited for.
		_blast_screen(logo.position, half + Vector2.ONE * SIZE / 2.0, damage * CORNER_DAMAGE)
		# Said where the screen's middle is, not in the corner where half of it was off the screen,
		# and in words that say what it did (0.8.17, the user: 现在游戏里是说的是什么，看不懂).
		Effects.callout(game, player.position + Vector2(0, -24), tr("屏保撞角！全屏爆炸"), Art.BRAND, 20)
		Sound.play("corner")
		# The achievement, and a cut-in now and then (0.3.15).
		game.on_screensaver_corner()
	elif evolved:
		_blast(logo.position, EDGE_BLAST_RADIUS, damage * EDGE_BLAST_DAMAGE, Art.BLUE)
	else:
		Effects.ring(game, logo.position, 10.0, Art.BLUE)


## The corner's blast: every enemy on the screen (`half` its half size round the player, an enemy
## counting while any of it shows), pushed away from the corner; a ring there and a shake.
func _blast_screen(at: Vector2, half: Vector2, damage: float) -> void:
	Effects.ring(game, at, CORNER_RADIUS, Art.BRAND)
	# Louder since 0.8.17 (the user: 这个动画效果明显一点): waves from the corner across the whole
	# screen, a spark on everything hit, a harder shake (0.2 s at 3 until then).
	Effects.corner_wave(game, at, half.length() * 2.0, Art.BRAND)
	player.shake(0.35, 6.0)
	# Gathered first: a hit can kill, and dying takes an enemy out of game.enemies.
	var targets: Array[Enemy] = []
	for enemy in game.enemies:
		if enemy.dead or enemy.ally_left > 0.0:
			continue
		var offset := (enemy.position - player.position).abs() - Vector2.ONE * enemy.hit_radius
		if offset.x <= half.x and offset.y <= half.y:
			targets.append(enemy)
	for enemy in targets:
		Effects.spark(game, enemy.position, true)
		game.damage_enemy(enemy, damage, (enemy.position - at).normalized() * 60.0, id, true)


func _blast(at: Vector2, radius: float, damage: float, color: Color) -> void:
	Effects.ring(game, at, radius, color)
	for enemy in game.query_enemies(at, radius):
		game.damage_enemy(enemy, damage, (enemy.position - at).normalized() * 60.0, id, true)
