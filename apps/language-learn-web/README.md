# English Village

在一个开阔的 3D 小村子里学英语（three.js）。没有课：带着自己的角色在村子里走，点任何东西听它的英文、看中文意思、存成词卡；走到摊主 Rosie 跟前，用英语买一次水果。

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # 类型检查 + 打包到 dist/
npm run voice    # 新增或改了要读的句子后，重新录音（见下面「朗读」）
```

## 玩法

- **登录**：进村前要先登录，用的是 lab115 各站共用的账号（auth.lab115.com，自建 Logto，见根目录 README 的「Sign-in」）。开始卡片上「用邮箱登录 / 注册」去 Logto 的登录页收验证码；「用 Google 登录」直接跳到 Google（大陆打不开，所以邮箱是主按钮）。
- **进度存在账号里**：发现的词、词卡、角色都放在账号的 `customData.lingo` 里，浏览器 localStorage 只是工作副本。每次进来先从账号读，改动 2 秒后写回去，切走或关掉页面时再写一次。这个浏览器第一次登录时，会把之前存在本地的进度合并进账号；换成别的账号登录则从那个账号的进度开始，不混在一起。退出登录会清掉本地这份。
- **角色**：第一次进村先在开始卡片上选一个：狐狸、兔子、小熊（都背着背包、系着围巾，直立走路）。选择跟着账号走，之后直接进；左上角的头像可以随时换（对话中不能换）。
- **走路**：点地面走过去（地上出一个小标签，比如 grass 草，点它才打开词卡），电脑上也能用 WASD / 方向键，方向跟着镜头。镜头跟在主角身后，拖动绕着主角转。
- **点物品**：41 个可点的东西（水果、摊上的物件、村子里的树 / 房子 / 猫、远处的 hill / cliff / mountain……），不用先走过去。点了会弹一下、读出英文，底部出词卡（音标、中文、例句），主角会转头看过去。
- **买水果**：点 Rosie，主角先走到摊前再开始对话，镜头换到主角肩后。每次随机一种水果、数量（2–5）和价钱（= 数量，价签写着 $1 each）。购物清单只画图、不写英文。选错了 Rosie 会按情理回应；中间要在摊上点出她要的纸袋；付钱那步的干扰项是 three / thirteen / thirty 这类易混的数，选对后主角伸手、硬币从手里飞到柜台上。
- **词卡复习**：存在账号里，记得的按 1、3、7、14、30、60 天往后排，不记得的 10 分钟后再来。
- **朗读**：所有会读出来的句子都提前用 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)（开源 TTS，Apache-2.0）录成 mp3，放在 `public/voice/`，每个人听到的声音一样。Rosie、词卡、字幕里点的单词用 `af_heart`；主角说的话按角色换声音（狐狸 `am_puck`、兔子 `af_bella`、小熊 `bm_george`，在 `src/data/avatars.ts` 改）。「慢一点」是 0.75 倍速播放（音调不变）。查不到录音的句子才退回浏览器自带的朗读。

## 代码结构

| 位置 | 内容 |
| --- | --- |
| `src/data/words.ts` | 词表（id 存进了用户的词卡，别改名） |
| `src/data/dialogue.ts` | 买水果的对话脚本、随机生成、字幕词义表 |
| `src/data/avatars.ts` | 可选角色和各自的配音声音 |
| `src/data/spoken.ts` | 所有要录音的句子（词、例句、对话所有组合、字幕单词），按谁说分组 |
| `src/auth.ts` | 登录 / 退出（`@logto/browser`），读写账号的 custom data |
| `src/sync.ts` | 进度和账号同步：第一次登录合并，之后以账号为准，改动写回 |
| `src/store.ts` | 进度的本地工作副本（localStorage） |
| `src/speech.ts` | 播放录音；没有录音时用浏览器朗读 |
| `src/voiceKey.ts` | 录音文件名 = 声音 + 句子的哈希（浏览器和录音脚本共用） |
| `tools/voice/` | 录音脚本（`npm run voice`），依赖单独安装，不进网站构建 |
| `src/conversation.ts` | 对话流程和场景反馈（水果进袋、硬币落桌） |
| `src/world/renderer.ts` | 离屏渲染 → 泛光（仅高画质）→ 细描边 + 调色 → 草最后单独画（不描边） |
| `src/world/toon.ts` | 材质：两阶柔和明暗、世界坐标的笔触纹理、边缘光 |
| `src/world/environment.ts` | 天空、阳光、空气透视（替换了 three 的雾 shader chunk）、小路、云 |
| `src/world/terrain.ts` | 地形高度（唯一来源）、丘陵和台地、远处山脉 |
| `src/world/person.ts` | Rosie 的人物骨架 |
| `src/world/critter.ts` | 主角的三种动物造型（和 person.ts 同样的关节，外加尾巴、耳朵） |
| `src/world/player.ts` | 主角：围巾背包、走路、碰撞、动作、换造型 |
| `src/world/*.ts` | 其余：草、树、水果摊、村子、Rosie |
| `src/ui/*.ts` | 词卡底栏、对话面板、复习弹窗、3D 标签 |

画风是开阔、有绘画感的卡通渲染：两阶柔和明暗（阳光偏暖、阴影偏蓝）、边缘光、手绘笔触、细描边、越远越淡的空气透视、风吹草浪。模型全部用代码拼，没有外部素材；不用任何现成游戏的角色、地名、界面或音乐。手机等低画质设备关掉泛光、草和阴影贴图减量。

## 录音

改了 `words.ts`、`dialogue.ts` 或 `avatars.ts` 里的声音之后：

```bash
npm --prefix tools/voice install   # 只要一次；第一次跑会下载约 300 MB 的模型
npm run voice                      # 只录新句子，删掉没用的录音，更新 src/data/voiceClips.json
```

要装 ffmpeg（`brew install ffmpeg`）。全部重录（比如换了生成参数）就把 `src/voiceKey.ts` 里的 `VOICE_VERSION` 加一；文件名跟着变，不会被 CDN 缓存成旧录音。录好的 mp3 直接提交，线上构建不需要模型。

## 部署

线上是 https://lingo.lab115.com（根目录 `docker-compose.yml` 里的 `lingo` 服务），推到 `main` 后 Coolify 自动部署。`Dockerfile` 先用 Node 构建，再用 nginx 提供 `dist/`。

域名不绑定英语，也不绑定村子：以后加语言或场景用路径区分（比如 `/en/village`、`/ja/market`），现在根路径就是英语村子。
