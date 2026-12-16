class_name Leaderboard
extends RefCounted
## The clear-time leaderboards (.78, the user: 10:00 后不刷怪，直到清完所有怪才结束，然后加个排行榜，
## 列出最短通关时间; 玩家自己起昵称; 每张地图一个榜). A won run's time (Game.elapsed when the last
## enemy went down) goes on its map's board on the server (apps/survivors/nakama/modules/
## survivors.lua, through Cloud.call_rpc), shortest first, each player's best. Going on a board
## takes a 昵称 (the account's display name); a run won before there is one waits in `pending`
## until the player picks it on the result screen.
## From .96 (the user: 排行榜也拿出来，没完成也记入榜，只要超过 1min 都算; 下班也算) a run that wasn't
## won goes on too once it lasted MIN_SECONDS, under every clear, the longest first (the server
## keeps both on one board, see survivors.lua): one that died at the result screen, one given up
## from the pause screen (重新开始, 下班) right away when there's a 昵称, and not otherwise (there is
## no result screen to ask for one).
## 无尽模式 (Game.endless, 0.2.0) has boards of its own (the server's endless_<map>): every run that
## lasted MIN_SECONDS, ranked by how long, the longest first, each player's best; a record there is
## `cleared` when it lasted Game.TEN_MINUTES. The usual boards never see an endless run.
## Since 0.3.29 (the user: 只留一个模式，无尽模式去掉) every run goes on the server's survive_<map> boards
## (MODE): how long it lasted, the longest first, each player's best, `cleared` from 10:00 (won), from
## a minute on. The clear and 无尽 boards stay on the server, no longer shown or written.
## Every board also has one per job (0.3.7, the user: 排行榜支持每个职业排行，两个模式都是): a run goes on
## both (the server does it), and board() reads a job's when asked.
## Since 0.4.0 (the user: 排行榜 只有职业; 新开, with 局外成长 gone) a run goes on its job's board only,
## the server's job_<map>_<job> (MODE "job", scored as survive_'s), and every board read is a job's.
## The survive_ boards stay on the server, no longer shown or written by this client. The server must
## know MODE "job" before a client sends it: one that doesn't takes it as no mode (its clear boards).
## Since 0.4.3 (今日局, Daily; the user: 去掉职业榜; 总榜记每天最高的时间汇总加起来，这样每天玩的就高) a run
## goes on two boards (MODE "daily"): the day's (the server's daily_<map>, each player's best that
## day, started over at 00:00 UTC) and the total (total_<map>, each player's best of every day added
## up). A run counts for the day it started on (`day`). The job boards stay on the server, no longer
## shown or written.
## Since 0.9.0 (大厂榜, Companies; the user: 加一个「今日各厂平均存活」榜) a run comes with the player's
## company, and the server averages each company's players' best that day (BOARD_COMPANY, made
## from the day board; a player's company for a day is the one their first run that day came with).

## How long a run must last to go on a board: two minutes since 0.4.3 (the user: 卡一个最低门槛，低于的
## 不计入; the first boss comes then), on both boards; a minute .96–0.4.2 (a won run went on whatever).
const MIN_SECONDS := 120.0
## The boards every run goes on: 今日局's since 0.4.3 (BOARD_DAY and BOARD_TOTAL; the jobs' 0.4.0–0.4.2,
## survive_<map> and its jobs' 0.3.29-0.3.x).
const MODE := "daily"
## The boards to read (board()): the day's, and the days' bests added up; and since 0.5.3 (the
## user: 榜单加个昨天) the day before's, which the server keeps after the day's board starts over.
const BOARD_DAY := "daily"
const BOARD_YESTERDAY := "yesterday"
const BOARD_TOTAL := "total"
## The day's companies (0.9.0), each one's players' best that day averaged.
const BOARD_COMPANY := "company"

## What the server's errors mean, said to the player.
const ERRORS := {
	"length": "昵称要 2–12 个字",
	"characters": "昵称里有不能用的符号",
	"blocked": "这个昵称不能用，换一个吧",
	"no_name": "先起个昵称才能上榜",
	"taken": "已经有人叫这个了，换一个吧",
	"has_name": "已经起过昵称了，起了就不能改",
	"invalid": "没交上去，再试一次",
	"offline": "没连上云端，稍后再试",
	# A run from two days back or more (0.4.3): its day's board is long gone.
	"stale": "这一局太早了，榜已经换过了",
}

## The last run not on its board yet: {map, ms, job, run, cleared, mode, day}; empty when there is none.
static var pending := {}
## Where the last submitted run stands on the day's board (its player's best that day, 0 for a run
## from the day before, whose board has started over), 0 before. (last_job_rank, 0.3.7-0.3.x, went
## with the boards of every job; last_rank was the job board's 0.4.0–0.4.2.)
static var last_rank := 0
static var last_best_ms := 0
## And on the total (0.4.3): its rank and the player's days' bests added up.
static var last_total_rank := 0
static var last_total_ms := 0
## Where the player's company stood once the last submitted run counted (0.9.0): {run, id, rank,
## avg_ms, players, companies (how many are ranked), mine_ms (the player's best that day),
## staff_rank (0.10.0: the player's place among their company's own, 0 from a server before it)};
## empty before, for a run without a company, and for one from the day before.
static var last_company := {}


## Whether the boards can be reached at all: the cloud save is on and has signed in.
static func online() -> bool:
	var cloud := Cloud.shared()
	return cloud != null and cloud.status == Cloud.Status.SYNCED


static func has_name() -> bool:
	var cloud := Cloud.shared()
	return cloud != null and cloud.display_name != ""


## A run that ended, kept to submit when it counts (won, or lasted MIN_SECONDS; Game._end_run,
## Game._record_given_up); whether it does.
static func record_run(game: Game, cleared: bool) -> bool:
	last_rank = 0
	last_best_ms = 0
	last_total_rank = 0
	last_total_ms = 0
	last_company = {}
	if not cleared and game.elapsed < MIN_SECONDS:
		pending = {}
		return false
	pending = {"map": Maps.current_id, "ms": roundi(game.elapsed * 1000.0), "job": game.player.job,
		"run": game.run_id, "cleared": cleared, "day": game.run_day}
	# The player's company (0.9.0), when they have one: the server counts the run for it.
	if Companies.mine() != "":
		pending["company"] = Companies.mine()
	# A server before 0.3.29 takes "survive" as no mode, its clear board (where nothing is won any more).
	pending["mode"] = "endless" if game.endless else MODE
	return true


## Puts `pending` on its board. The server's answer ({ok, rank, best_ms} or {error}).
static func submit() -> Dictionary:
	if pending.is_empty():
		return {"error": "invalid"}
	var answer := await Cloud.shared().call_rpc("survivors_submit", pending)
	if answer.get("ok", false):
		# The day's board's rank and the player's best that day, then the total's (0.4.3).
		last_rank = int(answer.get("rank", 0))
		last_best_ms = int(answer.get("best_ms", 0))
		last_total_rank = int(answer.get("total_rank", 0))
		last_total_ms = int(answer.get("total_ms", 0))
		# The player's company's standing (0.9.0): a server before it says none.
		if int(answer.get("company_rank", 0)) > 0:
			last_company = {"run": str(pending.get("run", "")), "id": str(answer.get("company", "")),
				"rank": int(answer["company_rank"]), "avg_ms": int(answer.get("company_avg_ms", 0)),
				"players": int(answer.get("company_players", 0)), "companies": int(answer.get("companies", 0)),
				"mine_ms": last_best_ms, "staff_rank": int(answer.get("staff_rank", 0))}
		Telemetry.send_event("leaderboard", {"action": "submit", "map": pending["map"], "rank": last_rank, "mode": pending.get("mode", "normal")})
		pending = {}
	return answer


## Whether `name` would do as this player's 昵称 ({ok} or {error}: length, characters, blocked,
## taken), asked as they type it (.97). Nothing is kept.
static func check_name(name: String) -> Dictionary:
	return await Cloud.shared().call_rpc("survivors_name_check", {"name": name.strip_edges()})


## Sets the player's 昵称, once (.97: a second time is has_name); the server checks it (length,
## symbols, blocked words, and no one else has it, ignoring case and spaces).
static func set_name(name: String) -> Dictionary:
	var answer := await Cloud.shared().call_rpc("survivors_set_name", {"name": name.strip_edges()})
	if answer.get("ok", false):
		Cloud.shared().display_name = str(answer.get("name", ""))
	return answer


## A map's board, BOARD_DAY, BOARD_YESTERDAY or BOARD_TOTAL (0.4.3; a job's 0.4.0–0.4.2): {records:
## [{rank, user, name, ms, cleared, job, me}], me: {...} or null, name}. A total's `ms` is the days'
## bests added up.
static func board(map_id: String, which: String) -> Dictionary:
	if which == BOARD_COMPANY:
		# {companies: [{id, rank, avg_ms, players, top_name, top_ms}], mine, champion: {id, avg_ms,
		# players} or none}. A server before 0.9.0 takes the mode as its clear board and answers
		# with records and no `mine`: taken as none.
		var standings: Dictionary = await Cloud.shared().call_rpc("survivors_board", {"map": map_id, "mode": BOARD_COMPANY})
		if standings.has("error") or standings.has("mine"):
			return standings
		return {"error": "offline"}
	if which != BOARD_YESTERDAY:
		return await Cloud.shared().call_rpc("survivors_board", {"map": map_id, "mode": which})
	# Yesterday's is the day board asked for the day before (survivors.lua). A server from before
	# 0.5.3 doesn't know `day` and answers with today's, so an answer that doesn't say it's
	# yesterday's is taken as none.
	var answer: Dictionary = await Cloud.shared().call_rpc("survivors_board", {"map": map_id, "mode": BOARD_DAY, "day": "yesterday"})
	if answer.has("error") or answer.get("day", "") == "yesterday":
		return answer
	return {"error": "offline"}


## 厂内榜 (0.10.0, the user: 支持个公司内排名？): one company's players on today's day board, the
## longest first: {company, rank, avg_ms, players (the company's standing), records: [{rank, user,
## name, ms, me, avatar}] (the first 20), me: {...} when the player counts for it further down}.
## A server before 0.10.0 takes the mode as its clear board and answers without `company`: taken
## as none.
static func company_staff(map_id: String, company: String) -> Dictionary:
	var answer: Dictionary = await Cloud.shared().call_rpc("survivors_board", {"map": map_id, "mode": "company_staff", "company": company})
	if answer.has("error") or answer.has("company"):
		return answer
	return {"error": "offline"}


## The error said to the player.
static func error_text(answer: Dictionary) -> String:
	return ERRORS.get(str(answer.get("error", "offline")), ERRORS["offline"])


## 11:23.4: how long a run lasted, in milliseconds, as the boards show every record since 0.4.1
## (record_text until then put one that never reached 10:00 as 撑到 7:42).
static func time_text(milliseconds: int) -> String:
	var tenths := roundi(milliseconds / 100.0)
	return "%d:%02d.%d" % [floori(tenths / 600.0), floori(tenths / 10.0) % 60, tenths % 10]


## 3:12:45 (12:34 under an hour): the total's days added up (0.4.3), to the second.
static func total_text(milliseconds: int) -> String:
	var seconds := floori(milliseconds / 1000.0)
	if seconds < 3600:
		return "%d:%02d" % [floori(seconds / 60.0), seconds % 60]
	return "%d:%02d:%02d" % [floori(seconds / 3600.0), floori(seconds / 60.0) % 60, seconds % 60]
