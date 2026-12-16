#!/usr/bin/env bash
# Exports the web build. Production does this inside the Docker build (../Dockerfile); run it
# yourself to try the web build locally: it writes to ../public/ (gitignored) unless given
# another output directory. Needs Godot 4.7 on PATH and its web export templates installed
# (tools/fetch_web_templates.py).
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-../public}"
# Refresh the import cache first: a script added since the last import would otherwise be
# missing from the class cache the export packs.
godot --headless --path . --import
rm -rf "$out"
mkdir -p "$out"
# Leave ICU's break rules out of the game package (0.10.2). The editor packs its 4.6 MB
# icudt_godot.dat whenever the project's fallback locale is Chinese (it is: project.godot), for the
# advanced text server to break lines between words. The game's own engine build
# (../engine/build.sh, export_presets.cfg's custom_template/release) has the fallback text server,
# which never reads it. A file of that name in the project is packed in its place, so a one-byte
# one for the length of the export keeps the real one out.
text_data=icudt_godot.dat
if [ ! -e "$text_data" ]; then
	printf 'x' > "$text_data"
	trap 'rm -f "$text_data"' EXIT
fi
godot --headless --path . --export-release Web "$out/index.html"
# The link preview picture (index.png, tools/render_splash.gd). Godot writes the boot splash image
# there, but the boot splash is off, and since 0.8.4 project.godot names no image and the export
# leaves assets/splash.png out (export_presets.cfg's exclude_filter), so it isn't packed into the
# game twice (0.6 MB of the first load, the user: 首次加载处理下): copy the picture in here.
cp assets/splash.png "$out/index.png"
# The fonts' OFL licences must travel with the fonts; ship them as plain files beside the game
# rather than as a credits line in the UI.
mkdir -p "$out/licenses"
cp assets/fonts/Nunito-OFL.txt assets/fonts/NotoSansSC-OFL.txt "$out/licenses/"
# The loading page (web/, linked from export_presets.cfg's html/head_include): its script and
# style, the art the race along the bar is drawn with, and Nunito for the numbers and the name.
mkdir -p "$out/loading"
cp web/loading.css web/loading.js "$out/loading/"
cp assets/art/coder.svg assets/art/bug.svg assets/art/ping.svg assets/art/ghost404.svg assets/art/star_gold.svg assets/art/logo_badge.svg "$out/loading/"
cp assets/fonts/Nunito.ttf "$out/loading/"
# soco-st's office block under the tip (0.7.1), the same picture the home screen shows.
cp assets/soco-st/ui/office_campus.png "$out/loading/"
# PWA is off, but browsers from the PWA days still run its caching worker; this replacement
# clears it out (see the file). Keep it until nobody can still have the old one.
cp tools/service_worker_removal.js "$out/index.service.worker.js"
# Export succeeds even when the engine failed to write the game package; don't ship that.
test -s "$out/index.pck" && test -s "$out/index.wasm"
# The engine must be the game's own build, not the official template (39.5 MB): a custom template
# that isn't found makes the export fall back to it or fail without saying much.
engine_bytes=$(wc -c < "$out/index.wasm")
if [ "$engine_bytes" -gt 30000000 ]; then
	echo "index.wasm is $engine_bytes bytes: exported with the official template, not ../engine's" >&2
	exit 1
fi
# Name the game package after its contents and point the page at it (GODOT_CONFIG's mainPack),
# so a page only ever loads the package it was exported with, and browsers can keep a package
# for good (nginx.conf) while index.html itself is always checked.
python3 - "$out" <<'PY'
import hashlib, json, pathlib, re, sys
out = pathlib.Path(sys.argv[1])
digest = hashlib.sha256((out / "index.pck").read_bytes()).hexdigest()[:12]
pack = f"index-{digest}.pck"
(out / "index.pck").rename(out / pack)
page = out / "index.html"
html = page.read_text(encoding="utf-8")
match = re.search(r"const GODOT_CONFIG = (\{.*?\});\n", html)
config = json.loads(match.group(1))
config["mainPack"] = pack
config["fileSizes"][pack] = config["fileSizes"].pop("index.pck")
# The engine as well (0.8.5): index.wasm, the index.js that loads it and its two audio worklets,
# which the engine finds by GODOT_CONFIG's executable name (<executable>.wasm, .audio.worklet.js
# …), become engine-<hash>.*, so browsers and Cloudflare can keep them for good like the package
# (nginx.conf; the user: Cloudflare 缓存游戏包和引擎). They change only with Godot itself.
engine_files = ["index.wasm", "index.js", "index.audio.worklet.js", "index.audio.position.worklet.js"]
# Salted with how the files are served (0.10.2): the name is all a cache goes by, and Cloudflare
# holds the gzip of the old name for a year. When the server starts handing out Brotli the engine
# itself is the same bytes, so without this its name, and what Cloudflare serves, wouldn't change.
engine_digest = hashlib.sha256(b"served: br or gzip\n")
for name in engine_files:
    engine_digest.update((out / name).read_bytes())
engine = f"engine-{engine_digest.hexdigest()[:12]}"
for name in engine_files:
    (out / name).rename(out / (engine + name.removeprefix("index")))
config["executable"] = engine
config["fileSizes"][f"{engine}.wasm"] = config["fileSizes"].pop("index.wasm")
html = html[:match.start(1)] + json.dumps(config, separators=(",", ":")) + html[match.end(1):]
html, loaders = re.subn(r'<script src="index\.js"></script>', f'<script src="{engine}.js"></script>', html)
assert loaders == 1, "no index.js script tag in the exported page"
# The page's <title> is project.godot's config/name, which stays 硅谷幸存者 since 0.7.0: Godot keeps
# user:// (settings, progress, the cloud save's device id) in a folder named after it, the web
# build's IndexedDB too, so renaming it would lose every player's save. The game is 大厂幸存者
# (Tech Survivors) to players, and link previews (WeChat reads the title) should say so.
html, titles = re.subn(r"<title>[^<]*</title>", "<title>大厂幸存者</title>", html, count=1)
assert titles == 1, "no <title> in the exported page"
page.write_text(html, encoding="utf-8")
print(f"game package: {pack}, engine: {engine}")
PY
# The release's version, for the page to notice a tab left open across a release (see the
# telemetry script in export_presets.cfg).
sed -n 's/^const VERSION := "\(.*\)"$/\1/p' scripts/telemetry.gd > "$out/version.txt"
test -s "$out/version.txt"
ls -la "$out"
