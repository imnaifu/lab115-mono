#!/bin/sh
# Draws public/share.png and public/icon.png from share.tsx, with Chrome in the background.
set -e
cd "$(dirname "$0")/../.."
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
work=$(mktemp -d)
npx rolldown design/source/share.tsx --platform node --format cjs -o "$work/share.cjs" >/dev/null
shoot() { # name, width, height
  # Beside the fonts, which a page opened as a file finds only by a relative path.
  node "$work/share.cjs" "$1" > "public/$1.tmp.html"
  "$chrome" --headless --disable-gpu --hide-scrollbars --user-data-dir="$work/profile" --allow-file-access-from-files --virtual-time-budget=3000 \
    --window-size="$2,$3" --screenshot="$PWD/public/$1.png" "file://$PWD/public/$1.tmp.html" 2>/dev/null
  rm "public/$1.tmp.html"
}
shoot share 1200 630
shoot icon 180 180
