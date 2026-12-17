# apps/survivors

`survivors.lab115.com` —— 大厂幸存者（Tech Survivors，`0.7.0` 起；`0.4.2`–`0.6.x` 叫「硅谷幸存者」Silicon Valley Survivors，`.19`–`0.4.1` 叫「大厂幸存者」Big Tech Survivors），一个 Godot 4.7 做的割草游戏。

**`0.4.1` 起根路径直接进游戏，官网在 `/guide/`**（用户：首页改成直接进入游戏，现在的首页换个 path）：nginx 把根路径一律 302 到 `/play/`，参数原样带上（302 不是 301，浏览器不会永久记住，以后还能改）。`.39`–`0.4.0` 不带参数的根路径是官网、带参数的才进游戏；`.39` 前游戏就在根路径。官网是一页（玩法、职业、属性、武器、被动、升级、培训、地图、难度、打卡点、怪物图鉴、成就、问答），构建镜像时由 `game/tools/dump_compendium.gd` 从游戏数据导出、`game/tools/build_site.py` 拼成一个图片全部内嵌的 HTML，所以内容永远和线上游戏一致，存下来离线也能看。以前的游戏链接（战绩图二维码 `?from=share`、测试模式 `?debug=1`、各渠道的 `?from=`）照旧进游戏，印出去的二维码不用换。游戏里没有链到官网的地方，官网只能直接打开 `/guide/`。存档在浏览器 IndexedDB 的 `/userfs` 库和 localStorage 里，按域名不按路径，挪路径不丢。清老 PWA 缓存的 `index.service.worker.js` 和分享预览图 `index.png` 在根路径各留一份。

本地预览官网：

```bash
cd game && godot --headless --path . -s tools/dump_compendium.gd -- /tmp/compendium.json && python3 tools/build_site.py /tmp/compendium.json assets/art /tmp/site/index.html && open /tmp/site/index.html
```

```
game/              # Godot 工程（玩法、素材、测试都在这里，见 game/README.md）
Dockerfile         # 第一阶段装 Godot、从 game/ 导出 Web 版并生成官网；第二阶段 nginx:alpine 提供（游戏在 /play/、官网在 /guide/，0.4.1 前官网在根路径），wasm / pck / js 和官网页面预先 gzip
nginx.conf         # gzip_static + no-cache（大多数文件名每次导出都一样，必须按 ETag 重新校验）；带哈希的游戏包 /play/index-<哈希>.pck 永久缓存；根路径 302 到 /play/（带着参数）
check-project.mjs  # CI 的 "build"：检查工程文件齐全、地图用到的 soco-st 楼图和 sound.gd 用到的音效都已入库、裁剪过的字体收了脚本里的所有字
```

**更新线上版本**：改 `game/` 里的东西，push 到 main。Coolify 构建镜像时会下载 Godot 4.7.2（按服务器架构选 arm64 / x86_64）和 Web 导出模板，在镜像里导出，所以线上永远和仓库里的源码一致，也不依赖谁本地装的 Godot。Godot 和模板那几层是缓存的，平时一次部署只重新导出游戏本身。

CI 跑不了 Godot，`npm run build` 只做 `check-project.mjs` 里的静态检查；导出真正失败（比如脚本有语法错误导致导出不出 pck）会让 Coolify 构建失败、线上保持旧版本。改了脚本后先在本地跑一遍冒烟测试（见 `game/README.md`）。

导出用的是单线程（nothreads）模板，不需要 `SharedArrayBuffer`，所以服务器不用设 COOP / COEP 头，普通静态托管就行。陀螺仪要 HTTPS 才能用，线上走 Traefik 的 HTTPS 正好满足。

线上的 `index.service.worker.js` 不是 PWA 的缓存脚本（PWA 已关），而是清理用的替身：之前开过 PWA，那时访问过的浏览器靠它清掉旧缓存、注销旧 worker，别删（见 `game/README.md` 的「发布」）。

## 后端：云存档（nakama.lab115.com）

`.28` 起游戏的云存档存在自建的 [Nakama](https://github.com/heroiclabs/nakama)（开源游戏服务器，Apache-2.0）上：根目录 `docker-compose.platform.yml` 的 `nakama`（固定 `heroiclabs/nakama:3.41.0`，有 arm64 镜像；Coolify 应用 `lab115-platform`，只有这个文件或 `apps/survivors/nakama` 变了才部署），数据在 `docker-compose.data.yml` 那个共用 Postgres 17 的 `nakama` 库里（归同名的非超级用户角色，每小时备份到 R2，见 `infra/backup`）。游戏从浏览器直接调它（Nakama 对任何来源都开 CORS，会话是请求头里的 token，不用 cookie），Traefik 把 `nakama.lab115.com` 转到 7350。机制和界面见 `game/DESIGN.md` 2.11，客户端代码 `game/scripts/cloud.gd`，本地测试见 `game/README.md`「云存档」。

**服务端脚本**（`.78`）：`nakama/modules/survivors.lua` 是游戏的服务端逻辑（排行榜：`0.11.0` 起按分数，今日榜是每人当天最高的一局（UTC 0 点清零），总榜是每人的历史最高分；`0.12.0` 起一局能过 10 分钟（加班），服务端收最长 30 分钟的局（游戏 `0.12.1` 起最多 20 分钟），要先部署服务端再上线游戏；`0.4.3`–`0.10.11` 按时长的两个榜留着、不再显示；撑过 2 分钟才上榜，只收今天和昨天开的局（今日局的种子就是 UTC 日期，游戏自己算，服务器不管）；交成绩、昵称（`.97` 起只能起一次、全局唯一），规则见 `game/DESIGN.md` 2.13、2.17）。compose 的 `nakama` 用 `nakama/Dockerfile` 构建（`FROM heroiclabs/nakama:3.41.0`，把 `modules/` 拷进 `/nakama/data/modules`），改了脚本要重新部署才生效。启动日志里有 `Registered Lua runtime RPC function invocation` 的六行（`survivors_set_name` / `survivors_name_check` / `survivors_set_avatar`（`0.8.0`，头像写进账号的 `avatar_url`）；`0.9.0` 起 `survivors_submit` 多收 `company`、`survivors_board` 多一个 `mode = "company"`（大厂榜：按公司把今日榜上每人当天最好的一局求平均，`game/DESIGN.md` 2.13），没有新的 RPC / `survivors_submit` / `survivors_board` / `survivors_feedback`）和一行 `Before function invocation`（`updateaccount`）就是加载上了。

**Coolify 里要有 2 个环境变量**：`NAKAMA_SECRET`，用 `openssl rand -hex 24` 生成（只有字母和数字，拼进数据库地址也不用转义）；`NAKAMA_CONSOLE_PASSWORD`，管理后台的登录密码，单独一个（后台在网页上登录，这个密码泄露了也拿不到任何密钥）。缺了哪个 `nakama` 都会在启动时报错退出（`:?` 检查），不会带着 Nakama 文档里公开的默认密钥跑起来（那样任何人都能冒充任何玩家）。

`NAKAMA_SECRET` 直接当数据库密码用；Nakama 要的几把签名密钥（玩家的会话和刷新 token、服务端之间调用、后台登录）在启动时由它算出来：每把是 `sha256(秘密:用途)`，各不相同，不用另外保管。代价是它一泄露全部要换：换的时候改这一个值重新部署，所有玩家的登录 token 失效，游戏下次打开会用设备 id 自动重新登录，玩家无感；它同时是共用 Postgres 里 `nakama` 角色的密码，换秘密时还要用 `postgres` 进库改密码（`ALTER ROLE nakama PASSWORD '…'`）。

`--socket.server_key`（`survivors-lab115`）写死在 compose 和 `Cloud.SERVER_KEY` 里，它会打进游戏包，本来就不是秘密。

**管理后台**（看玩家、存档）在 <https://nakama-admin.lab115.com>，前面有一道 Cloudflare Access：Zero Trust 里的应用「Nakama admin (survivors)」只放行 `xnaifu@gmail.com`，登录方式是发到这个邮箱的一次性验证码，登录一次管 24 小时；过了这道才是 Nakama 自己的登录，用户名 `chopper`，密码是 `NAKAMA_CONSOLE_PASSWORD`。Access 只拦得住经过 Cloudflare 的访问，所以这个路由还只接受 Cloudflare 的 IP 段（compose 里的 `cloudflare-only`，取自 cloudflare.com/ips，Cloudflare 改了 IP 段要跟着改），直接连服务器 IP 带这个域名会被拒。要加人或换邮箱，改 Zero Trust 里那个应用的策略（API token 在 `~/.config/secrets/cloudflare.env`）。Zero Trust 里还有一个「Nakama admin (survivors): ACME challenge」应用，只让 `/.well-known/acme-challenge` 不用登录：Let's Encrypt 签证书时要访问这个路径，被 Access 拦住就签不出来，Cloudflare 回源时报 526（第一次上线就是这样）；HTTPS 上这个路径不进后台（compose 里的 `!PathPrefix`）。别删它。

Cloudflare 出问题时，也可以绕过它，经 SSH 直接连服务器本机的 `127.0.0.1:7351`：

```bash
ssh -L 7351:127.0.0.1:7351 mydev
```

然后浏览器打开 <http://127.0.0.1:7351>，同样用 `chopper` 登录。

**删除只做标记**：玩家在游戏里「删除云存档」时账号和存档都留着，只多一个 `account` / `state` 存储对象（`deleted` 时间、`reason`：`player` 玩家删的，`redeemed` 换设备时被并掉的旧账号，带 `into`），存档码会被摘掉。要真删就在管理后台删那个账号。App 上架前要改成真删除（见 `game/DESIGN.md` 2.11）。

**提意见**（`.94`）：玩家在游戏里写的意见存在 Nakama 存储的 `feedback` 集合，一条一个对象，属于发的那个玩家、但客户端读不到也改不了；在管理后台 Storage 里选 `feedback` 看。每条带 `where`（`settings` / `end`）和 `about`（版本、语言、设备、屏幕、地图、职业、已玩局数）。每人每天（UTC）最多 5 条，计数在 `feedback_quota`。规则见 `game/DESIGN.md` 2.15。

**升级 Nakama**：改 compose 里的镜像版本号再部署；启动时会先跑 `nakama migrate up`。升之前先手动跑一次备份（`infra/backup`）。

在 2026-10-27 之前，导出产物曾直接提交在 `public/` 里（约 90 MB 二进制留在 git 历史中）；现在 `public/` 只是本地导出的输出目录，已加入 `.gitignore`。

## 渠道链接（`.94`）

发到每个渠道的链接都带自己的 `from`，`game/tools/channel_report.py` 按它算每个渠道的设备数、次日 / 7 日内回访、人均局数、撑到 10:00 的比例：

```bash
python3 game/tools/channel_report.py --days 30
```

| 渠道 | 链接 |
|---|---|
| 小红书 | `https://survivors.lab115.com/?from=xhs` |
| B 站 | `https://survivors.lab115.com/?from=bili` |
| 即刻 | `https://survivors.lab115.com/?from=jike` |
| V2EX | `https://survivors.lab115.com/?from=v2ex` |
| 脉脉 | `https://survivors.lab115.com/?from=maimai` |
| Reddit | `https://survivors.lab115.com/?from=reddit` |
| Hacker News | `https://survivors.lab115.com/?from=hn` |
| itch.io | `https://survivors.lab115.com/?from=itch` |
| 战绩图二维码（游戏自带） | `?from=share` |

- 根路径会 302 到 `/play/` 并保留参数，所以这些链接直接进游戏；想先给人看官网就发 `https://survivors.lab115.com/guide/`（`0.4.1` 前是不带参数的根路径），从官网点进游戏的记成 `ref:<来源网站>` 或 `direct`。
- 同一个渠道发多次想分开看，就加后缀：`xhs-1104`。`from` 最长 40 个字符，只用小写字母、数字和 `-`。
- 只算浏览器**第一次**打开时的渠道（网页存在 localStorage 的 `survivors-source`，之后不再改），所以第二天直接打开也算在原渠道；`.94` 前就玩过的浏览器记成 `old`。字段说明见 `game/scripts/telemetry.gd` 顶部。
