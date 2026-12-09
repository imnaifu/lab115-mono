class_name DayLight
extends RefCounted
## The light over a run (0.6.0, the user: 动画和美术效果有什么优化提升空间 → 除了 5 都做): it starts in
## the afternoon, turns golden, then dusk, and is night (加班) from NIGHT_AT on, by the run's own clock
## (Game.elapsed), not the player's. Keyed to how long runs last: the 9 runs that went down (over 20 s)
## in the two weeks before 0.6.0 lasted a median 6:44, three in four under 9:10, so most see the sun
## go down.
##
## What follows it: the town's colour (Game._apply_daylight: the ground, the buildings and everyone
## walking; the stars, the map's things, the effects and the numbers keep theirs, so what can be
## picked up stands out at night), the scenery's shadows in 2.5D (longer as the sun gets low,
## faint at night) and the haze over the far side (View25D).

## Night from here on; nothing changes after it.
const NIGHT_AT := 510.0
## Seconds into the run of each key, and the town's colour, the shadows' length (shadow / height
## of what casts it) and darkness (a share of View25D.SCENERY_SHADOW_ALPHA), and the haze's colour.
const KEYS := [
	{"at": 0.0, "tint": Color(1.0, 1.0, 1.0), "reach": 0.5, "shadow": 1.0, "haze": Color(0.86, 0.92, 1.0, 0.32)},
	{"at": 150.0, "tint": Color(1.0, 1.0, 1.0), "reach": 0.55, "shadow": 1.0, "haze": Color(0.86, 0.92, 1.0, 0.32)},
	{"at": 270.0, "tint": Color(1.0, 0.96, 0.88), "reach": 0.8, "shadow": 1.0, "haze": Color(1.0, 0.9, 0.75, 0.32)},
	{"at": 390.0, "tint": Color(0.95, 0.86, 0.88), "reach": 1.2, "shadow": 0.85, "haze": Color(0.9, 0.7, 0.82, 0.36)},
	{"at": NIGHT_AT, "tint": Color(0.74, 0.79, 0.95), "reach": 0.6, "shadow": 0.4, "haze": Color(0.18, 0.22, 0.45, 0.4)},
]
## The way a shadow falls on the ground per unit of its length (x right, y towards the camera):
## to the right and a little forward, so it shows beside and in front of what casts it rather
## than behind its card.
const SHADOW_DIRECTION := Vector2(0.9, 0.4)


## The run's light at `seconds`: the two keys around it, blended (`key` names the field).
static func at(seconds: float, key: String) -> Variant:
	var last: Dictionary = KEYS[KEYS.size() - 1]
	if seconds >= last["at"]:
		return last[key]
	for i in range(1, KEYS.size()):
		var next: Dictionary = KEYS[i]
		if seconds < next["at"]:
			var before: Dictionary = KEYS[i - 1]
			# Eased, so each change of light starts and settles gently instead of at a corner.
			var blend := smoothstep(before["at"], next["at"], seconds)
			var from: Variant = before[key]
			var to: Variant = next[key]
			if from is Color:
				return (from as Color).lerp(to, blend)
			return lerpf(from, to, blend)
	return last[key]


static func tint(seconds: float) -> Color:
	return at(seconds, "tint")


## Where a point one unit up casts its shadow, relative to where it stands (world pixels).
static func shadow_offset(seconds: float) -> Vector2:
	return SHADOW_DIRECTION * (at(seconds, "reach") as float)


static func shadow_strength(seconds: float) -> float:
	return at(seconds, "shadow")


static func haze(seconds: float) -> Color:
	return at(seconds, "haze")
