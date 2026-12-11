#!/usr/bin/env python3
"""Builds the game's two fonts, cut down to the characters the game actually shows.

    python3 -m venv /tmp/fonttools && /tmp/fonttools/bin/pip install fonttools brotli
    /tmp/fonttools/bin/python tools/subset_fonts.py

Nunito (rounded Latin, for headings and numbers) and Noto Sans SC (思源黑体, for everything
else and every Chinese character) come from the google/fonts repository as variable fonts and
keep their weight axis, so the game can pick 400 / 700 / 800 from one file each. The full
Noto Sans SC is 17 MB; the game's own text uses about 1,300 characters, so only the characters in
the scripts' string literals are kept (plus all of printable ASCII and common punctuation), and,
in Noto Sans SC only, every character of GB2312 and the accented Latin letters, for what players
type themselves (see name_chars).

Run it again after adding text with new characters: check-project.mjs (CI) fails while a string
in scripts/ holds a character missing from assets/fonts/glyphs.txt, which this writes.
"""
import pathlib
import re
import tempfile
import unicodedata
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

GAME = pathlib.Path(__file__).resolve().parent.parent
FONTS = GAME / "assets" / "fonts"
SOURCES = {
    "Nunito": "https://github.com/google/fonts/raw/main/ofl/nunito/Nunito%5Bwght%5D.ttf",
    "NotoSansSC": "https://github.com/google/fonts/raw/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
}
# Same pattern as check-project.mjs: double-quoted GDScript string literals on one line.
STRING_LITERAL = re.compile(r'"(?:[^"\\\n]|\\.)*"')
# Always kept, so numbers, English text and typical punctuation never depend on the scripts.
BASE_CHARS = "".join(chr(code) for code in range(0x20, 0x7F)) + "·×—–…“”‘’、。，！？：；（）「」《》·／～"


def used_chars() -> set[str]:
    chars = set(BASE_CHARS)
    for script in sorted((GAME / "scripts").rglob("*.gd")):
        for literal in STRING_LITERAL.findall(script.read_text(encoding="utf-8")):
            chars.update(literal[1:-1])
    # Everything but control characters (escapes like \n leave their letters, which are ASCII).
    return {char for char in chars if not unicodedata.category(char).startswith("C")}


# What players type rather than the scripts: a 昵称 is any 2–12 characters (the server only turns
# away control characters and a few symbols), shown on the 工牌 and, everyone's, on the boards, and
# the scripts' characters alone left most of them as boxes — 67 of the 100 commonest surnames
# (李, 陈, 杨…) were missing (0.8.3, the user: 游戏进来填中文名，没办法展示，有些文字是乱码).
# All of GB2312 (its 6,763 hanzi cover nearly every simplified name, plus full-width letters,
# kana, pinyin with tones) and the accented Latin letters, for about 2 MB more download; the web
# build can't fall back on the system's fonts. Traditional-only and rarer hanzi and emoji still
# show as boxes (the user chose not to turn such names away).
def name_chars() -> set[str]:
    chars = {chr(code) for code in range(0xA0, 0x180)}  # Latin-1 Supplement, Latin Extended-A
    for high in range(0xA1, 0xF8):
        for low in range(0xA1, 0xFF):
            try:
                chars.add(bytes([high, low]).decode("gb2312"))
            except UnicodeDecodeError:
                pass  # The holes in the GB2312 table.
    return {char for char in chars if not unicodedata.category(char).startswith("C")}


def build(source: pathlib.Path, target: pathlib.Path, chars: set[str]) -> None:
    options = subset.Options()
    # WOFF2 (Brotli-compressed, which Godot reads as it is) for the big Chinese font: about 1 MB
    # less to download than the same font as TrueType (0.8.4, the user: 首次加载处理下).
    if target.suffix == ".woff2":
        options.flavor = "woff2"
    # Keep the kerning and the weight axis; drop hinting the game's renderer doesn't use.
    options.layout_features = ["kern", "liga", "calt", "locl"]
    options.hinting = False
    options.name_IDs = ["*"]
    font = subset.load_font(str(source), options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[ord(char) for char in chars])
    subsetter.subset(font)
    subset.save_font(font, str(target), options)
    print(f"{target.relative_to(GAME)}: {target.stat().st_size // 1024} KB")


def main() -> None:
    chars = used_chars()
    with tempfile.TemporaryDirectory() as download_dir:
        sources = {}
        for name, url in SOURCES.items():
            sources[name] = pathlib.Path(download_dir) / f"{name}.ttf"
            urllib.request.urlretrieve(url, sources[name])
        # Nunito keeps only Latin: Chinese, and the punctuation that sits among it (… — “ ”), come
        # from Noto Sans SC (Art.display_font's fallback), drawn the Chinese way.
        build(sources["Nunito"], FONTS / "Nunito.ttf", {char for char in chars if ord(char) < 0x2000})
        # Only what Noto Sans SC really has of the players' characters, so glyphs.txt says no more
        # than the font holds.
        noto_has = TTFont(sources["NotoSansSC"]).getBestCmap()
        chars |= {char for char in name_chars() if ord(char) in noto_has}
        build(sources["NotoSansSC"], FONTS / "NotoSansSC.woff2", chars)
    (FONTS / "glyphs.txt").write_text("".join(sorted(chars)) + "\n", encoding="utf-8")
    print(f"{len(chars)} characters")


if __name__ == "__main__":
    main()
