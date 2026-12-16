extends SceneTree
## Renders the 战绩图 (ShareCard) for a handful of made-up runs, to look at its layout without
## playing one to each ending: with and without a company, placed and not, alone at the company,
## the full hour, a run still going, and the longest names in English. Writes share_<case>.png
## and prints each one's text (ShareCard.text_of). It sets text, which needs a renderer: run it on
## the virtual screen.
##
##   tools/godot_xvfb.sh OUT_DIR -s tools/render_share_cards.gd -- --out=/out

const BASE := {
	"survived": false, "day": 20803, "seconds": 462, "job": "coder", "level": 12, "card": "", "rule": "",
	"kills": 482, "best": "keyboard", "best_evolved": false, "best_percent": 61, "killer": "deadline",
	"picture": "end_boss", "roast": "被小组长催上线催没了", "company": "", "company_rank": 0,
}
## [name, language, ongoing, what differs from BASE]
const CASES := [
	["company_ahead", "zh", false, {"company": "bytehop", "company_rank": 2, "rank": 3, "company_players": 4, "company_delta_ms": 72000, "staff_rank": 3}],
	["company_behind", "zh", false, {"company": "goggle", "company_rank": 5, "rank": 12, "company_players": 3, "company_delta_ms": -40000, "killer": "ping", "picture": "end_tired", "roast": "未读 99+，人已下线"}],
	["company_alone", "zh", false, {"company": "jobless", "company_rank": 1, "rank": 1, "company_players": 1}],
	["company_unranked", "zh", false, {"company": "bytehop"}],
	["no_company", "zh", false, {"rank": 7}],
	["plain", "zh", false, {}],
	["full_hour", "zh", false, {"survived": true, "seconds": 3600, "level": 40, "picture": "end_cheer", "roast": "卷到最后的人，就是你", "company": "bytehop", "company_rank": 1, "rank": 1, "company_players": 6, "company_delta_ms": 2400000}],
	["ongoing", "zh", true, {"company": "bytehop", "picture": "end_working", "roast": "还在搬砖，你能撑多久？"}],
	["english", "en", false, {"job": "data_scientist", "level": 30, "company": "goggle", "company_rank": 12, "rank": 104, "staff_rank": 14, "company_players": 40, "company_delta_ms": -72000, "roast": "建议把这段写进简历"}],
]

var _out := "user://"
var _started := false


func _initialize() -> void:
	for arg: String in OS.get_cmdline_user_args():
		if arg.begins_with("--out="):
			_out = arg.get_slice("=", 1)


func _process(_delta: float) -> bool:
	if not _started:
		_started = true
		_render_all()
	return false


func _render_all() -> void:
	# The English table (Game does this when it starts).
	Lang.setup()
	var theme := UiKit.build_theme()
	for case: Array in CASES:
		Lang.apply(case[1])
		var facts: Dictionary = BASE.duplicate()
		facts.merge(case[3], true)
		# A job or weapon this build doesn't have: fall back to the first, so the tool outlives renames.
		if not Jobs.JOBS.has(facts["job"]):
			facts["job"] = Jobs.JOBS.keys()[0]
		if not Upgrades.WEAPONS.has(facts["best"]):
			facts["best"] = Upgrades.WEAPONS.keys()[0]
		var card := ShareCard.new()
		root.add_child(card)
		card.build_from(facts, theme, case[2])
		var image: Image = await card.capture()
		card.queue_free()
		var path := "%s/share_%s.png" % [_out, case[0]]
		image.save_png(path)
		print("[share cards] %s %dx%d\n%s\n" % [path, image.get_width(), image.get_height(), ShareCard.text_of(facts, case[2])])
	quit()
