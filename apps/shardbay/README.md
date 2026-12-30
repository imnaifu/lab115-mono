# 星际跑商 / Star Trade

异步多人太空贸易游戏：低价买进，选目的地起飞（不能反悔），等几十分钟到几小时，到港揭晓。
所有人共用一个市场，每个赛季约一周，换一批开放的星球。线上是 https://startrade.lab115.com ，设计文档在 https://startrade.lab115.com/guide/ 。推到 `main` 就会部署（根目录 `docker-compose.yml` 的 `shardbay` 和 `shardbay-api`）。之前叫「曲速商人 / Warp Trader」和「碎星湾 / Shardbay」，两个旧网址 2026-12-29 起都停了；目录、服务、数据库和浏览器里的存储键仍叫 `shardbay`。

- `design/整体设计.md`：**先看这份**，系统怎么连在一起、经济循环、已知问题、去掉的设计和原因
- `design/机制.md`：**全部已生效的机制**，税、海盗、情报、bot 等。改玩法要同步更新
- `design/第一版方案.html`：机制、画面、数值、做到哪了和早期样稿。它是生成的，改 `design/整体设计.md`、`design/机制.md` 或 `design/source/plan.html`
- `design/基础数值.md`：全部基础数值，由代码生成
- `server/src/rules.ts`：规则和数值，服务器和网页共用这一份
- `server/src/game.ts`：玩家能做的事；`world.ts`：赛季、产出和库存、bot，每分钟跑一次
- `src/`：网页（Vite + React），以后用 Capacitor 打包成 App
- `src/account.tsx`、`server/src/account.ts`：可选登录，用 lab115 各站共用的 Logto（根目录 README 的「Sign-in」），应用叫 Star Trade，只允许跳回正式网址的 `/callback`，所以本地点登录会被 Logto 拒绝。清库时 `devices` 表要和 `players` 一起清
- `src/scenes.tsx`：起飞和到港（含被抢、抢到货）的过场动画，动作写在 `src/styles.css` 末尾；系统开了「减弱动态效果」就不播
- `src/art.tsx`、`src/ship.tsx`：星球、货物、飞船的图；`design/source/fonts.py`：把标题和数字字体裁到只剩用到的字，加了新字要重跑，漏了测试会报错
- `design/source/share.sh`：生成分享预览图 `public/share.png` 和手机桌面图标 `public/icon.png`，改完把 `index.html` 里的 `?v=` 加一
- `src/lang.ts`、`src/names.ts`：中英双语。每句话写成 `say('中文', 'English')`；新加星球、bot 名字要补英文，漏了测试会报错

## 本机运行

需要 Node 22.18 以上和 Docker。

```bash
cd apps/shardbay/server && npm install && npm run dev:db && npm run dev
```

另开一个终端：

```bash
cd apps/shardbay && npm install && npm run dev
```

打开 http://localhost:5191 。手机连同一个 Wi-Fi，用电脑的局域网地址加 `:5191` 也能玩。

## 检查（在 server/ 里运行，先开着数据库）

- `npm test`：规则、交易、并发、换赛季
- `npm run check`：类型检查
- `npm run numbers`：改了 `rules.ts` 的数值后，更新两份文档
- 改了机制或方案正文后：`python3 ../design/source/build.py && npm run numbers`
- `npm run fairness`：用真正的服务器代码跑 8 个完整赛季，比较不同打法、上线频率、时区和加入时间，约 2 分钟

## 还没做

到港提醒、绑定登录、防脚本和小号、星门、优胜者命名、打包 App。
