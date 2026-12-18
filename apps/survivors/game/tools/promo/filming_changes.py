#!/usr/bin/env python3
"""Changes a copy of the project for filming (promo.py), never the game itself:

- clocks that go by the frame: a filmed second takes longer than a second on the CPU renderer, and
  Time.get_ticks_msec() would run ahead of the picture (snow, hit-stop, the level-up cards' delay);
- no mipmaps (default_texture_filter 3 -> 1): the CPU renderer draws mipmapped textures with
  stepped edges;
- a --zoom=N option: the world drawn N times as big, the HUD its own size (the game's own view is
  made for playing, the player small in the middle; a video is mostly watched small);
- with --no-brands, no company names on the roofs and billboards: they are parodies of real
  companies, fine as a joke in passing but not in what the game is advertised with.

    python3 tools/promo/filming_changes.py COPY_OF_PROJECT [--no-brands]
"""
import pathlib
import re
import sys

ZOOM = """

static func _zoom() -> float:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--zoom="):
			return float(arg.get_slice("=", 1))
	return 1.0
"""
ZOOM_CHANGES = {
    "scripts/view_25d.gd": [
        ("_half = Vector2(screen.x / 2.0, screen.y / 2.0 / _squash)",
         "_half = Vector2(screen.x / 2.0, screen.y / 2.0 / _squash) / _zoom()"),
        ("Transform2D(Vector2(1.0, 0.0), Vector2(0.0, _squash), screen_size() / 2.0 - shake - Vector2(at.x, at.y * _squash))",
         "Transform2D(Vector2(_zoom(), 0.0), Vector2(0.0, _squash * _zoom()), screen_size() / 2.0 - shake - Vector2(at.x, at.y * _squash) * _zoom())"),
        ("return _to_overlay * point - Vector2(0.0, height * _rise)",
         "return _to_overlay * point - Vector2(0.0, height * _rise * _zoom())"),
    ],
}
NO_BRANDS = {
    "scripts/city.gd": [
        ("	return by_language.is_empty() or (by_language.get(Lang.current(), []) as Array).has(id)\n",
         "	return false\n"),
    ],
}


def apply(project: pathlib.Path, changes: dict) -> None:
    for name, pairs in changes.items():
        script = project / name
        text = script.read_text(encoding="utf-8")
        for old, new in pairs:
            # If this fails the script has changed since: look again at what it does there.
            assert text.count(old) == 1, f"not in {name} once: {old}"
            text = text.replace(old, new)
        if name == "scripts/view_25d.gd":
            text = text.rstrip("\n") + "\n" + ZOOM
        script.write_text(text, encoding="utf-8")


def main() -> None:
    project = pathlib.Path(sys.argv[1])
    for script in (project / "scripts").rglob("*.gd"):
        text = script.read_text(encoding="utf-8")
        if "Time.get_ticks_msec()" in text:
            script.write_text(text.replace("Time.get_ticks_msec()", "(Engine.get_process_frames() * 1000 / 60)"), encoding="utf-8")
    settings = project / "project.godot"
    text, count = re.subn(r"default_texture_filter=3", "default_texture_filter=1", settings.read_text(encoding="utf-8"))
    assert count == 1, "project.godot no longer sets default_texture_filter=3: look again"
    settings.write_text(text, encoding="utf-8")
    apply(project, ZOOM_CHANGES)
    if "--no-brands" in sys.argv[2:]:
        apply(project, NO_BRANDS)


if __name__ == "__main__":
    main()
