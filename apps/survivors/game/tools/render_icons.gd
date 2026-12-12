extends SceneTree
## Renders the app icons the web export points at (assets/icons/icon_*.png; the 180 one is the
## page's apple-touch-icon): the logo (assets/art/logo.svg, 0.5.8) full-bleed, as it is drawn: since
## 0.8.11 the home page's badge whole on the yellow, its lanyard a loop (until then it ran off the top). Until 0.5.8 it was the programmer on the lawn colour kept
## inside the middle 70% for launchers that crop to a circle; PWA is off since, and iOS only
## rounds the corners, which the badge stays clear of.
##
##   godot --headless --path . -s tools/render_icons.gd

const SIZES := [144, 180, 512]


func _initialize() -> void:
	var svg := FileAccess.get_file_as_string("res://assets/art/logo.svg")
	var probe := Image.new()
	probe.load_svg_from_string(svg, 1.0)
	for size: int in SIZES:
		var icon := Image.new()
		icon.load_svg_from_string(svg, float(size) / probe.get_width())
		icon.convert(Image.FORMAT_RGBA8)
		var path := "res://assets/icons/icon_%d.png" % size
		icon.save_png(path)
		print("wrote ", path, " ", icon.get_size())
	quit()
