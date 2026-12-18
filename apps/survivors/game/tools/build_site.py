#!/usr/bin/env python3
"""Builds the 官网 (survivors.lab115.com/guide/ since 0.4.1, the root before; the game being at
/play/, where the root now sends people) as one self-contained HTML
file: every picture inlined, no fonts or scripts from anywhere else, so the same file also works
saved and opened offline. The soco-st illustrations (0.7.1) come inlined too, from
assets/soco-st/guide/ beside the art directory (WebP, made by tools/prepare_soco_st.gd). The words and numbers come from the game itself, dumped by
tools/dump_compendium.gd, so the site can't drift from what is live:

    godot --headless --path . -s tools/dump_compendium.gd -- /tmp/compendium.json
    python3 tools/build_site.py /tmp/compendium.json assets/art out/index.html

Looks follow the game's (Sokosoko): white paper, ink text, one warm yellow, pill buttons.
"""
import base64
import html
import json
import pathlib
import sys

PLAY_URL = "https://survivors.lab115.com/play/"
# Cities on the departures board that have no map yet (Maps.COMING_SOON ids).
COMING_SOON_NAMES = {"blr": "班加罗尔"}
TIERS = {"platinum": ("白金", "#8ec5d6"), "gold": ("黄金", "#f7c948"), "silver": ("白银", "#c9cdd4"), "bronze": ("青铜", "#d9a066")}


def esc(text) -> str:
    return html.escape(str(text))


def number(value) -> str:
    return str(int(value)) if float(value).is_integer() else f"{value:g}"


def percent(share: float) -> str:
    """0.012 -> 1.2%, 0.65 -> 65%: whole percents from 10% up, one decimal below."""
    value = share * 100
    return f"{number(round(value))}%" if value >= 10 else f"{number(round(value, 1))}%"


def span(values) -> str:
    """The jobs' numbers for one stat: 100, or 60–66 when they differ."""
    low, high = min(values), max(values)
    return number(low) if low == high else f"{number(low)}–{number(high)}"


def art(name: str, size: int = 56, label: str = "") -> str:
    return f'<img class="art" data-art="{esc(name)}" width="{size}" height="{size}" alt="{esc(label)}" loading="lazy">'


# Where the soco-st illustrations are (main() sets it beside the art directory).
SOCO_DIR = pathlib.Path("assets/soco-st/guide")


def soco(name: str, height: int, label: str = "") -> str:
    """A soco-st illustration (0.7.1, the user: 图都做) inlined, `height` css px tall, as wide as
    its shape. Empty if the file isn't there, so the page still builds without them."""
    path = SOCO_DIR / f"{name}.webp"
    if not path.exists():
        return ""
    data = base64.b64encode(path.read_bytes()).decode()
    return f'<img class="soco" style="height:{height}px" src="data:image/webp;base64,{data}" alt="{esc(label)}">'


def logo(height: int) -> str:
    """The logo's badge (0.5.8), at its own shape: taller than wide, unlike art()'s square."""
    return f'<img class="art" data-art="logo_badge" width="{round(height * 316 / 504)}" height="{height}" alt="">'


def clock(seconds: float) -> str:
    seconds = int(seconds)
    return f"{seconds // 60}:{seconds % 60:02d}"


def section(anchor: str, title: str, intro: str, body: str, pictures: str = "") -> str:
    """With `pictures` (soco-st's, 0.7.1), they sit beside the intro, or under it on a phone."""
    opening = f'<p class="intro">{intro}</p>' if intro else ""
    if pictures:
        opening = f'<div class="intro-row">{opening}<div class="soco-set">{pictures}</div></div>'
    return f'<section id="{anchor}"><h2><span class="mark">{esc(title)}</span></h2>' + opening + body + "</section>"


def jobs_section(data: dict) -> str:
    weapons = {w["id"]: w for w in data["weapons"]}
    cards = []
    for job in data["jobs"]:
        weapon = weapons[job["weapon"]]
        kind = data["weapon_types"][weapon["type"]]
        lines = "、".join(f"「{esc(line)}」" for line in job["lines"])
        cards.append(f"""<article class="card job">
<div class="head">{art(job['art'], 64, job['name'])}<div><h3>{esc(job['name'])}</h3>
<p class="muted">{esc(job['pitch'])}</p></div>{soco("job_" + job['art'], 78)}</div>
<p class="stats"><span>生命 <b>{number(job['hp'])}</b></span><span>护甲 <b>{number(job['armor'])}</b></span><span>移速 <b>{number(job['speed'])}</b></span></p>
<p class="weapon">{art(weapon['art'], 28)}专属武器 <b>{esc(weapon['name'])}</b> {tag(kind)}</p>
<p class="weapon">技能 <b>{esc(job['ultimate']['name'])}</b>（击杀充能）：{esc(job['ultimate']['text'])}</p>
{fixed_list([["技能数值", line] for line in job.get('ultimate_numbers', [])[1:]])}
<p class="quote">口头禅：{lines}</p></article>""")
    # The dump has only the jobs in play (Jobs.OPEN): 0.4.1–0.4.2 just the programmer (the user:
    # 其他职业先完全隐藏); all five since 0.4.3, one a day (今日局, Daily.job_for).
    if len(data["jobs"]) == 1:
        intro = f"现在只有{esc(data['jobs'][0]['name'])}一个职业：点「开始搬砖」直接开局，带着它的专属武器上班。它还有一个技能，"
    else:
        intro = "每天固定一个职业，不能自己选：每 5 天每个职业轮一次，不会连着两天一样；首页写着今天是谁，点「开始搬砖」直接开局，带着它的专属武器上班。生命都是 100；近身打的护甲多一点，打得远的跑得快一点。每个职业还有一个技能，"
    return section("jobs", "职业", intro + "开局是空的，靠打怪充能：一只小怪 1 点、一个 boss 50 点，攒满 500 点放一次，生效期间不充（手机点右上角的按钮，电脑按空格），什么时候放自己挑；放的时候画面先停一下、播一段技能动画再生效，屏幕上方写着它干什么，持续的技能按钮上有倒计时。",
                   f'<div class="grid wide">{"".join(cards)}</div>')


def tag(kind: dict) -> str:
    return f'<span class="tag" style="background:#{kind["fill"]};color:#{kind["ink"]}">{esc(kind["name"])}</span>'


# The player's stats in the pause screen's order: the dump's key, the name, the stat passive that
# raises it (Upgrades.STAT_STEPS) and what it does. Every number comes from the dump; only the words
# are written here. Each landmark's bonus and 培训 had a line here too until 0.4.0 (no 局外成长 since).
STAT_ROWS = [
    ("max_hp", "生命上限", "vitality", "生命归零，这一局就输了。"),
    ("might", "伤害", "might", "所有武器的伤害都乘上它。"),
    ("cooldown_scale", "冷却", "haste", "所有武器的出手间隔都乘上它。武器升级不会让它打得更快，攻速只靠这一项。"),
    ("move_speed", "移速", "swiftness", "每秒走多少像素。"),
    ("pickup_radius", "拾取范围", "magnet", "经验星星进了这个范围（像素）才会飞过来。"),
    ("armor", "护甲", "armor", "每点让每次受到的伤害 -1，但每次至少扣 1 点。"),
    ("regen", "每秒回血", "regen", "每秒自动回这么多生命。"),
    ("luck", "运气", "luck", '升级卡更容易出稀有的，升级时有几率多出一张卡（见<a href="#upgrades">升级</a>）。'),
]


def stats_section(data: dict) -> str:
    stats, jobs = data["stats"], data["jobs"]
    passives = {p["id"]: p for p in data["passives"]}
    # What the jobs set for themselves; the rest start the same for everyone.
    by_job = {"max_hp": "hp", "armor": "armor", "move_speed": "speed"}
    cards = []
    for key, name, passive_id, note in STAT_ROWS:
        start = stats["start"][key]
        if key in by_job:
            values = [job[by_job[key]] for job in jobs]
            if len(jobs) == 1:
                opening = span(values)
            else:
                opening = span(values) + ("（看职业）" if min(values) != max(values) else "（各职业一样）")
        elif key in ("might", "cooldown_scale"):
            opening = f"×{number(start)}"
        else:
            opening = number(start)
        passive = passives[passive_id]
        lines = [f'<p class="row">{art(passive["art"], 24, passive["name"])}<span><b>{esc(passive["name"])}</b>：{esc(passive["text"])}（每级）</span></p>']
        cards.append(f"""<article class="card stat"><h3>{esc(name)} <span class="start">开局 {esc(opening)}</span></h3>
<p class="muted">{note}</p>{"".join(lines)}</article>""")
    cards.append(f"""<article class="card stat"><h3>受击无敌 <span class="start">{number(stats['invuln_seconds'])} 秒</span></h3>
<p class="muted">挨一下之后这么久不再扣血，被一群怪围住也不会一下掉光。不能升级。</p></article>""")
    by_job_note = "" if len(jobs) == 1 else "开局的生命、护甲、移速看职业；"
    return section("stats", "属性", f"主角就这几项属性，局里按暂停能看到当前的数。{by_job_note}之后靠被动往上加（卡越稀有加得越多，见"
                   '<a href="#upgrades">升级</a>）。没有局外的永久加成：每局开局都一样，比的是这一局怎么选。',
                   f'<div class="grid wide">{"".join(cards)}</div>')


def stat_value(key: str, value) -> str:
    """A weapon stat as the cards word it (Upgrades.WEAPON_STAT_NAMES' keys)."""
    if key == "size":
        return f"×{number(round(value, 2))}"
    if key in ("cooldown", "duration"):
        return f"{number(value)} 秒"
    if key == "arc":
        return f"{number(value)}°"
    return number(round(value, 2))


def fixed_list(fixed: list) -> str:
    """What a weapon's levels don't change (dump_compendium's `detail`), one line each."""
    if not fixed:
        return ""
    items = "".join(f"<li><b>{esc(name)}</b>：{esc(value)}</li>" for name, value in fixed)
    return f'<ul class="fixed muted">{items}</ul>'


def weapon_numbers(weapon: dict, names: dict) -> str:
    """A job weapon's starting numbers on one line and what never changes; another weapon's every
    number at every level (0.3.8: all of them, not only the cards'), open, and what never changes."""
    detail = weapon.get("detail", {})
    if "base" in weapon:
        parts = " · ".join(f"{esc(name)} {stat_value(key, weapon['base'][key])}" for key, name in names.items() if key in weapon["base"])
        return f'<p class="muted">开局：{parts}</p>{fixed_list(detail.get("fixed", []))}'
    if detail.get("rows"):
        head = "".join(f"<th>{esc(name)}</th>" for name, _ in detail["rows"])
        rows = "".join(f'<tr><td class="lv">Lv{i + 1}</td>' + "".join(f"<td>{esc(values[i])}</td>" for _, values in detail["rows"]) + "</tr>"
                       for i in range(len(detail["rows"][0][1])))
        return (f'<details open><summary>每级数值</summary><div class="scroll"><table class="nums"><tr><th></th>{head}</tr>{rows}</table></div></details>'
                f'{fixed_list(detail.get("fixed", []))}')
    levels = weapon["stats"]
    keys = [key for key in names if any(key in level for level in levels)]
    head = "".join(f"<th>{esc(names[key])}</th>" for key in keys)
    rows = "".join(f'<tr><td class="lv">Lv{i + 1}</td>' + "".join(f"<td>{stat_value(key, level[key]) if key in level else ''}</td>" for key in keys) + "</tr>"
                   for i, level in enumerate(levels))
    return f'<details><summary>每级数值</summary><div class="scroll"><table class="nums"><tr><th></th>{head}</tr>{rows}</table></div></details>'


def branch_table(levels: list, names: dict) -> str:
    """One direction of a job weapon at every level of it (Upgrades.branch_stats, the other direction
    left at 0): the numbers that change, folded away."""
    keys = [key for key in names if len({str(level.get(key)) for level in levels}) > 1]
    if not keys:
        return ""
    head = "".join(f"<th>{esc(names[key])}</th>" for key in keys)
    rows = "".join(f'<tr><td class="lv">{"开局" if i == 0 else f"+{i}"}</td>' + "".join(f"<td>{stat_value(key, level[key]) if key in level else ''}</td>" for key in keys) + "</tr>"
                   for i, level in enumerate(levels))
    return f'<details><summary>每级数值</summary><div class="scroll"><table class="nums"><tr><th></th>{head}</tr>{rows}</table></div></details>'


def weapons_section(data: dict) -> str:
    jobs = {job["id"]: job["name"] for job in data["jobs"]}
    names = dict(data["weapon_stat_names"])
    own, public = [], []
    for weapon in data["weapons"]:
        kind = data["weapon_types"][weapon["type"]]
        if weapon.get("branches"):
            branches = "".join(f'<li><b>{esc(b["name"])}</b>：{esc(b["text"])}{branch_table(weapon["branch_levels"][key], names)}</li>'
                               for key, b in weapon["branches"].items())
            detail = f'<p>{esc(weapon["levels"][0])}</p>{weapon_numbers(weapon, names)}<p class="muted">两个方向各升 4 次：</p><ul>{branches}</ul>'
            owner = f'<span class="tag plain">{esc(jobs.get(weapon["job"], ""))}专属</span>'
            own.append((weapon, kind, detail, owner))
        else:
            steps = "".join(f"<li><span class=\"lv\">Lv{i + 1}</span>{esc(text)}</li>" for i, text in enumerate(weapon["levels"]))
            public.append((weapon, kind, f"<ol>{steps}</ol>{weapon_numbers(weapon, names)}", ""))

    def cards(items):
        return "".join(f"""<article class="card">
<div class="head">{art(w['art'], 48, w['name'])}<div><h3>{esc(w['name'])}</h3><p>{tag(k)} {owner}</p></div></div>{detail}</article>"""
                       for w, k, detail, owner in items)
    own_note = "专属武器开局自带" if len(data["jobs"]) == 1 else "本职业的专属武器开局自带"
    public_note = f"另外 {len(public)} 把升级时能拿到" if len(data["jobs"]) == 1 else f"另外 {len(public)} 把大家都能拿"
    return section("weapons", "武器", f"全部自动攻击，你只管走位和升级时选卡。一局最多带 6 把：{own_note}，{public_note}，每把 5 级。武器升级只加伤害、数量、范围，攻速只看被动「双屏显示器」。"
                   "下面的数值是没有任何加成时的：伤害还要乘上伤害属性和这把武器的稀有度加成，间隔乘上冷却（局里升级卡上写的是乘过以后的）。",
                   f'<h3 class="sub">专属武器</h3><div class="grid">{cards(own)}</div><h3 class="sub">公共武器</h3><div class="grid">{cards(public)}</div>')


def passive_levels(passive: dict) -> str:
    """A passive at every level on one line: a stat passive's running total at 普通 rarity, a perk's
    table with what changes by level as a list."""
    shown = " / ".join(esc(total) for total in passive["levels"]) if passive["stat"] else esc(passive["table"])
    return f'<p class="levels"><span class="span">Lv1–{passive["max"]}</span>{shown}</p>'


def passives_section(data: dict) -> str:
    cards = "".join(f"""<article class="card small"><div class="head">{art(p['art'], 44, p['name'])}<div><h3>{esc(p['name'])}</h3>
<p class="muted">{esc(p['text'])}{'（每级）' if p['stat'] else ''}</p></div></div>{passive_levels(p)}</article>""" for p in data["passives"])
    return section("passives", "被动", '一局最多带 6 种被动，大多能升 5 级。升级卡有稀有度（白 / 绿 / 蓝 / 紫 / 橙），越稀有给得越多；「锦鲤」加运气，更容易出好卡（见<a href="#upgrades">升级</a>）。'
                   '加数值的被动写的是全拿普通卡时升到这一级的累计（移速、冷却、拾取范围是一级一级乘上去的）。',
                   f'<div class="grid">{cards}</div>')


def rarity_tag(rarity: dict) -> str:
    return f'<span class="tag" style="background:#{rarity["fill"]};color:#{rarity["ink"]};box-shadow:inset 0 0 0 2px #{rarity["edge"]}">{esc(rarity["name"])}</span>'


def upgrades_section(data: dict) -> str:
    rarities, xp = data["rarities"], data["xp"]
    # XP to reach a level from level 1: everything needed on the way.
    reach = {level: sum(xp[:level - 1]) for level in (10, 20, 30, 40) if level - 1 <= len(xp)}
    prefixes = {}
    for game_map in data["maps"]:
        prefixes.setdefault(game_map["rank_prefix"], []).append(game_map["name"])
    # No map's name while there's only the one (0.7.0, the user: 不要地图名, over 硅谷 L1).
    if len(data["maps"]) == 1:
        ranks = "；".join(f"{esc(prefix)}1、{esc(prefix)}2…" for prefix in prefixes)
    else:
        ranks = "；".join(f"{esc('、'.join(names))} {esc(prefix)}1、{esc(prefix)}2…" for prefix, names in prefixes.items())
    job_levels = " / ".join(str(level) for level in data["job_weapon_levels"])
    # The whole curve (.72, the user: 升一级要的经验全都列出来放到网站上): each level, what the next one
    # takes and the total from level 1. The steps are read off the curve, not written in.
    # A straight line from 0.3.22, its steps alternating round the average (8.5 since 0.3.28: 8, 9, 8, 9…).
    # From the first level since 0.8.17 (the first four were cheaper until then).
    step = (xp[-1] - xp[0]) / (len(xp) - 1)
    total = 0
    xp_rows = []
    for level, amount in enumerate(xp, start=1):
        total += amount
        xp_rows.append(f"<tr><td>L{level} → L{level + 1}</td><td>{amount}</td><td>{total:,}</td></tr>")
    xp_card = f"""<article class="card"><h3>经验和职级</h3><ul>
<li>升一级要的经验：第一级 {xp[0]}，之后一直线性增长，每级平均多要 {number(round(step, 1))}（全表见下）</li>
<li>从头升到 {"、".join(f"L{level} 一共要 {amount}" for level, amount in reach.items())}</li>
<li>等级就是职级：{ranks}</li>
<li>每次升级三选一，运气好多一张；专属武器第 {job_levels} 级必出</li>
<li>不想要这几张可以<b>刷新</b>换一批（张数不变，到点必出的专属武器那两张留着）：每局 1 次，打掉 boss 的选卡也能用，用完这局就没了</li></ul>
<div class="scroll tall"><table class="nums"><thead><tr><th>等级</th><th>升下一级要</th><th>从 L1 累计</th></tr></thead><tbody>{"".join(xp_rows)}</tbody></table></div></article>"""

    rows = []
    for rarity in rarities:
        # A weapon's own damage and a perk with its own way of working (股票期权, 背锅侠…) both take
        # the tier's `bonus` for good (.53; until then such a perk jumped extra levels instead).
        rows.append(f"<tr><td>{rarity_tag(rarity)}</td><td>{percent(rarity['weight'] / 100)}</td><td>×{number(rarity['scale'])}</td>"
                    f"<td>+{percent(rarity['bonus'])}</td><td>+{percent(rarity['bonus'])}</td></tr>")
    rarity_card = f"""<article class="card"><h3>升级卡稀有度</h3>
<p class="muted">每张武器卡和被动卡都抽一个稀有度，等级照常 +1，越稀有这一步给得越多。不是普通的卡整张铺上稀有度的颜色，史诗和传说外面还有一圈光。</p>
<div class="scroll"><table class="nums"><tr><th></th><th>概率</th><th>数值被动</th><th>武器伤害</th><th>其他被动效果</th></tr>{"".join(rows)}</table></div>
<p class="muted">概率是运气 0 时的。「数值被动」（冰美式这种加数的）这一级加的量乘这么多，比如传说的冰美式 +6% 变 +11%；「武器伤害」是这一把武器永久多的伤害，同一把能叠；「其他被动效果」（股票期权这种有自己玩法的）是这个被动的效果永久多这么多（背锅侠的反伤倍数、降本增效和开源项目的几率、股票期权每分钟加的伤害，站会是间隔缩短），同一个能叠。</p></article>"""

    luck = data["luck"]
    head = "".join(f"<th>{rarity_tag(rarity)}</th>" for rarity in rarities)
    card_rows = "".join(f"<tr><td><b>{number(row['luck'])}</b></td>" + "".join(f"<td>{percent(share)}</td>" for share in row["cards"]) + "</tr>" for row in luck)
    more_rows = "".join(f"<tr><td><b>{number(row['luck'])}</b></td><td>{percent(row['extra_card'])}</td></tr>" for row in luck)
    luck_card = f"""<article class="card"><h3>运气</h3>
<p class="muted">运气只来自被动「锦鲤」：每级 +{number(data['koi_step'])}（抽到稀有的锦鲤给得更多），最多 {data['koi_levels']} 级。每点让优秀及以上每一档的几率多 {percent(data['luck_per_point'])}，逐档复利，越稀有的涨得越多；运气再高也还是普通卡最多。</p>
<div class="scroll"><table class="nums"><tr><th>运气</th>{head}</tr>{card_rows}</table></div>
<div class="scroll"><table class="nums"><tr><th>运气</th><th>升级时多一张卡</th></tr>{more_rows}</table></div></article>"""

    return section("upgrades", "升级", '打怪捡星星升级，升级时选卡；打掉 boss 也和升级一样选一张（见<a href="#drops">掉落</a>）。',
                   f'<div class="grid wide">{xp_card}{rarity_card}{luck_card}</div>')


def drops_section(data: dict) -> str:
    """What enemies drop, each with its art (its own section since .46: the user couldn't find 奶茶's
    drop rate inside 升级; 午休 since .61). 红包, the year-end bonus and 返聘 went with 局外成长 in 0.4.0:
    a boss down gives a pick like a level-up's (the user: 干掉 boss 和升级一样，给选择)."""
    drops = data["drops"]

    def card(art_name: str, title: str, body: str) -> str:
        return f"""<article class="card"><div class="head">{art(art_name, 48, title)}<div><h3>{esc(title)}</h3>
<p class="muted">{body}</p></div></div></article>"""

    small = [
        card("star_blue", "经验星星", f"每只怪都掉，走近才会吸过来，攒够就升级。地上超过 {drops['max_pickups']} 个时，新掉的经验并进已有的星星。"),
        card("boba", "珍珠奶茶", f"只在地上的外卖里，boss 和普通怪都不掉。捡到回 {number(drops['heal_amount'])} 生命。"),
        card("magnet", "磁铁", "只在快递里，boss 和普通怪都不掉。捡到时屏幕里的星星一起飞过来（屏幕外的不算）。"),
    ]
    boss_card = card("icon_trophy", "打掉 boss", "boss 倒下后送一次刷新，再弹出选卡，和升级一样：一样多张、一样的稀有度和运气、一样能刷新，选一张带走；"
                     "但不算升级，不涨职级，专属武器也不会因为它到点。会议室打完也给一次选卡，不送刷新。")
    return section("drops", "掉落", "打怪会掉东西，走近就捡；打掉 boss 给一次选卡。地上还有快递、外卖、会议室这些，见<a href=\"#objects\">地图上的东西</a>。",
                   f'<div class="grid">{"".join(small)}</div><div class="grid rows">{boss_card}</div>')


def rules_section(data: dict) -> str:
    """规则卡 (0.4.5, Rules): what each one gives and takes; and the 今日武器 (0.13.0, Daily.weapon), the
    day's shared weapon every run starts with (0.4.5–0.12.1 a 今日规则 here)."""
    def cards(entries: list) -> str:
        return "".join(f"""<article class="card small"><div class="head">{art(entry['art'], 44, entry['name'])}<div><h3>{esc(entry['name'])}</h3>
<p class="muted">{esc(entry['text'])}</p></div></div></article>""" for entry in entries)
    body = (f'<h3 class="sub" id="rule-cards">规则卡</h3><p class="muted">点「开始搬砖」后先从 {data["card_choices"]} 张规则卡里选一张，这局一直有效，下一局可以换。'
            f'每张都是有得有失，一共 {len(data["rule_cards"])} 张：</p><div class="grid">{cards(data["rule_cards"])}</div>'
            f'<h3 class="sub" id="day-weapon">今日武器</h3><p class="muted">每天开局除了职业自带的专属武器，还多带一把 1 级的公共武器，当天每局都一样，首页「开始搬砖」上面写着今天是哪把。'
            f'{len(data["daily_weapons"])} 把公共武器轮着来，每 {len(data["daily_weapons"])} 天每把轮一次，不会连着两天一样；之后升级时照样能升它，详见<a href="#weapons">武器</a>：</p>'
            f'<div class="grid">{cards(data["daily_weapons"])}</div>')
    return section("rules", "规则", "每天开局多带一把今日武器，每局开局前再选一张规则卡，同一套武器也能玩出不一样的一局。", body)


def objects_section(data: dict) -> str:
    """The things laid about the map at random each run (.99, MapObjects), with their numbers."""
    objects = data["map_objects"]

    def card(art_name: str, title: str, body: str) -> str:
        return f"""<article class="card"><div class="head">{art(art_name, 48, title)}<div><h3>{esc(title)}</h3>
<p class="muted">{body}</p></div></div></article>"""

    cards = [
        card("parcel", "快递", f"{clock(objects['parcel_first'])} 起每 {number(objects['parcel_every'])} 秒来一架拖着横幅的小飞机，飞到你身边上空扔下一个，挂着降落伞飘下来，地上先出黄圈；落地后留 {number(objects['parcel_waits'])} 秒，最后几秒会闪，没开就没了。碰一下就开：一块磁铁，把屏幕里的经验都吸过来。"),
        card("nap", "午休", f"{clock(objects['nap_first'])} 起每 {number(objects['nap_every'] / 60)} 分钟在你身边出现一个，留 {number(objects['nap_waits'])} 秒。碰一下：全图的怪（boss 也算，这期间新来的也算）原地停 {number(objects['nap_seconds'])} 秒；定住的怪贴身照样扣血，boss 已经落地的圈照样会炸。"),
        card("takeout", "外卖", f"{clock(objects['takeout_first'])} 起每 {number(objects['takeout_every'])} 秒在你身边放下一袋，和快递错开半分钟；留 {number(objects['takeout_waits'])} 秒，最后几秒会闪。碰一下就拿：一杯珍珠奶茶，回 {number(data['drops']['heal_amount'])} 生命。"),
        card("pantry", "茶水间", f"{clock(objects['pantry_first'])} 起每 {number(objects['pantry_every'] / 60)} 分钟在你身边出现一个，等你 {number(objects['pantry_waits'])} 秒（人在圈里不算）。在圈里累计站满 {number(objects['pantry_charge'])} 秒（出圈会往回退），移速 +{percent(objects['pantry_speed'] - 1)}，持续 {number(objects['pantry_seconds'])} 秒。"),
        card("meeting_room", "紧急会议室", f"{clock(objects['room_first'])} 起每 {number(objects['room_every'] / 60)} 分钟在你身边出现一间，等你 {number(objects['room_waits'])} 秒（人在圈里不算），最后几秒会闪，不进就没了。站进圈里就开会：四周围上来 {objects['room_elites']} 个金色精英（当时的小怪，生命 ×{number(objects['room_elite_health'])}），"
             f"{number(objects['room_seconds'])} 秒内全打掉就选一张卡（和打掉 boss 一样）；没打完，精英留下，什么都不给。"),
        card("monitors", "工位", f"{clock(objects['desk_first'])} 起每 {number(objects['desk_every'] / 60)} 分钟在你身边出现一个，等你 {number(objects['desk_waits'])} 秒（人在圈里不算），每个有 {percent(objects['desk_golden_chance'])} 是金色的。在圈里累计站满 {number(objects['desk_charge'])} 秒（出圈会往回退），"
             f"三选一拿一项属性：伤害、冷却、生命、护甲、移速、拾取、回血里随机三项（不出运气），数值是同名被动一级的 {percent(objects['desk_share'])}，稀有度照升级卡的规则抽，不占被动格；"
             f"金色工位三张都是史诗或传说（传说 {percent(objects['golden_desk_legendary'])}）。"),
    ]
    # One under the other, each the whole row (0.8.8, the user: 网站这种排版太细长了 → 有些可以水平拉满，
    # 上下顺序排列): side by side they were 200 wide and 500 tall.
    return section("objects", "地图上的东西", "开局地图上什么都没有，快递、外卖、茶水间、午休、会议室、工位都是到点在你身边冒出来，就在屏幕里，过一会儿不用就没了。",
                   f'<div class="grid rows">{"".join(cards)}</div>', soco("section_objects", 96, "快递"))


def difficulty_section(data: dict) -> str:
    pacing = data["pacing"]
    # A column a minute, so the table runs across a whole row (0.8.8; it was a row a minute in a
    # narrow card); it scrolls sideways on a phone.
    minute_rows = ("<tr><th>时间</th>" + "".join(f"<td>{minute['minute']}:00</td>" for minute in pacing["minutes"]) + "</tr>"
                   + "<tr><th>每秒刷怪</th>" + "".join(f"<td>{number(round(minute['rate'], 1))}</td>" for minute in pacing["minutes"]) + "</tr>"
                   + "<tr><th>怪物生命</th>" + "".join(f"<td>×{number(round(minute['hp'], 2))}</td>" for minute in pacing["minutes"]) + "</tr>")
    # The map's own health multiplier (硅谷 ×1.25 since .99) on top of the minute's in the table.
    map_hp = data["maps"][0]["difficulty"]["hp"]
    map_hp_note = f"；表里是每分钟的倍率，地图本身还要再 ×{number(map_hp)}" if map_hp != 1.0 else ""
    hp_growth = "每分钟 +" + percent(pacing["hp_per_minute"])
    # 加班 (0.12.0): the table's last columns are its first minutes.
    overtime = data["overtime"]
    overtime_note = (f"{clock(data['shift_seconds'])} 起加班：怪物生命和受到的伤害一下子 ×{number(overtime['jump'])}，"
                     f"之后每 {number(overtime['step_seconds'])} 秒再 +{percent(overtime['growth'] - 1)}，刷怪 ×{number(overtime['spawn'])}。")
    curve_card = f"""<article class="card"><h3>怪越来越多、越来越抗打</h3>
<div class="scroll"><table class="nums">{minute_rows}</table></div>
<p class="muted">每秒刷怪每 30 秒多 0.225 只、8:00 起每 30 秒多 0.5 只，一档一档往上涨（表里是那一分钟开头那一档）。怪物生命{hp_growth}，boss 也一样{map_hp_note}。{overtime_note}场上到了 {pacing['max_alive']} 只就先停刷。</p></article>"""

    start, wave_rows = 0.0, []
    for wave in pacing["waves"]:
        total = sum(mob["weight"] for mob in wave["mix"])
        mobs = "".join(f'<span class="mob">{art(mob["art"], 24, mob["name"])}{esc(mob["name"])} {percent(mob["weight"] / total)}</span>' for mob in wave["mix"])
        # The last mix lasts the rest of the run, not to its `until` (10:00).
        span = f"{clock(start)} 起" if wave is pacing["waves"][-1] else f"{clock(start)}–{clock(wave['until'])}"
        wave_rows.append(f'<li><span class="at">{span}</span><span>{mobs}</span></li>')
        start = wave["until"]
    rings = "、".join(f"{clock(event['at'])} {esc(event['text'].rstrip('！'))}" for event in data["events"] if event["kind"] == "ring")
    waves_card = f"""<article class="card"><h3>什么时候出什么小怪</h3><ol class="timeline">{"".join(wave_rows)}</ol>
<p class="muted">另外还有包围圈：{rings}。</p></article>"""

    # A row a boss (dump_compendium's boss_slots), the single and double rows told apart.
    slot_rows = []
    for slot in pacing["boss_slots"]:
        slot_rows.append(f"<tr><td>{clock(slot['at'])}</td><td>{'双技能' if slot['double'] else '单技能'}</td><td>{number(round(slot['hp_then'] * map_hp))}</td>"
                         f"<td>{number(slot['damage'])}</td><td>{slot['xp']}</td><td>{slot['points']}</td></tr>")
    slot_rows = "".join(slot_rows)
    boss_every = number(pacing["boss_every"] / 60)
    bosses_card = f"""<article class="card"><h3>boss 排期</h3>
<p class="muted">2:00 起每 {boss_every} 分钟来一个 boss：2:00、4:00、6:00 是单技能，8:00 是双技能，{clock(data['shift_seconds'])} 起加班里每个都是双技能，一直来到倒下（单技能 {pacing['singles']} 个、双技能 {pacing['doubles']} 个，见<a href="#bestiary">怪物图鉴</a>）。来哪个每天抽一次，同一天每局一样；10 分钟里不重复，接连两个单技能的攻击类别也不一样。
生命、伤害、经验看出场时间，不看是哪个 boss，再乘上那一刻的生命倍率；加班的 boss 和 8:00 那个一样，生命也乘上加班的倍率。
boss 朝你走 {number(pacing['walk_seconds'])} 秒（在屏幕里才算），出一招，再走，一直循环。攻击只有三类：近战（它自己冲、扫、跳、砸）、定点（地上出红色区域，到时间炸）、远程（发子弹）。
单技能 boss 只有一招；双技能 boss 两类两招轮流出，血掉到一半进二阶段：近战更宽更远、定点范围更大、远程更密。没打死的 boss 不会走，下一个照样到点来，场上的 boss 不限个数。</p>
<div class="scroll"><table class="nums"><tr><th>时间</th><th>类型</th><th>出场生命</th><th>伤害</th><th>经验</th><th>分数</th></tr>{slot_rows}</table></div>
<p class="muted">出场生命已经乘上那一刻的生命倍率和地图的倍率，表里列到加班的头两个。伤害是碰到它的伤害，招式的伤害见<a href="#bestiary">怪物图鉴</a>，加班时都还要乘上加班的倍率。</p></article>"""
    return section("difficulty", "难度", "一局越往后越难：怪越刷越多、越来越抗打，每两分钟来一个 boss。",
                   # One under the other, each the whole row (0.8.8, the user: 有些可以水平拉满，上下顺序
                   # 排列): side by side each was 1500 tall, the outer two mostly empty.
                   f'<div class="grid rows">{curve_card}{waves_card}{bosses_card}</div>', soco("boss_deadline", 96))


def map_plan(game_map: dict) -> str:
    """The map seen from above (.77, the user: 改完后加到网站上): its square of land, every block in
    its district's ground colour with the roads between, the freeways (硅谷's 园区大道 since 0.7.0)
    and the railway (none on 硅谷 since 0.7.0), where a run
    starts and the five check-in spots with the time each opens. Drawn in world pixels."""
    layout = game_map["layout"]
    left, top, width, height = layout["bounds"]
    right, bottom = left + width, top + height
    block_w, block_h = layout["block"]
    road = 20.0
    shapes = [f'<rect x="{left}" y="{top}" width="{width}" height="{height}" fill="#e3e5e9"/>']
    for block in layout["blocks"]:
        # A block's lawn inside its roads, cut at the map's edge.
        x0 = max(block["x"] * block_w + road, left)
        y0 = max(block["y"] * block_h + road, top)
        x1 = min((block["x"] + 1) * block_w - road, right)
        y1 = min((block["y"] + 1) * block_h - road, bottom)
        if x1 > x0 and y1 > y0:
            shapes.append(f'<rect x="{x0:g}" y="{y0:g}" width="{x1 - x0:g}" height="{y1 - y0:g}" fill="{block["ground"]}"/>')
    for freeway in layout["freeways"]:
        x = freeway["column"] * block_w
        y0 = max(freeway["from_row"] * block_h, top)
        # A campus avenue's planted middle is green; a freeway's double line yellow.
        middle = "#8cc47a" if freeway.get("avenue") else "#f7c948"
        shapes.append(f'<line x1="{x}" y1="{y0:g}" x2="{x}" y2="{bottom}" stroke="#a3a9b4" stroke-width="56"/>'
                      f'<line x1="{x}" y1="{y0:g}" x2="{x}" y2="{bottom}" stroke="{middle}" stroke-width="8"/>')
    railway = layout["railway"]
    if railway:
        rail_x = railway["column"] * block_w + 44
        rail_top = max(railway["from_row"] * block_h, top)
        rail_bottom = min((railway["to_row"] + 1) * block_h, bottom)
        shapes.append(f'<line x1="{rail_x}" y1="{rail_top:g}" x2="{rail_x}" y2="{rail_bottom:g}" stroke="#8a5a3c" stroke-width="20" stroke-dasharray="44 22"/>')
    start_x, start_y = layout["start"]
    shapes.append(f'<circle cx="{start_x}" cy="{start_y}" r="58" fill="#f7c948" stroke="#2f3542" stroke-width="14"/>')
    # The fence round the map; none round 硅谷's drawing since 0.5.4 (no edge: it's the part round the start).
    if not layout.get("endless"):
        shapes.append(f'<rect x="{left}" y="{top}" width="{width}" height="{height}" fill="none" stroke="#2f3542" stroke-width="40"/>')
    svg = (f'<svg viewBox="{left:g} {top:g} {width:g} {height:g}" aria-hidden="true">' + "".join(shapes) + "</svg>")
    pins = []
    # The landmarks, without an opening time since 0.4.0 (no 打卡).
    for landmark in game_map["landmarks"]:
        column, row = landmark["block"]
        x = ((column + 0.5) * block_w - left) / width * 100
        y = ((row + 0.5) * block_h - top) / height * 100
        pins.append(f'<span class="pin" style="left:{x:.1f}%;top:{y:.1f}%" title="{esc(landmark["name"])}">'
                    f'{art(landmark["art"], 30, landmark["name"])}</span>')
    return (f'<div class="plan">{svg}{"".join(pins)}</div>'
            f'<p class="muted plan-key">{"画的是出生点附近，地图往哪边都没有尽头；" if layout.get("endless") else ""}'
            f'黄点是出生点；'
            + ("灰色宽路是园区大道" if any(freeway.get("avenue") for freeway in layout["freeways"]) else "灰色宽路是高速")
            + ("，棕色虚线是铁轨" if layout["railway"] else "")
            + (f'；图标是 {len(game_map["landmarks"])} 个地标。</p>' if game_map["landmarks"] else '。</p>'))


def maps_section(data: dict) -> str:
    cards = []
    # The one map on offer goes unnamed (0.7.0, the user: 不要地图名): its card is headed by its
    # difficulty, not 硅谷.
    one_map = len(data["maps"]) == 1
    for game_map in data["maps"]:
        difficulty = game_map["difficulty"]
        hard = "基准难度" if difficulty["hp"] <= 1.0 else f"怪物生命 ×{number(difficulty['hp'])} · 伤害 ×{number(difficulty['damage'])} · 刷怪 ×{number(difficulty['spawn'])}"
        event = game_map["event"]
        # The weather is drawn per run from every map's since .99 (Spawner._draw_weather).
        weathers = "".join(f"<li><b>{esc(weather['name'])}</b>：{esc(weather['detail'])}</li>" for weather in data["weathers"])
        # The link to the map's landmarks only when it has some (none on 硅谷 since 0.7.0).
        landmarks_link = f'<a href="#landmarks-{esc(game_map["id"])}">{len(game_map["landmarks"])} 个地标 ›</a>　' if game_map["landmarks"] else ""
        cards.append(f"""<article class="card map">
<h3>{"难度" if one_map else esc(game_map['name'])} <span class="stars" title="难度 {game_map['stars']} 星">{"★" * game_map['stars']}<span class="off">{"★" * (game_map['max_stars'] - game_map['stars'])}</span></span></h3>
{map_plan(game_map)}
<p class="muted">{esc(hard)} · 职级 {esc(game_map['rank_prefix'])}1、{esc(game_map['rank_prefix'])}2…</p>
<p><b>分区</b>：{esc('、'.join(game_map['districts']))}</p>
<div class="soco-set side">{soco("weather_wind", 38, "下班高峰")}{soco("weather_rain", 42, "茶水间漏水")}</div><p><b>突发事件</b>（{clock(event['at'])} 起，持续 {number(event['seconds'])} 秒，每天从 {len(data['weathers'])} 种里抽一种）：</p><ul>{weathers}</ul>
<p><b>boss</b>：2:00 起每 2 分钟一个，前三个单技能、8:00 和加班里的都是双技能（每天换），见<a href="#difficulty">boss 排期</a>和<a href="#bestiary">怪物图鉴</a></p>
<p>{landmarks_link}<a href="#bestiary">怪物 ›</a></p></article>""")
    # Only 硅谷 is on offer since .99 (Maps.ORDER), so the text speaks of the one map and the
    # 还在装修 line goes when nothing is coming (Maps.COMING_SOON empty).
    soon = "、".join(COMING_SOON_NAMES.get(city, city) for city in data["coming_soon"])
    soon_line = f'<p class="muted soon">还在装修：{esc(soon)}</p>' if soon else ""
    return section("maps", "地图", "现在只有一张地图：一片空旷的地，没有边，往哪边走都走不到头；"
                   "整张图是一片园区：草地上散着写字楼、小房子、小店、便利店和超市（楼、树和咖啡车这些都挡路，要绕着走；走到楼后面它会变透明），偶尔有咖啡车、园区单车；"
                   "隔几个街区有一条园区大道，跑着班车，两边是广告牌（中文界面是国内大厂：疼讯、阿狸爸爸、字节跳跳……；英文界面是海外大厂：Goggle、Pear……，都是谐音梗），送快递的小飞机拖着横幅从天上飞过。"
                   "5:00 来一次突发事件，突发事件和 boss 每天换；快递、外卖、茶水间、午休、会议室、工位<a href=\"#objects\">到点在你身边冒出来</a>。"
                   "园区大道上的班车和外卖电动车不扣血，只会把人和怪推到路边。",
                   # The one map's card the whole row, its drawing a wide band (0.8.8, the user: 网站
                   # 这种排版太细长了，这个可以横着拉满); several maps' cards would sit side by side again.
                   f'<div class="grid {"rows" if one_map else "wide"}">{"".join(cards)}</div>{soon_line}')


def landmarks_section(data: dict) -> str:
    """Each map's landmarks: scenery since 0.4.0 (the 打卡点 section, with opening times and bonuses,
    until then; the user: 打卡 这些都去掉; 地标留着). Nothing when no map on offer has any: 硅谷, the
    only one, lost its in 0.7.0 (the user: 去掉地标)."""
    if not any(game_map["landmarks"] for game_map in data["maps"]):
        return ""
    blocks = []
    for game_map in data["maps"]:
        cards = "".join(f"""<article class="card stamp">{art(landmark['art'], 72, landmark['name'])}<h4>{esc(landmark['name'])}</h4>
<p class="muted">{esc(landmark['note'])}</p></article>""" for landmark in game_map["landmarks"])
        blocks.append(f'<h3 class="sub" id="landmarks-{esc(game_map["id"])}">{esc(game_map["name"])}</h3><div class="grid stamps">{cards}</div>')
    return section("landmarks", "地标", "地图上 5 个地标：中间是大厂总部，四角是城市地标。只是风景，不用打卡，也不给加成。",
                   "".join(blocks))


def bestiary_section(data: dict) -> str:
    # One tab a map: its crowd and its bosses (the bestiary's groups come in pairs).
    groups = data["enemy_groups"]
    crowd, boss_groups = groups[0], groups[1:]
    mobs = "".join(_mob_card(enemy) for enemy in crowd["enemies"])
    tabs, panels = [], []
    for index, bosses in enumerate(boss_groups):
        name = bosses["name"].replace(" boss", "")
        tabs.append(f'<button class="tab" data-tab="{index}">{esc(name)}</button>')
        elites = "".join(_boss_card(enemy) for enemy in bosses["enemies"])
        panels.append(f'<div class="panel" data-panel="{index}"><div class="grid wide">{elites}</div></div>')
    total = sum(len(group["enemies"]) for group in groups)
    speeds = [job["speed"] for job in data["jobs"]]
    return section("bestiary", "怪物图鉴", f"一共 {total} 种。boss 分单技能和双技能两类，2:00 起每 {number(data['pacing']['boss_every'] / 60)} 分钟来一个，前三个单技能、8:00 和 10:00 起加班里的都是双技能（每天换），招式固定；生命和伤害看出场时间，见<a href=\"#difficulty\">boss 排期</a>。"
                   f"boss 的伤害还要减去你的护甲；距离是游戏里的像素，人物每秒走 {span(speeds)}。",
                   f'<h3 class="sub">小怪</h3><div class="grid">{mobs}</div><h3 class="sub">boss</h3><div class="tabs">{"".join(tabs)}</div>{"".join(panels)}',
                   soco("boss_pie_boss", 104, "老板") + soco("boss_ai", 104, "AI") + soco("boss_server_elite", 96, "服务器"))


def _mob_card(enemy: dict) -> str:
    trait = " · 穿墙" if enemy["ghostly"] else ""
    return f"""<article class="card small">{art(enemy['art'], 56, enemy['name'])}<h4>{esc(enemy['name'])}</h4>
<p>{esc(enemy['note'])}</p><p class="stats"><span>生命 <b>{number(enemy['hp'])}</b></span><span>速度 <b>{number(enemy['speed'])}</b></span><span>伤害 <b>{number(enemy['damage'])}</b></span></p>
<p class="muted">分数 {enemy['points']} · 经验 {enemy['xp']}{trait}</p></article>"""


def _boss_card(enemy: dict) -> str:
    """A boss in full (.50, the user wanted the site's design more detailed: how many circles an
    attack drops): its kind and when that kind comes (its strength goes by when, 0.8.9: the 排期
    table), each attack in numbers with how to dodge it, what its second phase changes, and
    everything it says."""
    moves = enemy["moves"]
    rhythm = (f"走 {number(enemy['walk_seconds'])} 秒出一招，一直循环" if len(moves) == 1
              else f"{len(moves)} 招轮流出（{' → '.join(esc(m['name']) for m in moves)} → …），每招之间走 {number(enemy['walk_seconds'])} 秒")
    move_html = "".join(
        f'<div class="move"><p><b>{esc(m["name"])}</b> <span class="kind">{esc(m["kind"])}</span></p>'
        f'<p>{esc(m["detail"])}</p><p class="muted">躲：{esc(m["hint"])}</p>'
        + (f'<p class="phase">血过半 二阶段：{esc(m["phase2"])}</p>' if m.get("phase2") else "")
        + "</div>" for m in moves)
    lines = enemy["lines"]
    said = [("出场", lines.get("arrive", "")), ("出招", " / ".join(lines.get("attack", []))),
            ("二阶段", lines.get("phase2", "")), ("打死你", lines.get("kill", "")), ("被打死", lines.get("death", ""))]
    said_html = "".join(f"<li><span class=\"said\">{esc(when)}</span>「{esc(words)}」</li>" for when, words in said if words)
    # Which maps it comes on only while there's more than one (0.7.0: no map's name for the one).
    where = ("双技能 · 8:00、加班里出场" if enemy["double"] else "单技能 · 2:00、4:00、6:00 出场") + (
        f' · {esc("、".join(enemy["maps"]))}' if len(enemy["maps"]) > 1 else "")
    return f"""<article class="card boss"><div class="head">{art(enemy['art'], 64, enemy['name'])}<div><h3>{esc(enemy['name'])}</h3>
<p class="muted">{where}</p></div></div><p>{esc(enemy['note'])}</p>
<p class="muted">{rhythm}。生命、碰到的伤害、经验看出场时间，见 <a href="#difficulty">boss 排期</a>。</p>{move_html}
<details><summary>台词</summary><ul class="said">{said_html}</ul></details></article>"""


def achievements_section(data: dict) -> str:
    cards = []
    for item in data["achievements"]:
        if item.get("hidden"):
            continue
        tier, color = TIERS.get(item["tier"], ("", "#ddd"))
        cards.append(f"""<article class="card small">{art(item['art'], 44, item['name'])}<h4>{esc(item['name'])} <span class="tier" style="background:{color}">{esc(tier)}</span></h4>
<p class="muted">{esc(item['text'])}</p><p class="rate">{esc(item['rate'])}</p></article>""")
    shown = [item for item in data["achievements"] if not item.get("hidden")]
    counts = " · ".join(f"{name} {sum(1 for item in shown if item['tier'] == tier_id)} 个" for tier_id, (name, _) in TIERS.items())
    # No prize since 0.4.0 (the user: 成就保留，不给任何东西只是成就; a tier's 工资 .96–0.3.x).
    return section("achievements", "成就", f"一共 {len(shown)} 个，按难度分档：{counts}。只是成就，不给任何东西。达成率是游戏里显示的数。",
                   f'<div class="grid">{"".join(cards)}</div>', soco("section_achievements", 100, "奖杯"))


def faq_section(data: dict) -> str:
    # The save and the cloud save as DESIGN.md 2.10 / 2.11 describe them.
    items = [
        ("要注册吗？", "不用。打开就能玩，也不用登录。"),
        ("进度存在哪？", "存在这个浏览器里，同时自动传一份到云端。成就一拿到就存，中途关掉页面也不丢；累计数据在一局结束时存。"),
        ("换手机、换浏览器怎么办？", "在游戏里的「个人 → 云存档」拿到 12 位存档码，在新设备上输入，两边的进度会合并在一起。"),
        ("清了浏览器数据，或者微信把存储清了，进度会丢吗？", "本机那份会丢，云端那份还在，但要输入存档码才能找回来。所以最好先在「个人 → 云存档」里把存档码记下来。"),
        ("不想要云存档了？", "「个人 → 云存档」里可以删除云存档，存档码当场作废，本机的进度保留。"),
        ("分享战绩有奖励吗？", "没有。结算页能生成战绩图，转发不给任何奖励。"),
        # 今日局 (0.4.3, Daily).
        ("为什么不能选职业？", "每局都是今日局：同一天所有人用同一个职业、带同一把今日武器，遇到同样的突发事件和 boss，比谁分高。每 5 天每个职业都会轮到一次。"),
    ]
    rows = "".join(f"<details><summary>{esc(question)}</summary><p>{esc(answer)}</p></details>" for question, answer in items)
    return section("faq", "问答", "", f'<div class="faq">{rows}</div>', soco("section_faq", 64))


def how_section(data: dict) -> str:
    mob_points = [enemy["points"] for group in data["enemy_groups"] for enemy in group["enemies"] if "boss" not in group["name"]]
    rows = "".join(f'<li><span class="at">{clock(e["at"])}</span>{esc(e["text"])}</li>' for e in data["events"])
    # 加班 from there (0.12.0; the run ended there in 0.11.0).
    overtime = data["overtime"]
    rows += (f'<li><span class="at">{clock(data["shift_seconds"])}</span>加班：怪物生命和伤害 ×{number(overtime["jump"])}，'
             f'之后每 {number(overtime["step_seconds"])} 秒再 +{percent(overtime["growth"] - 1)}；每 2 分钟一个双技能 boss，一直到倒下</li>')
    if len(data["jobs"]) == 1:
        board = "<li>排行榜：按分数排，撑过 2 分钟才上榜；每人留最好的一次，结算页写你的名次</li>"
    else:
        board = "<li>排行榜：都按分数排。今日榜每天清零，每人留当天最高的一次；总榜是每人的历史最高分；撑过 2 分钟才上榜。结算页写你在两个榜的名次；排行榜页还能看昨天的今日榜</li>"
    return section("how", "怎么玩", "", f"""<div class="grid wide how">
<article class="card"><h3>10 分钟 + 加班，比谁分高</h3><ul>
<li>一局 {number(data["shift_seconds"] / 60)} 分钟，到点不结束、开始加班：怪一下子难打一倍、伤害翻倍，还越来越狠，一直打到倒下；什么时候倒下分数都照记</li>
<li>分数只看打死了什么：小怪按难打程度 {min(mob_points)}–{max(mob_points)} 分，单技能 boss {data["boss_points"][0]:,} 分，双技能 boss {data["boss_points"][1]:,} 分，每种多少分见<a href="#bestiary">怪物图鉴</a></li>
<li>武器全自动攻击，你只管走位</li>
<li>打死的怪掉经验星星，走近才会吸过来</li>
<li>升级时三选一：拿武器还是拿被动</li>
<li>开局带着职业的专属武器和当天的<a href="#day-weapon">今日武器</a>，再从 3 张<a href="#rules">规则卡</a>里选一张，这局一直有效</li>
<li>每两分钟来一个 boss，每天随机抽，打掉和升级一样选一张卡</li>
<li>今日局：每天换一局，同一天每一局的职业、今日武器、突发事件、boss 和规则卡都一样，升级卡每局都重新抽</li>
<li>没有局外成长：同一天大家的开局都一样，比的是这一局怎么选</li>
<li>越往后怪越多、越难打，也越值分：刷怪每 30 秒涨一档，8:00 起涨得快一倍多，10 分钟里不会突然跳；怪的生命每分钟 +25%，加班后再翻倍往上涨；打满 10 分钟、分数到 1 万、3 万、6 万都有成就</li>
{board}
<li>只有一个模式</li></ul>
<h3>操作</h3><ul><li>手机：按住屏幕任意处拖动</li><li>电脑：WASD 或方向键</li></ul></article>
<article class="card"><h3>一局的节奏</h3><p class="muted">每局都一样（5:00 的突发事件和每个 boss 是谁每天换）：</p><ol class="timeline">{rows}</ol></article>
</div>""")


STYLE = """
:root{--ink:#2f3542;--muted:#666b7a;--paper:#fff;--soft:#faf7f0;--sunk:#f3efe6;--line:#e6e0d4;--brand:#f7c948;--brand-deep:#e0a91b;--brand-soft:#fdf1cc;--link:#2f6fb0}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:64px}
body{margin:0;background:var(--soft);color:var(--ink);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif}
a{color:var(--link);text-decoration:none}a:hover{text-decoration:underline}
nav.top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.94);border-bottom:2px solid var(--ink);backdrop-filter:blur(6px)}
nav.top .inner{max-width:1080px;margin:0 auto;padding:10px 16px;display:flex;gap:6px;align-items:center;overflow-x:auto;white-space:nowrap;scrollbar-width:none}
nav.top .brand{font-weight:900;margin-right:8px;display:flex;align-items:center;gap:6px}
nav.top a.link{color:var(--ink);padding:4px 10px;border-radius:999px;font-size:14px}
nav.top a.link:hover{background:var(--sunk);text-decoration:none}
nav.top a.play{margin-left:auto;background:var(--brand);border:2px solid var(--ink);border-radius:999px;padding:4px 14px;font-weight:800;color:var(--ink)}
main{max-width:1080px;margin:0 auto;padding:0 16px 48px}
header.hero{text-align:center;padding:48px 0 32px}
header.hero h1{font-size:44px;line-height:1.15;margin:16px 0 4px;font-weight:900;letter-spacing:1px;display:flex;align-items:center;justify-content:center;gap:14px}
header.hero .en{font-weight:800;color:var(--muted);letter-spacing:3px;font-size:13px}
header.hero p.tagline{font-size:18px;margin:16px auto 24px;max-width:560px}
.hero-art{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
.btn{display:inline-block;border:2px solid var(--ink);border-radius:999px;padding:12px 30px;font-weight:900;font-size:18px;color:var(--ink);background:var(--paper)}
.btn.primary{background:var(--brand);box-shadow:0 4px 0 var(--ink)}
.btn.primary:hover{text-decoration:none;transform:translateY(1px);box-shadow:0 3px 0 var(--ink)}
.btn:hover{text-decoration:none}
.hero .version{display:block;margin-top:14px;color:var(--muted);font-size:12px}
section{padding:28px 0 8px}
h2{font-size:28px;margin:0 0 6px;font-weight:900}
h2 .mark{background:linear-gradient(transparent 60%,var(--brand) 60%);padding:0 4px}
h3.sub{font-size:18px;margin:22px 0 10px}
p.intro{color:var(--muted);margin:0 0 14px;max-width:760px}
.intro-row{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:flex-end;justify-content:space-between;margin:0 0 14px}
.intro-row p.intro{margin:0;flex:1 1 320px}
.soco-set{display:flex;gap:10px;align-items:flex-end;flex-shrink:0}
.intro-row .soco-set{margin-left:auto}
.soco-set.side{float:right;margin:0 0 6px 12px}
img.soco{width:auto;display:block}
.card .head img.soco{margin-left:auto;flex-shrink:0}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}
.grid.wide{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}
.grid.how{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}
.grid.stamps{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.grid.rows{grid-template-columns:1fr}
.card{background:var(--paper);border:2px solid var(--line);border-radius:16px;padding:14px;min-width:0}
.card h3{margin:0;font-size:17px}.card h4{margin:6px 0 2px;font-size:15px}
.card p{margin:6px 0}.card ul,.card ol{margin:6px 0;padding-left:20px}.card li{margin:2px 0}
.card.small{padding:12px}
.card .head{display:flex;gap:12px;align-items:center}
.card.stamp,.card.small{text-align:left}
.card.boss{border-color:#f2b8b8;background:#fffafa}
.plan{position:relative;margin:10px 0 4px;border-radius:10px;overflow:hidden}.plan svg{display:block;width:100%;height:auto}
.plan .pin{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;pointer-events:auto}
.plan .pin img{width:30px;height:30px;background:var(--paper);border:2px solid var(--ink);border-radius:50%;padding:2px}
.plan .pin b{font-size:11px;line-height:1;margin-top:2px;background:var(--paper);border-radius:4px;padding:1px 3px}
.plan-key{font-size:12px;margin:2px 0 8px}
.muted{color:var(--muted);font-size:13px}
.stats{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;color:var(--muted)}.stats b{color:var(--ink);font-size:15px}
.weapon{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.quote{font-size:13px;color:var(--muted)}
.tag{display:inline-block;font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px}
.tag.plain{background:var(--sunk);color:var(--ink)}
.tier{display:inline-block;font-size:11px;font-weight:800;padding:0 7px;border-radius:999px;color:var(--ink);vertical-align:2px}
.lv{display:inline-block;width:34px;font-size:12px;font-weight:800;color:var(--muted)}
ol li .lv{margin-left:-4px}
.card ol{list-style:none;padding-left:0}
.bonus{display:inline-block;background:var(--brand-soft);border-radius:999px;padding:1px 10px;font-weight:800;font-size:13px}
.move{background:#fff0f0;border-radius:10px;padding:6px 10px;font-size:13px;margin:8px 0}.move p{margin:2px 0}
.move .kind{font-size:11px;font-weight:800;background:#fff;border:1px solid #f2b8b8;border-radius:999px;padding:0 7px;margin-left:4px}
.move .phase{color:#b23344;font-weight:700}
ul.said{margin:6px 0 0;padding-left:0;list-style:none;font-size:13px}ul.said li{margin:2px 0}span.said{display:inline-block;min-width:64px;color:var(--muted);font-weight:700}
.levels{font-size:13px;margin:6px 0 0}.levels .span{white-space:nowrap;font-size:12px;font-weight:800;color:var(--muted);margin-right:6px}ol.perk{padding-left:0;list-style:none;font-size:13px;margin:6px 0 0}ol.perk li{margin:3px 0}
.stars{color:var(--brand-deep);font-size:18px;letter-spacing:1px;vertical-align:1px}.stars .off{color:var(--line)}
.soon{margin-top:10px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 4px}
.tab{font:inherit;font-weight:800;border:2px solid var(--ink);background:var(--paper);border-radius:999px;padding:4px 16px;cursor:pointer;color:var(--ink)}
.tab[aria-selected=true]{background:var(--brand)}
.panel[hidden]{display:none}
.timeline{list-style:none;padding:0}.timeline li{display:flex;gap:10px;border-bottom:1px dashed var(--line);padding:4px 0}
.at{font-weight:800;min-width:40px;white-space:nowrap;flex:none}
.how ul{padding-left:20px}
img.art{display:block;object-fit:contain;flex:none}
.card.small img.art,.card.stamp img.art{margin:0 auto 0 0}
.card.stat h3{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}
.start{font-size:13px;font-weight:800;background:var(--brand-soft);border-radius:999px;padding:1px 10px}
.row{display:flex;gap:8px;align-items:flex-start;font-size:14px}
.pin{flex:none;font-size:12px;font-weight:800;background:var(--sunk);border-radius:999px;padding:1px 8px;margin-top:2px}
.scroll{overflow-x:auto;margin:8px 0}.scroll.tall{max-height:320px;overflow-y:auto}.scroll.tall thead th{position:sticky;top:0;background:var(--paper)}
table.nums{border-collapse:collapse;font-size:13px;width:100%}
table.nums th,table.nums td{padding:4px 6px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap}
table.nums th{color:var(--muted);font-weight:700}ul.fixed{margin:6px 0 0;padding-left:18px;font-size:13px;line-height:1.55}ul.fixed b{color:var(--ink);font-weight:700}.who{display:inline-flex;gap:6px;align-items:center}
details summary{cursor:pointer;font-weight:700;font-size:13px;margin-top:6px}
.mob{display:inline-flex;gap:4px;align-items:center;margin:0 10px 2px 0}
.rate{font-size:12px;color:var(--muted);margin:2px 0 0}
.faq details{background:var(--paper);border:2px solid var(--line);border-radius:16px;padding:10px 14px;margin-bottom:8px}
.faq details summary{font-size:15px}
.faq details p{margin:8px 0 0}
footer{text-align:center;color:var(--muted);font-size:12px;padding:24px 16px 40px}
@media (max-width:560px){.intro-row img.soco{max-height:72px}.card .head img.soco{max-height:60px}header.hero h1{font-size:34px}h2{font-size:24px}.grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.grid.wide{grid-template-columns:1fr}}
"""

SCRIPT = """
document.querySelectorAll('img[data-art]').forEach(function (img) { var src = ART[img.dataset.art]; if (src) img.src = src; });
var tabs = document.querySelectorAll('.tab'), panels = document.querySelectorAll('.panel');
function show(index) {
  tabs.forEach(function (tab) { tab.setAttribute('aria-selected', tab.dataset.tab == index); });
  panels.forEach(function (panel) { panel.hidden = panel.dataset.panel != index; });
}
tabs.forEach(function (tab) { tab.addEventListener('click', function () { show(tab.dataset.tab); }); });
document.querySelectorAll('a[data-tab]').forEach(function (link) { link.addEventListener('click', function () { show(link.dataset.tab); }); });
show(0);
"""


def build(data: dict, art_dir: pathlib.Path) -> str:
    body = "".join([how_section(data), rules_section(data), jobs_section(data), stats_section(data), weapons_section(data), passives_section(data),
                    upgrades_section(data), drops_section(data), objects_section(data), maps_section(data), difficulty_section(data), landmarks_section(data), bestiary_section(data),
                    achievements_section(data), faq_section(data)])
    # The logo's badge in the bar and beside the big name (0.5.8).
    bar_logo, hero_logo = logo(24), logo(68)
    landmarks_nav = '<a class="link" href="#landmarks">地标</a>' if any(game_map["landmarks"] for game_map in data["maps"]) else ""
    hero_arts = "".join(art(name, 56) for name in [data["jobs"][0]["art"], "bug", "meeting", "deadline", "ai_boss", "icon_trophy", "bell"])
    page = f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>大厂幸存者 · Tech Survivors</title>
<meta name="description" content="大厂幸存者：割草类 roguelike，躲开 Bug、会议和 Deadline，撑过 10 分钟还要加班，看你能拿多少分。职业、属性、武器、被动、升级、掉落、地图、难度和怪物图鉴。">
<meta property="og:title" content="大厂幸存者 Tech Survivors"><meta property="og:description" content="躲开 Bug、会议和 Deadline，撑过 10 分钟还要加班，看你能拿多少分。打开网页就能玩。">
<meta property="og:image" content="https://survivors.lab115.com/index.png?v=2"><meta property="og:url" content="https://survivors.lab115.com/guide/">
<meta name="theme-color" content="#f7c948">
<link rel="icon" href="/play/index.icon.png"><link rel="apple-touch-icon" href="/play/index.apple-touch-icon.png">
<style>{STYLE}</style></head><body>
<nav class="top"><div class="inner"><span class="brand">{bar_logo}大厂幸存者</span>
<a class="link" href="#how">怎么玩</a><a class="link" href="#rules">规则</a><a class="link" href="#jobs">职业</a><a class="link" href="#stats">属性</a><a class="link" href="#weapons">武器</a><a class="link" href="#passives">被动</a><a class="link" href="#upgrades">升级</a><a class="link" href="#drops">掉落</a><a class="link" href="#objects">地图上的东西</a><a class="link" href="#maps">地图</a><a class="link" href="#difficulty">难度</a>{landmarks_nav}<a class="link" href="#bestiary">图鉴</a><a class="link" href="#achievements">成就</a><a class="link" href="#faq">问答</a>
<a class="play" href="{PLAY_URL}">开始玩</a></div></nav>
<main><header class="hero"><div class="hero-art">{hero_arts}</div>
<h1>{hero_logo}大厂幸存者</h1><div class="en">TECH SURVIVORS</div>
<p class="tagline">躲开 Bug、会议和 Deadline，撑过 10 分钟还要加班，看你能拿多少分。<br>打开网页就能玩，手机单手、电脑键盘都行。</p>
<a class="btn primary" href="{PLAY_URL}">开始搬砖</a>
<span class="version">版本 {esc(data['version'])} · 本页内容由游戏数据生成</span></header>
{body}</main>
<footer>大厂幸存者 · 所有公司名、招牌都是自己画的谐音梗，与真实公司无关 · <a href="{PLAY_URL}">survivors.lab115.com/play</a></footer>
<script>var ART = {json.dumps(_arts(data, body + hero_arts + bar_logo + hero_logo, art_dir), ensure_ascii=False)};{SCRIPT}</script>
</body></html>"""
    return page


def _arts(data: dict, page: str, art_dir: pathlib.Path) -> dict:
    """Every art the page names, as a data URI."""
    import re
    names = sorted(set(re.findall(r'data-art="([^"]+)"', page)))
    arts = {}
    for name in names:
        path = art_dir / f"{html.unescape(name)}.svg"
        if path.exists():
            arts[html.unescape(name)] = "data:image/svg+xml;base64," + base64.b64encode(path.read_bytes()).decode()
    return arts


def main() -> None:
    if len(sys.argv) != 4:
        sys.exit("usage: build_site.py <compendium.json> <art dir> <out.html>")
    data = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    global SOCO_DIR
    SOCO_DIR = pathlib.Path(sys.argv[2]).parent / "soco-st" / "guide"
    out = pathlib.Path(sys.argv[3])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(build(data, pathlib.Path(sys.argv[2])), encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
