extends SceneTree
## Downloads the soco-st (ソコスト) illustrations the game and the 官网 use besides the buildings
## (0.7.1, the user: 图都做, after a look through the whole site), trims each to its drawing, splits
## the medal sets into one medal a file, makes the platinum medal, and shrinks them to what they're
## shown at: assets/soco-st/ui/ for the game (PNG, imported as usual), assets/soco-st/guide/ for the
## 官网 only (WebP at QUALITY, about a third of the PNGs' size, since tools/build_site.py inlines them;
## the folder's .gdignore keeps them out of the game's import and export). The results are committed, like the buildings
## (tools/fetch_soco_st.sh); run this again only to add or change one.
##
## Terms (https://soco-st.com/guide): free in games and on websites, no credit needed; resizing,
## recolouring and trimming are allowed. Not allowed: changing faces, passing the pictures on as
## material in their own right, AI training, and linking to the site's copies (hence downloaded).
##
##   godot --headless --path . -s tools/prepare_soco_st.gd

const BASE := "https://soco-st.com/wp-content/uploads/"
const OUT := "res://assets/soco-st/"
## [file under soco-st's uploads/ (a few sit in a dated folder), folder/name, longest side in px]. Sized for where they show at a phone's
## 3x: the end screen's picture is 56 px tall (168 at 3x), the share card's 148 (it is 720 wide),
## the office block up to 190 on the home screen and 230 wide on the loading page, the 官网's at
## most 120 css px on a 2x screen. Every picture in assets/soco-st/ui/ goes into the game's
## download, so none is bigger than that.
const PICTURES := [
	# The end screen and the share card, by how the run went (ShareCard.PICTURES); the man and the
	# woman of a pair are taken in turn, run by run.
	["tired_29394_color.png", "ui/end_tired", 240],
	["tired_29402_color.png", "ui/end_tired_f", 240],
	["abuse_15599_color.png", "ui/end_boss", 240],
	["support_11324_thumb.png", "ui/end_cheer", 240],
	["businessperson_pc_438_color.png", "ui/end_working", 240],
	["business_26707_color.png", "ui/end_working_f", 240],
	# The title screen's foot, the loading page and the link preview.
	["28090_thumb.png", "ui/office_campus", 480],
	# The 官网: the jobs, three of 硅谷's bosses (bay_area.gd's BOSSES), the weather and three sections' openings.
	["programming_17507_color.png", "guide/job_coder", 240],
	["businessperson_223_color.png", "guide/job_pm", 240],
	["drawapicture_17614_color.png", "guide/job_designer", 240],
	["pc_headset_10856_color.png", "guide/job_ops", 240],
	["isometric_graph_9780_color.png", "guide/job_data_scientist", 240],
	["work_15653_color.png", "guide/boss_deadline", 200],
	["server_15162_color.png", "guide/boss_server_elite", 200],
	["2021/09/robot_11779_color.png", "guide/boss_ai", 200],
	["president_21006_color.png", "guide/boss_pie_boss", 200],
	# The weather paragraph: two of the five weathers have a picture on soco-st, so one pair for all.
	["winddamage_17149_color.png", "guide/weather_wind", 160],
	["rain_24750_color.png", "guide/weather_rain", 160],
	["delivery_29335_color.png", "guide/section_objects", 280],
	["fukidashi_icon_27315_color.png", "guide/section_faq", 280],
	["trophy_22297_color.png", "guide/section_achievements", 280],
]
## Sets drawn side by side on one picture: [file, names left to right, longest side].
const SETS := [
	# The day's board's top three (Hud._board_line).
	["medal_22236_color.png", ["ui/medal_rank_1", "ui/medal_rank_2", "ui/medal_rank_3"], 120],
	# The achievements' tiers (Achievements.TIERS); platinum is the silver one recoloured below.
	["medal_22242_color.png", ["ui/medal_gold", "ui/medal_silver", "ui/medal_bronze"], 120],
]
## The platinum medal: the silver one with its greys turned this blue-grey (Achievements.TIERS'
## platinum colour, lighter), its ink and the ribbon's red left as they are.
const PLATINUM_FROM := "ui/medal_silver"
const PLATINUM := "ui/medal_platinum"
const PLATINUM_TINT := Color("aac0e2")
## The 官网's WebP quality: flat colours and ink lines show no artefacts at this.
const QUALITY := 0.9


func _initialize() -> void:
	var raw := ProjectSettings.globalize_path("user://soco-st-raw/")
	DirAccess.make_dir_recursive_absolute(raw)
	for folder in ["ui", "guide"]:
		DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT + folder))
	# Godot neither imports nor exports a folder holding a .gdignore: the 官网's pictures stay out
	# of the game's download.
	FileAccess.open(OUT + "guide/.gdignore", FileAccess.WRITE).close()
	quit(0 if _make_all(raw) else 1)


## Every picture; false at the first one that fails (quit() only takes effect once _initialize
## returns, so the errors have to stop the run themselves).
func _make_all(raw: String) -> bool:
	for entry: Array in PICTURES:
		var image := _download(raw, entry[0])
		if image == null or not _save(_shrunk(_trimmed(image), entry[2]), entry[1]):
			return false
	for entry: Array in SETS:
		var whole := _download(raw, entry[0])
		if whole == null:
			return false
		var parts := _split(whole, entry[1].size())
		if parts.is_empty():
			return false
		for i in parts.size():
			if not _save(_shrunk(parts[i], entry[2]), entry[1][i]):
				return false
	var silver := Image.load_from_file(OUT + PLATINUM_FROM + ".png")
	return _save(_platinum(silver), PLATINUM)


## The file from soco-st, fetched once into `raw` (kept between runs); null if that failed.
func _download(raw: String, file: String) -> Image:
	var path := raw + file.get_file()
	if not FileAccess.file_exists(path):
		var output := []
		var code := OS.execute("curl", ["-fsSL", "-A", "Mozilla/5.0", "-o", path, BASE + file], output, true)
		if code != 0:
			push_error("couldn't download %s: %s" % [file, output])
			DirAccess.remove_absolute(path)
			return null
		print("fetched ", file)
	# A few of the site's .png files are WebP inside (support_11324_thumb, isometric_graph_9780):
	# go by the bytes, not the name.
	var bytes := FileAccess.get_file_as_bytes(path)
	var image := Image.new()
	var error := image.load_webp_from_buffer(bytes) if bytes.slice(0, 4).get_string_from_ascii() == "RIFF" else image.load_png_from_buffer(bytes)
	if error != OK:
		push_error("couldn't read %s: %d" % [file, error])
		return null
	image.convert(Image.FORMAT_RGBA8)
	return image


## Cut down to the drawing: the 1080x1080 canvases have it floating in the middle.
func _trimmed(image: Image) -> Image:
	return image.get_region(image.get_used_rect())


## `count` drawings side by side, each trimmed: split at the runs of empty columns between them.
## Empty if there weren't `count`.
func _split(image: Image, count: int) -> Array[Image]:
	var trimmed := _trimmed(image)
	var parts: Array[Image] = []
	var start := -1
	for x in trimmed.get_width() + 1:
		var empty := x == trimmed.get_width() or _column_empty(trimmed, x)
		if not empty and start < 0:
			start = x
		elif empty and start >= 0:
			parts.append(_trimmed(trimmed.get_region(Rect2i(start, 0, x - start, trimmed.get_height()))))
			start = -1
	if parts.size() != count:
		push_error("expected %d drawings side by side, found %d" % [count, parts.size()])
		parts.clear()
	return parts


static func _column_empty(image: Image, x: int) -> bool:
	for y in image.get_height():
		if image.get_pixel(x, y).a > 0.02:
			return false
	return true


## Fitted inside `longest` px either way (never enlarged).
func _shrunk(image: Image, longest: int) -> Image:
	var scale := minf(1.0, float(longest) / maxi(image.get_width(), image.get_height()))
	if scale < 1.0:
		image.resize(maxi(1, roundi(image.get_width() * scale)), maxi(1, roundi(image.get_height() * scale)), Image.INTERPOLATE_LANCZOS)
	return image


## The silver medal's light greys (r, g and b close together, not the dark ink) tinted to
## PLATINUM_TINT, keeping how light each was.
func _platinum(silver: Image) -> Image:
	var image := silver.duplicate() as Image
	for y in image.get_height():
		for x in image.get_width():
			var pixel := image.get_pixel(x, y)
			var spread := maxf(pixel.r, maxf(pixel.g, pixel.b)) - minf(pixel.r, minf(pixel.g, pixel.b))
			if pixel.a > 0.0 and spread < 0.06 and pixel.v > 0.45:
				var tinted := PLATINUM_TINT * (pixel.v / 0.82)
				image.set_pixel(x, y, Color(minf(tinted.r, 1.0), minf(tinted.g, 1.0), minf(tinted.b, 1.0), pixel.a))
	return image


func _save(image: Image, name: String) -> bool:
	var error := image.save_webp(OUT + name + ".webp", true, QUALITY) if name.begins_with("guide/") else image.save_png(OUT + name + ".png")
	if error != OK:
		push_error("couldn't write %s: %d" % [name, error])
		return false
	print("wrote %s (%dx%d)" % [name, image.get_width(), image.get_height()])
	return true
