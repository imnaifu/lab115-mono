--[[
硅谷幸存者's server side (.78, the user: 加个排行榜，列出最短通关时间; 玩家自己起昵称; 每张地图一个榜).

A run is won by clearing the floor after 10:00 (game/DESIGN.md 2.1); its time, from the start to
the last enemy down, goes on its map's board, shortest first, best per player. From .96 (the user:
没完成也记入榜，只要超过 1min 都算) a run that wasn't won goes on too once it lasted a minute, under
every clear, the longest first: its score is SURVIVED_FROM minus how long it lasted, so one board
kept ascending still ranks every clear (10:00-30:00) above every other run. Everything goes
through the RPCs below, so the boards are authoritative: a client can't write a record itself.

无尽模式 (0.2.0, the user: 改成无尽模式，新加，原来的模式不动) has a board of its own per map,
endless_<map>: the score is how long the run lasted (1:00-60:00), the longest first, best per
player; a record there is `cleared` when it lasted 10:00. A call with mode "endless" goes to it;
without one (every client before 0.2.0) to the clear board, as before.

One mode since 0.3.29 (the user: 十分钟后怪继续刷 → 只留一个模式，无尽模式去掉): a run is won at 10:00
and goes on until the player goes down (an hour at most), so a clear has no time any more. Its
board per map is survive_<map>, mode "survive": scored like 无尽模式's (how long, the longest first,
`cleared` from 10:00). The clear and endless boards stay as they were; a client before 0.3.29 still
writes to them.

Every board also has one per job (0.3.7, the user: 排行榜支持每个职业排行，两个模式都是): <board>_<job>,
e.g. clear_sv_pm, endless_sv_coder, kept the same way (each player's best with that job). A run goes
on its board and its job's; a board call with `job` reads the job's. A board keeps one record a
player, so the job boards can't be made out of the boards as they were: at the first start with
them (backfill_job_boards, once, guarded by a storage object) every record on a board was copied to
its job's board, which gives each player their best run on the job they made it with; their best
with any other job before then is lost.

Only the jobs' boards from 0.4.0 (the user: 排行榜 只有职业, new ones, with the game's 局外成长 gone so
every run starts the same): mode "job" has no board of every job, only job_<map>_<job>, scored like
survive_'s (how long, the longest first, `cleared` from 10:00). A submit goes on its job's board
alone and its `rank` is the rank there (job_rank the same); a board call with mode "job" must name
a job. Everything else stays as it was: a client before 0.4.0 still writes survive_ and its jobs'.
Deploy this before a 0.4.0 client: a server without mode "job" takes it as no mode (the clear boards).

今日局 from 0.4.3 (the user: 每天去取个随机种子，然后去随机一些东西; 每局都是今日局; 去掉职业榜; 总榜记每天
最高的时间汇总加起来，这样每天玩的就高). The day is the UTC one, as a number of days since 1970-01-01;
the game seeds a day's runs from it alone (the user: 直接用 utc 时间戳，不用服务), so the server hands out
no seed. A run goes on the boards from two minutes on (DAILY_MIN_MS; the user: 卡一个最低门槛，
低于的不计入). Mode "daily" has two boards a map and none a job: daily_<map>, how long, the
longest first, each player's best that day, started over every day at 00:00 UTC (Nakama's reset);
and total_<map>, each player's best of every day added up (operator incr): a run longer than the
player's best that day adds the difference, so playing every day ranks high. Each player's best per
map and day is kept in the storage collection daily_best (owned by its player, permission 0/0),
written against the version read, so two runs sent at once can't both add the same minutes. A run
counts for the day it was started (`day`, the game's): that day or the one before (a run past
midnight, or one held back until the player picked a 昵称); one from the day before goes on the
total only, its day's board having started over. The job boards stay, no longer written by a 0.4.3
client.

  survivors_set_name    {name}                    -> {ok, name} | {error}
  survivors_set_avatar  {avatar}                  -> {ok} | {error}   (0.8.0)
  survivors_submit      {map, ms, job, run, cleared, mode} -> {ok, rank, job_rank, best_ms, best_cleared} | {error}
                        mode "daily": {map, ms, job, run, day, mode} -> {ok, rank, best_ms, total_rank, total_ms} | {error}
  survivors_board       {map, mode, job}          -> {records: [...], me: {...}|null, name}
                        (mode "daily" or "total": no job; mode "daily" with day "yesterday", 0.5.3:
                        the day before's board, the answer saying day = "yesterday")

`cleared` missing counts as true (a client before .96 sent clears only). A record comes back with
`ms` (the clear time, or how long the run lasted) and `cleared`.

工牌 from 0.8.0 (the user: 自选个头像，然后用工牌的形式展示): each player's face is a short code the
game puts together ("n1:" and twelve small numbers, the parts picked), kept in the account's own
avatar field, set through survivors_set_avatar (Nakama's account update stays turned away, below),
and every board row comes with its owner's as `avatar` ("" for none; the game then makes one from
the account id). The server only checks the code's form; the game draws it.
  survivors_name_check  {name}                    -> {ok} | {error}
  survivors_feedback    {text, where, context}    -> {ok} | {error}

大厂榜 from 0.9.0 (the user: 公司对抗榜 … 加一个「今日各厂平均存活」榜): a player says which company
they're at (one of COMPANIES, the map's parody 大厂 and two more), and a 今日局 run comes with it
(`company`). Their company that day is the one their first run of the day to count came with, kept
beside their best that day (daily_best), so moving to the leading company in the evening moves
nothing; it goes on their record on the day board (metadata.company). The company board is made
from the day board when asked for (survivors_board with mode "company", with day "yesterday" the
day before's): each player's best that day, averaged per company, the longest average first, and
kept COMPANY_CACHE_MS so a busy page isn't a walk through the day board each time. A run without a
company (a client before 0.9.0, a player who picked none) counts for none.

  survivors_submit      mode "daily", + company   -> + {company, company_rank, company_avg_ms,
                                                       company_players, companies, staff_rank}
  survivors_board       {map, mode: "company", day} -> {companies: [{id, rank, avg_ms, players,
                        top_name, top_ms}], mine, champion: {id, avg_ms, players} | nil, day}

厂内榜 from 0.10.0 (the user: 支持个公司内排名？): one company's own players on today's day board,
any company's, from the same walk through the day board that makes the company board (so as old
as it, COMPANY_CACHE_MS at most): the longest COMPANY_STAFF, and the player's own place when they
count for that company and are further down. A run's answer says the player's place in theirs.

  survivors_board       {map, mode: "company_staff", company} -> {company, rank, avg_ms, players,
                        records: [{rank, user, name, ms, me, avatar}], me: {...} | nil}

分数榜 from 0.11.0 (the user: 改成最多 10min，排行用分数，分数由击杀怪决定; 总榜改成历史最高): a run lasted ten
minutes at most (half an hour since 0.12.0's 加班, SCORE_MAX_MS) and is ranked by its score, what the enemies it killed are worth (the game counts
it). Mode "score" has two boards a map: score_day_<map>, each player's best that day, started over
at 00:00 UTC, and score_best_<map>, each player's best ever (mode "score_best" to read it). A run
still counts from two minutes on and for the day it was started; one from the day before goes on
the best alone. The company a player's runs count for that day is kept in daily_company, as
daily_best did. The companies' and a company's own boards come from the score board when asked for
with board = "score" (avg_score, top_score and score in place of avg_ms, top_ms and ms). The boards
ranking how long (daily_, total_) stay for a page still on an older build, and are no longer shown.
Deploy this before a 0.11.0 client: a server without mode "score" takes it as no mode; and before a
0.12.0 one: a server from 0.11.0 turns down a run past ten minutes.

  survivors_submit      mode "score": {map, score, ms, job, run, day, company} -> {ok, rank, best_score,
                        total_rank, total_score, company, company_rank, company_avg_score,
                        company_players, companies, staff_rank} | {error}
  survivors_board       mode "score" (with day "yesterday" too) or "score_best": rows with `score`
                        {map, mode: "company", board: "score", day} and
                        {map, mode: "company_staff", board: "score", company}: as before, in scores

Names are the account's display name. From .97 (the user: 去掉改昵称逻辑，新建昵称需要全局唯一，输入的
时候校验) a player picks one once and keeps it, and no two players share one, ignoring case and
spaces (name_key): survivors_name_check answers as the player types, survivors_set_name checks
again and claims the name in the storage collection names (key name_key, owned by the system
user, written only if it isn't there, so of two players taking a name at once one gets it). A
name picked before .97 has no claim, so the users table is looked at too. 举报 (.78-.96, three
reports hid a name as 匿名员工 until it was changed) is gone with changing names (the user: 去掉);
the storage collection name_reports it filled is left as it was.

提意见 (.94, the user picked R4 of the money plan: 游戏内「提意见」入口): what a player types goes
into the storage collection feedback, one object per message, owned by its player but readable and
writable by no client (permission 0/0), so it is read in the console only (Storage → feedback). A
player sends at most FEEDBACK_PER_DAY a day (UTC), counted in feedback_quota. When the cloud save's
deletion becomes a real one (before the App), these go with the account.
]]

local nk = require("nakama")

local MAPS = { sv = true, ldn = true, sea = true, sg = true, bj = true }
local JOBS = { coder = true, pm = true, designer = true, ops = true, data_scientist = true }
-- A clear can't come before 10:00 (nothing is won earlier) and one past 30:00 is no time worth ranking.
local MIN_MS = 600000
local MAX_MS = 1800000
-- A run not won counts from a minute on (.96), as SURVIVED_FROM - its length: 8,200,000-9,940,000,
-- all above any clear's score, the longer the lower.
local SURVIVE_MIN_MS = 60000
local SURVIVED_FROM = 10000000
-- 无尽模式 (0.2.0): an endless run can't be scored past this (an hour: the game ends one there, from
-- 0.3.0), and is `cleared` from MIN_MS on.
local ENDLESS_MAX_MS = 3600000
local BOARD_SIZE = 50
local NAME_MIN = 2
local NAME_MAX = 12
local HIDDEN_NAME = "匿名员工"
local SYSTEM_USER = "00000000-0000-0000-0000-000000000000"
local FEEDBACK_MIN = 2
local FEEDBACK_MAX = 500
local FEEDBACK_PER_DAY = 5
-- What the game says about itself with a message (Hud._send_feedback), each cut to this many bytes.
local FEEDBACK_CONTEXT = { version = 8, lang = 4, device = 24, screen = 16, map = 8, job = 16, runs = 8 }
local FEEDBACK_WHERE = { settings = true, ["end"] = true }
-- Not allowed in a name (lower-cased, as parts of it): pretending to be the game, and the
-- commonest abuse; nothing short enough to sit inside ordinary names (sb, dick). Reports catch the rest.
local BLOCKED = {
  "官方", "管理员", "客服", "系统", "admin", "official", "moderator", "匿名员工",
  "傻逼", "傻b", "煞笔", "操你", "草你", "妈的", "尼玛", "你妈", "去死",
  "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "pussy",
  "法轮", "习近平", "共产党", "台独", "藏独", "疆独", "六四",
}

-- Each mode's boards (`mode` as the client sends it; none is normal): the clear boards, 无尽模式's
-- (0.2.0) and from 0.3.29 the one mode's. All but the clear boards rank how long, the longest first.
local MODES = { normal = "clear_", endless = "endless_", survive = "survive_", job = "job_", daily = "daily_",
  total = "total_", score = "score_day_", score_best = "score_best_" }
-- Ranked the highest first; the score boards' (0.11.0) scores are points, the others' how long.
local LASTING = { endless = true, survive = true, job = true, daily = true, total = true, score = true,
  score_best = true }
-- Modes with no board of every job (0.4.0), only one a job.
local JOB_ONLY = { job = true }
-- Modes with no job boards (0.4.3): 今日局's day board and its total, and the score boards (0.11.0).
local NO_JOBS = { daily = true, total = true, score = true, score_best = true }
-- What a board's records count, as the answers name it (0.11.0): `ms`, or `score` on these.
local SCORED = { score = true, score_best = true }
-- How each board is kept: every player's best, but the total adds each day's gain (0.4.3).
local OPERATORS = { total = "incr" }
-- Started over every day at 00:00 UTC (Nakama's cron is in UTC): the day boards (0.4.3, 0.11.0).
local RESETS = { daily = "0 0 * * *", score = "0 0 * * *" }

local DAY_MS = 86400000
-- Rounds of read and write of a player's best that day when another run's write comes in between.
local DAILY_BEST_TRIES = 3
-- A 今日局 run counts from two minutes on, on both boards (0.4.3, the user: 卡一个最低门槛，低于的不计入;
-- 2 分钟: the first boss comes then); the job boards' minute stays for clients before it.
local DAILY_MIN_MS = 120000
-- A score run (0.11.0) lasts half an hour at most (the game's Game.MAX_SECONDS; since 0.12.0 the run
-- goes on past ten minutes into 加班, far harder, and ends when the player goes down, within minutes;
-- 0.11.0 ended it at ten), and can't have made more than this many points a second: everything that
-- comes in ten minutes is worth about 85,000, 140 a second, and the busiest stretch on a day with 30%
-- more enemies about 300.
local SCORE_MAX_MS = 1800000
local SCORE_PER_SECOND = 500

-- 大厂榜 (0.9.0): the companies a player can be at, the game's ids (BayArea.BRANDS, and Companies.EXTRA's
-- 其他公司 and 待业中).
local COMPANIES = {
  tencents = true, alipapa = true, bytehop = true, baidoo = true, meituantuan = true, pinduoshao = true,
  jingxi = true, huawhy = true, bigrice = true, slowhand = true, netodd = true, beepbeep = true,
  pear = true, goggle = true, beta = true, envy = true, nutflix = true, linkedout = true, sailsforce = true,
  microhard = true, amazin = true, closedai = true, tesler = true, oober = true, deepmine = true,
  other = true, jobless = true,
  -- 0.10.1 (the user: 多加一些): not on the map, only to pick (the game's Companies.MORE).
  redyam = true, bilibala = true, hungryyet = true, tripp = true, zhihoo = true, weibro = true, mihoyum = true,
  djeye = true, lenoto = true, sfbreeze = true, antforest = true, bydee = true, nioh = true, shellter = true,
  shopeek = true, hippofresh = true, rookiebird = true, xpung = true, liaroma = true, oppa = true, iflyash = true,
  iqiyee = true, three6o = true, catel = true, stripes = true, adobo = true, slacker = true, spotifried = true,
  airbnbed = true, orackle = true, intol = true, samsong = true, nintendont = true, paypaul = true, spaceex = true,
  palantear = true, zoomed = true, dropbocks = true, pigma = true, notionless = true, snapchap = true, sorny = true,
  ibem = true, cloudflair = true, snowfake = true, shopifly = true, readit = true, outsourced = true, startup = true,
  civil = true, student = true, stateowned = true, foreignfirm = true, bank = true, freelance = true, smallshop = true,
  intern = true, examprep = true, richandfree = true, theboss = true,
}
-- How many of a company's players must be on the day board for it to be ranked (the user picked 1
-- to start with, there being few players; fewer are listed under the ranked ones, rank 0).
local COMPANY_MIN_PLAYERS = 1
-- How long the day's company board is kept before it is made again from the day board.
local COMPANY_CACHE_MS = 60000
-- The day board is read this many records a page, and no further than this many pages: past
-- that the board should be kept as runs come in instead of made from the day board.
local COMPANY_PAGE = 100
local COMPANY_PAGES = 30
-- How many of a company's players its own list shows (厂内榜, 0.10.0; the user took the 20
-- suggested).
local COMPANY_STAFF = 20

local function mode_of(asked)
  return MODES[asked] and asked or "normal"
end

-- A map's board in `mode`, or with `job` that job's (0.3.7).
local function board_id(map, mode, job)
  local id = MODES[mode] .. map
  if job ~= nil then
    id = id .. "_" .. job
  end
  return id
end

for map, _ in pairs(MAPS) do
  for mode, _ in pairs(MODES) do
    -- The clear boards ascending (the shortest clear on top, then the longest runs not won), the
    -- others descending (the longest run on top); each player's best; no reset; ranks on.
    local order = LASTING[mode] and "desc" or "asc"
    local metadata = { map = map }
    if mode ~= "normal" then
      metadata.mode = mode
    end
    if not JOB_ONLY[mode] then
      local ok, err = pcall(nk.leaderboard_create, board_id(map, mode), true, order, OPERATORS[mode] or "best",
        RESETS[mode], metadata, true)
      if not ok then
        nk.logger_warn(("leaderboard %s: %s"):format(board_id(map, mode), tostring(err)))
      end
    end
    -- Each job's, the same (0.3.7); none for 今日局's (0.4.3).
    if not NO_JOBS[mode] then
      for job, _ in pairs(JOBS) do
        local ok, err = pcall(nk.leaderboard_create, board_id(map, mode, job), true, order, "best", nil,
          { map = map, mode = mode, job = job }, true)
        if not ok then
          nk.logger_warn(("leaderboard %s: %s"):format(board_id(map, mode, job), tostring(err)))
        end
      end
    end
  end
end

-- The job boards' first fill (0.3.7): every record on every board copied to its job's board. Every
-- Lua VM runs this file, so the first to write the marker (version "*": only if it isn't there)
-- does it and the rest skip it; a later start finds the marker and does nothing.
local function backfill_job_boards()
  local claimed, claim_err = pcall(nk.storage_write, { { collection = "migrations", key = "job_boards", user_id = SYSTEM_USER,
    value = { at = nk.time() }, version = "*", permission_read = 0, permission_write = 0 } })
  if not claimed then
    -- Done already (another VM or an earlier start), or the write failed: either way, say so.
    nk.logger_debug("job boards backfill skipped: " .. tostring(claim_err))
    return
  end
  local copied = 0
  for map, _ in pairs(MAPS) do
    for _, mode in ipairs({ "normal", "endless" }) do
      local cursor = nil
      repeat
        local ok, records, _, next_cursor = pcall(nk.leaderboard_records_list, board_id(map, mode), nil, 100, cursor, 0)
        if not ok then
          nk.logger_warn(("backfill %s: %s"):format(board_id(map, mode), tostring(records)))
          break
        end
        for _, record in ipairs(records or {}) do
          local job = (record.metadata or {}).job
          if JOBS[job] then
            nk.leaderboard_record_write(board_id(map, mode, job), record.owner_id, record.username, record.score, 0, record.metadata)
            copied = copied + 1
          end
        end
        cursor = next_cursor
      until cursor == nil or cursor == ""
    end
  end
  nk.logger_info(("job boards filled from the boards: %d records"):format(copied))
end

local backfilled, backfill_err = pcall(backfill_job_boards)
if not backfilled then
  nk.logger_warn("job boards backfill: " .. tostring(backfill_err))
end

local function reply(value)
  return nk.json_encode(value)
end

local function decode(payload)
  if payload == nil or payload == "" then
    return {}
  end
  local ok, value = pcall(nk.json_decode, payload)
  if ok and type(value) == "table" then
    return value
  end
  return {}
end

local function trim(text)
  return (text:gsub("^%s+", ""):gsub("%s+$", ""))
end

-- Characters, not bytes: everything but UTF-8 continuation bytes.
local function length(text)
  local _, count = text:gsub("[^\128-\191]", "")
  return count
end

local function name_problem(name)
  if length(name) < NAME_MIN or length(name) > NAME_MAX then
    return "length"
  end
  if name:find("[%c<>\"'`\\]") then
    return "characters"
  end
  local lowered = name:lower():gsub("%s", "")
  for _, word in ipairs(BLOCKED) do
    if lowered:find(word, 1, true) then
      return "blocked"
    end
  end
  return nil
end

local function display_name(user_id)
  local ok, account = pcall(nk.account_get_id, user_id)
  if not ok or account == nil then
    return ""
  end
  return account.user.display_name or ""
end

-- What makes two names the same one: case and spaces don't count.
local function name_key(name)
  return (name:lower():gsub("%s", ""))
end

-- Whether someone other than `user_id` has `name`: a claim since .97, or a display name from before
-- (compared the same way in the database, which lowers more than ASCII).
local function name_taken(name, user_id)
  local claims = nk.storage_read({ { collection = "names", key = name_key(name), user_id = SYSTEM_USER } })
  if claims[1] ~= nil and claims[1].value.user ~= user_id then
    return true
  end
  local rows = nk.sql_query("SELECT 1 FROM users WHERE lower(regexp_replace(display_name, '\\s', '', 'g')) = lower(regexp_replace($1, '\\s', '', 'g')) AND id <> $2::uuid LIMIT 1", { name, user_id })
  return #rows > 0
end

-- What's wrong with `name` for this player, or nil: its form (name_problem), or someone has it.
local function name_refusal(name, user_id)
  return name_problem(name) or (name_taken(name, user_id) and "taken" or nil)
end

local function name_check(context, payload)
  local problem = name_refusal(trim(tostring(decode(payload).name or "")), context.user_id)
  if problem ~= nil then
    return reply({ error = problem })
  end
  return reply({ ok = true })
end

-- A 工牌 face's code (0.8.0): "n1:" and twelve numbers of one or two digits; what they pick is the
-- game's business.
local AVATAR_FIELDS = 12

local function avatar_problem(avatar)
  if #avatar > 64 or not avatar:match("^n1:[%d%.]+$") then
    return "form"
  end
  local fields = 0
  for number in avatar:sub(4):gmatch("[^%.]+") do
    if #number > 2 then
      return "form"
    end
    fields = fields + 1
  end
  -- Not `and nil or`: nil reads as false there, which would turn every code away.
  local dots = select(2, avatar:gsub("%.", ""))
  if fields ~= AVATAR_FIELDS or dots ~= AVATAR_FIELDS - 1 then
    return "form"
  end
  return nil
end

local function set_avatar(context, payload)
  local avatar = tostring(decode(payload).avatar or "")
  if avatar_problem(avatar) ~= nil then
    return reply({ error = "form" })
  end
  nk.account_update_id(context.user_id, nil, nil, nil, nil, nil, nil, avatar)
  return reply({ ok = true })
end

local function set_name(context, payload)
  if display_name(context.user_id) ~= "" then
    return reply({ error = "has_name" })
  end
  local name = trim(tostring(decode(payload).name or ""))
  local problem = name_refusal(name, context.user_id)
  if problem ~= nil then
    return reply({ error = problem })
  end
  -- Written only if no one has claimed it (version "*"): of two taking it at once, one fails here.
  local claimed = pcall(nk.storage_write, { { collection = "names", key = name_key(name), user_id = SYSTEM_USER,
    value = { user = context.user_id, name = name }, version = "*", permission_read = 0, permission_write = 0 } })
  if not claimed then
    return reply({ error = "taken" })
  end
  nk.account_update_id(context.user_id, nil, nil, name, nil, nil, nil, nil)
  return reply({ ok = true, name = name })
end

-- What a record's score stands for: {ms, cleared}. A board ranking how long has the length itself.
local function decoded(score, mode)
  if LASTING[mode] then
    return score, score >= MIN_MS
  end
  if score > MAX_MS then
    return SURVIVED_FROM - score, false
  end
  return score, true
end

local function own_record(map, user_id, mode, job)
  local _, owner_records = nk.leaderboard_records_list(board_id(map, mode, job), { user_id }, 1, nil, 0)
  return owner_records and owner_records[1] or nil
end

-- The UTC day of a time in milliseconds (nk.time()), as days since 1970-01-01.
local function day_of(milliseconds)
  return math.floor(milliseconds / DAY_MS)
end

-- A player's place among their company's players on the day board (厂内榜, 0.10.0), from the
-- company's `staff` as company_board keeps it: their place on its list when they're on it, else
-- one more than the scores longer than their `ms` (and past the list, which ties could otherwise
-- put them inside). 0 without a company's staff.
local function staff_rank(staff, user_id, ms)
  if staff == nil then
    return 0
  end
  local top = staff.top or {}
  for index, member in ipairs(top) do
    if member.user == user_id then
      return index
    end
  end
  local ahead = 0
  for _, score in ipairs(staff.scores or {}) do
    if score > ms then
      ahead = ahead + 1
    end
  end
  return math.max(ahead, #top) + 1
end

-- What a board's records count, as its answers' fields are named: "score" (0.11.0) or "ms".
local function unit_of(mode)
  return SCORED[mode] and "score" or "ms"
end

-- The companies' standing on `map`'s day board (0.9.0), today's or with `yesterday` the day
-- before's: {day, at, ranked, rows = {{id, rank, avg_ms, players, top_name, top_ms}}}, ranked
-- ones first (the longest average first, then the most players), then those short of
-- COMPANY_MIN_PLAYERS with rank 0. The kept one when it's of that day and, for today's, no older
-- than COMPANY_CACHE_MS, unless `fresh`; a day that's over never changes, so its kept one stays.
-- And since 0.10.0 each company's own players (厂内榜), `staff[company] = {top = {{user, ms}},
-- scores = {ms}}`: the longest COMPANY_STAFF of them, and every one's score (longest first) so a
-- player further down can still be told their place.
-- Since 0.11.0 made from either day board (`mode`: "daily", or "score" with avg_score, top_score
-- and score in the fields' names), each kept on its own.
local function company_board(map, mode, yesterday, fresh)
  local unit = unit_of(mode)
  local today = day_of(nk.time())
  local day = yesterday and today - 1 or today
  local cache_key = { collection = "company_board", key = map .. (SCORED[mode] and "_score" or "")
    .. (yesterday and "_yesterday" or "_today"), user_id = SYSTEM_USER }
  if not fresh then
    local kept = nk.storage_read({ cache_key })[1]
    -- One kept by 0.9.0 has no staff: today's is made again, a day that's over needs none.
    if kept ~= nil and kept.value.day == day and (yesterday or (kept.value.staff ~= nil and nk.time() - (kept.value.at or 0) < COMPANY_CACHE_MS)) then
      kept.value.rows = kept.value.rows or {}
      kept.value.staff = kept.value.staff or {}
      return kept.value
    end
  end
  -- A day that's over is listed under the time it ended (see board()).
  local expiry = yesterday and math.floor(today * DAY_MS / 1000) or 0
  local sums = {}
  local cursor = nil
  for _ = 1, COMPANY_PAGES do
    local records, _, next_cursor = nk.leaderboard_records_list(board_id(map, mode), nil, COMPANY_PAGE, cursor, expiry)
    for _, record in ipairs(records or {}) do
      local company = (record.metadata or {}).company
      if COMPANIES[company] then
        local sum = sums[company]
        if sum == nil then
          -- The board comes longest first, so a company's first record is its longest.
          sum = { id = company, total = 0, players = 0, top_user = record.owner_id, top_score = record.score,
            top = {}, scores = {} }
          sums[company] = sum
        end
        sum.total = sum.total + record.score
        sum.players = sum.players + 1
        if #sum.top < COMPANY_STAFF then
          table.insert(sum.top, { user = record.owner_id, [unit] = record.score })
        end
        table.insert(sum.scores, record.score)
      end
    end
    cursor = next_cursor
    if cursor == nil or cursor == "" then
      break
    end
  end
  local rows = {}
  local top_users = {}
  local staff = {}
  for _, sum in pairs(sums) do
    staff[sum.id] = { top = sum.top, scores = sum.scores }
    table.insert(rows, { id = sum.id, ["avg_" .. unit] = math.floor(sum.total / sum.players), players = sum.players,
      top_user = sum.top_user, ["top_" .. unit] = sum.top_score, rank = 0 })
    table.insert(top_users, sum.top_user)
  end
  local names = {}
  if #top_users > 0 then
    for _, user in ipairs(nk.users_get_id(top_users)) do
      names[user.user_id] = user.display_name or ""
    end
  end
  table.sort(rows, function(one, other)
    local one_ranked, other_ranked = one.players >= COMPANY_MIN_PLAYERS, other.players >= COMPANY_MIN_PLAYERS
    if one_ranked ~= other_ranked then
      return one_ranked
    end
    if one["avg_" .. unit] ~= other["avg_" .. unit] then
      return one["avg_" .. unit] > other["avg_" .. unit]
    end
    if one.players ~= other.players then
      return one.players > other.players
    end
    return one.id < other.id
  end)
  local ranked = 0
  for index, row in ipairs(rows) do
    local name = names[row.top_user] or ""
    row.top_name = name ~= "" and name or HIDDEN_NAME
    row.top_user = nil
    if row.players >= COMPANY_MIN_PLAYERS then
      row.rank = index
      ranked = ranked + 1
    end
  end
  local standings = { day = day, at = nk.time(), ranked = ranked, rows = rows, staff = staff }
  -- Kept for the next reader; a failed write only means the next one makes it again.
  pcall(nk.storage_write, { { collection = cache_key.collection, key = cache_key.key, user_id = SYSTEM_USER,
    value = standings, permission_read = 0, permission_write = 0 } })
  return standings
end

-- A 今日局 run (mode "daily", 0.4.3): on its day's board while that day lasts, and what it adds to the
-- player's best that day on the total.
local function submit_daily(context, entry)
  local map, ms, job, day = entry.map, tonumber(entry.ms), entry.job, tonumber(entry.day)
  if not MAPS[map] or not JOBS[job] or ms == nil or ms < DAILY_MIN_MS or ms > ENDLESS_MAX_MS or day == nil then
    return reply({ error = "invalid" })
  end
  local today = day_of(nk.time())
  day = math.floor(day)
  if day ~= today and day ~= today - 1 then
    return reply({ error = "stale" })
  end
  if display_name(context.user_id) == "" then
    return reply({ error = "no_name" })
  end
  ms = math.floor(ms)
  -- The company the run came with (0.9.0); none from a client before it or a player without one.
  local sent_company = COMPANIES[entry.company] and entry.company or nil
  local best_key = { collection = "daily_best", key = map .. "_" .. day, user_id = context.user_id }
  local day_best = 0
  local company = sent_company
  for _ = 1, DAILY_BEST_TRIES do
    local stored = nk.storage_read({ best_key })
    local object = stored[1]
    day_best = object and tonumber(object.value.ms) or 0
    -- The player's company that day is the first one a run of theirs came with.
    local kept_company = object and COMPANIES[object.value.company] and object.value.company or nil
    company = kept_company or sent_company
    if ms <= day_best and company == kept_company then
      break
    end
    -- Against the version read ("*" for none yet): a write in between makes this fail, and the
    -- next round reads it, so the same minutes never go on the total twice.
    local written = pcall(nk.storage_write, { { collection = best_key.collection, key = best_key.key,
      user_id = context.user_id, value = { ms = math.max(ms, day_best), company = company },
      version = object and object.version or "*", permission_read = 0, permission_write = 0 } })
    if written then
      if ms > day_best then
        nk.leaderboard_record_write(board_id(map, "total"), context.user_id, nil, ms - day_best, 0, {})
        day_best = ms
      end
      break
    end
  end
  local daily_record = nil
  if day == today then
    nk.leaderboard_record_write(board_id(map, "daily"), context.user_id, nil, ms, 0,
      { job = job, run = tostring(entry.run or ""), company = company })
    daily_record = own_record(map, context.user_id, "daily")
    -- Nakama leaves a record as it was, metadata and all, when the score is no better (checked on
    -- 3.41), so a player whose best today came before they had a company (picked later in the
    -- day, or a client updated since) would count for none: their company is put on the record
    -- they have, its score set to what it is. A set to the same score and subscore changes
    -- nothing either, so the subscore goes to 1 (it only orders equal scores).
    if company ~= nil and daily_record ~= nil and (daily_record.metadata or {}).company ~= company then
      local metadata = daily_record.metadata or {}
      metadata.company = company
      nk.leaderboard_record_write(board_id(map, "daily"), context.user_id, nil, daily_record.score, 1, metadata, "set")
      daily_record = own_record(map, context.user_id, "daily")
    end
  end
  local total_record = own_record(map, context.user_id, "total")
  local answer = { ok = true, rank = daily_record and daily_record.rank or 0, best_ms = day_best,
    total_rank = total_record and total_record.rank or 0, total_ms = total_record and total_record.score or 0 }
  -- Where the player's company stands now, this run counted (made afresh, not from the kept
  -- board, which may be from before it). Not for a run from the day before, whose board is over.
  if company ~= nil and day == today then
    local made, standings = pcall(company_board, map, "daily", false, true)
    if made then
      answer.company = company
      answer.companies = standings.ranked
      for _, row in ipairs(standings.rows) do
        if row.id == company then
          answer.company_rank, answer.company_avg_ms, answer.company_players = row.rank, row.avg_ms, row.players
        end
      end
      -- And the player's place among their own company's players (厂内榜, 0.10.0).
      answer.staff_rank = staff_rank(standings.staff[company], context.user_id, day_best)
    else
      nk.logger_warn("company board: " .. tostring(standings))
    end
  end
  return reply(answer)
end

-- A run ranked by score (mode "score", 0.11.0): on its day's board while that day lasts, and on the
-- best-ever board. Both keep each player's best themselves, so unlike the old total nothing is
-- added up and two runs sent at once can't count twice.
local function submit_score(context, entry)
  local map, score, ms, job, day = entry.map, tonumber(entry.score), tonumber(entry.ms), entry.job, tonumber(entry.day)
  if not MAPS[map] or not JOBS[job] or day == nil or ms == nil or ms < DAILY_MIN_MS or ms > SCORE_MAX_MS
    or score == nil or score < 0 or score > ms / 1000 * SCORE_PER_SECOND then
    return reply({ error = "invalid" })
  end
  local today = day_of(nk.time())
  day = math.floor(day)
  if day ~= today and day ~= today - 1 then
    return reply({ error = "stale" })
  end
  if display_name(context.user_id) == "" then
    return reply({ error = "no_name" })
  end
  score = math.floor(score)
  local company = COMPANIES[entry.company] and entry.company or nil
  local metadata = { job = job, run = tostring(entry.run or ""), ms = math.floor(ms) }
  local daily_record = nil
  if day == today then
    -- The company a player's runs count for that day is the first one a run of theirs came with
    -- (0.9.0): claimed once (version "*"), so a run sent at the same time can't change it.
    local company_key = { collection = "daily_company", key = map .. "_" .. day, user_id = context.user_id }
    if company ~= nil then
      pcall(nk.storage_write, { { collection = company_key.collection, key = company_key.key, user_id = context.user_id,
        value = { company = company }, version = "*", permission_read = 0, permission_write = 0 } })
    end
    local kept = nk.storage_read({ company_key })[1]
    company = kept ~= nil and COMPANIES[kept.value.company] and kept.value.company or company
    metadata.company = company
    nk.leaderboard_record_write(board_id(map, "score"), context.user_id, nil, score, 0, metadata)
    daily_record = own_record(map, context.user_id, "score")
    -- A best from before the player had a company keeps its metadata (see submit_daily): the
    -- company is put on it, the subscore set to 1 because an unchanged record isn't written.
    if company ~= nil and daily_record ~= nil and (daily_record.metadata or {}).company ~= company then
      local kept_metadata = daily_record.metadata or {}
      kept_metadata.company = company
      nk.leaderboard_record_write(board_id(map, "score"), context.user_id, nil, daily_record.score, 1, kept_metadata, "set")
      daily_record = own_record(map, context.user_id, "score")
    end
  end
  nk.leaderboard_record_write(board_id(map, "score_best"), context.user_id, nil, score, 0,
    { job = job, run = metadata.run, ms = metadata.ms, day = day })
  local best_record = own_record(map, context.user_id, "score_best")
  local day_best = daily_record and daily_record.score or score
  local answer = { ok = true, rank = daily_record and daily_record.rank or 0, best_score = day_best,
    total_rank = best_record and best_record.rank or 0, total_score = best_record and best_record.score or 0 }
  if company ~= nil and day == today then
    local made, standings = pcall(company_board, map, "score", false, true)
    if made then
      answer.company = company
      answer.companies = standings.ranked
      for _, row in ipairs(standings.rows) do
        if row.id == company then
          answer.company_rank, answer.company_avg_score, answer.company_players = row.rank, row.avg_score, row.players
        end
      end
      answer.staff_rank = staff_rank(standings.staff[company], context.user_id, day_best)
    else
      nk.logger_warn("company score board: " .. tostring(standings))
    end
  end
  return reply(answer)
end

local function submit(context, payload)
  local entry = decode(payload)
  local map, ms, job = entry.map, tonumber(entry.ms), entry.job
  local mode = mode_of(entry.mode)
  if mode == "daily" then
    return submit_daily(context, entry)
  end
  if mode == "score" then
    return submit_score(context, entry)
  end
  -- The total is only ever added to by a 今日局 run's gain, the best by a score run's.
  if mode == "total" or mode == "score_best" then
    return reply({ error = "invalid" })
  end
  local lasting = LASTING[mode]
  local cleared = entry.cleared ~= false
  local lowest = (cleared and not lasting) and MIN_MS or SURVIVE_MIN_MS
  local highest = lasting and ENDLESS_MAX_MS or MAX_MS
  if not MAPS[map] or not JOBS[job] or ms == nil or ms < lowest or ms > highest then
    return reply({ error = "invalid" })
  end
  if display_name(context.user_id) == "" then
    return reply({ error = "no_name" })
  end
  local score
  if lasting then
    score = math.floor(ms)
  else
    score = cleared and math.floor(ms) or SURVIVED_FROM - math.floor(ms)
  end
  local metadata = { job = job, run = tostring(entry.run or "") }
  -- The job's board only for mode "job" (0.4.0), whose rank is then the one said.
  if not JOB_ONLY[mode] then
    nk.leaderboard_record_write(board_id(map, mode), context.user_id, nil, score, 0, metadata)
  end
  -- And its job's board (0.3.7).
  nk.leaderboard_record_write(board_id(map, mode, job), context.user_id, nil, score, 0, metadata)
  local job_record = own_record(map, context.user_id, mode, job)
  -- Not `and ... or`: a missing job record must not fall through to a board mode "job" hasn't got.
  local record = job_record
  if not JOB_ONLY[mode] then
    record = own_record(map, context.user_id, mode)
  end
  local best_ms, best_cleared = decoded(record and record.score or score, mode)
  return reply({ ok = true, rank = record and record.rank or 0, job_rank = job_record and job_record.rank or 0,
    best_ms = best_ms, best_cleared = best_cleared })
end

-- survivors_board with mode "company" (0.9.0): the day's companies (yesterday's with day
-- "yesterday"), the company the player's runs count for today (`mine`, "" before their first), and
-- with today's the company that led yesterday (`champion`).
-- The company a player's runs count for today on `mode`'s day board, or nil before their first one:
-- kept with their best that day for "daily", on its own for "score" (0.11.0).
local function company_today(map, mode, user_id)
  local kept = nk.storage_read({ { collection = SCORED[mode] and "daily_company" or "daily_best",
    key = map .. "_" .. day_of(nk.time()), user_id = user_id } })[1]
  return kept ~= nil and COMPANIES[kept.value.company] and kept.value.company or nil
end

local function company_answer(context, asked)
  local map = asked.map
  if not MAPS[map] then
    return reply({ error = "invalid" })
  end
  local mode = asked.board == "score" and "score" or "daily"
  local avg_field = "avg_" .. unit_of(mode)
  local yesterday = asked.day == "yesterday"
  local standings = company_board(map, mode, yesterday, false)
  local answer = { mine = company_today(map, mode, context.user_id) or "" }
  -- An empty Lua table encodes as {}, not []: the client reads a missing `companies` as none.
  if #standings.rows > 0 then
    answer.companies = standings.rows
  end
  if yesterday then
    answer.day = "yesterday"
  else
    local before = company_board(map, mode, true, false)
    local first = before.rows[1]
    if first ~= nil and first.rank == 1 then
      answer.champion = { id = first.id, [avg_field] = first[avg_field], players = first.players }
    end
  end
  return reply(answer)
end

-- survivors_board with mode "company_staff" (厂内榜, 0.10.0, the user: 支持个公司内排名？): one
-- company's players on today's day board, the longest first: {company, rank, avg_ms, players (the
-- company's standing), records = {{rank, user, name, ms, me, avatar}} (the first COMPANY_STAFF),
-- me (the player's own line when they count for this company and aren't among those)}. Any
-- company's, not only the player's own. From the kept company board, so up to COMPANY_CACHE_MS old.
local function staff_answer(context, asked)
  local map, company = asked.map, asked.company
  if not MAPS[map] or not COMPANIES[company] then
    return reply({ error = "invalid" })
  end
  local mode = asked.board == "score" and "score" or "daily"
  local unit = unit_of(mode)
  local standings = company_board(map, mode, false, false)
  local answer = { company = company, rank = 0, ["avg_" .. unit] = 0, players = 0 }
  for _, row in ipairs(standings.rows) do
    if row.id == company then
      answer.rank, answer["avg_" .. unit], answer.players = row.rank, row["avg_" .. unit], row.players
    end
  end
  local staff = standings.staff[company]
  local top = staff and staff.top or {}
  local ids = {}
  for _, member in ipairs(top) do
    table.insert(ids, member.user)
  end
  local names = {}
  local avatars = {}
  if #ids > 0 then
    for _, user in ipairs(nk.users_get_id(ids)) do
      names[user.user_id] = user.display_name or ""
      avatars[user.user_id] = user.avatar_url or ""
    end
  end
  local records = {}
  for index, member in ipairs(top) do
    local name = names[member.user] or ""
    table.insert(records, { rank = index, user = member.user, name = name ~= "" and name or HIDDEN_NAME, [unit] = member[unit],
      me = member.user == context.user_id, avatar = avatars[member.user] or "" })
  end
  -- An empty Lua table encodes as {}, not []: the client reads a missing `records` as none.
  if #records > 0 then
    answer.records = records
  end
  local own = staff ~= nil and company_today(map, mode, context.user_id) == company
    and own_record(map, context.user_id, mode) or nil
  if own ~= nil then
    local place = staff_rank(staff, context.user_id, own.score)
    if place > #top then
      local name = display_name(context.user_id)
      local ok, account = pcall(nk.account_get_id, context.user_id)
      answer.me = { rank = place, user = context.user_id, name = name ~= "" and name or HIDDEN_NAME,
        [unit] = own.score, me = true, avatar = ok and account and account.user.avatar_url or "" }
    end
  end
  return reply(answer)
end

local function board(context, payload)
  local asked = decode(payload)
  local map, mode = asked.map, mode_of(asked.mode)
  -- The companies' board (0.9.0), made from the day board.
  if asked.mode == "company" then
    return company_answer(context, asked)
  end
  if asked.mode == "company_staff" then
    return staff_answer(context, asked)
  end
  -- A job's board (0.3.7) when one is asked for; anything else is the whole board.
  local job = JOBS[asked.job] and asked.job or nil
  -- 今日局's boards (0.4.3) and the score boards have no job boards.
  if NO_JOBS[mode] then
    job = nil
  end
  -- Mode "job" (0.4.0) has no whole board to fall back on.
  if not MAPS[map] or (JOB_ONLY[mode] and job == nil) then
    return reply({ error = "invalid" })
  end
  -- Yesterday's day board (0.5.3, the user: 榜单加个昨天): Nakama keeps a board's records after it
  -- starts over, under the time that day ended, today's 00:00 UTC (in seconds), and lists them when
  -- asked for that time instead of the current one (0).
  local yesterday = RESETS[mode] ~= nil and asked.day == "yesterday"
  local expiry = yesterday and math.floor(day_of(nk.time()) * DAY_MS / 1000) or 0
  local records, owner_records = nk.leaderboard_records_list(board_id(map, mode, job), { context.user_id }, BOARD_SIZE, nil, expiry)
  records = records or {}
  local ids = {}
  for _, record in ipairs(records) do
    table.insert(ids, record.owner_id)
  end
  local names = {}
  local avatars = {}
  if #ids > 0 then
    for _, user in ipairs(nk.users_get_id(ids)) do
      names[user.user_id] = user.display_name or ""
      avatars[user.user_id] = user.avatar_url or ""
    end
  end
  local function row(record)
    local name = names[record.owner_id] or ""
    if name == "" then
      name = HIDDEN_NAME
    end
    local metadata = record.metadata or {}
    local listed = { rank = record.rank, user = record.owner_id, name = name, job = metadata.job or "",
      me = record.owner_id == context.user_id, avatar = avatars[record.owner_id] or "" }
    if SCORED[mode] then
      listed.score, listed.ms = record.score, metadata.ms or 0
    else
      listed.ms, listed.cleared = decoded(record.score, mode)
    end
    return listed
  end
  local rows = {}
  for index, record in ipairs(records) do
    local listed = row(record)
    -- A day that's over may come without ranks (Nakama ranks the current day only): the list is in
    -- rank order from the top, so its place is its rank.
    if listed.rank == 0 then
      listed.rank = index
    end
    table.insert(rows, listed)
  end
  local me = nil
  if owner_records and owner_records[1] then
    names[context.user_id] = display_name(context.user_id)
    if avatars[context.user_id] == nil then
      local ok, account = pcall(nk.account_get_id, context.user_id)
      avatars[context.user_id] = ok and account and account.user.avatar_url or ""
    end
    me = row(owner_records[1])
    -- The player's own record on a day that's over comes with rank 0 (checked on 3.41): its place
    -- on the list when it's there; otherwise it stays 0 and the game doesn't show it under the list.
    if me.rank == 0 then
      for _, listed in ipairs(rows) do
        if listed.me then
          me.rank = listed.rank
        end
      end
    end
  end
  -- An empty Lua table encodes as {}, not []: the client reads a missing `records` as none.
  local answer = { me = me, name = display_name(context.user_id) }
  -- Said back, so the game can tell yesterday's from a server before 0.5.3 answering with today's.
  if yesterday then
    answer.day = "yesterday"
  end
  if #rows > 0 then
    answer.records = rows
  end
  return reply(answer)
end

local function feedback(context, payload)
  local entry = decode(payload)
  local text = trim(tostring(entry.text or ""))
  if length(text) < FEEDBACK_MIN or length(text) > FEEDBACK_MAX then
    return reply({ error = "length" })
  end
  local where = tostring(entry.where or "")
  if not FEEDBACK_WHERE[where] then
    where = "other"
  end
  -- The day in UTC, as a number of days: a player's count starts over at midnight UTC.
  local day = math.floor(nk.time() / 86400000)
  local quota_key = { collection = "feedback_quota", key = "today", user_id = context.user_id }
  local objects = nk.storage_read({ quota_key })
  local quota = (objects[1] and objects[1].value) or {}
  local count = quota.day == day and (quota.count or 0) or 0
  if count >= FEEDBACK_PER_DAY then
    return reply({ error = "too_many" })
  end
  local about = {}
  local given = type(entry.context) == "table" and entry.context or {}
  for key, limit in pairs(FEEDBACK_CONTEXT) do
    if given[key] ~= nil then
      about[key] = tostring(given[key]):sub(1, limit)
    end
  end
  nk.storage_write({
    { collection = "feedback", key = nk.uuid_v4(), user_id = context.user_id, permission_read = 0, permission_write = 0,
      value = { text = text, where = where, about = about, name = display_name(context.user_id) } },
    { collection = quota_key.collection, key = quota_key.key, user_id = context.user_id, permission_read = 0,
      permission_write = 0, value = { day = day, count = count + 1 } },
  })
  return reply({ ok = true })
end

nk.register_rpc(set_name, "survivors_set_name")
nk.register_rpc(submit, "survivors_submit")
nk.register_rpc(board, "survivors_board")
nk.register_rpc(name_check, "survivors_name_check")
nk.register_rpc(set_avatar, "survivors_set_avatar")
-- Nakama's own account update would set a display name past survivors_set_name's checks (unique,
-- once, blocked words); the game never calls it (.97), so it is turned away (a before hook
-- returning nil rejects the request).
nk.register_req_before(function(_context, _payload) return nil end, "UpdateAccount")
nk.register_rpc(feedback, "survivors_feedback")
