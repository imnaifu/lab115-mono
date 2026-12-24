# lab115 apps

A monorepo of **independent Next.js apps**, one per subdomain. Each app under
`apps/<name>/` is a self-contained Next.js project (its own `package.json`,
deps and `Dockerfile`). A single `docker-compose.yml` builds them all and
Traefik routes each domain to its container. Coolify auto-deploys on push.

```
repo/
├── apps/
│   ├── home/                 # lab115.com — the lab's front door
│   ├── converter/            # converter.lab115.com — bilingual unit converter
│   │   ├── package.json / next.config.mjs / tsconfig.json / Dockerfile
│   │   ├── public/
│   │   └── src/{app,components,data,hooks,utils,i18n.ts,icons.ts,index.css}
│   ├── daily/                # daily.lab115.com — site *and* cron in one container
│   ├── madlibs/              # madlibs.lab115.com — 疯狂填词 fill-in-the-blank stories
│   ├── simulation-lab/       # video.lab115.com — simulation videos: preview online, rendering local
│   ├── language-learn-web/   # lingo.lab115.com — learn a language by walking a 3D scene (three.js + Vite, nginx)
│   ├── space-trader/         # warp-trader.lab115.com — 曲速商人 (Warp Trader), async multiplayer trading game (Vite + an API in server/)
│   ├── xhs-watcher/          # local worker — not deployed either
│   └── xhs-watch-ext/        # Chrome extension — not deployed at all
├── docker-compose.yml        # one service per app + Traefik host routing
└── .github/workflows/ci.yml  # quality gate (builds each app on PR/push)
```

Not every app is a website: an `apps/*` entry can also be a **headless worker**
(a container with no Traefik labels and no port) or a **client-side artifact**
that is never deployed (e.g. a Chrome extension). The only hard requirement is a
`package.json` with a `build` script and a lockfile — CI auto-discovers
`apps/*/` and builds each one, picking npm or yarn from whichever lockfile the
app carries (`package-lock.json` wins if both are present). A `Dockerfile` is only needed for entries that get a compose service.

## Deploy

Deployment is handled by **Coolify's native git integration** — no custom CI:

- Coolify resource = a **Docker Compose** app connected to this repo
  (compose file `docker-compose.yml`), auto-deploy on push to `main`.
- `git push` → Coolify builds each `apps/*` context (Docker layer cache skips
  unchanged apps) → runs the containers → Traefik + Let's Encrypt serve them.
- Wildcard `*.lab115.com` DNS + a DNS-01 wildcard cert means new subdomains
  need no DNS/cert changes.

## Add a new app

1. Drop the (Claude-design-exported) Next.js project into `apps/<name>/`.
2. Ensure it has a `Dockerfile` — copy `apps/converter/Dockerfile` if missing
   (standard Next.js `output: "standalone"` image, works for any Next app).
3. In `docker-compose.yml`, copy the `converter` service block and change:
   the service name, `build.context` (`./apps/<name>`), every `converter` in
   the Traefik labels, and the `Host(...)` domain.
4. Point the subdomain at the server (or rely on the `*.lab115.com` wildcard),
   then `git push`.

## Develop a single app

```bash
cd apps/converter
npm install
npm run dev      # http://localhost:3000
npm run build    # production build (output: standalone)
```

## Sign-in (auth.lab115.com)

One account for every lab115 site: a self-hosted [Logto](https://github.com/logto-io/logto)
(open source, MPL-2.0), the `logto` service in `docker-compose.platform.yml` with its database in
the shared Postgres of `docker-compose.data.yml` (see "Three Coolify apps" in `docker-compose.yml`). Sites sign
people in through it with standard OIDC (PKCE for static sites such as lingo), so any app can
use it. Small per-person data can live in the account itself: each site keeps one section of
the account's custom data (lingo's progress is `customData.lingo`), read and written from the
browser through Logto's Account API (`/api/my-account`; a write replaces the whole object, so
read it, change your section, send it all). Anything bigger gets its own API that checks Logto's
access token (a JWT, verified against `https://auth.lab115.com/oidc/jwks`). It is not the game's
Nakama (`apps/survivors`), which stays that game's own backend.

- **Secret**: the Coolify app `lab115-platform` needs `LOGTO_SECRET` (`openssl rand -hex 24`);
  it is the password of the `logto` role in the shared Postgres, and without it `logto` stops.
  Logto keeps its signing keys in the database. Changing the secret later also needs
  `ALTER ROLE logto PASSWORD '…'` in that Postgres (as `postgres`). The `logto` role is no
  superuser: it can create roles, has ADMIN on its `logto_tenant_logto*` roles and bypasses RLS.
- **Admin console** is at https://auth-admin.lab115.com behind Cloudflare Access, the same gate
  as nakama-admin: Zero Trust app "Logto admin (auth)" lets one email through with a one-time PIN
  (24 h per sign-in), then comes Logto's own admin login. Access only guards the way through
  Cloudflare, so that router also takes Cloudflare's addresses only (`cloudflare-only` in the
  compose file, from cloudflare.com/ips): the server's IP with that Host is refused. A second
  Zero Trust app, "Logto admin (auth): ACME challenge", lets `/.well-known/acme-challenge` through
  without a login so Let's Encrypt can issue the certificate (without it Cloudflare answers 526);
  don't delete it. If Access ever fails, the tunnel still works:
  `ssh -L 3002:127.0.0.1:7352 mydev`, then http://localhost:3002. On a fresh install, create the
  admin account through the tunnel before adding the public address: the first visitor gets to.
- **Data**: accounts, sessions and the sites' custom data are all in the `logto` database of the
  shared Postgres (`/srv/lab115/data/postgres` on the server), backed up hourly to R2 by
  `infra/backup`.
- **Sign-in methods** are set in the console (Connectors, Sign-in experience):
  - **Email + one-time code**, the only way to sign up and the only email sign-in (no username,
    no password). The code goes out over SMTP through Resend (`smtp.resend.com`, port 465 with the
    connector's **Secure** switch on, user `resend`, password a Resend API key; `lab115.com` is
    already a verified sending domain there). Port 465 is TLS from the first byte: with Secure off
    both sides wait for the other and the test mail times out. Port 587 with Secure off also works.
  - **Google** (does not load in mainland China, so email stays). A *Web application* OAuth client
    in Google Cloud: JavaScript origin `https://auth.lab115.com`, redirect URI the **Callback URI**
    shown on the Google connector's page in the console; the consent screen is published, or only
    listed test users get in. The client secret lives only in the connector. The connector's target
    is `google`: a site can skip Logto's page and go straight to Google with the SDK's
    `directSignIn: { method: 'social', target: 'google' }`.
  - **Automatically link accounts with the same identifier** is on (Sign-up and sign-in, under
    Social sign-in), so Google sign-in with an email that already signed up by code lands in the
    same account.
  - Later options: Sign in with Apple (needs a paid Apple Developer account), WeChat (needs a
    reviewed WeChat Open Platform website app).
- **Code emails**: one template per language and email type, built by `auth/email/build.py`
  (zh-CN, zh-TW, zh-HK, en, ja, ko; Sokosoko look, sender `lab115 <auth@lab115.com>`; previews in
  `auth/email/out/`) and sent to Logto with `auth/email/upload.py`. Logto picks the sign-in
  page's language (from the browser), then the fallback language `en`, then the SMTP connector's
  own templates. Uploading needs a machine-to-machine app with the *Logto Management API access*
  role, its id and secret in `~/.config/secrets/logto.env` as `LOGTO_M2M_APP_ID` /
  `LOGTO_M2M_APP_SECRET` (it can change anything in Logto, so it lives only there):
  `python3 -I auth/email/build.py`, then
  `set -a; . ~/.config/secrets/logto.env; set +a; python3 -I auth/email/upload.py`.
- **Look** (Sign-in experience → Branding): logo and favicon `https://lab115.com/favicon.svg`,
  brand colour ink `#2F3542`. Logto always puts white text on the brand colour, so lab115's yellow
  would be unreadable there.
- **Adding a site**: in the console create an Application (Single page app for a static site,
  Traditional web for a server-rendered one), list its sign-in and sign-out redirect URLs, and use
  the matching Logto SDK (`@logto/browser` for a plain static page). To keep data in the account,
  ask for the `custom_data` scope, and make sure **Account center → Enable Account API** is on
  with Custom data set to Edit.
- **Upgrading**: run a backup first (`infra/backup`), then change the image tag *and* the version in
  `db alteration deploy` together; the next start applies that version's database changes.

---

## apps/home

`lab115.com` —— 实验室的门面。只有一屏：标志、字标 `lab115`、一句标语和一句简介，
周围是几块平涂色块和几个画了小图的彩色圆盘。没有导航、按钮和页脚，也不滚动。没有后端、
没有表单。

视觉用 **Sokosoko** 设计系统（[设计系统](https://claude.ai/artifact/KPRSTffJfVbQawMQ8681A7)）：
白底、圆角、单一 ink 线色、粉彩平涂、只有一个暖黄。**只有浅色**，不跟随系统深色模式。
颜色 token 在 `src/index.css`，值抄自设计系统的 `tokens.json` —— 改色先改设计系统。
字标用 Nunito 800，由 `next/font` 在构建时下载并自托管，访问时不请求 Google。

色块的排法在 `src/components/Blocks.tsx`：位置都是屏幕百分比，横屏和竖屏（`portrait:`）
各排一次。链接预览图 `src/lib/og.tsx` 用同一组数字画同一个画面，**改一个要改两个**。
预览图只画色块和标志字标：圆盘小图和文字不上图，标志字标也比页面上大，缩成聊天缩略图时才看得清。

圆盘小图在 `src/components/Doodles.tsx`：纯装饰、不可点，照设计系统 CategoryTile 的画法
（粉彩圆底、ink 线描）手画。横屏散在左上空白处，竖屏排成一行；屏幕高度不到 560px 时隐藏，
免得压到文字。

标志是手写 SVG，`src/components/Logo.tsx`：黄底圆角方块加 ink 描边，里面三笔等宽等高、
两直一弧，读作 1·1·5。og 卡片直接引用其中的 `MARK` 常量；`public/favicon.svg` 和
`public/apple-touch-icon.png`（180×180，满版无描边）是静态文件，**改坐标要同步这两个**。

页面上的文字只有标语（`tagline`）和简介（`intro`），和 title、description 一起放在
`src/lib/i18n.ts`；`src/data/products.ts` 只给结构化数据里 `Organization` 的 `sameAs` 用。

语言路由和 `apps/daily` 一致：中文是不带前缀的 `/`，英文是 `/en`，旧的 `/zh` 308 到 `/`。
`<html lang>` 通过 `src/proxy.ts` 设置的 `x-lang` 请求头传给 root layout（App Router 里
layout 看不到下面的路由段），代价是页面按请求渲染而不是静态预渲染。

> **部署注意**：这是**根域名**，不在 `*.lab115.com` 通配符的覆盖范围里 ——
> 通配证书不含 apex。`lab115.com` 和 `www.lab115.com` 都需要各自的 A 记录指向服务器，
> 首次部署时 Traefik 会为这两个名字单独签一张证书。

---

## apps/converter

Bilingual (中文 / English) unit converter with closest-real-world-reference
illustrations. Next.js 15 (App Router) + React 19, TypeScript strict.
Categories: Length · Weight · Temperature · Volume · Area · Speed.

- Layout / global `<head>` / metadata / GA: `src/app/layout.tsx`
- Page + JSON-LD: `src/app/page.tsx`
- Converter UI: `src/components/` (`ConverterApp.tsx` is the client root)

**Add a unit / reference object**
1. Add the unit to the relevant `CATEGORIES` entry in `src/data/categories.ts`.
2. Add a reference object to `REFS` in `src/data/references.ts` (size in base
   units + svg key + zh/en labels).
3. Add the SVG to `src/icons.ts` (60×60 viewBox).

**Colors / fonts** — edit the CSS variables in `:root` at the top of
`src/index.css`.

---

## apps/daily

`daily.lab115.com` —— 每天 LA 时间 7:00 抓一批技术博客的新文章，用 DeepSeek
(`deepseek-v4-flash`) 提炼中英双语观点摘要，出一张适合截图分享的 750px 竖版长图。

和其他 app 不同的两点：

- **网站和定时任务是同一个容器**。Next.js 的 `src/instrumentation.ts` 在服务器
  启动时注册 `node-cron`，所以只有一个 compose service。
- **没有数据库**。每天的结果以 JSON 提交到 `github.com/imnaifu/files`，容器把那个
  仓库 clone 到挂载卷上，页面直接读本地磁盘。因此 runtime 镜像额外装了 `git`。

摘要走 [DeepSeek API](https://api-docs.deepseek.com/)，它是 OpenAI 兼容接口，所以
依赖是官方 `openai` SDK 加一个 `baseURL` —— 换任何 OpenAI 兼容服务商都只是改环境
变量。订阅源、环境变量、模型文档、JSON 契约和设计说明：
[`apps/daily/README.md`](apps/daily/README.md)。

Compose env：`DEEPSEEK_API_KEY`、`DAILY_GIT_TOKEN`。

---

## apps/madlibs

`madlibs.lab115.com` —— 疯狂填词：先回答几个不带上下文的填词问题，再揭晓用这些词
拼出的搞笑故事。第一阶段只验证玩法：固定模板、只有中文、无数据库。故事正文
`server-only`，揭晓走一次 server action，所以揭晓前在前端看不到故事。
产品想法和后续的视频方案在 [`apps/madlibs/doc/IDEA.md`](apps/madlibs/doc/IDEA.md)，
代码说明在 [`apps/madlibs/README.md`](apps/madlibs/README.md)。

Compose env：无。

---

## apps/xhs-watcher

Local worker: cron → Playwright 抓小红书搜索结果 → 三层去重 → 摘要写进日志和 SQLite.
**不部署** —— 没有 compose service，也没有 Dockerfile。它曾经两样都有；去掉是因为它
要先在本地扫码登录、再把 Playwright profile rsync 到服务器才能跑，而登录态几周就失效
一次，等于每隔几周手动重做一遍部署。邮件推送也一并删了（同一次清理），所以它现在没有
任何对外出口。

Full details, env vars and known limits:
[`apps/xhs-watcher/README.md`](apps/xhs-watcher/README.md).

---

## apps/xhs-watch-ext

Chrome 扩展（MV3）：`chrome.alarms` 定时 → 后台标签页抓小红书搜索结果的最新笔记 →
两层去重 → 桌面通知 + Bark 推手机. **不部署** —— 装在自己的 Chrome 里，用浏览器现成的
登录态，所以没有 compose service、也没有 Dockerfile。

```bash
cd apps/xhs-watch-ext && npm install && npm run build
# chrome://extensions → 开发者模式 → 加载已解压的扩展程序 → 选 dist/
```

和 `xhs-watcher` 是同一件事的两种形态（本机 Playwright 抓 + 日志 vs. 浏览器扩展 +
桌面通知），
`normalize.ts` 的解析逻辑在两边是移植关系。设计取舍、休眠时的行为和已知限制：
[`apps/xhs-watch-ext/README.md`](apps/xhs-watch-ext/README.md)。
