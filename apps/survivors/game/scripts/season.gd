class_name Season
extends RefCounted
## Decorations for a time of year. Looks only: nothing a run draws, counts or gives changes, so a
## day's run is the same in and out of season.
##
## 圣诞 (0.10.5, the user: 游戏加些圣诞元素, and of eight things offered picked 下雪, 快递变礼物,
## 主角戴圣诞帽, 园区布置, 首页布置): from 12-15 to 12-26 of every year, by 今日局's day (Daily.today,
## UTC), so it starts and ends for everyone at once and a test's --day=N sees it. While it is on:
## - Art.texture hands out the pictures in XMAS_ART in place of their own: the five jobs in a hat
##   wherever their face is drawn, the parcel as a present (on the ground and under its
##   parachute), the parcels' plane as a reindeer and a sleigh;
## - the lawns' scenery is XMAS_SCENES' (City._place_campus_scenes), each standing where the one it
##   replaces would, so the map is laid out as on any other day;
## - snow falls over the run and the home screen (Snow), and a tree, presents and a snowman stand
##   at the home screen's foot (Hud._show_title).
## The logo's badge keeps its own picture (the user: 工牌帽子太小了，不要了).

const XMAS_FIRST_DAY := 15
const XMAS_LAST_DAY := 26
const XMAS_ART := {
	"coder": "coder_xmas", "pm": "pm_xmas", "designer": "designer_xmas", "ops": "ops_xmas",
	"data_scientist": "data_scientist_xmas",
	"parcel": "parcel_xmas", "parcel_parachute": "parcel_parachute_xmas",
	"banner_plane": "banner_plane_xmas",
}
const XMAS_SCENES := {"coffee_cart": "xmas_tree", "bike_campus": "snowman", "shuttle_stop": "gift_pile"}

## The answer for `_checked_day`: Art.texture asks on every draw of the plane.
static var _checked_day := -1
static var _xmas := false


static func xmas() -> bool:
	var day := Daily.today()
	if day != _checked_day:
		_checked_day = day
		var date := Time.get_datetime_dict_from_unix_time(day * Daily.DAY_SECONDS)
		_xmas = date["month"] == 12 and date["day"] >= XMAS_FIRST_DAY and date["day"] <= XMAS_LAST_DAY
	return _xmas


## The picture to draw for `art_name` today: the season's, or its own.
static func art(art_name: String) -> String:
	return XMAS_ART.get(art_name, art_name) if xmas() else art_name


## The lawn scenery to stand where `scene_name` would today.
static func scene(scene_name: String) -> String:
	return XMAS_SCENES.get(scene_name, scene_name) if xmas() else scene_name
