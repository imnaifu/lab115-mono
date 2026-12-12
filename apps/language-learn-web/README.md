# lingo

在一个个 3D 小场景里学英语（three.js）。没有课：带着自己的角色在场景里走，点任何东西听它的英文、看英文解释、存成词卡；跟场景里的人用英语办一件事。界面、词义、提示、台词全是英文（登录页和验证码邮件也指定英文，`ui_locales=en`）；只有单词面板和词卡另外给母语意思和例句翻译。首页（`/`）是一个 3D 小火车站，自己的角色站在月台上，右边浮着场景列表，每个场景有自己的地址（`/en/village`），单独打包、打开时才下载。现在有三个场景：村口水果摊（`/en/village`，跟摊主 Rosie 买水果）；咖啡馆（`/en/cafe`，Corner Café：点饮料、点吃的、听号取餐、饮料做错了跟店员说、问座位有没有人，五个任务随便哪个先做，每次点什么、几号、要不要加热、座位有没有人都随机，要点的东西画在左上角的「Your order」卡上）；医院（`/en/hospital`，前台登记、跟护士说宫缩、打无痛、分娩、新生儿检查、出院前问问题，六个任务互不依赖、哪个先做都行，每次的周数、宫缩、疼痛分、男女、体重身长都随机，答案在左上角的「My notes」卡上）。

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # 类型检查 + 打包到 dist/
npm run voice    # 新增或改了要读的句子后，重新录音（见下面「朗读」）
```

进度存在 lingo 自己的 API 里（见下面「进度和 API」）。本地开发要同时起它：

```bash
cd server && npm install && npm run dev:db   # 本地 Postgres 17（docker，127.0.0.1:55432）
cd server && npm run dev                     # API 在 127.0.0.1:8787，vite 把 /api 转给它
cd server && npm test                        # API 的端到端测试（用本地库里单独的 lingo_test 库）
```

## 玩法

- **首页**：背景是一个乡间小火车站（`src/lobby/`）：月台、停着的火车车尾、站钟（走的是本机时间）、白底墨绿边的「Lingo」站名牌、栅栏外的田野和树，天空、云、远山、树和村子共用。自己的角色站在月台上（宽屏在左边三分之一处，手机在上方），头顶是英文名，会四处看、点头、隔一阵挥手；换动物时马上换、挥一下手。右边挂着发车牌（墨绿铁框、深色牌面，两根吊杆伸到屏幕顶上，右上角是本机时间），每个场景是一班车：站台号、目的地、副标题、简介、「Found 31 / 41 words」进度条、在线人数，打开时几行依次翻出来；登录、第一次设置、改资料都在钉在发车牌上的米白告示纸上。角色下面是车票：票根「ADMIT ONE」、乘客名字和动物、找到的词数、词卡数、「Open my word cards」和「Edit profile」。第一次来（母语、动物、英文名有一样没定）告示纸先是设置：选母语、选动物、填英文名（必填，多人时显示在头顶），点「Let's go」才出发车牌上的场景。页面本身是普通 DOM，先在天空色背景上出来；three.js 和车站在后台加载好再淡入（之后进场景就不用再下载，多下载约 80 KB gzip）。车站整片是亮色，泛光调低到 0.08，不然一片发白；不支持 WebGL 时留着天空色背景，别的照常。每个场景的词表（不含 3D）登录后才拿来算进度。
- **登录**：进场景前要先登录（首页和场景的开始卡片都能登），登录完回到原来那一页。用的是 lab115 各站共用的账号（auth.lab115.com，自建 Logto，见根目录 README 的「Sign-in」）。开始卡片上「Sign in / sign up with email」去 Logto 的登录页收验证码；「Continue with Google」直接跳到 Google（大陆打不开，所以邮箱是主按钮）。
- **进度存在服务器上**：每个场景找到的词、词卡、做完的任务、角色名字母语都在 lingo 的 API 里（见下面「进度和 API」），浏览器 localStorage 只是副本和没发出去的改动。每次进来先把没发的改动发掉、再从服务器读；之后每个改动约 1.5 秒后发出，切走或关掉页面时再发一次，断网时留着下次补发。换成别的账号登录则从那个账号的进度开始，不混在一起。退出登录会清掉本地这份。
- **角色**：第一次来在首页的设置里选一个：狐狸、兔子、小熊（直立走路的简单小动物：一种毛色、豆豆眼、小鼻子，每种只留一个特征——狐狸的白下巴和白尾尖、小熊的浅色口鼻、兔子的长耳朵；不穿衣服，医院里才换病号服）；直接打开场景链接、还没选过的在开始卡片上选。选择跟着账号走，之后直接进；首页「Edit profile」和场景左上角的头像都可以随时换（对话中不能换）。
- **走路**：点地面走过去（地上出一个小标签，比如 grass 草，点它才打开词卡），电脑上也能用 WASD / 方向键，方向跟着镜头。镜头跟在主角身后，拖动绕着主角转。
- **点物品**：村子里 41 个可点的东西（水果、摊上的物件、村子里的树 / 房子 / 猫、远处的 hill / cliff / mountain……），不用先走过去。点了会弹一下、读出英文，底部出词卡（音标、简单英文解释、例句），主角会转头看过去。
- **任务**：每个场景有一张任务清单（左上角「Tasks 1/5」，点开是全部任务，做过的打勾），选一个就是当前任务，它的人头顶一直有「Talk to …」气泡（其他人只在走近、看得到时才有）。任务之间没有先后、不跳时间、不把人挪到别的房间；跟人说话就做当前任务（不是他的就做他第一个没做过的）。从头做到尾才记一次（`completeTask`，连同这次随机到的内容存到服务器），中途退出什么都不记。做完卡片只有「Do it again」和「Back to …」，不写下一步。首页发车牌每个场景写着做完了几个。任务在各场景 `content.ts` 的 `tasks` 里，对话由人物的 `conversation(task)` 按任务给。
- **买水果**：五个任务，一种水果一个（Buy apples / bananas / oranges / lemons / pears）。点 Rosie，主角先走到摊前再开始对话，镜头换到主角肩后。数量（2–5）和价钱（= 数量，价签写着 $1 each）每次随机。购物清单只画图、不写英文。选错了 Rosie 会按情理回应；中间要在摊上点出她要的纸袋；付钱那步的干扰项是 three / thirteen / thirty 这类易混的数，选对后主角伸手、硬币从手里飞到柜台上。
- **词卡 = 生词本**：没有复习排期、不打分。右上角「Cards」显示收藏了几张，点开一张一张翻（正面英文，点一下看母语意思、英文解释、例句，左右切换），下面是全部卡片的列表，新收藏的在前；翻面后可以移除。一个词只有一张卡，不分场景。每张卡存着这个词本身（拼写、音标、英文解释、例句、当时的母语意思），在哪个场景都能看；多场景之前存的卡没有这份，按村子的词表补；改英文之前存的卡只有中文意思，换成当前页面词表里的英文解释，查不到就不显示解释。右上角「Found」只数在当前场景里点到的词。
- **母语**：现在只有简体中文和繁體中文（台湾用词）。首页第一次设置时选，直接打开场景链接、还没选过的在开始卡片上选，之后在首页「Edit profile」或场景左上角菜单里改；存在本机和服务器上，跟角色一样同步。每个场景每种语言一个文件（`scenes/<id>/translations/<lang>.ts`，按词 id 给意思和例句翻译，每个词都要有），打开场景只下载用户那一种。单词面板和词卡翻面后：母语意思大字高亮，下面是英文解释和例句，例句下面是翻译；点字幕里的词、物体头顶的标签仍只有英文。存卡时把当时的母语意思一起存进卡里，换场景也能看；卡里没有当前语言的，用当前场景的翻译补；改英文之前存的卡在选简体时用卡里原来的中文。加一种语言：`data/native.ts` 加进 `NATIVE_LANGS`，每个场景加一个翻译文件并在它的 `content.ts` 里登记。
- **朗读**：所有会读出来的句子都提前用 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)（开源 TTS，Apache-2.0）录成 mp3，放在 `public/voice/`，每个人听到的声音一样。词卡、字幕里点的单词用旁白声音 `af_heart`（`NARRATOR_VOICE`），场景里每个人用自己的声音（Rosie 也是 `af_heart`，在各场景的 `content.ts` 改）；主角说的话按角色换声音（狐狸 `am_puck`、兔子 `af_bella`、小熊 `bm_george`，在 `src/data/avatars.ts` 改）；场景可以用 `content.ts` 的 `learnerVoice` 统一主角的声音（医院里主角是准妈妈，不管选哪个动物都用 `af_bella`）。「慢一点」是 0.75 倍速播放（音调不变）。查不到录音的句子才退回浏览器自带的朗读。

## 代码结构

| 位置 | 内容 |
| --- | --- |
| `src/main.ts` | 路由：`/` 场景列表，`/<语言>/<场景>` 打开一个场景，`/callback` 登录回来 |
| `src/home/home.ts` | 首页：右边浮层（登录、第一次的设置，或场景列表和各场景进度）、角色下面的名字卡片；纯 DOM，车站在后台加载 |
| `src/lobby/lobby.ts` | 首页背后的车站：渲染循环、镜头构图（用 setViewOffset 把角色放到屏幕左边三分之一 / 手机上方）、角色待机和挥手、头顶名字 |
| `src/lobby/station.ts` | 车站的 3D 内容：月台、铁轨、火车、站房、站名牌、站钟、路灯、长椅、行李箱、栅栏和田野（场景列表在页面自己的发车牌上） |
| `src/scenes/catalog.ts` | 场景清单（首页顺序、标题、封面颜色），每个场景按需加载 |
| `src/scenes/<id>/content.ts` | 场景的词、人物（名字和声音）、所有台词；不碰 three.js，录音脚本也读它 |
| `src/scenes/<id>/index.ts` | 场景的 3D：搭场景、地面和碰撞、镜头参数、每个人的对话和场景反馈 |
| `src/scenes/village/` | 村子：词表（id 存进了用户的词卡，别改名）、买水果的对话、地形、天空、草、树、水果摊、Rosie |
| `src/scenes/cafe/` | 咖啡馆：词表、五个任务的对话和价钱（`dialogue.ts`）、点单卡上的图（`icons.ts`）、店里的东西（`props.ts`：咖啡机、点心柜、杯子、杯盖、价目表…）、布局和每个任务的动作（`index.ts`） |
| `src/scenes/hospital/` | 医院：词表、六个任务的对话（`dialogue.ts`）、医院专用道具（`props.ts`，含宝宝：方块头的人类宝宝，自己的宝宝每次进来随机一种肤色，育婴室另外还有三个）、医护人员的身高和站姿（`people.ts`）、房间布局和每个任务开始时的场景状态（`index.ts`） |
| `src/engine/game.ts` | 所有场景共用的页面：主角、跟随镜头、点东西、标签、词卡、生词本、开始卡片 |
| `src/engine/scene.ts` | 场景要交给引擎的东西（接口） |
| `src/engine/nav.ts` | 室内寻路（网格 A*）：点人或地面时绕开墙和家具走过去 |
| `src/engine/conversation.ts` | 对话流程：说台词、选回答、在场景里点东西、跑场景给的反馈动画 |
| `src/engine/dialogue.ts` | 对话的数据结构、「That's a … I need …」这类通用句子 |
| `src/engine/glossary.ts` | 字幕里点单词的简单英文解释（常用词在这里，场景补自己的；a / the / is 这类语法词不给解释，点了只读音） |
| `src/engine/content.ts` | 场景内容的接口；列出一个场景所有要录音的句子 |
| `src/data/words.ts` | 词的结构、当前页面的词表登记 |
| `src/data/avatars.ts` | 可选角色（兔子、猫、熊猫、狐狸、熊、狗）和各自的配音声音、旁白声音；12-10 那一天存下的 woman-a … man-c 自动换成同位置的动物 |
| `src/session.ts` | 登录状态（首页和场景共用）：找到用户、同步进度、退出 |
| `src/auth.ts` | 登录 / 退出（`@logto/browser`），给 API 和 Nakama 的令牌；读账号 custom data 里的旧进度（只读，搬家用） |
| `src/api.ts` | 调 lingo API：读全部进度、发改动 |
| `src/sync.ts` | 进度同步：每次进来先发完没发的改动、再以服务器为准；之后每个改动排队发；第一次进来把旧进度搬到服务器 |
| `src/store.ts` | 进度的本地副本（localStorage）：每个场景各自找到的词、词卡、做完的任务、角色名字母语；每个改动发一条 op |
| `server/` | lingo API（`lingo-api` 服务）：Node + Postgres，见下面「进度和 API」 |
| `src/speech.ts` | 播放录音；没有录音时用浏览器朗读 |
| `src/voiceKey.ts` | 录音文件名 = 声音 + 句子的哈希（浏览器和录音脚本共用） |
| `tools/voice/` | 录音脚本（`npm run voice`），依赖单独安装，不进网站构建 |
| `tools/characters/` | 生成 `src/world/heads.png`（`python3 -I tools/characters/make-heads.py`，要 ffmpeg）；Kenney 原贴图和授权放在 `kenney-blocky/`，不进网站构建 |
| `src/world/renderer.ts` | 离屏渲染 → 泛光（仅高画质）→ 细描边 + 调色 → 草最后单独画（不描边） |
| `src/world/toon.ts` | 材质：两阶柔和明暗、世界坐标的笔触纹理、边缘光；`enlarge` 把小东西（松饼、笔、杯子）画得比真实大，镜头离得远也看得清 |
| `src/world/blocky.ts` | 所有角色的身体：Kenney「Blocky Characters」（CC0，kenney.nl/assets/blocky-characters）的六个方块，按它的贴图排布在代码里搭；场景里的人用 Kenney 的头（`heads.png`），主角是动物：方块头上画毛色、嘴套、鼻子、眼睛，头顶加方块耳朵（尖、长、圆、垂）；衣服在运行时画到身体、手臂和腿上 |
| `src/world/heads.png` | 场景里每个人的头，每格一个；由 `tools/characters/make-heads.py` 从 Kenney 的贴图生成（有几个改了肤色、发色） |
| `src/world/looks.ts` | 谁长什么样、穿什么：主角的 6 种动物、病号服，Rosie、咖啡馆的 Sam / Jo / Alex 和医院里的人；画在衣服上的细节（V 领、胸牌、眼镜、白大褂、领带、领结、听诊器、手术帽、挂表、围裙） |
| `src/world/npc.ts` | 场景里的人：站姿、看人、说话（头轻轻点）、挥手点头 |
| `src/world/indoor.ts` | 室内通用件：地板、带门窗的墙（镜头被挡时降成矮墙）、桌椅柜子水槽钟画等家具 |
| `src/world/player.ts` | 主角：走路、碰撞（地面由场景给）、动作、换角色、换病号服 |
| `src/ui/*.ts` | 单词面板、对话面板、生词本（`wordBook.ts`）、3D 标签 |
| `src/multiplayer/connection.ts` | 多人：连游戏服务器（Nakama）、进场景的房间、断线重连、收发位置和外观 |
| `src/multiplayer/crowd.ts` | 多人：别的玩家的角色（晚 0.15 秒平滑跟随）、头顶名字、只画最近的几个 |
| `tools/multiplayer/` | 本地多人测试：一个本地 Nakama（`docker-compose.yml`）和走来走去的机器人（`bots.mjs`） |

### 加一个场景

1. 建 `src/scenes/<id>/`：`words.ts`（词；和别的场景同一个词就用同一个 id 和同样的内容）、`content.ts`（导出 `SceneContent`，`tasks` 列出任务，任务 id 会存进服务器、别改名）、`index.ts`（默认导出 `SceneDefinition`）。
2. 在 `src/scenes/catalog.ts` 里加一项。
3. `npm run voice` 录新句子。

开发时（只在 `npm run dev`）控制台里有 `lingoGame`（正在跑的页面）；咖啡馆有 `lingoCafe.goto('pick-up')`（`order-drink` / `order-food` / `pick-up` / `fix-order` / `find-seat`）；医院另有 `lingoHospital.goto('nursery')` 站到某个任务的人面前（`check-in` / `labor` / `epidural` / `delivery` / `nursery` / `recovery`）。

画风是开阔、有绘画感的卡通渲染：两阶柔和明暗（阳光偏暖、阴影偏蓝）、边缘光、手绘笔触、细描边、越远越淡的空气透视、风吹草浪。模型全部用代码拼，没有外部素材；不用任何现成游戏的角色、地名、界面或音乐。手机等低画质设备关掉泛光、草和阴影贴图减量。

## 多人

同一个场景里的人能看到彼此走动：角色、英文名（头顶）、病号服、腕带、坐在床上、正在和场景里的人说话（名字旁一个对话图标）。对话、剧情、NPC 都只在自己的浏览器里跑，各走各的。

- 登录还是 Logto。游戏服务器是 survivors 的那个 Nakama（https://nakama.lab115.com），lingo 的服务端在 `apps/survivors/nakama/modules/lingo.lua`（登录钩子、找房间、在线人数）和 `lingo_room.lua`（房间）。
- 进 Nakama 用 custom id `logto_<Logto 用户 id>`，同时把 Logto 的 access token 交过去；Nakama 拿它问 Logto 的 `/api/my-account` 这是谁，对得上才放行，token 不留。lingo 的 Nakama 账号不写 display name（survivors 改名查重会查所有账号的 display name）。
- 每个场景（`en/village`）按需开房间，每间最多 20 人，新来的进人最多、还没满的那间；空了 30 秒自动关。服务端校验外观（名字规则同输入框，加屏蔽词）和走路速度（瞬移每秒最多一次，场景切段用得上）。
- 首页卡片上的「N 人在线」登录后才有（Nakama 只回答登录了的人）。
- 连不上服务器不影响玩，过一会儿自动重试；页面切到后台 20 秒退出房间，回来再进；离开页面立刻退出。
- 改了 lingo 的 Lua，推上去会重建 Nakama，survivors 在线的人会断一下（存档和排行榜不受影响）。

本地开发时，`npm run dev` 的页面连本机的 Nakama，不连线上：

```bash
docker compose -f tools/multiplayer/docker-compose.yml up -d   # 本地 Nakama，模块直接挂 apps/survivors/nakama/modules（改了 Lua 要 restart nakama）
node tools/multiplayer/bots.mjs en/village 3                     # 3 个机器人在村子里转圈；en/hospital 也行
```

本地 Nakama 允许 `logto_bot-<n>` 不带 token 登录（`LINGO_DEV_BOTS=1`，线上没有这个环境变量）；真人登录照样去 Logto 核对。

## 录音

改了任何场景的词、台词或人物声音，或者 `avatars.ts` 里的声音之后（脚本按 `catalog.ts` 读每个场景的 `content.ts`）：

```bash
npm --prefix tools/voice install   # 只要一次；第一次跑会下载约 300 MB 的模型
npm run voice                      # 只录新句子，删掉没用的录音，更新 src/data/voiceClips.json
```

要装 ffmpeg（`brew install ffmpeg`）。全部重录（比如换了生成参数）就把 `src/voiceKey.ts` 里的 `VOICE_VERSION` 加一；文件名跟着变，不会被 CDN 缓存成旧录音。录好的 mp3 直接提交，线上构建不需要模型。

## 进度和 API

进度以服务器为准：根目录 `docker-compose.yml` 里的 `lingo-api` 服务（代码在 `server/`），挂在 `lingo.lab115.com/api`（和网页同域名，Traefik 按路径分），数据在共用 Postgres（`docker-compose.data.yml`）的 `lingo` 库，归 `lingo` 角色（不是超级用户），每小时随其他库一起备份（`infra/backup`）。

- **认人**：页面带上用户的 Logto 访问令牌（和给 Nakama 的是同一个），API 拿它问 Logto 的 Account API 是谁，答案记 5 分钟。Logto 拒绝 → 401，页面重新登录；Logto 连不上 → 503，页面保留改动稍后再发。
- **两个接口**：`GET /api/progress` 读全部进度；`POST /api/ops` 发一批改动（op）。op 有：`profile`（角色 / 名字 / 母语，新的覆盖旧的）、`found`（在某个场景找到一个词）、`card` / `uncard`（收藏、移除，按 `updatedAt` 新的赢，移除的卡留一行标记，旧副本不会把它带回来）、`task`（一个从头做到尾的任务；做一半的不发）、`imported`（旧进度搬完了）。每条 op 重发都不会改变结果，所以页面只在服务器确认后才把它从队列里删掉。
- **表**：`learners`（Logto 用户 id、角色、名字、母语）、`found_words`（谁在哪个场景找到哪个词）、`cards`（生词本，没有复习排期）、`task_completions`。表结构在 `server/src/db.ts` 的 `MIGRATIONS`，API 启动时自动升级；已经上线的迁移别改，加新的一条。
- **词和词卡不分场景，只有计数分**：同一个词在两个场景都有（door、window……），各自要在那个场景里点到才算那个场景找到；词卡只有一张。
- **旧进度**：API 之前进度存在 Logto 账号 custom data 的 `lingo` 段和浏览器里。每个账号第一次用新版时，页面把这两份合起来发给 API（旧的「找到的词」是一个总列表，按词属于哪个场景分过去，两个场景都有的词两边都算；旧词卡只搬词和收藏时间，复习排期不要了），再发 `imported`。账号里那份旧数据没删。

## 部署

线上是 https://lingo.lab115.com（根目录 `docker-compose.yml` 里的 `lingo` 服务），推到 `main` 后 Coolify 自动部署。`Dockerfile` 先用 Node 构建，再用 nginx 提供 `dist/`。API 是同一个 Coolify 应用里的 `lingo-api` 服务（`server/Dockerfile`，Node 直接跑 TypeScript），数据库密码在 Coolify 的环境变量 `LINGO_DB_PASSWORD`。

域名不绑定英语，也不绑定村子：语言和场景都在路径里（`/en/village`，以后 `/ja/market` 这样加），根路径是场景列表。nginx 把不存在的路径都交给 `index.html`，由 `src/main.ts` 分路。
