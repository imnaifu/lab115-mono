#!/usr/bin/env python3
"""Packs the 工牌 avatar's parts (assets/avatar-parts, CREDITS.md there) into scripts/avatar_parts.gd.

The game can't read the SVG files themselves once exported (Godot would import each as a picture
of fixed size), so their insides go into a script as text, and Avatar stacks the parts it needs
into one SVG and draws it at whatever size it's shown. Run again after changing the parts:

    python3 tools/build_avatar_parts.py

Each part keeps only what draws: the <svg> wrapper, titles and ids go, coordinates are rounded to
a tenth (the canvas is 1080 across, shown at 200 at most), and the black lines become {I} (the
game's ink) and the black hair and beard {H} (the hair colour picked), which Avatar fills in.
"""

import re
import sys
from pathlib import Path

GAME = Path(__file__).resolve().parent.parent
SOURCE = GAME / "assets" / "avatar-parts"
OUT = GAME / "scripts" / "avatar_parts.gd"
# Stacking order, bottom first (as notion-avatar draws them).
KINDS = ["face", "nose", "mouth", "eyes", "eyebrows", "glasses", "hair", "accessories", "details", "beard"]
# Whose black fill is hair, and so takes the hair colour.
HAIRY = {"hair", "beard"}
BLACK = r'(?:#000000|#000|black|#0C0C0C)'


def pack(kind: str, text: str) -> str:
    inner = re.search(r"<svg[^>]*>(.*)</svg>", text, re.S)
    if inner is None:
        sys.exit(f"{kind}: no <svg> in a part")
    body = inner.group(1)
    body = re.sub(r"<title>.*?</title>|<desc>.*?</desc>", "", body, flags=re.S)
    body = re.sub(r'\s(?:id|xlink:href)="[^"]*"', "", body)
    body = re.sub(r">\s+<", "><", body).strip()
    body = re.sub(r"(\d+\.\d)\d+", r"\1", body)
    body = re.sub(rf'stroke="{BLACK}"', 'stroke="{I}"', body)
    body = re.sub(rf'fill="{BLACK}"', 'fill="{H}"' if kind in HAIRY else 'fill="{I}"', body)
    if re.search(r"<(?:image|script|style|foreignObject)|href=", body):
        sys.exit(f"{kind}: a part holds something other than shapes")
    # Single quotes inside, so the part fits in a GDScript string in double quotes.
    if "'" in body or "\\" in body:
        sys.exit(f"{kind}: a part holds a quote or backslash")
    return body.replace('"', "'")


def main() -> None:
    lines = [
        "class_name AvatarParts",
        "extends RefCounted",
        "## Made by tools/build_avatar_parts.py from assets/avatar-parts (CREDITS.md there): don't edit,",
        "## run that again. Per kind of part, its drawings in order, each the inside of an SVG on a",
        "## 1080 × 1080 canvas; {I} is the ink, {H} the hair colour (Avatar fills them in).",
        "",
        "const PARTS := {",
    ]
    total = 0
    for kind in KINDS:
        files = sorted((SOURCE / kind).glob("*.svg"), key=lambda path: int(path.stem))
        if [int(path.stem) for path in files] != list(range(len(files))):
            sys.exit(f"{kind}: the parts aren't numbered 0, 1, 2…")
        lines.append(f'\t"{kind}": [')
        for path in files:
            body = pack(kind, path.read_text(encoding="utf-8"))
            total += len(body)
            lines.append(f'\t\t"{body}",')
        lines.append("\t],")
    lines.append("}")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{OUT.relative_to(GAME)}: {sum(1 for kind in KINDS for _ in (SOURCE / kind).glob('*.svg'))} parts, {total // 1024} KB")


if __name__ == "__main__":
    main()
