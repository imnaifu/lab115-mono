#!/usr/bin/env bash
# Runs the game's Godot in a Linux container on a virtual screen (Xvfb), so screenshots and
# recordings never open a window on this Mac: Godot's Mac build brings itself to the front when it
# starts, even launched in the background with its window off screen, and pulls the user away from
# what they're doing (the user: 怎么能让你在测试的时候不切换我的屏幕，老是会影响我的).
#
#   tools/godot_xvfb.sh OUT_DIR [godot arguments...]
#
# The project is copied into the container for each run, so the Mac's import cache (.godot/) is
# never touched; whatever the run writes to /out lands in OUT_DIR. For example, a phone held
# upright, a screenshot every 2 game seconds:
#
#   tools/godot_xvfb.sh /tmp/shots --fixed-fps 60 -s tests/smoke_test.gd -- --shots=/out --shot-every=2 --seconds=10 --window=405x720 --handheld --god
#
# Rendering is Mesa's software OpenGL (the game uses the Compatibility renderer, as on the web),
# slower than the Mac's GPU but the same picture. No sound (the Dummy audio driver). The first run
# builds the image (a couple of minutes): Godot's Linux build at the version the deploy uses (the
# GODOT_VERSION in ../Dockerfile), Xvfb and Mesa. If Docker Desktop isn't running, the script starts
# it in the background and quits it again when the run ends, so it isn't left holding memory.
set -euo pipefail

if [ $# -lt 1 ]; then
	echo "usage: $0 OUT_DIR [godot arguments...]" >&2
	exit 2
fi
out_dir=$1
shift
mkdir -p "$out_dir"
out_dir=$(cd "$out_dir" && pwd)
game_dir=$(cd "$(dirname "$0")/.." && pwd)
godot_version=$(sed -n 's/^ARG GODOT_VERSION=//p' "$game_dir/../Dockerfile")
image="survivors-godot-xvfb:$godot_version"

# Whether the engine answers, within 10 seconds: `docker info` hangs rather than fails while
# Docker Desktop's VM is stopped but the app is still up.
docker_ready() {
	perl -e 'alarm 10; exec @ARGV' docker info >/dev/null 2>&1
}

if ! docker_ready; then
	open -g -a Docker
	# The app that runs is "Docker Desktop"; quitting "Docker" stopped the VM but left it up.
	trap 'osascript -e "quit app \"Docker Desktop\"" >/dev/null' EXIT
	for _ in $(seq 1 60); do
		docker_ready && break
		sleep 2
	done
	docker_ready || { echo "Docker Desktop didn't start" >&2; exit 1; }
fi

if ! docker image inspect "$image" >/dev/null 2>&1; then
	echo "building $image (first run only)..." >&2
	# No build context: the image is only Godot and the libraries it opens at run time (it loads
	# X11 and OpenGL itself, so a missing one shows up as an error when the window opens).
	docker build --quiet --build-arg "GODOT_VERSION=$godot_version" -t "$image" - >&2 <<'DOCKERFILE'
FROM debian:bookworm-slim
ARG GODOT_VERSION
ARG TARGETARCH
RUN apt-get update \
	&& apt-get install -y --no-install-recommends ca-certificates curl unzip xvfb xauth \
		libgl1 libgl1-mesa-dri libegl1 libgles2 libx11-6 libxcursor1 libxinerama1 libxrandr2 \
		libxi6 libxext6 libxrender1 libxkbcommon0 libfontconfig1 \
	&& rm -rf /var/lib/apt/lists/*
RUN case "$TARGETARCH" in arm64) godot_arch=arm64 ;; *) godot_arch=x86_64 ;; esac \
	&& curl -fsSL -o /tmp/godot.zip "https://github.com/godotengine/godot/releases/download/${GODOT_VERSION}-stable/Godot_v${GODOT_VERSION}-stable_linux.${godot_arch}.zip" \
	&& unzip -q /tmp/godot.zip -d /tmp/godot \
	&& mv "/tmp/godot/Godot_v${GODOT_VERSION}-stable_linux.${godot_arch}" /usr/local/bin/godot \
	&& rm -rf /tmp/godot /tmp/godot.zip
# Mesa's CPU renderer; there's no GPU in the container.
ENV LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe
DOCKERFILE
fi

# The virtual screen is big enough for any window the tests ask for (--window, --resolution).
# --init: xvfb-run waits for Xvfb's ready signal, which never comes when it's the container's
# first process (it hung there). A run is capped at GODOT_XVFB_CPUS cores and GODOT_XVFB_MEMORY
# (default 4 and 2g), well under what Docker Desktop's VM may take (the user: 14 CPUs, 8 GB
# memory，这个也太大了吧).
docker run --rm --init --cpus "${GODOT_XVFB_CPUS:-4}" --memory "${GODOT_XVFB_MEMORY:-2g}" \
	-v "$game_dir:/src:ro" -v "$out_dir:/out" "$image" bash -c '
	cp -a /src /game
	xvfb-run -a -s "-screen 0 2560x2560x24" godot --path /game --display-driver x11 \
		--rendering-driver opengl3 --audio-driver Dummy --disable-vsync "$@"' _ "$@"
