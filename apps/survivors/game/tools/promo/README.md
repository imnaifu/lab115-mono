# 宣传视频（tools/promo）

一条命令按分镜出宣传视频：每个镜头让冒烟测试的机器人真的玩几秒（`director.gd` 摆局面），在 `tools/godot_xvfb.sh` 的 Docker 容器里用 Godot 的 Movie Maker 录（本机不开窗口、不卡帧），字幕、开头卡、片尾卡、配乐、转场之后用 Chrome 和 ffmpeg 加上去。

```bash
python3 tools/promo/promo.py ~/Downloads/tech-survivors-promo/2026-12
```

默认出 `plans/promo.json`：竖屏 1080×1920、中英两版，约 16 秒（开局升级、怪潮、boss、技能清屏、加班收尾、片尾网址），配乐是 `battle.ogg`。输出 `promo-zh-1080x1920.mp4`、`promo-en-1080x1920.mp4`，画好的字幕和卡片在 `cards/`，录好的镜头在 `takes/`。

**改字幕、片尾、配乐、转场不用重录**：镜头存在输出目录的 `takes/` 里，只有镜头本身变了才重录，比如镜头字段、画幅、语言、季节、拉近倍数，或者游戏的脚本、美术、音效。重新拼一次几秒钟；录一个镜头约 45 秒（1080×1920），`--parallel 2` 同时录两个。

需要 Docker Desktop（没开会在后台打开、录完关掉）、ffmpeg、Godot 4.7（`godot` 在 PATH 上，用来导入副本）、Google Chrome（画字幕和卡片，不开窗口；别的路径用环境变量 `CHROME`）。

## 常用

```bash
python3 tools/promo/promo.py ~/Downloads/promo-xmas --season xmas
```

```bash
python3 tools/promo/promo.py ~/Downloads/promo-wide --shape landscape,square --lang en --watermark survivors.lab115.com
```

```bash
python3 tools/promo/promo.py ~/Downloads/promo-8s --takes boss,skill --end-seconds 1.5 --transition fade
```

```bash
python3 tools/promo/promo.py ~/Downloads/promo-quiet --cover title --no-captions --no-end --no-sfx --music none --shape tall --lang en --max-mb 50
```

- 只改了字幕或片尾：同一个输出目录再跑一次，或者加 `--no-film`（缺镜头就报错，保证不录）。
- 某个镜头想换一种打法：改分镜里它的 `seed`，或者 `--refilm boss` 只重录它；`--refilm` 不写名字就全部重录。
- 先看会录什么：`--dry-run`。
- 自己写一份分镜：复制 `plans/promo.json` 改，`--plan plans/我的.json` 或放进 `plans/` 用名字。

## 参数

全部参数见 `python3 tools/promo/promo.py --help`。每个参数也能写在分镜的 `options` 里（名字用下划线，比如 `"music_start": 24`），命令行优先。

| 参数 | 默认 | 说明 |
|---|---|---|
| `--shape` | portrait | `portrait` 9:16、`landscape` 16:9、`square` 1:1、`feed` 4:5、`tall` 2:3，或 `WxH`；逗号分隔出多个 |
| `--lang` | zh,en | 游戏界面、字幕、片尾跟着换，每种语言一条 |
| `--takes` | 全部 | 只用这些镜头、按这个顺序，用来剪短版 |
| `--season` / `--date` | none | `xmas` 是圣诞装饰（下雪、圣诞帽、礼物、驯鹿）；`--date YYYY-MM-DD` 指定游戏里的日期 |
| `--zoom` | 按画幅 | 世界放大几倍（HUD 不变）。横屏 1.4，竖屏、方形约 2，让人物在各种画幅里差不多大 |
| `--device` | auto | 竖的画幅按手机（`--handheld`）、横的按电脑；也能写 `phone`、`desktop` |
| `--hud` / `--no-hud` | 显示 | 游戏 HUD（计时、分数、技能条、升级卡片） |
| `--brands` | 去掉 | 楼顶和广告牌上的恶搞公司名（Goggle、LinkedOut 这些），宣传素材默认不出现 |
| `--day-weapon` | none | 开局多带的今日武器 |
| `--music` / `--music-start` / `--music-gain` | battle.ogg / 24 / -4 | 配乐，`none` 不要；短于视频时循环，结尾 1.2 秒淡出 |
| `--bpm` | 120 | 镜头长度写 `beats` 时按它算，剪辑点就在拍子上（battle.ogg 是 120 拍，24 秒处在小节线上） |
| `--sfx` / `--sfx-gain` / `--game-music` | 开 / -2 / 关 | 游戏音效（总是一起录下，开关不用重录）；`--game-music` 把游戏自己的背景音乐也录进去（要重录） |
| `--loudness` | -14 | 整条调到这个响度（LUFS，各平台一般 -14），峰值限制在 -1 dB；`none` 不调 |
| `--captions` / `--caption-style` / `--caption-pos` / `--caption-size` | 开 / pill / 自动 / 1 | 字幕样式 `pill` 黄底墨字、`ink` 墨底白字、`outline` 白字描边；高度是占画面高的比例，竖屏默认 0.3（各平台底部五分之一会被按钮挡住），横屏 0.8 |
| `--cover` / `--cover-seconds` | none / 1 | 开头：`title`（logo + 名字 + 一句话）或一张图片 |
| `--end` / `--end-seconds` / `--qr` | 开 / 2 / 关 | 片尾：logo、名字、一句话、网址，`--qr` 加二维码 |
| `--watermark` / `--watermark-pos` | none / 自动 | 整条视频上的小字，比如网址；位置 `top`、`bottom` 或高度比例，默认竖屏 0.115（HUD 顶栏下面）、横屏底部 |
| `--transition` / `--fade` | cut / 0.25 | `fade` 交叉淡化（最多 0.5 秒），淡化从拍子上开始 |
| `--fps` / `--crf` / `--max-mb` | 60 / 18 / 无 | 输出帧率、画质、文件大小上限（超了按码率重编） |
| `--name` | 分镜名 | 输出文件名开头 |
| `--parallel` | 1 | 同时录几个镜头（每个容器 4 核、2 GB） |

## 分镜

```json
{
  "options": {"shape": "portrait", "bpm": 120},
  "text": {"zh": {"title": "大厂幸存者", "tagline": "开头卡那句", "cta": "片尾那句", "url": "survivors.lab115.com"}, "en": {}},
  "takes": [{"name": "boss", "job": "coder", "from": 5, "beats": 7, "boss": "deadline", "boss_at": -0.35, "beat_at": 2.6, "caption": {"zh": "…", "en": "…"}}]
}
```

镜头的字段（时间都是从镜头开始算的秒数，负数是开始之前）：

| 字段 | 默认 | 说明 |
|---|---|---|
| `name` | 必填 | 镜头名，`--takes`、`--refilm` 用它 |
| `beats` 或 `seconds` | 必填 | 镜头长度，`beats` 按 bpm 算 |
| `job` | coder | coder、pm、designer、ops、data_scientist |
| `seed` | promo-<name> | 这一局的随机数；同样的 seed 录出来一样，换一个就换一种打法 |
| `from` | 1 | 从第几分钟开始（13 就是加班里） |
| `warmup` | 5.5 | 正式开拍前四倍速先玩几秒，让怪聚起来 |
| `weapons` / `evolved` / `perks` | 无 | `{"keyboard": 3}` 在职业武器之外再给的武器和等级（一共最多 6 把）；进化的武器；`{"might": 3}` 被动 |
| `boss` / `boss_at` / `beat_at` | 无 / 0 / 无 | 敌人 id（`spawner.gd` 的 `ENEMY_TYPES`，比如 deadline 小组长、annual_party CEO），什么时候出来，什么时候开始打倒；横屏从右边、竖屏从上面来 |
| `skill_at` / `skill_card` | 无 / false | 什么时候放技能（之前一直是满的）；要不要那张技能说明卡 |
| `level_up_at` / `cards_for` / `card_pick` | 无 / 1 / 1 | 什么时候弹升级卡、停几秒、选第几张（0 起） |
| `slowmo` | 无 | `[[1.0, 1.8, 0.4]]`：1.0 到 1.8 秒之间 0.4 倍速 |
| `zoom` / `hud` / `day_weapon` | 跟参数 | 这个镜头单独设 |
| `weather` / `errands` / `hints` / `achievements` | 全关 | 天气事件；地上的快递、会议室这些和送快递的飞机；新手提示；成就横幅 |
| `ease` | 11 | 机器人转向多慢（1 是立刻转，镜头里像抽搐） |
| `god` / `hold_hp` | true / 无 | 不会死；血量一直停在这个比例（比如 0.2 看低血量） |
| `args` | 无 | 直接传给冒烟测试的其他参数（见 `tests/smoke_test.gd` 开头） |
| `caption` / `caption_in` / `caption_out` / `caption_pos` | 无 / 0.1 / 结束前 0.1 / 跟参数 | 字幕（每种语言一句，`\n` 换行），出现和消失的时间、高度 |

字幕和片尾只能用游戏字体里有的字（`assets/fonts/glyphs.txt`，常用汉字都有），缺字时脚本会列出来。

## 实现要点

- 录制用的是项目的副本，`filming_changes.py` 改了几处，游戏本身不动：时钟改成按帧数算（软件渲染时录一秒要不止一秒，不改的话下雪、升级卡的延迟会对不上）；关掉多级纹理（CPU 渲染的贴图边缘会起台阶）；加 `--zoom`；去掉公司名。
- 画面大小用副本里的 `override.cfg` 定（`--resolution` 对 Movie Maker 不起作用），所以每种画幅一份副本。
- ffmpeg：PNG 转视频要写 `scale=out_color_matrix=bt709:out_range=tv`，不然偏粉。声音先按 `--music-gain`、`--sfx-gain` 混好（浮点，不削波），量出响度后整体加一个增益到 `--loudness`，再过 `alimiter`（单用 loudnorm 峰值会超过 0 dB）；画面只编码一次。
