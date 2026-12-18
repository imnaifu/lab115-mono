#!/usr/bin/env python3
"""Makes promo videos of the game from a storyboard (tools/promo/plans/*.json): each take is a few
seconds of a run the smoke test's bot plays (director.gd), filmed with Godot's Movie Maker in the
container of tools/godot_xvfb.sh (no window on this Mac); captions, a title and an end card,
music and the cuts are put on afterwards with ffmpeg. See tools/promo/README.md.

    python3 tools/promo/promo.py OUT_DIR [--plan promo] [--shape portrait,landscape] [--lang zh,en] ...

Takes are kept in OUT_DIR/takes and filmed again only when what they show changes (the take, the
shape, the language, the season, the zoom, the game's scripts and art): changing captions, cards,
music or cuts takes seconds. Every option can also be set in the plan's "options"; the command
line wins. Needs Docker Desktop, ffmpeg, Godot 4 on PATH (to import the copy) and Google Chrome
(CHROME in the environment for another path; it draws the captions and cards without a window).
"""
import argparse
import concurrent.futures
import datetime
import hashlib
import html
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = pathlib.Path(__file__).resolve().parent
GAME = HERE.parent.parent
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
# Movie Maker's rate; the game's clocks are made to go by it (filming_changes.py).
FILM_FPS = 60
# Frames filmed past each take's length: room for a fade into the next one.
TAIL = 30
MAX_FADE = TAIL / FILM_FPS
AUDIO_FORMAT = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo"
SHAPES = {
    "portrait": (1080, 1920),   # 9:16: Shorts, Reels, TikTok, 抖音, 小红书, 视频号
    "landscape": (1920, 1080),  # 16:9: YouTube, X, Bilibili
    "square": (1080, 1080),     # 1:1
    "feed": (1080, 1350),       # 4:5: Instagram and Facebook feeds
    "tall": (1080, 1620),       # 2:3: CrazyGames' portrait preview
}
# A day in each season (Season, scripts/season.gd: the decorations go by the date alone).
SEASONS = {"none": "2027-03-23", "xmas": "2026-12-20"}
INK = "#2f3542"
INK_MUTED = "#666b7a"
BRAND = "#f7c948"
PAPER = "#ffffff"

# Every option, its default, and how it reads from the command line (the plan's "options" use the
# same names, with _ for -).
OPTIONS = {
    "shape": ("portrait", str, "画幅，逗号分隔可出多个：portrait 9:16、landscape 16:9、square 1:1、feed 4:5、tall 2:3，或 WxH"),
    "lang": ("zh,en", str, "语言，逗号分隔：zh、en（游戏界面、字幕、片尾都跟着换）"),
    "takes": (None, str, "只用这些镜头、按这个顺序（逗号分隔，剪短版用）；默认分镜里全部"),
    "season": ("none", str, "季节装饰：none（平常）或 xmas（下雪、圣诞帽、礼物）；--date 优先"),
    "date": (None, str, "游戏里的日期 YYYY-MM-DD（季节装饰按它定）"),
    "zoom": (None, float, "镜头拉近倍数（世界放大，HUD 不变）；默认按画幅：横屏 1.4，竖屏和方形约 2；镜头里也能单独设"),
    "device": ("auto", str, "auto（竖的画幅按手机、横的按电脑）、phone、desktop"),
    "hud": (True, bool, "显示游戏 HUD（计时、分数、技能条）；镜头里也能单独设"),
    "brands": (False, bool, "楼顶和广告牌上的恶搞公司名（默认去掉）"),
    "day_weapon": ("none", str, "开局多带的今日武器：none 或武器 id；镜头里也能单独设"),
    "music": ("assets/audio/music/battle.ogg", str, "配乐文件（相对游戏目录或绝对路径），none 不要"),
    "music_start": (24.0, float, "配乐从第几秒开始"),
    "music_gain": (-4.0, float, "配乐音量（dB）"),
    "bpm": (120.0, float, "配乐每分钟拍数：镜头写 beats 时按它算长度，剪辑点落在拍子上"),
    "sfx": (True, bool, "游戏音效（录制时一起录下）"),
    "sfx_gain": (-2.0, float, "音效音量（dB）"),
    "game_music": (False, bool, "把游戏自己的背景音乐也录进去（一般用 --music 代替）"),
    "loudness": ("-14", str, "整条的响度（LUFS），各平台一般是 -14；none 不调，只按 --music-gain、--sfx-gain"),
    "captions": (True, bool, "字幕"),
    "caption_style": ("pill", str, "字幕样式：pill（黄底墨字）、ink（墨底白字）、outline（白字描边、没有底）"),
    "caption_pos": (None, float, "字幕中心的高度，占画面高的比例（0 顶、1 底）；默认竖屏 0.3、横屏 0.8"),
    "caption_size": (1.0, float, "字幕字号倍数"),
    "cover": ("none", str, "开头：none、title（logo + 名字 + 一句话）或图片路径"),
    "cover_seconds": (1.0, float, "开头停留秒数"),
    "end": (True, bool, "片尾卡（logo、名字、一句话、网址）"),
    "end_seconds": (2.0, float, "片尾停留秒数"),
    "qr": (False, bool, "片尾放二维码（assets/art/qr_share.svg）"),
    "watermark": ("none", str, "整条视频角落的小字（比如网址），none 不要"),
    "watermark_pos": (None, str, "水印位置：top、bottom，或中心高度占画面高的比例；默认竖屏 0.115（HUD 顶栏下面）、横屏 bottom"),
    "transition": ("cut", str, "镜头之间：cut（硬切）或 fade（交叉淡化）"),
    "fade": (0.25, float, "淡化秒数（不超过 0.5）"),
    "fps": (60, int, "输出帧率：60 或 30"),
    "crf": (18, int, "画质（x264 CRF，越小越清楚、文件越大）"),
    "max_mb": (None, float, "文件大小上限（MB），超了就按码率重编"),
    "name": (None, str, "输出文件名开头；默认分镜名"),
    "parallel": (1, int, "同时录几个镜头（每个容器 4 核 2 GB）"),
}

# A take's keys and their defaults (README: 镜头的字段). Times are seconds from the take's start,
# negative before it; the take's length is `beats` (at the plan's bpm) or `seconds`.
TAKE_DEFAULTS = {
    "name": None, "job": "coder", "seed": None, "from": 1, "day_weapon": None,
    "beats": None, "seconds": None, "warmup": 5.5,
    "weapons": {}, "evolved": [], "perks": {},
    "boss": [], "boss_at": 0.0, "beat_at": None,
    "skill_at": None, "skill_card": False,
    "level_up_at": None, "cards_for": 1.0, "card_pick": 1,
    "slowmo": [], "zoom": None, "hud": None,
    "weather": False, "errands": False, "hints": False, "achievements": False,
    "ease": 11.0, "god": True, "hold_hp": None, "args": [],
    "caption": {}, "caption_in": 0.1, "caption_out": None, "caption_pos": None,
}


def fail(message: str) -> None:
    print(f"promo: {message}", file=sys.stderr)
    sys.exit(1)


def run(command: list, **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run([str(part) for part in command], check=True, **kwargs)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("out", help="输出目录（镜头缓存在它下面的 takes/）")
    parser.add_argument("--plan", default="promo", help="分镜：tools/promo/plans/ 里的名字，或 JSON 路径")
    parser.add_argument("--refilm", nargs="?", const="all", default="", help="重录这些镜头（逗号分隔），不写就全部重录")
    parser.add_argument("--no-film", action="store_true", help="一个都不录，缺镜头就报错（只改字幕、配乐、剪辑时）")
    parser.add_argument("--dry-run", action="store_true", help="只列出会做什么")
    for option, (_, kind, help_text) in OPTIONS.items():
        flag = "--" + option.replace("_", "-")
        if kind is bool:
            parser.add_argument(flag, dest=option, action=argparse.BooleanOptionalAction, default=None, help=help_text)
        else:
            parser.add_argument(flag, dest=option, type=kind, default=None, help=help_text)
    return parser.parse_args()


def load_plan(name: str) -> tuple[dict, pathlib.Path]:
    path = pathlib.Path(name)
    if not path.suffix:
        path = HERE / "plans" / f"{name}.json"
    if not path.exists():
        fail(f"no plan {path}")
    return json.loads(path.read_text(encoding="utf-8")), path


def merge_options(plan: dict, args: argparse.Namespace, plan_name: str) -> dict:
    options = {option: default for option, (default, _, _) in OPTIONS.items()}
    unknown = set(plan.get("options", {})) - set(options)
    if unknown:
        fail(f"unknown options in the plan: {', '.join(sorted(unknown))}")
    options.update(plan.get("options", {}))
    for option in OPTIONS:
        value = getattr(args, option)
        if value is not None:
            options[option] = value
    options["name"] = options["name"] or plan_name
    if options["fade"] > MAX_FADE:
        fail(f"--fade is at most {MAX_FADE} seconds (the frames filmed past each take)")
    if options["transition"] not in ("cut", "fade"):
        fail("--transition is cut or fade")
    if options["caption_style"] not in ("pill", "ink", "outline"):
        fail("--caption-style is pill, ink or outline")
    if options["device"] not in ("auto", "phone", "desktop"):
        fail("--device is auto, phone or desktop")
    if options["watermark_pos"] not in (None, "top", "bottom"):
        try:
            float(options["watermark_pos"])
        except ValueError:
            fail("--watermark-pos is top, bottom or a height between 0 and 1")
    return options


def shapes_of(options: dict) -> list[tuple[int, int]]:
    sizes = []
    for shape in str(options["shape"]).split(","):
        shape = shape.strip()
        if shape in SHAPES:
            sizes.append(SHAPES[shape])
        elif re.fullmatch(r"\d+x\d+", shape):
            width, height = (int(part) for part in shape.split("x"))
            # x264 and yuv420p want even sizes.
            if width % 2 or height % 2:
                fail(f"{shape}: width and height must be even")
            sizes.append((width, height))
        else:
            fail(f"unknown shape {shape}: {', '.join(SHAPES)} or WxH")
    return sizes


def day_of(options: dict) -> int:
    date = options["date"] or SEASONS.get(options["season"])
    if date is None:
        fail(f"unknown season {options['season']}: {', '.join(SEASONS)}, or --date")
    return (datetime.date.fromisoformat(date) - datetime.date(1970, 1, 1)).days


def resolve_takes(plan: dict, options: dict) -> list[dict]:
    by_name = {}
    for raw in plan["takes"]:
        unknown = set(raw) - set(TAKE_DEFAULTS)
        if unknown:
            fail(f"take {raw.get('name')}: unknown keys {', '.join(sorted(unknown))}")
        take = {**TAKE_DEFAULTS, **raw}
        if not take["name"]:
            fail("every take needs a name")
        if (take["beats"] is None) == (take["seconds"] is None):
            fail(f"take {take['name']}: give its length as beats or seconds")
        seconds = take["seconds"] if take["seconds"] is not None else take["beats"] * 60.0 / options["bpm"]
        take["length"] = round(seconds * FILM_FPS)
        take["seed"] = take["seed"] or f"promo-{take['name']}"
        if isinstance(take["boss"], str):
            take["boss"] = [take["boss"]]
        if isinstance(take["caption"], str):
            take["caption"] = {lang: take["caption"] for lang in ("zh", "en")}
        by_name[take["name"]] = take
    names = [name.strip() for name in options["takes"].split(",")] if options["takes"] else list(by_name)
    missing = [name for name in names if name not in by_name]
    if missing:
        fail(f"no takes {', '.join(missing)} in the plan (it has {', '.join(by_name)})")
    return [by_name[name] for name in names]


def frames(seconds) -> int | None:
    return None if seconds is None else round(float(seconds) * FILM_FPS)


def director_take(take: dict, options: dict, lang: str) -> dict:
    """What director.gd reads: every time in frames."""
    hud = take["hud"] if take["hud"] is not None else options["hud"]
    return {
        "lang": lang, "warmup": frames(take["warmup"]), "frames": take["length"] + TAIL,
        "weapons": take["weapons"], "evolved": take["evolved"],
        "boss": take["boss"], "boss_at": frames(take["boss_at"]), "beat_at": frames(take["beat_at"]),
        "skill_at": frames(take["skill_at"]), "skill_card": take["skill_card"],
        "level_up_at": frames(take["level_up_at"]), "cards": frames(take["cards_for"]), "card_pick": take["card_pick"],
        "slowmo": [[frames(start), frames(end), speed] for start, end, speed in take["slowmo"]],
        "hud": hud, "weather": take["weather"], "errands": take["errands"], "hints": take["hints"],
        "achievements": take["achievements"], "ease": take["ease"],
        # Sound effects always recorded, whether --sfx puts them in or not: switching it never films again.
        "sound": True, "music": options["game_music"],
    }


def auto_zoom(size: tuple[int, int]) -> float:
    """Characters about as big on any shape: the game fits its 640x360 view into the window, so
    an upright one draws the world at about half a wide one's scale. 1.4 on a 16:9 picture (the
    player's head about 5% of its height), more on narrower ones, though not all the way, or the
    crowd coming in would be off the picture."""
    width, height = size
    scale = min(width / 640, height / 360)
    # The scale a 16:9 picture with the same short side would have.
    wide_scale = min(width, height) / 360
    return round(1.4 * (wide_scale / scale) ** 0.6, 2)


def smoke_args(take: dict, options: dict, lang: str, size: tuple[int, int], day: int) -> list[str]:
    zoom = next(value for value in (take["zoom"], options["zoom"], auto_zoom(size)) if value is not None)
    phone = options["device"] == "phone" or (options["device"] == "auto" and size[1] > size[0])
    day_weapon = take["day_weapon"] if take["day_weapon"] is not None else options["day_weapon"]
    # --all-weapons makes the smoke test call the director's _grant_all_weapons, the take's own.
    command = [f"--lang={lang}", "--all-weapons=1", f"--day={day}", "--card=none", f"--day-weapon={day_weapon}",
               "--seconds=900", f"--zoom={zoom}", f"--job={take['job']}", f"--seed={take['seed']}", f"--from={take['from']}"]
    if phone:
        command.append("--handheld")
    if take["god"]:
        command.append("--god")
    if take["perks"]:
        command.append("--perks=" + ",".join(f"{perk}:{level}" for perk, level in take["perks"].items()))
    if take["hold_hp"] is not None:
        command.append(f"--hold-hp={take['hold_hp']}")
    return command + list(take["args"])


def game_digest() -> str:
    """What the game draws and does: a change to any of it films the takes again."""
    digest = hashlib.sha256()
    paths = [GAME / "project.godot", GAME / "tests/smoke_test.gd", HERE / "director.gd", HERE / "filming_changes.py"]
    for folder in ("scripts", "scenes", "assets/art", "assets/fonts", "assets/audio/sfx"):
        paths += sorted(path for path in (GAME / folder).rglob("*") if path.is_file() and not path.name.endswith(".import"))
    for path in paths:
        if path.exists():
            digest.update(str(path.relative_to(GAME)).encode())
            digest.update(path.read_bytes())
    return digest.hexdigest()[:16]


class Film:
    """One take in one shape and language: what to film, where it's kept, whether it's up to date."""

    def __init__(self, take: dict, options: dict, lang: str, size: tuple[int, int], day: int, out: pathlib.Path, digest: str):
        self.take = take
        self.lang = lang
        self.size = size
        self.id = f"{size[0]}x{size[1]}-{lang}-{take['name']}"
        self.director = director_take(take, options, lang)
        self.args = smoke_args(take, options, lang, size, day)
        self.brands = options["brands"]
        self.key = hashlib.sha256(json.dumps([self.director, self.args, self.size, self.brands, digest], sort_keys=True).encode()).hexdigest()[:16]
        self.video = out / "takes" / f"{self.id}.mp4"
        self.audio = out / "takes" / f"{self.id}.wav"
        self.meta = out / "takes" / f"{self.id}.json"
        self.log = out / "takes" / f"{self.id}.log"

    def up_to_date(self) -> bool:
        if not (self.video.exists() and self.audio.exists() and self.meta.exists()):
            return False
        return json.loads(self.meta.read_text())["key"] == self.key


def docker_ready() -> bool:
    try:
        return subprocess.run(["docker", "info"], capture_output=True, timeout=10).returncode == 0
    except (subprocess.TimeoutExpired, FileNotFoundError):
        return False


def start_docker() -> bool:
    """Docker Desktop on, once for every take (godot_xvfb.sh would start and quit it for each).
    Returns whether this started it, so it's quit again at the end."""
    if docker_ready():
        return False
    print("starting Docker Desktop...")
    subprocess.run(["open", "-g", "-a", "Docker"], check=True)
    for _ in range(60):
        if docker_ready():
            return True
        time.sleep(2)
    fail("Docker Desktop didn't start")


def prepare_copies(work: pathlib.Path, sizes: set, brands: bool) -> dict:
    """The project copied once and changed for filming (filming_changes.py), imported, then copied
    again for each picture size: Movie Maker takes the window's size from override.cfg."""
    base = work / "survivors"
    base.mkdir()
    shutil.copy(GAME.parent / "Dockerfile", base / "Dockerfile")
    # design/: the design drafts (HTML, a three.js demo), nothing the game loads.
    shutil.copytree(GAME, base / "game", ignore=shutil.ignore_patterns(".git", "design"))
    changes = [sys.executable, HERE / "filming_changes.py", base / "game"] + ([] if brands else ["--no-brands"])
    run(changes)
    print("importing the copy...")
    run(["godot", "--headless", "--path", base / "game", "--import"], capture_output=True)
    copies = {}
    for width, height in sizes:
        copy = work / f"survivors-{width}x{height}"
        shutil.copytree(base, copy, symlinks=True)
        (copy / "game" / "override.cfg").write_text(
            f"[display]\n\nwindow/size/window_width_override={width}\nwindow/size/window_height_override={height}\n")
        (copy / "game" / "tools" / "promo" / "takes").mkdir(exist_ok=True)
        copies[(width, height)] = copy / "game"
    return copies


def film(job: Film, copy: pathlib.Path, work: pathlib.Path) -> str:
    take_file = copy / "tools" / "promo" / "takes" / f"{job.id}.json"
    take_file.write_text(json.dumps(job.director))
    frames_dir = work / f"frames-{job.id}"
    command = [copy / "tools" / "godot_xvfb.sh", frames_dir, "--write-movie", "/out/frame.png", "--fixed-fps", FILM_FPS,
               "-s", "tools/promo/director.gd", "--", f"--take-file=res://tools/promo/takes/{job.id}.json"] + job.args
    started = time.time()
    with job.log.open("w") as log:
        subprocess.run([str(part) for part in command], stdout=log, stderr=subprocess.STDOUT)
    text = job.log.read_text(errors="replace")
    first = re.search(r"^\[director\] first_frame=(\d+)", text, re.M)
    last = re.search(r"^\[director\] last_frame=(\d+)", text, re.M)
    if not first or not last:
        raise RuntimeError(f"{job.id} didn't finish, see {job.log}")
    first, last = int(first.group(1)), int(last.group(1))
    count = last - first
    run(["ffmpeg", "-v", "error", "-y", "-framerate", FILM_FPS, "-start_number", first, "-i", frames_dir / "frame%08d.png",
         "-frames:v", count, "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264",
         "-preset", "veryfast", "-crf", 10, "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
         "-color_range", "tv", job.video])
    wav = frames_dir / "frame.wav"
    if wav.exists():
        # The recording's sound runs from its first frame: the take's part of it.
        run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af",
             f"atrim=start={first / FILM_FPS:.5f}:end={last / FILM_FPS:.5f},asetpts=PTS-STARTPTS",
             "-ar", 48000, "-ac", 2, "-c:a", "pcm_s16le", job.audio])
    else:
        run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", f"{count / FILM_FPS:.5f}",
             "-c:a", "pcm_s16le", job.audio])
    shutil.rmtree(frames_dir, ignore_errors=True)
    take_file.unlink()
    job.meta.write_text(json.dumps({"key": job.key, "frames": count, "args": job.args, "take": job.director}, indent=1))
    return f"{job.id}: {count} frames, {time.time() - started:.0f} s"


# ---- the pictures put over and between the takes, drawn by Chrome ----

def font_faces() -> str:
    fonts = GAME / "assets" / "fonts"
    return f"""
@font-face {{ font-family: "Nunito"; src: url("{(fonts / 'Nunito.ttf').as_uri()}"); font-weight: 200 1000; }}
@font-face {{ font-family: "Noto Sans SC"; src: url("{(fonts / 'NotoSansSC.woff2').as_uri()}") format("woff2"); font-weight: 100 900; }}
html, body {{ margin: 0; padding: 0; background: transparent; }}
body {{ font-family: "Nunito", "Noto Sans SC", sans-serif; color: {INK}; overflow: hidden; }}
"""


def page(width: int, height: int, style: str, body: str) -> str:
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{font_faces()}
.frame {{ position: relative; width: {width}px; height: {height}px; }}
{style}</style></head><body><div class="frame">{body}</div></body></html>"""


def text_html(text: str) -> str:
    return "<br>".join(html.escape(line) for line in text.split("\n"))


def caption_page(text: str, size: tuple[int, int], options: dict, position: float | None = None) -> str:
    """`position`: the take's own height for it, else --caption-pos, else upper on an upright
    picture (the bottom fifth of Shorts, Reels and TikTok is under their own buttons) and low on a
    wide one."""
    width, height = size
    unit = min(width, height) * 0.072 * options["caption_size"]
    position = next(value for value in (position, options["caption_pos"], 0.3 if height > width else 0.8) if value is not None)
    looks = {
        "pill": f"background: {BRAND}; color: {INK}; border: {unit * 0.07:.1f}px solid {INK}; border-radius: {unit * 0.62:.1f}px; padding: {unit * 0.2:.1f}px {unit * 0.55:.1f}px;",
        "ink": f"background: {INK}; color: {PAPER}; border-radius: {unit * 0.62:.1f}px; padding: {unit * 0.22:.1f}px {unit * 0.6:.1f}px;",
        "outline": f"color: {PAPER}; -webkit-text-stroke: {unit * 0.16:.1f}px {INK}; paint-order: stroke fill;",
    }
    style = f""".caption {{ position: absolute; left: 50%; top: {position * 100:.2f}%; transform: translate(-50%, -50%);
  max-width: {width * 0.86:.0f}px; width: max-content; box-sizing: border-box; text-align: center; text-wrap: balance;
  font-size: {unit:.1f}px; font-weight: 900; line-height: 1.22; letter-spacing: 0.01em; {looks[options['caption_style']]} }}"""
    return page(width, height, style, f'<div class="caption">{text_html(text)}</div>')


def card_page(words: dict, size: tuple[int, int], options: dict, ending: bool) -> str:
    """The end card (ending) or the title card: logo, the game's name, a line, and for the end the
    address (and the QR code)."""
    width, height = size
    unit = min(width, height)
    tall = height > width * 1.2
    # The QR code under the rest unless the picture is wider than it is tall, where there's no room under.
    beside = width > height
    qr = ending and options["qr"]
    logo = (GAME / "assets" / "art" / "logo.svg").as_uri()
    parts = [f'<img class="logo" src="{logo}">', f'<div class="title">{text_html(words.get("title", ""))}</div>']
    line = words.get("cta" if ending else "tagline", "")
    if line:
        parts.append(f'<div class="line">{text_html(line)}</div>')
    if ending and words.get("url"):
        parts.append(f'<div class="url">{html.escape(words["url"])}</div>')
    body = f'<div class="stack">{"".join(parts)}</div>'
    if qr:
        body += f'<img class="qr" src="{(GAME / "assets" / "art" / "qr_share.svg").as_uri()}">'
    style = f""".frame {{ background: {BRAND}; display: flex; flex-direction: {"row" if beside else "column"}; align-items: center;
  justify-content: center; gap: {unit * (0.08 if beside else 0.04):.0f}px; text-align: center; }}
.stack {{ display: flex; flex-direction: column; align-items: center; gap: {unit * (0.045 if tall else 0.03):.0f}px; }}
.logo {{ width: {unit * (0.34 if tall else 0.2 if qr and not beside else 0.26):.0f}px; height: auto; border-radius: 22%; border: {unit * 0.008:.1f}px solid {INK}; }}
.title {{ font-size: {unit * (0.13 if tall else 0.11):.0f}px; font-weight: 900; line-height: 1.05; max-width: {width * 0.9:.0f}px; }}
.line {{ font-size: {unit * 0.055:.0f}px; font-weight: 800; color: {INK}; max-width: {width * 0.86:.0f}px; line-height: 1.25; }}
.url {{ font-size: {unit * 0.05:.0f}px; font-weight: 800; background: {INK}; color: {PAPER}; border-radius: 999px;
  padding: {unit * 0.018:.0f}px {unit * 0.05:.0f}px; }}
.qr {{ width: {unit * (0.2 if qr and not tall and not beside else 0.24):.0f}px; height: auto; background: {PAPER}; padding: {unit * 0.015:.0f}px; border-radius: {unit * 0.02:.0f}px;
  border: {unit * 0.006:.1f}px solid {INK}; image-rendering: pixelated; }}"""
    return page(width, height, style, body)


def watermark_page(text: str, size: tuple[int, int], options: dict) -> str:
    width, height = size
    unit = min(width, height) * 0.032
    where = options["watermark_pos"] or ("0.115" if height > width else "bottom")
    if where == "top":
        edge = "top: 2.2%; transform: translateX(-50%);"
    elif where == "bottom":
        edge = "bottom: 2.2%; transform: translateX(-50%);"
    else:
        edge = f"top: {float(where) * 100:.2f}%; transform: translate(-50%, -50%);"
    style = f""".mark {{ position: absolute; left: 50%; {edge} font-size: {unit:.1f}px; font-weight: 800;
  color: {PAPER}; background: rgba(47, 53, 66, 0.55); border-radius: 999px; padding: {unit * 0.25:.1f}px {unit * 0.8:.1f}px; }}"""
    return page(width, height, style, f'<div class="mark">{html.escape(text)}</div>')


def draw(document: str, size: tuple[int, int], png: pathlib.Path, work: pathlib.Path) -> None:
    source = png.with_suffix(".html")
    source.write_text(document, encoding="utf-8")
    profile = tempfile.mkdtemp(dir=work, prefix="chrome-")
    # --allow-file-access-from-files: the fonts and the logo are files next to the page.
    # --virtual-time-budget: the screenshot waits for the fonts.
    subprocess.run([CHROME, "--headless", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--force-device-scale-factor=1",
                    "--allow-file-access-from-files", "--default-background-color=00000000", "--virtual-time-budget=4000",
                    f"--user-data-dir={profile}", f"--window-size={size[0]},{size[1]}", f"--screenshot={png}", source.as_uri()],
                   capture_output=True, check=True)
    if not png.exists():
        raise RuntimeError(f"Chrome drew nothing for {source}")


def check_glyphs(texts: list[str]) -> None:
    """The fonts hold only the characters in assets/fonts/glyphs.txt: one outside them would be
    drawn in another font."""
    glyphs = set((GAME / "assets" / "fonts" / "glyphs.txt").read_text(encoding="utf-8"))
    missing = sorted({char for text in texts for char in text if not char.isspace() and char not in glyphs})
    if missing:
        fail(f"the game's fonts don't have {' '.join(missing)}: reword, or add them (tools/subset_fonts.py)")


# ---- putting it together ----

def assemble(segments: list[dict], size: tuple[int, int], options: dict, watermark: pathlib.Path | None, output: pathlib.Path,
             work: pathlib.Path) -> float:
    """segments: {"length": seconds shown, "video": path, "audio": path or None, "image": path (a
    card) or None, "caption": path or None, "caption_in", "caption_out"}. Returns the duration."""
    width, height = size
    fade = options["fade"] if options["transition"] == "fade" else 0.0
    inputs, chains, video_labels, audio_labels = [], [], [], []

    def add_input(*arguments) -> int:
        inputs.extend(arguments)
        return sum(1 for argument in inputs if argument == "-i") - 1

    for index, segment in enumerate(segments):
        # Every segment but the last runs `fade` longer, into the next one's fade.
        duration = segment["length"] + (fade if index < len(segments) - 1 else 0.0)
        if segment["image"] is not None:
            source = add_input("-loop", "1", "-framerate", FILM_FPS, "-t", f"{duration:.5f}", "-i", segment["image"])
            chains.append(f"[{source}:v]scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},"
                          f"scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1,settb=1/{FILM_FPS},fps={FILM_FPS}[v{index}]")
            chains.append(f"anullsrc=r=48000:cl=stereo,atrim=end={duration:.5f},{AUDIO_FORMAT}[a{index}]")
        else:
            source = add_input("-i", segment["video"])
            picture = (f"[{source}:v]trim=end_frame={round(duration * FILM_FPS)},setpts=PTS-STARTPTS,format=yuv420p,setsar=1,"
                       f"settb=1/{FILM_FPS},fps={FILM_FPS}")
            if segment["caption"] is not None:
                caption = add_input("-loop", "1", "-framerate", FILM_FPS, "-t", f"{duration:.5f}", "-i", segment["caption"])
                shown_in = segment["caption_in"]
                shown_out = segment["caption_out"]
                chains.append(f"[{caption}:v]format=rgba,fade=t=in:st={shown_in:.3f}:d=0.12:alpha=1,"
                              f"fade=t=out:st={max(shown_out - 0.12, shown_in):.3f}:d=0.12:alpha=1,"
                              f"scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[c{index}]")
                chains.append(f"{picture}[p{index}]")
                chains.append(f"[p{index}][c{index}]overlay=0:0:eof_action=pass:format=yuv420,format=yuv420p,settb=1/{FILM_FPS}[v{index}]")
            else:
                chains.append(f"{picture}[v{index}]")
            if options["sfx"]:
                sound = add_input("-i", segment["audio"])
                chains.append(f"[{sound}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=end={duration:.5f},"
                              f"asetpts=PTS-STARTPTS,volume={options['sfx_gain']}dB,{AUDIO_FORMAT}[a{index}]")
            else:
                chains.append(f"anullsrc=r=48000:cl=stereo,atrim=end={duration:.5f},{AUDIO_FORMAT}[a{index}]")
        video_labels.append(f"[v{index}]")
        audio_labels.append(f"[a{index}]")
    total = sum(segment["length"] for segment in segments)
    if fade == 0.0:
        chains.append("".join(v + a for v, a in zip(video_labels, audio_labels)) + f"concat=n={len(segments)}:v=1:a=1[vj][aj]")
    else:
        video, audio, offset = video_labels[0], audio_labels[0], 0.0
        for index in range(1, len(segments)):
            offset += segments[index - 1]["length"]
            chains.append(f"{video}{video_labels[index]}xfade=transition=fade:duration={fade:.4f}:offset={offset:.4f}[x{index}]")
            chains.append(f"{audio}{audio_labels[index]}acrossfade=d={fade:.4f}[y{index}]")
            video, audio = f"[x{index}]", f"[y{index}]"
        chains.append(f"{video}null[vj]")
        chains.append(f"{audio}anull[aj]")
    final_video = "[vj]"
    if watermark is not None:
        mark = add_input("-loop", "1", "-framerate", FILM_FPS, "-t", f"{total:.5f}", "-i", watermark)
        chains.append(f"[{mark}:v]format=rgba,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[wm]")
        chains.append("[vj][wm]overlay=0:0:eof_action=pass:format=yuv420,format=yuv420p[vw]")
        final_video = "[vw]"
    if options["fps"] != FILM_FPS:
        chains.append(f"{final_video}fps={options['fps']}[vf]")
        final_video = "[vf]"
    music = options["music"] if options["music"] not in (None, "", "none") else None
    final_audio = None
    if music is not None:
        music_path = pathlib.Path(music) if pathlib.Path(music).is_absolute() else GAME / music
        if not music_path.exists():
            fail(f"no music {music_path}")
        # Looped, for videos longer than the track; out with a short fade.
        track = add_input("-stream_loop", "-1", "-ss", f"{options['music_start']:.3f}", "-i", music_path)
        out_fade = min(1.2, total / 4)
        chains.append(f"[{track}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=end={total:.5f},asetpts=PTS-STARTPTS,"
                      f"volume={options['music_gain']}dB,afade=t=out:st={total - out_fade:.3f}:d={out_fade:.3f},{AUDIO_FORMAT}[music]")
        if options["sfx"]:
            chains.append("[aj][music]amix=inputs=2:normalize=0:duration=first[mixed]")
            mixed = "[mixed]"
        else:
            # The takes' silence has to go somewhere too.
            chains.append("[aj]anullsink")
            mixed = "[music]"
        final_audio = mixed
    elif options["sfx"]:
        final_audio = "[aj]"
    else:
        chains.append("[aj]anullsink")
    # Pass one: the picture, encoded once, and the sound as it's mixed, in float so nothing clips
    # before its loudness is known.
    joined = work / f"{output.stem}.mkv"
    command = ["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(chains), "-map", final_video]
    if final_audio is not None:
        command += ["-map", final_audio, "-c:a", "pcm_f32le"]
    encode = ["-c:v", "libx264", "-preset", "slow", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709",
              "-color_trc", "bt709", "-color_range", "tv", "-t", f"{total:.5f}"]
    run(command + encode + ["-crf", options["crf"], joined])
    audio_kbps = 192 if final_audio is not None else 0
    picture_bytes = joined.stat().st_size - (total * 48000 * 2 * 4 if final_audio is not None else 0)
    if options["max_mb"] and picture_bytes + audio_kbps * 1000 / 8 * total > options["max_mb"] * 1024 * 1024:
        # Over the limit: again at the bit rate that fits, with a little room.
        video_kbps = int(options["max_mb"] * 8 * 1024 * 0.94 / total - audio_kbps)
        print(f"  {output.name}: over {options['max_mb']} MB, again at {video_kbps} kb/s")
        run(command + encode + ["-b:v", f"{video_kbps}k", "-maxrate", f"{video_kbps * 1.5:.0f}k", "-bufsize", f"{video_kbps * 2}k", joined])
    # Pass two: the sound brought to --loudness with one gain, then a limiter for the peaks
    # (loudnorm alone let them over 0 dB), into AAC; the picture copied as it is.
    finish = ["ffmpeg", "-v", "error", "-y", "-i", joined, "-map", "0:v", "-c:v", "copy", "-movflags", "+faststart"]
    if final_audio is not None:
        gain = 0.0
        if str(options["loudness"]).lower() != "none":
            gain = float(options["loudness"]) - loudness_of(joined)
        finish += ["-map", "0:a", "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=false", "-c:a", "aac", "-b:a", "192k"]
    run(finish + [output])
    joined.unlink()
    return total


def loudness_of(media: pathlib.Path) -> float:
    """Integrated loudness (LUFS, EBU R128) of the file's sound."""
    report = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(media), "-map", "0:a", "-af", "ebur128", "-f", "null", "-"],
                            capture_output=True, text=True, check=True).stderr
    found = re.findall(r"^\s*I:\s*(-?[\d.]+) LUFS", report, re.M)
    if not found:
        fail(f"couldn't measure the loudness of {media}")
    return float(found[-1])


def main() -> None:
    args = parse_args()
    plan, plan_path = load_plan(args.plan)
    options = merge_options(plan, args, plan_path.stem)
    sizes = shapes_of(options)
    langs = [lang.strip() for lang in str(options["lang"]).split(",")]
    day = day_of(options)
    takes = resolve_takes(plan, options)
    words = plan.get("text", {})
    out = pathlib.Path(args.out).expanduser().resolve()
    (out / "takes").mkdir(parents=True, exist_ok=True)

    texts = []
    for lang in langs:
        if options["captions"]:
            texts += [take["caption"].get(lang, "") for take in takes]
        texts += [str(value) for value in words.get(lang, {}).values()]
    check_glyphs(texts)

    digest = game_digest()
    jobs = [Film(take, options, lang, size, day, out, digest) for size in sizes for lang in langs for take in takes]
    refilm = set(args.refilm.split(",")) if args.refilm and args.refilm != "all" else set()
    to_film = [job for job in jobs if args.refilm == "all" or job.take["name"] in refilm or not job.up_to_date()]
    print(f"plan {plan_path.name}: {', '.join(take['name'] for take in takes)}; "
          f"{len(jobs) - len(to_film)} takes kept, {len(to_film)} to film")
    if args.dry_run:
        for job in to_film:
            print(f"  film {job.id}: {' '.join(job.args)}")
        return
    if to_film and args.no_film:
        fail(f"--no-film, but these aren't filmed yet or are out of date: {', '.join(job.id for job in to_film)}")

    with tempfile.TemporaryDirectory(prefix="promo-") as work_dir:
        work = pathlib.Path(work_dir)
        if to_film:
            started_docker = start_docker()
            try:
                copies = prepare_copies(work, {job.size for job in to_film}, options["brands"])
                with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, options["parallel"])) as pool:
                    for result in pool.map(lambda job: film(job, copies[job.size], work), to_film):
                        print(f"  {result}")
            finally:
                if started_docker:
                    subprocess.run(["osascript", "-e", 'quit app "Docker Desktop"'], capture_output=True)

        cards = work / "cards"
        cards.mkdir()
        drawings = []
        for size in sizes:
            for lang in langs:
                tag = f"{size[0]}x{size[1]}-{lang}"
                lang_words = words.get(lang, {})
                if options["captions"]:
                    for take in takes:
                        if take["caption"].get(lang):
                            drawings.append((caption_page(take["caption"][lang], size, options, take["caption_pos"]), size,
                                             cards / f"{tag}-{take['name']}.png"))
                if options["end"]:
                    drawings.append((card_page(lang_words, size, options, True), size, cards / f"{tag}-end.png"))
                if options["cover"] == "title":
                    drawings.append((card_page(lang_words, size, options, False), size, cards / f"{tag}-cover.png"))
                if options["watermark"] not in (None, "", "none"):
                    drawings.append((watermark_page(options["watermark"], size, options), size, cards / f"{tag}-watermark.png"))
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda drawing: draw(*drawing, work), drawings))

        for size in sizes:
            for lang in langs:
                tag = f"{size[0]}x{size[1]}-{lang}"
                segments = []
                if options["cover"] == "title":
                    segments.append({"length": options["cover_seconds"], "image": cards / f"{tag}-cover.png"})
                elif options["cover"] not in (None, "", "none"):
                    cover = pathlib.Path(options["cover"]).expanduser()
                    if not cover.exists():
                        fail(f"no cover {cover}")
                    segments.append({"length": options["cover_seconds"], "image": cover.resolve()})
                for take in takes:
                    job = next(job for job in jobs if job.take is take and job.lang == lang and job.size == size)
                    length = take["length"] / FILM_FPS
                    caption = cards / f"{tag}-{take['name']}.png"
                    caption_out = take["caption_out"] if take["caption_out"] is not None else length - 0.1
                    segments.append({"length": length, "video": job.video, "audio": job.audio, "image": None,
                                     "caption": caption if caption.exists() else None,
                                     "caption_in": take["caption_in"], "caption_out": caption_out})
                if options["end"]:
                    segments.append({"length": options["end_seconds"], "image": cards / f"{tag}-end.png"})
                watermark = cards / f"{tag}-watermark.png"
                output = out / f"{options['name']}-{lang}-{size[0]}x{size[1]}.mp4"
                total = assemble(segments, size, options, watermark if watermark.exists() else None, output, work)
                print(f"{output}  {total:.1f} s, {output.stat().st_size / 1024 / 1024:.1f} MB")
        # The cards as drawn, to look at without the video.
        shutil.copytree(cards, out / "cards", dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.html"))


if __name__ == "__main__":
    main()
