--[[
One room of one lingo scene (lingo.lua opens them): who is in it, how each looks and where each
stands, passed on to the others. Everything else (talking to the scene's people, the story, the
words) stays in each learner's browser.

Messages, both ways, are JSON. From a learner:
  1 MOVE  { x, y, z, f, m }      where they stand, facing (radians), moving (0/1); ~10 a second
  2 LOOK  { name, avatar, outfit, held, wrist, perched, curled, talking }   whenever it changes
To learners:
  10 ROOM  { players = { [id] = { look, pos } } }   to someone joining: everyone already there
  11 MOVES { moves = { { id, x, y, z, f, m } } }    each tick, whoever moved
  12 LOOK  { id, look }
  13 LEFT  { id }
`id` is the Nakama user id. A second tab of the same learner takes the first one's place.
]]

local nk = require("nakama")

local M = {}

local TICK_RATE = 10
local MAX_PLAYERS = 20
-- An empty room waits this long for someone (a reload, a reconnect) before closing.
local EMPTY_TICKS = TICK_RATE * 30
-- More than this many messages in a second from one learner and the rest are dropped.
local MESSAGES_PER_SECOND = 30
-- Walking is 2.5 m/s; with slack for messages arriving bunched up.
local MAX_SPEED = 4
-- Farther than walking allows (a scene moving the learner, or a cheat): once a second at most.
local WARP_COOLDOWN_MS = 1000
local COORD_LIMIT = 1000

local OP_MOVE, OP_LOOK = 1, 2
local OP_ROOM, OP_MOVES, OP_LOOK_OUT, OP_LEFT = 10, 11, 12, 13

-- The learner's characters, as in the site's src/data/avatars.ts; anything else shows as a fox.
local AVATARS = { rabbit = true, cat = true, panda = true, fox = true, bear = true, dog = true }
local OUTFITS = { traveller = true, gown = true }
-- Same rule as the site's name box (ui/nameField.ts): Latin letters, space, hyphen, apostrophe.
local NAME_MAX = 20
-- Lower-cased parts of a name that aren't allowed (as survivors.lua's list, the Latin part).
local BLOCKED = { "admin", "official", "moderator", "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "pussy" }

local function clean_name(name)
  if type(name) ~= "string" or #name == 0 or #name > NAME_MAX then
    return nil
  end
  if not name:match("^[A-Za-z][A-Za-z' %-]*$") then
    return nil
  end
  local lowered = name:lower():gsub("[%s'%-]", "")
  for _, word in ipairs(BLOCKED) do
    if lowered:find(word, 1, true) then
      return nil
    end
  end
  return name
end

-- A scene's own thing in the arms or on the wrist ("baby", "car-seat", "bracelet").
local function clean_kind(kind)
  if type(kind) == "string" and #kind <= 20 and kind:match("^%l[%l%-]*$") then
    return kind
  end
  return nil
end

local function clean_look(look)
  if type(look) ~= "table" then
    return nil
  end
  return {
    name = clean_name(look.name),
    avatar = AVATARS[look.avatar] and look.avatar or "fox",
    outfit = OUTFITS[look.outfit] and look.outfit or "traveller",
    held = clean_kind(look.held),
    wrist = clean_kind(look.wrist),
    perched = look.perched == true,
    curled = look.curled == true,
    talking = look.talking == true,
  }
end

local function coordinate(value)
  return type(value) == "number" and value == value and value > -COORD_LIMIT and value < COORD_LIMIT
end

local function decode(data)
  local ok, value = pcall(nk.json_decode, data or "")
  if ok and type(value) == "table" then
    return value
  end
  return nil
end

-- The learner a message is from, if it's their current tab and they haven't sent too much.
local function sender_of(state, tick, message)
  local player = state.players[message.sender.user_id]
  if player == nil or player.presence.session_id ~= message.sender.session_id then
    return nil
  end
  if tick - player.window_tick >= TICK_RATE then
    player.window_tick, player.window_count = tick, 0
  end
  player.window_count = player.window_count + 1
  if player.window_count > MESSAGES_PER_SECOND then
    return nil
  end
  return player
end

local function accept_move(player, move, now)
  if not (coordinate(move.x) and coordinate(move.y) and coordinate(move.z)) or type(move.f) ~= "number" or move.f ~= move.f then
    return false
  end
  local pos = player.pos
  if pos ~= nil then
    local seconds = math.max((now - player.moved_at) / 1000, 0.1)
    local distance = math.sqrt((move.x - pos.x) ^ 2 + (move.z - pos.z) ^ 2)
    if distance > MAX_SPEED * seconds + 0.75 then
      if now - player.warped_at < WARP_COOLDOWN_MS then
        return false
      end
      player.warped_at = now
    end
  end
  player.pos = { x = move.x, y = move.y, z = move.z, f = move.f, m = move.m == 1 and 1 or 0 }
  player.moved_at = now
  return true
end

function M.match_init(_context, params)
  local state = { scene = params.scene, players = {}, count = 0, empty_ticks = 0 }
  return state, TICK_RATE, "lingo:" .. params.scene
end

function M.match_join_attempt(_context, _dispatcher, _tick, state, presence, _metadata)
  if state.players[presence.user_id] == nil and state.count >= MAX_PLAYERS then
    return state, false, "full"
  end
  return state, true
end

function M.match_join(_context, dispatcher, tick, state, presences)
  for _, presence in ipairs(presences) do
    local old = state.players[presence.user_id]
    if old ~= nil then
      -- Their other tab steps out; this one carries on where it stood.
      dispatcher.match_kick({ old.presence })
    else
      state.count = state.count + 1
    end
    state.players[presence.user_id] = {
      presence = presence, look = old and old.look, pos = old and old.pos, moved_at = 0, warped_at = 0,
      window_tick = tick, window_count = 0,
    }
    local others = {}
    for id, player in pairs(state.players) do
      if id ~= presence.user_id and player.look ~= nil then
        others[id] = { look = player.look, pos = player.pos }
      end
    end
    dispatcher.broadcast_message(OP_ROOM, nk.json_encode({ players = others }), { presence })
  end
  state.empty_ticks = 0
  return state
end

function M.match_leave(_context, dispatcher, _tick, state, presences)
  for _, presence in ipairs(presences) do
    local player = state.players[presence.user_id]
    -- A tab replaced by a newer one leaves too, but the learner is still here.
    if player ~= nil and player.presence.session_id == presence.session_id then
      state.players[presence.user_id] = nil
      state.count = state.count - 1
      dispatcher.broadcast_message(OP_LEFT, nk.json_encode({ id = presence.user_id }))
    end
  end
  return state
end

function M.match_loop(_context, dispatcher, tick, state, messages)
  if state.count == 0 then
    state.empty_ticks = state.empty_ticks + 1
    if state.empty_ticks > EMPTY_TICKS then
      return nil
    end
    return state
  end
  local now = nk.time()
  local moved = {}
  for _, message in ipairs(messages) do
    local player = sender_of(state, tick, message)
    local body = player and decode(message.data)
    if body ~= nil then
      local id = message.sender.user_id
      if message.op_code == OP_MOVE then
        if accept_move(player, body, now) then
          moved[id] = player.pos
        end
      elseif message.op_code == OP_LOOK then
        local look = clean_look(body)
        if look ~= nil then
          player.look = look
          dispatcher.broadcast_message(OP_LOOK_OUT, nk.json_encode({ id = id, look = look }))
        end
      end
    end
  end
  local moves = {}
  for id, pos in pairs(moved) do
    moves[#moves + 1] = { id = id, x = pos.x, y = pos.y, z = pos.z, f = pos.f, m = pos.m }
  end
  if #moves > 0 then
    dispatcher.broadcast_message(OP_MOVES, nk.json_encode({ moves = moves }))
  end
  return state
end

function M.match_terminate(_context, _dispatcher, _tick, state, _grace_seconds)
  return state
end

function M.match_signal(_context, _dispatcher, _tick, state, _data)
  return state, ""
end

return M
