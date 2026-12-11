#!/usr/bin/env python3
"""Make src/world/heads.png: the head of every character, one tile each.

The characters are Kenney's "Blocky Characters" (CC0, https://kenney.nl/assets/blocky-characters).
Their bodies are plain boxes built in code (src/world/blocky.ts); the clothes are painted at
runtime. Only the heads come from Kenney's textures: the top-left 512x384 of each 1024x1024
texture holds the head's six faces. Some are recoloured here (skin, hair) so that a few of
Kenney's faces make more different people. These are the people in the scenes; the
learner's characters are animals, painted in blocky.ts.

Kenney's textures are kept next to this script (kenney-blocky/, with the pack's licence), so
the sheet can be made again without downloading the pack.

Usage (needs ffmpeg on PATH), from apps/language-learn-web:
    python3 -I tools/characters/make-heads.py
    python3 -I tools/characters/make-heads.py <textures dir> <output png>
"""

import subprocess
import sys
from pathlib import Path

SOURCE_W, SOURCE_H = 512, 384
COLUMNS = 4
# Kenney's background between the faces.
BACKGROUND = (0x2A, 0x2A, 0x31)

# Rosie's eyes are the same brown as her hair: kept as they were when the hair goes grey.
E_EYES = [(150, 186, 176, 206), (210, 186, 236, 206)]

# Tile numbers are the `head` of each look in src/world/looks.ts:
# (texture letter, {source colour: new colour}, areas left as they were).
HEADS = [
    ('e', {'#995a41': '#b9bcc4'}, E_EYES),  # Rosie: silver hair
    ('n', {'#ffffff': '#c58a62', '#db4f5e': '#8a5aa8'}),  # Linda: brown skin, purple hairband
    ('f', {'#8d5641': '#d39a72', '#774432': '#b97f5a', '#3c3c44': '#5a3a2c'}),  # Maya
    ('e', {'#f6d1a5': '#7f4f38', '#ecb97d': '#6e4230', '#995a41': '#34303a', '#de875f': '#a5503f'}),  # Grace
    ('j', {}),  # Dr. Lee
    ('q', {}),  # Dr. Patel
    ('i', {}),  # Dr. Brown: glasses and a grey moustache
    ('f', {}),  # Sam, a barista at the café
    ('c', {}),  # Jo, the other barista: ginger eyebrows and moustache
    ('m', {}),  # Alex, a customer at the café
]


def hex_to_rgb(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def read_head(path):
    raw = subprocess.run(
        ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path, '-vf', f'crop={SOURCE_W}:{SOURCE_H}:0:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
        check=True, capture_output=True,
    ).stdout
    return [tuple(raw[i:i + 3]) for i in range(0, len(raw), 3)]


def distance_squared(a, b):
    return sum((a[k] - b[k]) ** 2 for k in range(3))


def recolour(pixels, changes):
    """Move each colour by a blend of the changes of the colours it is closest to.

    Edges between hair and skin are anti-aliased blends of the two, so a blend of the two
    changes recolours them cleanly. Every other common colour (eyes, mouth, background) is
    pinned where it is, so it doesn't drift with the nearest change.
    """
    if not changes:
        return pixels
    anchors = [(hex_to_rgb(source), hex_to_rgb(target)) for source, target in changes.items()]
    # The background always stays put: dark hair is close to it, and bleed() looks for it.
    anchors.append((BACKGROUND, BACKGROUND))
    counts = {}
    for pixel in pixels:
        counts[pixel] = counts.get(pixel, 0) + 1
    for colour, count in counts.items():
        if count >= 50 and all(distance_squared(colour, source) > 45 ** 2 for source, _ in anchors):
            anchors.append((colour, colour))
    mapped = {}
    for colour in counts:
        weights = []
        for source, target in anchors:
            weight = 1 / (distance_squared(colour, source) + 1) ** 2
            weights.append((weight, [target[k] - source[k] for k in range(3)]))
        total = sum(weight for weight, _ in weights)
        mapped[colour] = tuple(
            max(0, min(255, round(colour[k] + sum(weight * delta[k] for weight, delta in weights) / total))) for k in range(3)
        )
    return [mapped[pixel] for pixel in pixels]


def bleed(pixels, steps):
    """Spread the faces' edge colours over the background around them, so mipmaps don't pull
    Kenney's dark background into the edges of the head."""
    pixels = list(pixels)
    # Kenney's faces are ringed by a pixel or two of almost-background; that counts as background.
    filled = [distance_squared(pixel, BACKGROUND) > 12 ** 2 for pixel in pixels]
    for _ in range(steps):
        grown = []
        for y in range(SOURCE_H):
            for x in range(SOURCE_W):
                index = y * SOURCE_W + x
                if filled[index]:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < SOURCE_W and 0 <= ny < SOURCE_H and filled[ny * SOURCE_W + nx]:
                        grown.append((index, pixels[ny * SOURCE_W + nx]))
                        break
        for index, colour in grown:
            pixels[index] = colour
            filled[index] = True
    return pixels


def main():
    here = Path(__file__).resolve().parent
    textures = sys.argv[1] if len(sys.argv) > 1 else str(here / 'kenney-blocky' / 'Textures')
    output = sys.argv[2] if len(sys.argv) > 2 else str(here.parent.parent / 'src' / 'world' / 'heads.png')
    rows = (len(HEADS) + COLUMNS - 1) // COLUMNS
    sheet_w, sheet_h = SOURCE_W * COLUMNS, SOURCE_H * rows
    sheet = bytearray(bytes(BACKGROUND) * (sheet_w * sheet_h))
    for number, (letter, changes, *kept) in enumerate(HEADS):
        original = read_head(f'{textures}/texture-{letter}.png')
        pixels = recolour(original, changes)
        for x0, y0, x1, y1 in (kept[0] if kept else []):
            for y in range(y0, y1):
                pixels[y * SOURCE_W + x0:y * SOURCE_W + x1] = original[y * SOURCE_W + x0:y * SOURCE_W + x1]
        pixels = bleed(pixels, 10)
        left, top = (number % COLUMNS) * SOURCE_W, (number // COLUMNS) * SOURCE_H
        for y in range(SOURCE_H):
            row = b''.join(bytes(pixel) for pixel in pixels[y * SOURCE_W:(y + 1) * SOURCE_W])
            start = ((top + y) * sheet_w + left) * 3
            sheet[start:start + SOURCE_W * 3] = row
    # Full size: faces are seen close up in conversations.
    subprocess.run(
        ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{sheet_w}x{sheet_h}', '-i', '-', output],
        input=bytes(sheet), check=True,
    )


if __name__ == '__main__':
    main()
