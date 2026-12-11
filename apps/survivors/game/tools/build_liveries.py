#!/usr/bin/env python3
"""Draws the 园区大道's shuttles in the companies' colours (0.8.2, the user: 多一点大厂 logo).

For each vehicle and brand in BayArea.LIVERIES (scripts/bay_area.gd), writes
assets/art/<vehicle>_<brand>.svg: the vehicle's drawing (seen from above, nose north) with a white
plate over its roof and the brand's icon (its BRANDS "icon") on it. Traffic picks one for each
shuttle. Run it again after changing LIVERIES, a brand's icon or the vehicle's drawing:

    python3 tools/build_liveries.py
"""

import pathlib
import re

GAME = pathlib.Path(__file__).resolve().parent.parent
ART = GAME / "assets" / "art"
MAP = GAME / "scripts" / "bay_area.gd"

# Where the plate and the icon go on each vehicle's drawing (its viewBox units): over the roof,
# between the windscreen and the tail lights. The icons are drawn on a 32 × 32 box.
ROOFS = {"shuttle_top": {"plate": (5.5, 24.5, 21, 36), "icon": (7, 31.5, 18)}}


def liveries(source: str) -> dict:
    block = re.search(r"const LIVERIES := \{(.*?)\}\n", source, re.S).group(1)
    found = {}
    for vehicle, brands in re.findall(r'"(\w+)": \[(.*?)\]', block, re.S):
        found[vehicle] = re.findall(r'"(\w+)"', brands)
    return found


def icons(source: str) -> dict:
    return dict(re.findall(r'\t"(\w+)": \{"text": "[^"]*", "icon": "(\w+)"', source))


def inner(svg: str) -> str:
    """What's inside an icon's <svg> element."""
    return svg[svg.index(">", svg.index("<svg")) + 1:svg.rindex("</svg>")].strip()


def main() -> None:
    source = MAP.read_text(encoding="utf-8")
    brand_icons = icons(source)
    written = 0
    for vehicle, brands in liveries(source).items():
        base = (ART / f"{vehicle}.svg").read_text(encoding="utf-8")
        roof = ROOFS[vehicle]
        x, y, width, height = roof["plate"]
        icon_x, icon_y, icon_size = roof["icon"]
        for brand in brands:
            icon = (ART / f"{brand_icons[brand]}.svg").read_text(encoding="utf-8")
            scale = icon_size / 32.0
            livery = (
                f'<rect x="{x}" y="{y}" width="{width}" height="{height}" rx="3.5" fill="#fff" '
                f'stroke="#2f3542" stroke-width="1.6"/>\n'
                f'<g transform="translate({icon_x} {icon_y}) scale({scale:.4f})">\n{inner(icon)}\n</g>\n'
            )
            drawing = base[:base.rindex("</svg>")] + livery + "</svg>\n"
            (ART / f"{vehicle}_{brand}.svg").write_text(drawing, encoding="utf-8")
            written += 1
    print(f"wrote {written} liveries")


if __name__ == "__main__":
    main()
