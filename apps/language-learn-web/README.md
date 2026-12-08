# English Village

在一个开阔的 3D 小村子里学英语（three.js）。没有课：带着自己的角色在村子里走，点任何东西听它的英文、看中文意思、存成词卡；走到摊主 Rosie 跟前，用英语买一次水果。

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # 类型检查 + 打包到 dist/
```

## 玩法

- **走路**：点地面走过去（地上出一个小标签，比如 grass 草，点它才打开词卡），电脑上也能用 WASD / 方向键，方向跟着镜头。镜头跟在主角身后，拖动绕着主角转。
- **点物品**：41 个可点的东西（水果、摊上的物件、村子里的树 / 房子 / 猫、远处的 hill / cliff / mountain……），不用先走过去。点了会弹一下、读出英文，底部出词卡（音标、中文、例句），主角会转头看过去。
- **买水果**：点 Rosie，主角先走到摊前再开始对话，镜头换到主角肩后。每次随机一种水果、数量（2–5）和价钱（= 数量，价签写着 $1 each）。购物清单只画图、不写英文。选错了 Rosie 会按情理回应；中间要在摊上点出她要的纸袋；付钱那步的干扰项是 three / thirteen / thirty 这类易混的数，选对后主角伸手、硬币从手里飞到柜台上。
- **词卡复习**：存在 localStorage，记得的按 1、3、7、14、30、60 天往后排，不记得的 10 分钟后再来。
- **朗读**：浏览器自带的 Web Speech API，自动挑设备上最好的英文声音；Rosie 和学习者各用一个声音。

## 代码结构

| 位置 | 内容 |
| --- | --- |
| `src/data/words.ts` | 词表（id 存进了用户的词卡，别改名） |
| `src/data/dialogue.ts` | 买水果的对话脚本、随机生成、字幕词义表 |
| `src/conversation.ts` | 对话流程和场景反馈（水果进袋、硬币落桌） |
| `src/world/renderer.ts` | 离屏渲染 → 泛光（仅高画质）→ 细描边 + 调色 → 草最后单独画（不描边） |
| `src/world/toon.ts` | 材质：两阶柔和明暗、世界坐标的笔触纹理、边缘光 |
| `src/world/environment.ts` | 天空、阳光、空气透视（替换了 three 的雾 shader chunk）、小路、云 |
| `src/world/terrain.ts` | 地形高度（唯一来源）、丘陵和台地、远处山脉 |
| `src/world/person.ts` | 主角和 Rosie 共用的人物骨架 |
| `src/world/player.ts` | 主角：外形、走路、碰撞、动作 |
| `src/world/*.ts` | 其余：草、树、水果摊、村子、Rosie |
| `src/ui/*.ts` | 词卡底栏、对话面板、复习弹窗、3D 标签 |

画风是开阔、有绘画感的卡通渲染：两阶柔和明暗（阳光偏暖、阴影偏蓝）、边缘光、手绘笔触、细描边、越远越淡的空气透视、风吹草浪。模型全部用代码拼，没有外部素材；不用任何现成游戏的角色、地名、界面或音乐。手机等低画质设备关掉泛光、草和阴影贴图减量。

## 部署

线上是 https://lingo.lab115.com（根目录 `docker-compose.yml` 里的 `lingo` 服务），推到 `main` 后 Coolify 自动部署。`Dockerfile` 先用 Node 构建，再用 nginx 提供 `dist/`。

域名不绑定英语，也不绑定村子：以后加语言或场景用路径区分（比如 `/en/village`、`/ja/market`），现在根路径就是英语村子。
