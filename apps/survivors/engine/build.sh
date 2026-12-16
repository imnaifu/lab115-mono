#!/usr/bin/env bash
# Builds the game's own web export template: Godot with what the game doesn't use left out
# (0.10.2, the user: 自己编译精简版模板 … 能搞这个吗 → ok，换行可以接受). The engine is the bigger half of
# a new player's first load, and the official template carries all of Godot: 3D, physics,
# navigation, the advanced text server and forty-odd modules the game never touches. Without
# them the .wasm is 22.9 MB instead of 39.5 (4.1 MB instead of 6.9 as Brotli), and the game runs
# the same: checked by exporting with it and letting a bot play in headless Chromium beside the
# official build.
#
#   engine/build.sh            # writes engine/godot-<version>-web-nothreads-slim.zip
#
# The zip is committed, so deploys don't compile anything (../Dockerfile exports with it, through
# export_presets.cfg's custom_template/release). Run this again when GODOT_VERSION in the
# Dockerfile changes, or when the game starts using something switched off below: the desktop
# build the tests run on has everything, so only the web build would miss it.
#
# Needs Docker; about 4 minutes on a 14-core Mac. Emscripten is the version Godot's own CI builds
# this release with (.github/workflows/web_builds.yml's EM_VERSION).
set -euo pipefail
cd "$(dirname "$0")"
godot_version=$(sed -n 's/^ARG GODOT_VERSION=//p' ../Dockerfile)
emscripten_version=4.0.11
work=${WORK_DIR:-$(mktemp -d)}
if [ ! -d "$work/godot-$godot_version-stable" ]; then
	curl -fsSL -o "$work/godot.tar.xz" "https://github.com/godotengine/godot/releases/download/$godot_version-stable/godot-$godot_version-stable.tar.xz"
	tar -xf "$work/godot.tar.xz" -C "$work"
fi
case "$(uname -m)" in arm64 | aarch64) image_tag="$emscripten_version-arm64" ;; *) image_tag="$emscripten_version" ;; esac

# threads=no: the export preset has thread support off (no cross-origin isolation headers needed).
# The fallback text server in place of the advanced one: Chinese and English need no shaping, and
# with it gone the game package no longer carries ICU's 4.6 MB of break rules (tools/export_web.sh).
# The cost is that Chinese wraps between any two characters rather than between words.
# Kept, because the game uses them: gdscript, freetype and brotli (the WOFF2 font), svg, webp,
# ogg and vorbis, mbedtls (Crypto), websocket (the Nakama client's socket adapter).
off_modules="astcenc basis_universal bcdec betsy bmp camera csg cvtt dds enet etcpak fbx glslang gltf
	godot_physics_2d godot_physics_3d gridmap hdr interactive_music jolt_physics jpg jsonrpc ktx
	lightmapper_rd meshoptimizer mobile_vr mp3 msdfgen multiplayer navigation_2d navigation_3d noise
	objectdb_profiler openxr raycast regex tga theora tinyexr upnp vhacd visual_shader webrtc webxr
	xatlas_unwrap zip text_server_adv"
module_flags="module_text_server_fb_enabled=yes"
for module in $off_modules; do
	module_flags="$module_flags module_${module}_enabled=no"
done

docker run --rm -v "$work/godot-$godot_version-stable:/src" -w /src "emscripten/emsdk:$image_tag" bash -c "
	pip install -q scons
	scons -j\$(nproc) platform=web target=template_release threads=no optimize=size lto=full debug_symbols=no \
		disable_3d=yes disable_xr=yes disable_physics_2d=yes disable_physics_3d=yes \
		disable_navigation_2d=yes disable_navigation_3d=yes deprecated=no minizip=no $module_flags"
cp "$work/godot-$godot_version-stable/bin/godot.web.template_release.wasm32.nothreads.zip" "godot-$godot_version-web-nothreads-slim.zip"
ls -l "godot-$godot_version-web-nothreads-slim.zip"
