class_name ShareCard
extends SubViewport
## The result image the end screen makes for sharing (Wordle's result grid is the model: the
## run at a glance, made to be posted): result, time, level as a job grade, the job played, kills,
## the best weapon, what ended the run, a roast line, and a QR code back to the game (?from=share, so the
## data can count who came from one). Drawn after the design canvas's 战绩图 board at twice its
## 360x640, laid out off screen and captured as an image; the web page shows it for long-press
## saving or the share sheet (export_presets.cfg's survivorsShare). Nothing is rewarded for
## sharing: WeChat bans that and can block the domain.

const SIZE := Vector2i(720, 1280)
## The design board is 360x640; everything below is its sizes doubled.
const SCALE := 2
## The yellow frame and the card's column, kept to measure after layout (capture): what's on the
## card can run taller than SIZE (0.6.1).
var _background: ColorRect
var _frame: MarginContainer
## Job grade by level, the result's headline number: one grade per level since .33 (L1, L2… on
## 硅谷, P1, P2… on 北京; Maps.rank_of).
## Roasts by what ended the run, then by how it went. Since 0.5.11 (the user: 游戏能多一些梗) each
## killer has a list and the card picks one, and 硅谷's regular crowd have their own too (_roast).
const KILLER_ROASTS := {
	"deadline": ["被小组长催上线催没了", "延期申请还在审批", "Deadline 是第一生产力，也是第一杀手"],
	"layoff": ["被裁员通知带走，遣散费都没拿到"],
	"pie_boss": ["吃了老板画的饼，然后倒下了", "期权还有三年才兑现", "饼太大，噎着了"],
	"spaghetti": ["被屎山代码埋了"],
	"spaghetti_small": ["被屎山代码埋了"],
	"meeting": ["开会开死了", "这个会本可以是一封邮件"],
	"techdebt": ["被屎山代码埋了", "祖传代码，终于轮到你维护了"],
	"scope_change": ["需求又变了，人没了"],
	"incident": ["P0 事故，背锅下岗"],
	"server_elite": ["技术 VP 拍板上线，锅是你的", "rm -rf 之前没看目录", "回滚方案写在下周的计划里"],
	# 0.8.11: the four that had none.
	"pip": ["绩效打了 C，人先走了"],
	"juanwang": ["没卷过卷王经理"],
	"parachute_boss": ["空降高管带来了自己的人"],
	"ppt": ["战略总监的 PPT 还没翻完，人先没了"],
	"ai": ["被 AI 取代了，它还谢谢你的数据", "首席 AI 官说你的岗位可以优化", "输给了一个还在内测的模型"],
	"ai_clone": ["输给了 AI 的幻觉", "被一个不存在的东西打倒了"],
	# 硅谷's regular crowd (0.5.11; until then their kills fell through to the time lines).
	"ping": ["被消息红点淹没了", "未读 99+，人已下线"],
	"bug": ["被 Bug 咬死了", "修了一晚上 bug，人先崩了"],
	"mail": ["倒在了未读邮件堆里", "最后一封邮件：Re: 离职交接"],
	"ghost": ["被 404 幽灵带走了", "查无此人：404"],
	"server": ["周报没写完，人先交了", "被一摞周报压在了下面"],
	"outage": ["故障还没修好，人先下线了", "半夜被线上故障叫醒，再没睡着"],
	"small_req": ["只是一个小需求", "「就改一行」，改没了"],
	"traffic_flood": ["被 DDoS 打挂了", "请求太多，人先超时了"],
	# Each map's own versions of the ones above (.36).
	"annual_party": ["CEO 发布会听到一半，人先没了"],
	"zhongtai": ["被大中台压在了下面"],
	"zhongtai_small": ["被大中台压在了下面"],
	"monolith": ["被 CTO 推倒重写了"],
	"microservice": ["被微服务围殴"],
	"kpi": ["被 OKR 压垮了", "OKR 对齐了，人没了"],
	"sale_618": ["618 大促，人比服务器先宕"],
	"us_east_1": ["us-east-1 一挂，人也挂了"],
	# 伦敦's (.37).
	"scone_boss": ["被 HRBP 约谈带走了"],
	"gdpr": ["收到律师函，腿一软"],
	"committee": ["卡在总监的审批里，人先过期了"],
	"subcommittee": ["被委员会讨论没了"],
	"pub_invite": ["下班那杯酒喝多了"],
	"compliance": ["被合规流程压垮了"],
	"signal_failure": ["地铁信号故障，人也故障了"],
	"redundancy": ["被 CFO 一刀切掉了"],
	"eu_fine": ["被欧盟罚到破产"],
	"cctv": ["被监控拍下了最后一刻"],
	# 新加坡's (.38).
	"kaya_boss": ["新架构图里，找不到你了"],
	"forms": ["表格还没填完，人先没了"],
	"form_small": ["表格还没填完，人先没了"],
	"durian": ["被一颗榴莲砸倒了"],
	"fine_notice": ["被罚到破产"],
	"fine_officer": ["红灯时动了一下，罚没了"],
	"ep_expiry": ["准证到期，人也到期了"],
	"thunderstorm": ["被午后雷暴劈中"],
}
## By how long the run lasted (0.4.1: no win, so no lines about falling short of 10:00 — 倒在了 IPO
## 前夜, 就差最后几分钟 — and none about 下班): under EARLY_SECONDS, under 10:00, past it, and past
## ENDLESS_SECONDS (or the full hour).
const EARLY_ROASTS := ["试用期都没过", "入职第一天就被优化了"]
const MIDDLE_ROASTS := ["项目黄了，但经验还在", "再融一轮，下次撑更久"]
# Two lines named 上市敲钟 and the 10 minutes until 0.4.6 (the user: 10 min 这个也去掉吧 → 都推荐来).
const LONG_ROASTS := ["熬到期权能卖了", "比大多数创业公司活得都久", "建议把这段写进简历"]
const ENDLESS_ROASTS := ["老板都走了，你还在卷", "卷到最后的人，就是你", "通宵到天亮，工位就是家"]
const EARLY_SECONDS := 180.0
const ENDLESS_SECONDS := 1200.0
## The soco-st picture by how the run went (0.7.1, the user: 图都做; picture_for): the run so far
## (paused), the full hour or past ENDLESS_SECONDS, a boss's kill, the rest. Two of each where
## soco-st draws a man and a woman alike, taken in turn by the run's number: no job is said to be
## either.
const PICTURES := {
	"ongoing": ["end_working", "end_working_f"],
	"long": ["end_cheer"],
	"boss": ["end_boss"],
	"down": ["end_tired", "end_tired_f"],
}
## Shared from the pause screen, mid-run.
const ONGOING_ROASTS := ["还在搬砖，你能撑多久？", "人还在，项目也还在", "先截个图，万一待会儿没了"]


## Lays the card out for the run `game` just finished, or with `ongoing` for the run so far (the
## pause screen's 分享); capture() then renders it.
func build(game: Game, theme: Theme, ongoing: bool = false) -> void:
	build_from(facts_of(game, ongoing), theme, ongoing)


## What the card says about a run, read off `game`: build_from() lays it out. A run kept in 战绩
## (RunHistory, 0.8.17) gives the same from its summary, so its card can be made again later.
static func facts_of(game: Game, ongoing: bool = false) -> Dictionary:
	var best := _best_weapon(game)
	var killer := game.telemetry.last_hurt_by
	# Only the full hour ends without going down (0.4.1: no win before it).
	var survived := game.full_hour()
	return {
		"survived": survived, "day": game.run_day, "seconds": floori(game.elapsed), "job": game.player.job,
		"level": game.level, "card": game.rules.card, "rule": game.rules.rule, "kills": game.kills,
		"best": best, "best_evolved": best != "" and game.upgrades.is_evolved(best),
		"best_percent": roundi(100.0 * game.damage_by_source[best] / _total_damage(game)) if best != "" else 0,
		"killer": killer, "picture": picture_for(game, ongoing),
		"roast": ONGOING_ROASTS[randi() % ONGOING_ROASTS.size()] if ongoing else _roast(game.elapsed, survived, killer),
		"company": Companies.mine(), "company_rank": _company_rank(game, ongoing),
		"staff_rank": _staff_rank(game, ongoing),
	}


## Lays the card out from a run's `facts` (facts_of, or RunHistory.card_facts for a kept run).
func build_from(facts: Dictionary, theme: Theme, ongoing: bool = false) -> void:
	var survived: bool = facts["survived"]
	var level: int = facts["level"]
	size = SIZE
	transparent_bg = false
	render_target_update_mode = SubViewport.UPDATE_DISABLED
	# A yellow frame round a white card with the heavy ink outline.
	var background := ColorRect.new()
	background.color = Art.BRAND
	background.size = SIZE
	background.theme = theme
	add_child(background)
	_background = background
	var frame := MarginContainer.new()
	_frame = frame
	frame.size = SIZE
	for side in ["left", "right", "top", "bottom"]:
		frame.add_theme_constant_override("margin_" + side, 18 * SCALE)
	background.add_child(frame)
	# Spacing tightened in 0.6.1 (the user: 战绩图的下面没渲染完全): with a 凶手 row the card ran
	# 56px past the image's bottom and lost its bottom edge. Clock 64 → 56, the gaps a little smaller.
	var card := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, 3 * SCALE, 20 * SCALE, Vector4(18, 16, 18, 14) * SCALE))
	frame.add_child(card)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 0)
	card.add_child(column)

	# Unlike the screens' Latin kickers, the card's names the game in the player's language:
	# nothing else on the image does, and in Chinese 大厂幸存者 is the name people know it by (0.7.0;
	# 硅谷幸存者 until then).
	# With the day the run was (0.4.3, 今日局: everyone's run that day was drawn the same).
	# The logo's badge in front (0.5.8), as wide as it draws so the line stays centred.
	var masthead := HBoxContainer.new()
	masthead.alignment = BoxContainer.ALIGNMENT_CENTER
	masthead.add_theme_constant_override("separation", 6 * SCALE)
	column.add_child(masthead)
	var badge := UiKit.icon("logo_badge", 22 * SCALE)
	badge.custom_minimum_size.x = badge.custom_minimum_size.y * badge.texture.get_width() / badge.texture.get_height()
	masthead.add_child(badge)
	masthead.add_child(UiKit.kicker(tr("大厂幸存者").to_upper() + " · " + Daily.date_text(facts["day"]), Art.INK_MUTED, 11 * SCALE))
	column.add_child(UiKit.gap(6 * SCALE))
	var headline := HBoxContainer.new()
	headline.alignment = BoxContainer.ALIGNMENT_CENTER
	headline.add_theme_constant_override("separation", 8 * SCALE)
	column.add_child(headline)
	# The bell for the full hour; one that went down goes without (0.3.29–0.4.0 the 10:00 win had
	# it too, 敲钟上市！).
	if survived and not ongoing:
		headline.add_child(UiKit.icon("bell", 40 * SCALE))
	var headline_text := "还在搬砖…" if ongoing else "撑满 60 分钟！" if survived else "项目黄了…"
	headline.add_child(UiKit.label(headline_text, 32 * SCALE, "heavy"))

	column.add_child(UiKit.gap(6 * SCALE))
	# The clock with the run's picture beside it (0.7.1), as tall as the clock and its caption, so
	# the card grows no taller.
	var clock_row := HBoxContainer.new()
	clock_row.alignment = BoxContainer.ALIGNMENT_CENTER
	clock_row.add_theme_constant_override("separation", 14 * SCALE)
	column.add_child(clock_row)
	clock_row.add_child(UiKit.illustration(facts["picture"], 74 * SCALE))
	var clock_column := VBoxContainer.new()
	clock_column.add_theme_constant_override("separation", 0)
	clock_column.alignment = BoxContainer.ALIGNMENT_CENTER
	clock_row.add_child(clock_column)
	var seconds: int = facts["seconds"]
	clock_column.add_child(_centered(UiKit.label("%02d:%02d" % [floori(seconds / 60.0), seconds % 60], 56 * SCALE, "display")))
	# What the big clock is (0.4.1; 离上市还差 3:21 under 10:00 and 10:00 下班，又加班 2:10 past it
	# until then).
	clock_column.add_child(_centered(UiKit.label("存活时间", 13 * SCALE, "muted")))

	column.add_child(UiKit.gap(10 * SCALE))
	var grade_pill := UiKit.panel(UiKit.box(Art.INK, Color.TRANSPARENT, 0, UiKit.PILL, Vector4(16, 6, 16, 6) * SCALE))
	grade_pill.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var grade_row := HBoxContainer.new()
	grade_row.add_theme_constant_override("separation", 8 * SCALE)
	grade_pill.add_child(grade_row)
	# The job goes with the grade: 产品经理 职级 L5 (the facts row below has no room for a third).
	# Since 0.5.11 the grade's title stands in place of the word 职级: 程序员 资深 L12. The longest
	# pairs in English (Data Scientist · Financial Freedom) run past the card at 13, so they go a size
	# down.
	var job_name := tr(Jobs.data(facts["job"])["name"])
	var title_name := tr(Maps.title_of(level))
	var pill_size := (13 if (job_name + title_name).length() <= 26 else 11) * SCALE
	grade_row.add_child(_middle(UiKit.label(job_name, pill_size, "heavy", Art.PAPER)))
	grade_row.add_child(_middle(UiKit.label(title_name, pill_size, "body", Art.PAPER)))
	# The grade is the level since .33 (L12), so there is no separate "Lv" after it.
	grade_row.add_child(_middle(UiKit.label(grade(level), 20 * SCALE, "display", Art.BRAND)))
	column.add_child(grade_pill)
	# The player's company (0.9.0, Companies; the user: 给脉脉和小红书一个可讨论的话题), in its colour,
	# and where it stood that day once this run counted: 字节跳跳 · 今日大厂榜第 3. A kept run's card
	# (历史战绩) and one still going say the company alone.
	var company_name := Companies.name_of(str(facts.get("company", "")))
	if company_name != "":
		column.add_child(UiKit.gap(8 * SCALE))
		var company_row := HBoxContainer.new()
		company_row.alignment = BoxContainer.ALIGNMENT_CENTER
		company_row.add_theme_constant_override("separation", 6 * SCALE)
		column.add_child(company_row)
		var company_line := UiKit.label(company_name, 14 * SCALE, "heavy", Companies.color_of(facts["company"]))
		company_line.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		company_row.add_child(_middle(company_line))
		var company_rank := int(facts.get("company_rank", 0))
		if company_rank > 0:
			var rank_words := tr("今日大厂榜第 %d") % company_rank
			# And the player's place among their own (厂内榜, 0.10.0), with more than one of them.
			if int(facts.get("staff_rank", 0)) > 0:
				rank_words += " · " + tr("厂内第 %d") % int(facts["staff_rank"])
			var rank_line := UiKit.label(rank_words, 12 * SCALE, "strong", Art.INK_MUTED)
			rank_line.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			company_row.add_child(_middle(rank_line))
	# The run's 规则卡 and the day's 今日规则 (0.4.5, Rules).
	column.add_child(UiKit.gap(8 * SCALE))
	var rules_line := _centered(UiKit.label(Rules.summary_text(facts["card"], facts["rule"]), 12 * SCALE, "strong", Art.INK_MUTED))
	rules_line.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	column.add_child(rules_line)

	column.add_child(UiKit.gap(12 * SCALE))
	var fact_row := HBoxContainer.new()
	fact_row.add_theme_constant_override("separation", 8 * SCALE)
	column.add_child(fact_row)
	fact_row.add_child(_fact("击杀", UiKit.label(str(int(facts["kills"])), 20 * SCALE, "display")))
	var best: String = facts["best"]
	if best != "":
		var best_row := HBoxContainer.new()
		best_row.add_theme_constant_override("separation", 6 * SCALE)
		best_row.add_child(_middle(UiKit.label(Upgrades.weapon_name(best, facts["best_evolved"]), 15 * SCALE, "heavy")))
		best_row.add_child(_middle(UiKit.label("%d%%" % int(facts["best_percent"]), 13 * SCALE, "display", Art.INK_MUTED)))
		fact_row.add_child(_fact("最强武器", best_row))
	var killer: String = facts["killer"]
	if Spawner.ENEMY_TYPES.has(killer) and not ongoing:
		column.add_child(UiKit.gap(8 * SCALE))
		column.add_child(_culprit(Spawner.ENEMY_TYPES[killer], survived))

	column.add_child(UiKit.gap(10 * SCALE))
	var roast := UiKit.panel(UiKit.box(Art.BRAND_SOFT, Color.TRANSPARENT, 0, 12 * SCALE, Vector4(14, 10, 14, 10) * SCALE))
	var roast_text: String = facts["roast"]
	var roast_line := UiKit.label(tr("「%s」") % tr(roast_text), 14 * SCALE, "heavy")
	roast_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	roast_line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	roast.add_child(roast_line)
	column.add_child(roast)

	column.add_child(UiKit.filler())
	var rule := ColorRect.new()
	rule.color = Art.LINE
	rule.custom_minimum_size = Vector2(0, 2 * SCALE)
	column.add_child(rule)
	column.add_child(UiKit.gap(10 * SCALE))
	var footer := HBoxContainer.new()
	footer.add_theme_constant_override("separation", 12 * SCALE)
	column.add_child(footer)
	var qr_frame := UiKit.panel(UiKit.box(Art.PAPER, Art.INK, 2 * SCALE, 8 * SCALE, Vector4(4, 4, 4, 4) * SCALE))
	qr_frame.add_child(UiKit.icon("qr_share", 92 * SCALE))
	footer.add_child(qr_frame)
	var footer_text := VBoxContainer.new()
	footer_text.alignment = BoxContainer.ALIGNMENT_CENTER
	footer_text.add_theme_constant_override("separation", 2 * SCALE)
	footer_text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	footer.add_child(footer_text)
	footer_text.add_child(UiKit.label("扫码一起搬砖", 15 * SCALE, "heavy"))
	var address := UiKit.label("survivors.lab115.com", 12 * SCALE, "display", Art.INK_MUTED)
	address.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	footer_text.add_child(address)
	# Wraps: in English the line ran wider than the room next to the QR code and pushed the whole
	# card past the image's right edge.
	var tagline := UiKit.label("躲开 Bug、会议和 Deadline", 11 * SCALE, "muted")
	tagline.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	footer_text.add_child(tagline)


## Renders the card once and returns it. Waits for the containers to lay out first.
func capture() -> Image:
	await get_tree().process_frame
	await get_tree().process_frame
	# Still too tall for SIZE (a roast on two lines, long English names): the image grows to fit
	# rather than cutting the bottom off (0.6.1). The frame has already grown to its content; the
	# viewport and the yellow behind it follow.
	var needed := ceili(_frame.get_combined_minimum_size().y)
	if needed > size.y:
		size = Vector2i(SIZE.x, needed)
		_background.size = Vector2(size)
		_frame.size = Vector2(size)
		await get_tree().process_frame
	render_target_update_mode = SubViewport.UPDATE_ONCE
	await RenderingServer.frame_post_draw
	return get_texture().get_image()


static func grade(level: int) -> String:
	return Maps.rank_of(level)


## The soco-st picture for how the run went (PICTURES); the end screen shows it too.
static func picture_for(game: Game, ongoing: bool = false) -> String:
	return picture_of(game.elapsed, game.full_hour(), game.telemetry.last_hurt_by, game.runs_before, ongoing)


## The same from a run's numbers (a kept run's card, RunHistory): `turn` picks among the kind's
## pictures (Game.runs_before).
static func picture_of(elapsed: float, survived: bool, killer: String, turn: int, ongoing: bool = false) -> String:
	var kind := "down"
	if ongoing:
		kind = "ongoing"
	elif survived or elapsed >= ENDLESS_SECONDS:
		kind = "long"
	elif Spawner.ENEMY_TYPES.has(killer) and Spawner.ENEMY_TYPES[killer].get("elite", false):
		kind = "boss"
	var pictures: Array = PICTURES[kind]
	return pictures[turn % pictures.size()]


## The weapon that dealt the most damage this run, or "".
## Where the player's company stood once this run went on the boards (Leaderboard.last_company),
## 0 when it hasn't (still going, not sent, too short, no company).
static func _company_rank(game: Game, ongoing: bool) -> int:
	var standing := Leaderboard.last_company
	if ongoing or str(standing.get("run", "")) != game.run_id or str(standing.get("id", "")) != Companies.mine():
		return 0
	return int(standing.get("rank", 0))


## The player's place among their company's own once this run went on the boards (厂内榜, 0.10.0),
## 0 when it hasn't, when they're the only one there, or from a server that doesn't say.
static func _staff_rank(game: Game, ongoing: bool) -> int:
	if _company_rank(game, ongoing) <= 0 or int(Leaderboard.last_company.get("players", 0)) <= 1:
		return 0
	return int(Leaderboard.last_company.get("staff_rank", 0))


static func _best_weapon(game: Game) -> String:
	var best := ""
	for source: String in game.damage_by_source:
		if Upgrades.WEAPONS.has(source) and (best == "" or game.damage_by_source[source] > game.damage_by_source[best]):
			best = source
	return best


static func _total_damage(game: Game) -> float:
	var total := 0.0
	for amount: float in game.damage_by_source.values():
		total += amount
	return maxf(total, 1.0)


## A boss's lines alone; a regular enemy's (0.5.11) together with the ones for how long the run went,
## since most runs end on the crowd and 试用期都没过 should still come up.
static func _roast(elapsed: float, survived: bool, killer: String) -> String:
	var lines: Array = EARLY_ROASTS
	if survived or elapsed >= ENDLESS_SECONDS:
		lines = ENDLESS_ROASTS
	elif elapsed >= Game.TEN_MINUTES:
		lines = LONG_ROASTS
	elif elapsed >= EARLY_SECONDS:
		lines = MIDDLE_ROASTS
	if not survived and KILLER_ROASTS.has(killer):
		var boss: bool = Spawner.ENEMY_TYPES.has(killer) and Spawner.ENEMY_TYPES[killer].get("elite", false)
		lines = KILLER_ROASTS[killer] if boss else KILLER_ROASTS[killer] + lines
	return lines[randi() % lines.size()]


## A fact on cream: a small caption over its value.
func _fact(caption: String, value: Control) -> Control:
	var cell := UiKit.panel(UiKit.box(Art.PAPER_SOFT, Color.TRANSPARENT, 0, 12 * SCALE, Vector4(10, 8, 10, 10) * SCALE))
	cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 2 * SCALE)
	cell.add_child(stack)
	stack.add_child(UiKit.label(caption, 11 * SCALE, "muted"))
	stack.add_child(value)
	return cell


## Who ended the run (or, after the full hour, came closest), with its face on a pink disc.
func _culprit(data: Dictionary, survived: bool) -> Control:
	var cell := UiKit.panel(UiKit.box(Art.PAPER_SOFT, Color.TRANSPARENT, 0, 12 * SCALE, Vector4(10, 7, 10, 7) * SCALE))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10 * SCALE)
	cell.add_child(row)
	var face := UiKit.panel(UiKit.box(Art.PINK_LIGHT, Art.BOSS_RED, 2 * SCALE, UiKit.PILL))
	face.custom_minimum_size = Vector2.ONE * 36 * SCALE
	face.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var centre := CenterContainer.new()
	face.add_child(centre)
	centre.add_child(UiKit.icon(data["art"], 24 * SCALE))
	row.add_child(face)
	var text := VBoxContainer.new()
	text.add_theme_constant_override("separation", 0)
	text.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_child(text)
	text.add_child(UiKit.label("差点送走我的" if survived else "凶手", 11 * SCALE, "muted"))
	text.add_child(UiKit.label(data["name"], 15 * SCALE, "heavy"))
	return cell


func _centered(line: Label) -> Label:
	line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return line


func _middle(line: Label) -> Label:
	line.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	line.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return line
