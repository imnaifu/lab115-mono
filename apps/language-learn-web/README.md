# lingo

在一个个 3D 小场景里学英语（three.js）。没有课：带着自己的角色在场景里走，点任何东西听它的英文、看英文解释、存成词卡；跟场景里的人用英语办一件事。界面、词义、提示、台词全是英文（登录页和验证码邮件也指定英文，`ui_locales=en`）；只有单词面板和词卡另外给母语意思和例句翻译。首页（`/`）是场景列表，每个场景有自己的地址（`/en/village`），单独打包、打开时才下载。现在有两个场景：村口水果摊（`/en/village`，跟摊主 Rosie 买水果）；医院（`/en/hospital`，演准妈妈，从前台登记、待产、打无痛、分娩、新生儿检查一直到抱宝宝出院，六段对话按顺序走，每局的周数、宫缩、疼痛分、男女、体重身长都随机，答案在左上角的「My notes」卡上）。

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # 类型检查 + 打包到 dist/
npm run voice    # 新增或改了要读的句子后，重新录音（见下面「朗读」）
```

## 玩法

- **登录**：进场景前要先登录（首页和场景的开始卡片都能登），登录完回到原来那一页。用的是 lab115 各站共用的账号（auth.lab115.com，自建 Logto，见根目录 README 的「Sign-in」）。开始卡片上「Sign in / sign up with email」去 Logto 的登录页收验证码；「Continue with Google」直接跳到 Google（大陆打不开，所以邮箱是主按钮）。
- **进度存在账号里**：发现的词、词卡、角色都放在账号的 `customData.lingo` 里，浏览器 localStorage 只是工作副本。每次进来先从账号读，改动 2 秒后写回去，切走或关掉页面时再写一次。这个浏览器第一次登录时，会把之前存在本地的进度合并进账号；换成别的账号登录则从那个账号的进度开始，不混在一起。退出登录会清掉本地这份。
- **角色**：第一次进场景先在开始卡片上选一个：狐狸、兔子、小熊（都背着背包、系着围巾，直立走路）。选择跟着账号走，之后直接进；左上角的头像可以随时换（对话中不能换）。
- **走路**：点地面走过去（地上出一个小标签，比如 grass 草，点它才打开词卡），电脑上也能用 WASD / 方向键，方向跟着镜头。镜头跟在主角身后，拖动绕着主角转。
- **点物品**：村子里 41 个可点的东西（水果、摊上的物件、村子里的树 / 房子 / 猫、远处的 hill / cliff / mountain……），不用先走过去。点了会弹一下、读出英文，底部出词卡（音标、简单英文解释、例句），主角会转头看过去。
- **买水果**：点 Rosie，主角先走到摊前再开始对话，镜头换到主角肩后。每次随机一种水果、数量（2–5）和价钱（= 数量，价签写着 $1 each）。购物清单只画图、不写英文。选错了 Rosie 会按情理回应；中间要在摊上点出她要的纸袋；付钱那步的干扰项是 three / thirteen / thirty 这类易混的数，选对后主角伸手、硬币从手里飞到柜台上。
- **词卡复习**：存在账号里，记得的按 1、3、7、14、30、60 天往后排，不记得的 10 分钟后再来。每张卡存着这个词本身（拼写、音标、英文解释、例句），在哪个场景都能复习；多场景之前存的卡没有这份，按村子的词表补；改英文之前存的卡只有中文意思，复习时换成当前页面词表里的英文解释，查不到就不显示解释。右上角「已发现」只数当前场景的词。
- **母语**：现在只有简体中文和繁體中文（台湾用词）。首页登录后没选过就先问，开始卡片上也要选了才能进，之后在左上角菜单里改；存在本机和账号的 `customData.lingo.native`，跟角色一样同步。每个场景每种语言一个文件（`scenes/<id>/translations/<lang>.ts`，按词 id 给意思和例句翻译，每个词都要有），打开场景只下载用户那一种。单词面板和词卡翻面后：母语意思大字高亮，下面是英文解释和例句，例句下面是翻译；点字幕里的词、物体头顶的标签仍只有英文。存卡时把当时的母语意思一起存进卡里，换场景也能复习；卡里没有当前语言的，用当前场景的翻译补；改英文之前存的卡在选简体时用卡里原来的中文。加一种语言：`data/native.ts` 加进 `NATIVE_LANGS`，每个场景加一个翻译文件并在它的 `content.ts` 里登记。
- **朗读**：所有会读出来的句子都提前用 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)（开源 TTS，Apache-2.0）录成 mp3，放在 `public/voice/`，每个人听到的声音一样。词卡、字幕里点的单词用旁白声音 `af_heart`（`NARRATOR_VOICE`），场景里每个人用自己的声音（Rosie 也是 `af_heart`，在各场景的 `content.ts` 改）；主角说的话按角色换声音（狐狸 `am_puck`、兔子 `af_bella`、小熊 `bm_george`，在 `src/data/avatars.ts` 改）；场景可以用 `content.ts` 的 `learnerVoice` 统一主角的声音（医院里主角是准妈妈，不管选哪个动物都用 `af_bella`）。「慢一点」是 0.75 倍速播放（音调不变）。查不到录音的句子才退回浏览器自带的朗读。

## 代码结构

| 位置 | 内容 |
| --- | --- |
| `src/main.ts` | 路由：`/` 场景列表，`/<语言>/<场景>` 打开一个场景，`/callback` 登录回来 |
| `src/home/home.ts` | 首页：场景卡片 + 登录（纯 DOM，不加载 three.js） |
| `src/scenes/catalog.ts` | 场景清单（首页顺序、标题、封面颜色），每个场景按需加载 |
| `src/scenes/<id>/content.ts` | 场景的词、人物（名字和声音）、所有台词；不碰 three.js，录音脚本也读它 |
| `src/scenes/<id>/index.ts` | 场景的 3D：搭场景、地面和碰撞、镜头参数、每个人的对话和场景反馈 |
| `src/scenes/village/` | 村子：词表（id 存进了用户的词卡，别改名）、买水果的对话、地形、天空、草、树、水果摊、Rosie |
| `src/scenes/hospital/` | 医院：词表、六段对话（`dialogue.ts`）、医院专用道具（`props.ts`）、医护人员的衣着（`people.ts`）、房间布局和剧情推进（`index.ts`） |
| `src/engine/game.ts` | 所有场景共用的页面：主角、跟随镜头、点东西、标签、词卡、复习、开始卡片 |
| `src/engine/scene.ts` | 场景要交给引擎的东西（接口） |
| `src/engine/nav.ts` | 室内寻路（网格 A*）：点人或地面时绕开墙和家具走过去 |
| `src/engine/conversation.ts` | 对话流程：说台词、选回答、在场景里点东西、跑场景给的反馈动画 |
| `src/engine/dialogue.ts` | 对话的数据结构、「That's a … I need …」这类通用句子 |
| `src/engine/glossary.ts` | 字幕里点单词的简单英文解释（常用词在这里，场景补自己的；a / the / is 这类语法词不给解释，点了只读音） |
| `src/engine/content.ts` | 场景内容的接口；列出一个场景所有要录音的句子 |
| `src/data/words.ts` | 词的结构、当前页面的词表登记 |
| `src/data/avatars.ts` | 可选角色和各自的配音声音、旁白声音 |
| `src/session.ts` | 登录状态（首页和场景共用）：找到用户、同步进度、退出 |
| `src/auth.ts` | 登录 / 退出（`@logto/browser`），读写账号的 custom data |
| `src/sync.ts` | 进度和账号同步：第一次登录合并，之后以账号为准，改动写回 |
| `src/store.ts` | 进度的本地工作副本（localStorage） |
| `src/speech.ts` | 播放录音；没有录音时用浏览器朗读 |
| `src/voiceKey.ts` | 录音文件名 = 声音 + 句子的哈希（浏览器和录音脚本共用） |
| `tools/voice/` | 录音脚本（`npm run voice`），依赖单独安装，不进网站构建 |
| `src/world/renderer.ts` | 离屏渲染 → 泛光（仅高画质）→ 细描边 + 调色 → 草最后单独画（不描边） |
| `src/world/toon.ts` | 材质：两阶柔和明暗、世界坐标的笔触纹理、边缘光 |
| `src/world/person.ts` | 人物骨架（场景里的人） |
| `src/world/npc.ts` | 场景里的人：站姿、看人、说话、挥手点头；衣着由场景加 |
| `src/world/indoor.ts` | 室内通用件：地板、带门窗的墙（镜头被挡时降成矮墙）、桌椅柜子水槽钟画等家具 |
| `src/world/critter.ts` | 主角的三种动物造型（和 person.ts 同样的关节，外加尾巴、耳朵） |
| `src/world/player.ts` | 主角：围巾背包、走路、碰撞（地面由场景给）、动作、换造型 |
| `src/ui/*.ts` | 词卡底栏、对话面板、复习弹窗、3D 标签 |
| `src/multiplayer/connection.ts` | 多人：连游戏服务器（Nakama）、进场景的房间、断线重连、收发位置和外观 |
| `src/multiplayer/crowd.ts` | 多人：别的玩家的角色（晚 0.15 秒平滑跟随）、头顶名字、只画最近的几个 |
| `tools/multiplayer/` | 本地多人测试：一个本地 Nakama（`docker-compose.yml`）和走来走去的机器人（`bots.mjs`） |

### 加一个场景

1. 建 `src/scenes/<id>/`：`words.ts`（词；和别的场景同一个词就用同一个 id 和同样的内容）、`content.ts`（导出 `SceneContent`）、`index.ts`（默认导出 `SceneDefinition`）。
2. 在 `src/scenes/catalog.ts` 里加一项。
3. `npm run voice` 录新句子。

开发时（只在 `npm run dev`）控制台里有 `lingoGame`（正在跑的页面）；医院另有 `lingoHospital.goto(n)` 直接跳到第 n 段（0 登记 … 5 产后病房，6 出院后）。

画风是开阔、有绘画感的卡通渲染：两阶柔和明暗（阳光偏暖、阴影偏蓝）、边缘光、手绘笔触、细描边、越远越淡的空气透视、风吹草浪。模型全部用代码拼，没有外部素材；不用任何现成游戏的角色、地名、界面或音乐。手机等低画质设备关掉泛光、草和阴影贴图减量。

## 多人

同一个场景里的人能看到彼此走动：角色、英文名（头顶）、病号服、抱着的宝宝 / 安全座椅、腕带、坐在床上、正在和场景里的人说话（名字旁一个对话图标）。对话、剧情、NPC 都只在自己的浏览器里跑，各走各的。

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

## 部署

线上是 https://lingo.lab115.com（根目录 `docker-compose.yml` 里的 `lingo` 服务），推到 `main` 后 Coolify 自动部署。`Dockerfile` 先用 Node 构建，再用 nginx 提供 `dist/`。

域名不绑定英语，也不绑定村子：语言和场景都在路径里（`/en/village`，以后 `/ja/market` 这样加），根路径是场景列表。nginx 把不存在的路径都交给 `index.html`，由 `src/main.ts` 分路。
