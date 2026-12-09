--[[
lingo (lingo.lab115.com, apps/language-learn-web)'s server side: learners in the same scene see each
other walk about (the user: 要支持场景内多人同时在线; Logto 管登录，Nakama 管多人在线).

Sign-in stays with Logto (auth.lab115.com). Nakama only knows a learner as a custom id
"logto_<their Logto user id>", and takes it only with a Logto access token that Logto itself says
belongs to that user (the before hook below). Learners never see a Nakama account: they have no
password, display name or anything else here. survivors' 存档码 are custom ids too; anything not
starting with "logto_" passes through untouched.

Each scene ("en/village") has rooms of up to lingo_room.MAX_PLAYERS (lingo_room.lua); lingo_join
finds the fullest one with room or opens one. Rooms close themselves once empty for a while.
]]

local nk = require("nakama")

local ID_PREFIX = "logto_"
local ACCOUNT_URL = "https://auth.lab115.com/api/my-account"
-- A scene as the site names it: a language and the scene's id.
local SCENE_PATTERN = "^%l%l/[%l%d%-]+$"
local MAX_PLAYERS = 20

local function has_prefix(text)
  return type(text) == "string" and text:sub(1, #ID_PREFIX) == ID_PREFIX
end

-- The Logto user id the token belongs to, or nil (refused, expired, Logto unreachable).
local function logto_user(token)
  if type(token) ~= "string" or token == "" or #token > 4096 then
    return nil
  end
  local ok, code, _, body = pcall(nk.http_request, ACCOUNT_URL, "GET",
    { ["Authorization"] = "Bearer " .. token, ["Accept"] = "application/json" }, nil, 5000)
  if not ok or code ~= 200 then
    -- `code` is the HTTP status, or the error when the request itself failed.
    nk.logger_info(("lingo sign-in refused by Logto: %s"):format(tostring(code)))
    return nil
  end
  local decoded, account = pcall(nk.json_decode, body)
  if not decoded or type(account) ~= "table" or type(account.id) ~= "string" then
    return nil
  end
  return account.id
end

-- Local test rooms only: with LINGO_DEV_BOTS=1 in the runtime's env (never set on the server),
-- "logto_bot-<n>" signs in without a token, for tools/multiplayer's bots.
local function dev_bot(context, id)
  return context.env ~= nil and context.env["LINGO_DEV_BOTS"] == "1" and id:match("^logto_bot%-%d+$") ~= nil
end

nk.register_req_before(function(context, payload)
  local account = payload.account or {}
  local id = account.id
  if not has_prefix(id) then
    return payload
  end
  local vars = account.vars or {}
  local token = vars.logto_token
  -- Never kept: vars end up inside the session token.
  vars.logto_token = nil
  account.vars = vars
  if dev_bot(context, id) then
    return payload
  end
  local user = logto_user(token)
  if user == nil or ID_PREFIX .. user ~= id then
    error("lingo: sign-in not accepted")
  end
  return payload
end, "AuthenticateCustom")

-- A "logto_" id belongs only to the account its Logto user signs in to; nobody can tie one to
-- another account (survivors links its 存档码 this way, which never start like that).
nk.register_req_before(function(_context, payload)
  if has_prefix(payload.id) then
    error("lingo: reserved id")
  end
  return payload
end, "LinkCustom")

local function reply(value)
  return nk.json_encode(value)
end

local function requested_scene(payload)
  local ok, request = pcall(nk.json_decode, payload or "")
  if not ok or type(request) ~= "table" or type(request.scene) ~= "string" then
    return nil
  end
  if #request.scene > 64 or not request.scene:match(SCENE_PATTERN) then
    return nil
  end
  return request.scene
end

-- Nakama's list of rooms catches up about once a second, so two learners arriving together would
-- each open a room of their own. The newest room of each scene is noted here (one storage object a
-- scene, owned by the system), and opening one goes through its version: of two at once, one wins
-- and the other joins the winner's room.
local NEWEST_ROOMS = "lingo_newest_room"
local SYSTEM_USER = "00000000-0000-0000-0000-000000000000"

local function newest_room(scene)
  local objects = nk.storage_read({ { collection = NEWEST_ROOMS, key = scene, user_id = SYSTEM_USER } })
  local object = objects and objects[1]
  if object == nil then
    return nil, "*"
  end
  return object.value.match_id, object.version
end

-- A room's current size straight from the room (not the list), or nil if it has closed.
local function live_size(match_id)
  if type(match_id) ~= "string" then
    return nil
  end
  local ok, match = pcall(nk.match_get, match_id)
  if not ok or match == nil then
    return nil
  end
  return match.size
end

-- The room to join for a scene: the fullest that still has space, so learners meet, else a new one.
-- A room can still turn a learner away as full (two joining its last place at once): the client
-- then asks again.
local function join(_context, payload)
  local scene = requested_scene(payload)
  if scene == nil then
    return reply({ error = "scene" })
  end
  local best, best_size = nil, -1
  for _, match in ipairs(nk.match_list(50, true, "lingo:" .. scene, 0, MAX_PLAYERS - 1, "") or {}) do
    if match.size > best_size then
      best, best_size = match.match_id, match.size
    end
  end
  local newest, version = newest_room(scene)
  local newest_size = live_size(newest)
  if newest_size ~= nil and newest_size < MAX_PLAYERS and newest_size > best_size then
    best = newest
  end
  if best ~= nil then
    return reply({ match_id = best })
  end
  local created = nk.match_create("lingo_room", { scene = scene })
  local written = pcall(nk.storage_write, { {
    collection = NEWEST_ROOMS, key = scene, user_id = SYSTEM_USER, value = { match_id = created },
    version = version, permission_read = 0, permission_write = 0,
  } })
  if not written then
    -- Someone else opened one a moment ago: go there (ours closes by itself, never joined).
    local theirs = newest_room(scene)
    if live_size(theirs) ~= nil then
      return reply({ match_id = theirs })
    end
  end
  return reply({ match_id = created })
end

-- How many learners are in each scene now, for the list of scenes.
local function online(_context, _payload)
  local counts = {}
  for _, match in ipairs(nk.match_list(100, true, "", 1, MAX_PLAYERS, "") or {}) do
    local scene = type(match.label) == "string" and match.label:match("^lingo:(.+)$")
    if scene then
      counts[scene] = (counts[scene] or 0) + match.size
    end
  end
  return reply({ counts = counts })
end

nk.register_rpc(join, "lingo_join")
nk.register_rpc(online, "lingo_online")
