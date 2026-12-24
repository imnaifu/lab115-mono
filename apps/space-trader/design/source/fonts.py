#!/usr/bin/env python3
"""Cuts the two display fonts down to what the game shows, into public/fonts.

    python3 -m venv /tmp/fonttools && /tmp/fonttools/bin/pip install fonttools brotli
    /tmp/fonttools/bin/python design/source/fonts.py

ZCOOL QingKe HuangYou (titles, buttons, planet and ship names) keeps the characters in the game's own
text; Sofia Sans Extra Condensed (numbers) keeps ASCII and a few signs. Both are under the SIL Open Font
License, whose text goes along. Run it again after adding text with new characters: until then those
show in the system's font (a test in server/test/names.test.ts tells).
"""
import pathlib, tempfile, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

APP = pathlib.Path(__file__).resolve().parents[2]
OUT = APP / 'public' / 'fonts'
FROM = 'https://github.com/google/fonts/raw/main/ofl/'
ASCII = ''.join(map(chr, range(32, 127)))

def fetch(path):
    file = pathlib.Path(tempfile.gettempdir()) / path.replace('/', '-').replace('%5B', '[').replace('%5D', ']')
    if not file.exists():
        file.write_bytes(urllib.request.urlopen(FROM + path).read())
    return file

def cut(font, text, name):
    options = subset.Options(flavor='woff2', layout_features=['kern', 'liga', 'tnum'], notdef_outline=True)
    tool = subset.Subsetter(options)
    tool.populate(text=text)
    tool.subset(font)
    subset.save_font(font, str(OUT / name), options)
    print(name, (OUT / name).stat().st_size)

text = ''.join(p.read_text() for p in [*sorted((APP / 'src').glob('*.ts*')), APP / 'server/src/rules.ts'])
han = ''.join(sorted({c for c in text if '\u3400' <= c <= '\u9fff'}))
cut(TTFont(fetch('zcoolqingkehuangyou/ZCOOLQingKeHuangYou-Regular.ttf')), ASCII + '，。：、！？（）「」−→' + han, 'title.woff2')
(OUT / 'title.txt').write_text(han + '\n')
numbers = instancer.instantiateVariableFont(TTFont(fetch('sofiasansextracondensed/SofiaSansExtraCondensed%5Bwght%5D.ttf')), {'wght': 800})
cut(numbers, ASCII + '−×·', 'number.woff2')
for family, name in [('zcoolqingkehuangyou', 'title'), ('sofiasansextracondensed', 'number')]:
    (OUT / f'{name}-OFL.txt').write_bytes(fetch(f'{family}/OFL.txt').read_bytes())
