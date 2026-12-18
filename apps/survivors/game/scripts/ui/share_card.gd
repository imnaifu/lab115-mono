class_name ShareCard
extends SubViewport
## The result image the end screen makes for sharing (Wordle's result grid is the model: the
## run at a glance, made to be posted): result, time, level as a job grade, the job played, kills,
## the best weapon, what ended the run, a roast line, and a QR code back to the game (?from=share, so the
## data can count who came from one). Drawn after the design canvas's 战绩图 board at twice its
## 360x640, laid out off screen and captured as an image; the web page shows it for long-press
## saving or the share sheet (export_presets.cfg's survivorsShare). Nothing is rewarded for
## sharing: WeChat bans that and can block the domain.
##
## Since 0.10.2 (the user: 图片改的酷炫点，吸引人竞争一点，把公司也加上) it reads as a match report
## rather than a report card: a band in the company's colour with its name in large type, the
## player's place on the day's board stamped on it, how the run did against the company's average,
## and a dare by the QR code (你能超过 12,340 分吗？). Since 0.11.0 the headline number is the score,
## how long the run lasted under it; a run kept from before has none and keeps its clock. The same facts make a few lines of text to paste
## where an image is a bother (text_of; the page's 复制文字).

const SIZE := Vector2i(720, 1280)
## Where the pasted text sends people (?from=text, counted apart from the image's QR code).
const TEXT_LINK := "https://survivors.lab115.com/?from=text"
## A band this light gets ink on it, a darker one paper (the companies' colours run both ways).
const LIGHT_BAND := 0.6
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
## By how long the run lasted: under EARLY_SECONDS, short of the ten minutes, and all of them (with
## the lines for past twenty minutes 0.4.1–0.10.11 but the one about a whole night).
## 入职 %s就被裁了 says how long the run lasted (0.12.1, the user: 这里不用第一天，用具体时间; 入职第一天
## 就被优化了 until then, which said 被优化 again under the headline 被优化了…).
const EARLY_ROASTS := ["试用期都没过", "入职 %s就被裁了"]
# 大厂 words since 0.12.1 (项目黄了 and 再融一轮 were the startup's, before the 大厂 rename).
const MIDDLE_ROASTS := ["被裁了，但经验还在", "更新下简历，下次撑更久"]
# Two lines named 上市敲钟 and the 10 minutes until 0.4.6 (the user: 10 min 这个也去掉吧 → 都推荐来).
## A run left before the ten minutes were over (早退, 0.12.1).
const LEFT_EARLY_ROASTS := ["早退一时爽，绩效火葬场", "工位还热着，人先溜了"]
const FULL_ROASTS := ["熬到期权能卖了", "比大多数创业公司活得都久", "建议把这段写进简历", "老板都走了，你还在卷", "卷到最后的人，就是你"]
const EARLY_SECONDS := 180.0
## The soco-st picture by how the run went (0.7.1, the user: 图都做; picture_for): the run so far
## (paused), the ten minutes lasted, a boss's kill, the rest. Two of each where
## soco-st draws a man and a woman alike, taken in turn by the run's number: no job is said to be
## either.
const PICTURES := {
	"ongoing": ["end_working", "end_working_f"],
	"long": ["end_cheer"],
	"boss": ["end_boss"],
	"down": ["end_tired", "end_tired_f"],
}
## Shared from the pause screen, mid-run.
const ONGOING_ROASTS := ["还在搬砖，你能拿多少分？", "人还在，项目也还在", "先截个图，万一待会儿没了"]


## Lays the card out for the run `game` just finished, or with `ongoing` for the run so far (the
## pause screen's 分享); capture() then renders it.
func build(game: Game, theme: Theme, ongoing: bool = false) -> void:
	build_from(facts_of(game, ongoing), theme, ongoing)


## What the card says about a run, read off `game`: build_from() lays it out. A run kept in 战绩
## (RunHistory, 0.8.17) gives the same from its summary, so its card can be made again later.
static func facts_of(game: Game, ongoing: bool = false) -> Dictionary:
	var best := _best_weapon(game)
	var killer := game.telemetry.last_hurt_by
	# Lasted the ten minutes, whichever way it ended after (0.12.0); `ending` says which
	# (RunHistory.ENDINGS, 0.12.1).
	var survived := game.lasted_shift()
	var ending := game.ending()
	var standing := _company_standing(game, ongoing)
	return {
		"survived": survived, "ending": ending, "day": game.run_day, "seconds": floori(game.elapsed), "job": game.player.job,
		"level": game.level, "card": game.rules.card, "day_weapon": game.day_weapon, "score": game.score, "kills": game.kills,
		"best": best, "best_evolved": best != "" and game.upgrades.is_evolved(best),
		"best_percent": roundi(100.0 * game.damage_by_source[best] / _total_damage(game)) if best != "" else 0,
		"killer": killer, "picture": picture_for(game, ongoing),
		"roast": ONGOING_ROASTS[randi() % ONGOING_ROASTS.size()] if ongoing else _roast(game.elapsed, survived, killer, ending),
		"company": Companies.mine(), "company_rank": int(standing.get("rank", 0)),
		# 0.10.2: the player's own place that day, and the run against the company's average.
		"rank": _rank(game, ongoing), "company_players": int(standing.get("players", 0)),
		"company_delta": game.score - int(standing.get("avg_score", 0)),
		"staff_rank": _staff_rank(standing),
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
	column.add_child(UiKit.gap(8 * SCALE))
	# Who this is, as a band across the card (0.10.2): the company's name large on its colour, the
	# job and grade under it. Until then the company was a small line under an ink pill and easy
	# to miss. Without a company the band is ink and says the job and grade alone.
	var company_id := str(facts.get("company", ""))
	var company_name := Companies.name_of(company_id)
	var rank := int(facts.get("rank", 0))
	var band_color := Companies.color_of(company_id) if company_name != "" else Art.INK
	var on_band := Art.INK if band_color.get_luminance() > LIGHT_BAND else Art.PAPER
	var band := UiKit.panel(UiKit.box(band_color, Art.INK, 3 * SCALE, 16 * SCALE, Vector4(16, 10, 16, 12) * SCALE))
	column.add_child(band)
	var band_row := HBoxContainer.new()
	band_row.add_theme_constant_override("separation", 10 * SCALE)
	band.add_child(band_row)
	var identity := VBoxContainer.new()
	identity.add_theme_constant_override("separation", 0)
	identity.alignment = BoxContainer.ALIGNMENT_CENTER
	identity.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	band_row.add_child(identity)
	# The card is 270 wide inside its padding on the 360 board; the stamp takes 98 of the band's.
	var identity_width := (146.0 if rank > 0 else 244.0) * SCALE
	if company_name != "":
		var company_line := UiKit.label(company_name, 28 * SCALE, "heavy", on_band)
		company_line.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		UiKit.shrink_within(company_line, identity_width, 15 * SCALE)
		if rank <= 0:
			company_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		identity.add_child(company_line)
	# 程序员 资深 L12: the grade is the level since .33, its title in place of the word 职级 since
	# 0.5.11. One line, a size down when the pair runs long (Data Scientist · Financial Freedom).
	var job_name := tr(Jobs.data(facts["job"])["name"])
	var title_name := tr(Maps.title_of(level))
	var grade_row := HBoxContainer.new()
	grade_row.add_theme_constant_override("separation", 6 * SCALE)
	if rank <= 0:
		grade_row.alignment = BoxContainer.ALIGNMENT_CENTER
	identity.add_child(grade_row)
	var long_pair := (job_name + title_name).length() > (12 if rank > 0 else 26)
	var grade_size := (11 if long_pair else 13 if company_name != "" else 15) * SCALE
	grade_row.add_child(_middle(UiKit.label(job_name, grade_size, "heavy", on_band)))
	grade_row.add_child(_middle(UiKit.label(title_name, grade_size, "body", on_band)))
	grade_row.add_child(_middle(UiKit.label(grade(level), grade_size + 5 * SCALE, "display", Art.BRAND if band_color == Art.INK else on_band)))
	# The player's place that day, stamped on the band askew like a seal (0.10.2): the one number
	# somebody else can beat. A plain Control holds its room, since a container would set the
	# stamp straight again.
	if rank > 0:
		var stamp_size := Vector2(88, 58) * SCALE
		var holder := Control.new()
		holder.custom_minimum_size = stamp_size
		holder.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		band_row.add_child(holder)
		var stamp := UiKit.panel(UiKit.box(Art.PAPER, Art.BOSS_RED, 3 * SCALE, 12 * SCALE))
		stamp.size = stamp_size
		stamp.pivot_offset = stamp_size / 2.0
		stamp.rotation = deg_to_rad(-7.0)
		holder.add_child(stamp)
		var stamp_text := VBoxContainer.new()
		stamp_text.alignment = BoxContainer.ALIGNMENT_CENTER
		stamp_text.add_theme_constant_override("separation", -2 * SCALE)
		stamp.add_child(stamp_text)
		stamp_text.add_child(_centered(UiKit.label("今日榜", 11 * SCALE, "heavy", Art.BOSS_RED)))
		var place := _centered(UiKit.label(tr("第 %d 名") % rank, 22 * SCALE, "heavy", Art.BOSS_RED))
		place.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		# 第 104 名 at full size runs over the stamp's edge.
		UiKit.shrink_within(place, stamp_size.x - 14 * SCALE, 13 * SCALE)
		stamp_text.add_child(place)

	column.add_child(UiKit.gap(8 * SCALE))
	var headline := HBoxContainer.new()
	headline.alignment = BoxContainer.ALIGNMENT_CENTER
	headline.add_theme_constant_override("separation", 8 * SCALE)
	column.add_child(headline)
	# The bell for a run that lasted its ten minutes; one that went down before goes without.
	if survived and not ongoing:
		headline.add_child(UiKit.icon("bell", 32 * SCALE))
	var headline_text := tr("还在搬砖…") if ongoing else headline_of(str(facts.get("ending", "laid_off")), int(facts["seconds"]))
	# 32 until 0.10.2: the number under it is the card's headline now.
	var headline_label := UiKit.label(headline_text, 24 * SCALE, "heavy")
	headline_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	headline.add_child(headline_label)

	column.add_child(UiKit.gap(2 * SCALE))
	# The score with the run's picture beside it (0.7.1), as tall as the number and its caption, so
	# the card grows no taller. 56 → 64 in 0.10.2.
	var clock_row := HBoxContainer.new()
	clock_row.alignment = BoxContainer.ALIGNMENT_CENTER
	clock_row.add_theme_constant_override("separation", 12 * SCALE)
	column.add_child(clock_row)
	var picture := UiKit.illustration(facts["picture"], 74 * SCALE)
	clock_row.add_child(picture)
	var clock_column := VBoxContainer.new()
	clock_column.add_theme_constant_override("separation", -4 * SCALE)
	clock_column.alignment = BoxContainer.ALIGNMENT_CENTER
	clock_row.add_child(clock_column)
	# A run kept from before 0.11.0 has no score (RunHistory.score_of): its clock, as it was made.
	var clock := clock_text(facts["seconds"])
	var points := int(facts.get("score", -1))
	var score_shown := Leaderboard.score_text(points)
	var headline_number := _centered(UiKit.label(score_shown if points >= 0 else clock, 64 * SCALE, "display"))
	headline_number.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	# 12,340 is wider than 07:42: what the picture leaves of the card's 286 inside its padding (the
	# pictures differ: the three cheering one is wide).
	UiKit.shrink_within(headline_number, (286.0 - 12.0) * SCALE - picture.custom_minimum_size.x, 34 * SCALE)
	clock_column.add_child(headline_number)
	var number_caption := _centered(UiKit.label(tr("分 · 撑了 %s") % clock if points >= 0 else tr("存活时间"), 13 * SCALE, "muted"))
	number_caption.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	clock_column.add_child(number_caption)

	# The company's day (0.9.0's 今日大厂榜第 3, a grey line until 0.10.2): where it stands, and this
	# run against its average, the part a colleague will want to answer. A kept run's card
	# (历史战绩) and one still going have neither.
	var company_rank := int(facts.get("company_rank", 0))
	if company_name != "" and company_rank > 0:
		column.add_child(UiKit.gap(6 * SCALE))
		var company_row := HBoxContainer.new()
		company_row.add_theme_constant_override("separation", 8 * SCALE)
		column.add_child(company_row)
		# 第 2 名 with the player's place among their own after it (厂内榜, 0.10.0: 厂内第 3), which
		# was the end of the grey line this cell replaced. A size down when the two run past the cell.
		var place_row := HBoxContainer.new()
		place_row.add_theme_constant_override("separation", 6 * SCALE)
		var company_place := UiKit.label(tr("第 %d 名") % company_rank, 18 * SCALE, "heavy")
		company_place.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
		place_row.add_child(_middle(company_place))
		if int(facts.get("staff_rank", 0)) > 0:
			var staff_place := UiKit.label(tr("厂内第 %d") % int(facts["staff_rank"]), 12 * SCALE, "strong", Art.INK_MUTED)
			staff_place.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			# A cell is 120 wide inside its padding on the 360 board.
			UiKit.shrink_within(staff_place, 120.0 * SCALE - UiKit.text_width(company_place) - 6 * SCALE, 9 * SCALE)
			place_row.add_child(_middle(staff_place))
		company_row.add_child(_fact("今日大厂榜", place_row))
		if int(facts.get("company_players", 0)) > 1:
			var ahead := int(facts.get("company_delta", 0))
			var delta := UiKit.label(("+" if ahead >= 0 else "−") + Leaderboard.score_text(absi(ahead)),
				20 * SCALE, "display", Art.GREEN_INK if ahead >= 0 else Art.BOSS_RED)
			delta.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
			company_row.add_child(_fact("比公司平均" if ahead >= 0 else "拖了公司后腿", delta))
		else:
			company_row.add_child(_fact("全厂就你一个", UiKit.label("平均全靠你", 15 * SCALE, "heavy")))

	column.add_child(UiKit.gap(8 * SCALE))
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
		# 差点送走我的 after a run that didn't go down (left, or ran out its time): one that went down
		# in 加班 has its 凶手 as any other.
		column.add_child(_culprit(Spawner.ENEMY_TYPES[killer], not ended_down(str(facts.get("ending", "laid_off")))))

	column.add_child(UiKit.gap(10 * SCALE))
	var roast := UiKit.panel(UiKit.box(Art.BRAND_SOFT, Color.TRANSPARENT, 0, 12 * SCALE, Vector4(14, 10, 14, 10) * SCALE))
	var roast_text: String = facts["roast"]
	var roast_line := UiKit.label(tr("「%s」") % tr(roast_text), 14 * SCALE, "heavy")
	roast_line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	roast_line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	roast.add_child(roast_line)
	column.add_child(roast)

	# Room over the rule when the card has grown to its content and the filler has none to give.
	column.add_child(UiKit.gap(8 * SCALE))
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
	# A dare in place of 扫码一起搬砖 (0.10.2): the score to beat, said to whoever is looking at the
	# image. A run still going keeps the old line: its score isn't final.
	var dare_text := tr("你能超过 %s 分吗？") % score_shown if points >= 0 else tr("你能撑过 %s 吗？") % clock
	var dare := UiKit.label(tr("扫码一起搬砖") if ongoing else dare_text, 16 * SCALE, "heavy")
	dare.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	dare.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	footer_text.add_child(dare)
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
	# A run left early is tired, not beaten by whatever touched it last (0.12.1).
	var killer := "" if game.ending() == "left_early" else game.telemetry.last_hurt_by
	return picture_of(game.lasted_shift(), killer, game.runs_before, ongoing)


## The card's headline for a run that ended (RunHistory.ENDINGS, 0.12.1): 被优化了… for one laid off
## (the user: 被裁不是项目黄了吧 → 用被优化了吧; 项目黄了… from the startup days until then),
## 早退了… for one left early, how long 加班 lasted for one down there (0.12.0: 加班 2:34), 下班了！
## for one clocked out, 通宵了！ for one that ran out its time.
static func headline_of(ending: String, seconds: int) -> String:
	match ending:
		"left_early":
			return TranslationServer.translate("早退了…")
		"burned_out":
			return TranslationServer.translate("加班 %s") % clock_text(maxi(0, seconds - int(Game.SHIFT_SECONDS)))
		"clocked_out", "win":
			return TranslationServer.translate("下班了！")
		"all_nighter":
			return TranslationServer.translate("通宵了！")
	return TranslationServer.translate("被优化了…")


## Whether a run of `ending` went down (laid off, or down in 加班), so has a 凶手 rather than whoever
## came closest.
static func ended_down(ending: String) -> bool:
	return ending == "laid_off" or ending == "burned_out"


## The same from a run's numbers (a kept run's card, RunHistory): `turn` picks among the kind's
## pictures (Game.runs_before).
static func picture_of(survived: bool, killer: String, turn: int, ongoing: bool = false) -> String:
	var kind := "down"
	if ongoing:
		kind = "ongoing"
	elif survived:
		kind = "long"
	elif Spawner.ENEMY_TYPES.has(killer) and Spawner.ENEMY_TYPES[killer].get("elite", false):
		kind = "boss"
	var pictures: Array = PICTURES[kind]
	return pictures[turn % pictures.size()]


## The weapon that dealt the most damage this run, or "".
## Where the player's company stood once this run went on the boards (Leaderboard.last_company),
## 0 when it hasn't (still going, not sent, too short, no company).
## What the server said of the player's company when this run was sent (Leaderboard.last_company),
## {} for a run still going, one that wasn't sent, or a company changed since.
static func _company_standing(game: Game, ongoing: bool) -> Dictionary:
	var standing := Leaderboard.last_company
	if ongoing or str(standing.get("run", "")) != game.run_id or str(standing.get("id", "")) != Companies.mine():
		return {}
	return standing


## The player's place on the day's board, when this run is the one holding it: the board keeps a
## player's best of the day, so after a lower score the place belongs to an earlier run and the
## card, which shows this run's, doesn't claim it. 0 for none.
static func _rank(game: Game, ongoing: bool) -> int:
	if ongoing or Leaderboard.last_rank <= 0:
		return 0
	return Leaderboard.last_rank if game.score >= Leaderboard.last_best_score else 0


## 07:42, the card's clock.
static func clock_text(seconds: int) -> String:
	return "%02d:%02d" % [floori(seconds / 60.0), seconds % 60]


## The run in a few lines to paste into a chat (0.10.2, the user: 分享支持图片和文字): the day, who
## scored what and where that put them, and a dare with the link. A run kept from before 0.11.0
## has no score: how long it lasted.
static func text_of(facts: Dictionary, ongoing: bool = false) -> String:
	var who := TranslationServer.translate(Jobs.data(facts["job"])["name"])
	var company_name := Companies.name_of(str(facts.get("company", "")))
	if company_name != "":
		who = company_name + " " + who
	var points := int(facts.get("score", -1))
	var result: String = TranslationServer.translate("%s，已经拿了 %s 分" if ongoing else "%s，拿了 %s 分") % [who, Leaderboard.score_text(points)] \
		if points >= 0 else TranslationServer.translate("%s，撑了 %s") % [who, clock_text(int(facts["seconds"]))]
	if int(facts.get("rank", 0)) > 0:
		result += TranslationServer.translate("，今日第 %d 名") % int(facts["rank"])
	return "\n".join([
		TranslationServer.translate("大厂幸存者") + " · " + Daily.date_text(facts["day"]),
		result,
		TranslationServer.translate("你能超过我吗？") + " " + TEXT_LINK,
	])


## The player's place among their company's own once this run went on the boards (厂内榜, 0.10.0),
## 0 when it hasn't, when they're the only one there, or from a server that doesn't say.
static func _staff_rank(standing: Dictionary) -> int:
	if int(standing.get("rank", 0)) <= 0 or int(standing.get("players", 0)) <= 1:
		return 0
	return int(standing.get("staff_rank", 0))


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
static func _roast(elapsed: float, survived: bool, killer: String, ending: String = "") -> String:
	if ending == "left_early":
		return LEFT_EARLY_ROASTS[randi() % LEFT_EARLY_ROASTS.size()]
	var lines: Array = EARLY_ROASTS
	if survived:
		lines = FULL_ROASTS
	elif elapsed >= EARLY_SECONDS:
		lines = MIDDLE_ROASTS
	if not survived and KILLER_ROASTS.has(killer):
		var boss: bool = Spawner.ENEMY_TYPES.has(killer) and Spawner.ENEMY_TYPES[killer].get("elite", false)
		lines = KILLER_ROASTS[killer] if boss else KILLER_ROASTS[killer] + lines
	var line: String = lines[randi() % lines.size()]
	# One with the time in it comes out translated here (the card's tr finds no key for it after and
	# leaves it as it is).
	if line.contains("%s"):
		var whole := floori(elapsed)
		var lasted := TranslationServer.translate("%d 分 %d 秒") % [floori(whole / 60.0), whole % 60] if whole >= 60 \
			else TranslationServer.translate("%d 秒") % whole
		return TranslationServer.translate(line) % lasted
	return line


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


## Who ended the run (or, after one that ended by itself, came closest), with its face on a pink disc.
func _culprit(data: Dictionary, ended_itself: bool) -> Control:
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
	text.add_child(UiKit.label("差点送走我的" if ended_itself else "凶手", 11 * SCALE, "muted"))
	text.add_child(UiKit.label(data["name"], 15 * SCALE, "heavy"))
	return cell


func _centered(line: Label) -> Label:
	line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return line


func _middle(line: Label) -> Label:
	line.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	line.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return line
