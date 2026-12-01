import type { Lang } from "./lang";

/**
 * Every string the interface says, in both languages.
 *
 * Functions rather than templates with placeholders: interpolation, plurals and
 * word order all come free, and TypeScript checks the arguments at each call
 * site. "3 posts" vs "3 篇新文章" is not a substitution — the two languages put
 * the number in a different relationship to the noun.
 *
 * ONE LANGUAGE AT A TIME, everywhere. This is a site-wide rule, and it is the
 * easiest one to break here, because the tempting move when writing a bilingual
 * digest is to put both halves on screen at once: 每日严选 above Daily Picks,
 * "Archive · 看看前几天读到了什么", a section titled 技术 with Tech beside it. The
 * page then states everything twice and reads like two publications stapled
 * together, and neither reader is served — the half they cannot read is noise
 * occupying the position where the next real line should be.
 *
 * So no value here may contain both scripts. A reader on the Chinese side sees
 * Chinese and nothing else; the English side likewise. Proper nouns are not
 * translations and stay as they are (source names, product names, "DeepSeek").
 * Dates and counts are not either.
 *
 * Three things are exempt, all of them structural rather than editorial: the
 * language switch itself must show both names or it cannot be used; a section's
 * category name comes from config.json, which stores `name`/`nameEn` and hands
 * the page whichever one the language asks for; and the model prompts in
 * summarize.ts are instructions, not interface.
 *
 * The browser title obeys the rule too, which is why the page-level
 * `generateMetadata` calls build their titles from `brand` rather than from a
 * constant — see app/layout.tsx.
 */
/*
 * 二十条字符串（中英各十）在这一轮被删掉了，记一笔免得下一个人以为是漏写：
 *
 *   days           从来只有注释提到过
 *   readSummary    首页 teaser 上那对「看原文 / 看总结」按钮，teaser 没了
 *   keepReading    同上
 *   latestPosts    首页那列最近文章的标题，那一列改成了当天五篇
 *   morePosts      上面那列通往归档的出口；分页器短暂用过它，又换回「上一页/下一页」
 *   more           首页通往归档那颗
 *   topicRecent    话题卡片里「最近更新」那个小标签，卡片改成行时那两条预览去掉了
 *   topicHeading   话题页曾经的 h1，现在报头用的是 categoryName
 *   topicLabel     文章页 meta 行里话题链接前面的「话题」二字，那一行现在只有色点
 *   allSources     通往订阅源整块的入口标签
 *
 * `allSources` 和别的九条略有不同：订阅源整块是 `SOURCE_PAGES_LIVE` 关着的、注释里
 * 说它会回来。但那两个入口（顶栏、首页末尾卡片）当初是**删掉而不是 gate 掉**的
 * —— 见 lib/sources.ts 里那段说明 —— 所以这个标签和别的九条一样没有归属。恢复那一块
 * 要重新写这一个短词，这笔账那段注释已经认了。
 */
const STRINGS = {
  zh: {
    brand: "每日严选",
    notFoundTitle: "未找到",

    posts: (n: number) => `${n} 篇新文章`,
    /**
     * 日页的标题。「今天的 12 篇」—— 名词短语，不是日期。
     *
     * 日期从标题降成了它上面那行 kicker。一期日报的**名字**是它的日期，这条以前
     * 成立，而现在这一页上方还有首页、话题、归档三个入口，读者是带着「今天有什么」
     * 来的 —— 先回答有多少，再说是哪天。日期没丢，它在 kicker 里，而且带星期。
     *
     * 篇数是插值的，不是写死的。见 `subscribePitch` 那笔旧账。
     */
    dayHeading: (n: number) => `今天的 ${n} 篇`,
    /** 标题下面那一句。它和站点 tagline 不是一回事：tagline 说这个站是什么，这句
     *  说这一页是怎么来的 —— 从哪儿挑的、按什么标准。 */
    // 原来是「从全球优质媒体，精选最值得关注的内容」——放在任何一个资讯站上都成立，
    // 也就什么都没说。这一句说的是这一页实际怎么来的：几十个源、每天读一遍、
    // 只挑能拿去聊的。「替你读」不说是谁读的，因为读的是模型，不能写成一个人。
    dayLead: "几十个博客和杂志，每天替你读一遍，挑出值得聊的几篇",

    /**
     * 首页那块大图上的标语。
     *
     * 篇数插值的是 `MAIL_TOP_N` —— 也就是**邮件每天发几篇**，不是当天发布了几篇。
     * 这两个数不一样（邮件 5，当天十几），而这句话是站在首页说「订阅这件事能给你
     * 什么」，所以用前者。日页标题 `dayHeading` 用的是后者，那里回答的是另一个问题。
     * 见 `subscribePitch` 里那笔「五条写死」的旧账 —— 这两处都不写死。
     */
    homeHeading: (n: number) => `每天 ${n} 篇，理解更大的世界`,
    /** 大图上那两颗按钮。左边进当天，右边开订阅面板。 */
    homeSeeToday: "查看今日文章",
    homeSubscribe: "订阅更新",
    /**
     * 大图下面那一段：推 Chrome 扩展（apps/daily-ext）。原来这里是「今日精选」前
     * 5 篇，首页不再列文章，进当天只走大图上那颗按钮。
     *
     * 三条卖点都要能在扩展里对上：侧边栏、图标上的篇数、中英开关、不收集数据 ——
     * 和下面 `ext*` 隐私页文案说的是同一件事，扩展行为一变两处一起改。
     */
    homeExtTitle: "装上扩展，在侧边栏读每日严选",
    homeExtPoints: [
      "点工具栏图标，右侧打开最新一期，不用离开正在看的网页",
      "出了新一期，图标上会显示篇数",
      "中英随时切换，不收集任何个人信息",
    ],
    homeExtInstall: "添加到 Chrome",
    homeExtMore: "了解扩展和隐私说明",
    homeExtNote: "免费 · 适用于电脑上的 Chrome",
    homeExtShotAlt: "扩展的侧边栏：最新一期的文章卡片，每张有栏目、来源、标题和一句话概要",
    readTime: (n: number) => `读完约 ${n} 分钟`,
    sectionCount: (n: number) => `${n} 篇`,

    /**
     * 「原文」, NOT 「全文」. This link leaves the site for somebody else's article,
     * and 全文 does not say whose — a reader who has just been shown a TL;DR reads
     * it as "the rest of what I am reading", which is the take, which is the OTHER
     * button. The English half has said "Read the original" all along; the Chinese
     * was the odd one out.
     *
     * 「看」 RATHER THAN 「阅读」, and it is the pair that decides this, not the word
     * on its own: this sits beside `readSummary` and the two are read together, so
     * they share a verb and differ only where they actually differ — 原文 against
     * 总结. Two characters each also keeps the secondary button from outweighing
     * the primary one it sits next to.
     */
    readFull: "看原文 →",
    share: "分享",
    /**
     * 文章页底那张分享卡片上的两行字。
     *
     * 副标题回来过一次又换掉一次，值得写明白它们的区别。第一版是「自动生成 N 张
     * 图，可直接发小红书 / 微信」—— 机器在描述自己的产物，旁边就摆着那张图的
     * 缩略图，读者看得见会拿到什么，再用一句话复述一遍，跟 summarize 的 prompt
     * 里禁掉的「这篇文章真正……」是同一个毛病。
     *
     * 「转给感兴趣的人」说的不是这个按钮**做什么**，是**为什么按**。它替读者把
     * 那个念头说出来 —— 分享从来不是一个功能，是想起了某个人。这是卡片这半唯一
     * 能加的信息，缩略图替不了。
     *
     * 两行的结构和右边「阅读原文」那半一样：一行 `text-ink` 粗体，一行
     * `text-ink-soft`。两个出口并排就该是同一种东西，选哪个是内容的事。
     */
    shareCardTitle: "分享这篇",
    shareCardSub: "转给感兴趣的人",
    /** The share button while it waits for the posters — see ShareButton. */
    preparing: "正在生成图片",
    copyLink: "复制链接",
    copied: "已复制链接",
    saveImage: "保存图片",
    /** Every image at once, when a share has more than one. */
    saveAll: "保存所有图片",
    /** Only shown on a touch screen, where a long press is the gesture. */
    pressToSave: "长按任一张图可以存到相册",
    /** The sheet's own heading, so it repeats the button that opened it. */
    shareTo: "分享到",
    close: "关闭",
    moreApps: "更多",

    /**
     * The floating button's label. IT IS NEVER PRINTED — the button is an
     * arrow, and this is its `aria-label` and its tooltip. A word there would
     * be a second thing hovering over the page in a language the reader has to
     * read past to get at the summary underneath.
     */
    backToTop: "回到顶部",

    /**
     * The masthead's install control, and the sheet it opens.
     *
     * 「App」 IS THE CHINESE WORD, not the English one leaking in — nobody says
     * 「应用程序」 about a home-screen icon, and 「存成应用」 reads like a file
     * dialog. Same exemption as a product name: the one-language rule at the top
     * of this file is about not saying the same thing twice in two scripts, and
     * this says it once.
     *
     * The steps themselves are NOT here — they are the platform branch table in
     * lib/install.ts, next to the detection that chooses between them. See the
     * note there for why splitting the two would be worse.
     */
    saveApp: "存成 App",
    saveAppTitle: "把这个页面存成 App",
    /** The one-tap install, on the browsers that offer one. */
    installNow: "现在安装",
    /** Above the steps, and ONLY when the button above them exists. */
    installManual: "或者手动添加：",
    installWhy:
      "装好之后是桌面上一个独立图标，打开就是全屏、没有地址栏，看过的页面离线也还能读。",
    /** A platform name, so it takes the name that platform uses here. */
    weibo: "微博",

    /**
     * 报头上那个明暗开关的可访问名。按钮本身只有一个图标 —— 半黑半白的圆。
     *
     * 说的是这个控件是什么，不是「点下去会变成什么」。开关只有两态，而当前是哪
     * 一态要到浏览器里才知道；服务端渲染出「切换到深色」这种话，在已经是深色的
     * 读者那里第一屏就是错的。
     */
    themeToggle: "深色浅色切换",

    /**
     * 报头上那个语言开关的可访问名。按钮只有一个图标 —— 翻译符号 —— 所以这句
     * 话是屏幕阅读器和 hover 提示唯一拿得到的说明。
     *
     * 说的是它通向哪里，不是它现在是什么。开关只剩一个方向了（见 Shell.tsx 里
     * 的 LangSwitch），一个只有一个去处的控件，报出去处最有用。
     *
     * 目标语言用它自己的文字写 ——「切换到 English」而不是「切换到英文版」。一
     * 个不认识中文的读者也认得 English 这个词，而「英文版」三个字对他恰恰是最
     * 需要这个按钮时看不懂的那部分。
     */
    langSwitch: "切换到 English",

    /**
     * The breadcrumb: what the trail calls the front page, and what a screen
     * reader calls the trail itself.
     *
     * 「首页」 rather than 「回到首页」 (`backHome`, further down) or the brand: a crumb
     * names a place, not an action, and the brand is already the lockup directly
     * below it — three 「每日严选」 in one header is what naming it here would cost.
     * The STRUCTURED-DATA trail does name the brand, deliberately: a search result
     * reading `每日严选 › 归档` is naming the site, where this one is naming a link
     * whose destination the reader can see for themselves.
     */
    home: "首页",
    breadcrumb: "面包屑导航",

    /**
     * 文章页左上角那个 `← 返回`。
     *
     * 「返回」而不是「返回 2026-09-18」或者「当天全部」：它紧贴在一行
     * 「话题 · 来源 · 日期」的上面，而那一行里的日期本身就是同一个链接 —— 两处说
     * 同一个目的地，说一次就够，另一处说方向。
     *
     * 它替掉了可见的面包屑（首页 › 日期 › 标题）。结构化的那一半没动 —— 文章页
     * JSON-LD 里的 `BreadcrumbList` 照旧，而那是 Google 真正画在搜索结果里的那
     * 一半。
     */
    backToDay: "返回",

    /** 文章页底部那两个方向，只在当天之内走。见文章页的 `previous`/`next`。 */
    prevArticle: "上一篇",
    nextArticle: "下一篇",

    /**
     * 话题页分页器的两个方向。
     *
     * 「页」而不是「篇」：上面那两个走的是同一期里相邻的**文章**，这两个走的是
     * 同一个话题里相邻的**页**，读者按下去拿到的是十五行而不是一篇。两组词长得
     * 像，区别只在那一个字，所以两组字符串都留在这儿、挨着放 —— 复用 `prevArticle`
     * 会让分页器说「上一篇」，那是错的。
     *
     * 这里一度是 `newer` / `older`（「更新」/「更旧」），中间还当过一颗居中的
     * 「更多文章……」。方向词比「更多」准确：一个话题是按时间倒序排的，往后翻是
     * 往旧走，而「更多」只说了有更多、没说往哪走，也没有回头路。
     */
    prevPage: "上一页",
    nextPage: "下一页",

    /** 正文之后那张整宽卡片的标题。它下面印的是原文的**本名**（英文标题），所以
     *  这句话只需要说清这是一个出站动作，别的交给标题自己。 */
    readOriginal: "阅读原文",


    archiveTitle: "归档",
    /** 归档页自己的标题和那一句。`archiveTitle` 是它在导航和面包屑里的名字，短；
     *  这两句是页面上的，说清它是什么、怎么用。 */
    archiveHeading: "文章归档",
    archiveLead: "按时间浏览所有文章",
    /** 月份网格里的格子，和它下面那个月的小标题。 */
    monthShort: (m: number) => `${m}月`,
    monthTitle: (y: number, m: number) => `${y} 年 ${m} 月`,
    /** 归档行里的日期。「9 月 21 日」—— 年份在上面那个小标题里说过了。 */
    monthDay: (m: number, d: number) => `${m} 月 ${d} 日`,
    /* "第 2 页 / 共 4 页" — stated rather than implied, because the two arrows
       below it cannot say where in the run you are. */
    pageOf: (page: number, total: number) => `第 ${page} 页 · 共 ${total} 页`,
    /* 「看这一天的全部」以前是这句，「全部」后面没有名词，悬着。这里的目的地是当天
       那一页，副标题写的是「共 15 篇」—— 说成一个名词短语，两行才是同一个口径。 */
    wholeDay: "当天全部文章",
    wholeDaySub: (date: string, n: number) => `${date} · 共 ${n} 篇`,

    /**
     * 订阅源那一页。
     *
     * `sourcesLead` 是整站唯一一段「我们自己写的、不是摘别人」的说明文字，所以它
     * 存在的理由不只是排版：来源页是给搜索引擎和 AI 看的落地页，而落地页需要一句
     * 只有这个站能说的话。这句说的是收录规则本身 —— 两条方向相反的门槛，README
     * 里那两条 —— 因为「凭什么是这 64 个」正是一个读者点进来会问的问题。
     */
    sourcesTitle: "订阅源",
    sourcesLead:
      "这里是全部订阅源。收进来的标准有两条，方向相反：发得太密的不要 —— feed 只留" +
      "十条而一天更新几十篇，一天抓一次会漏掉九成；发得太疏的也不要，一个月一篇以下" +
      "就不再跟。中间那一段，就是下面这些。",
    sourceCount: (n: number) => `${n} 个来源`,
    /* 「收录过 N 篇」而不是「N 篇文章」：这些不是它写的文章数，是我们摘过的篇数，
       两个数字差得远，说错了就是在替别人报一个假的产量。 */
    sourcePicked: (n: number) => `收录过 ${n} 篇`,
    /** 篇数不够、还没有自己那一页的源。见 sources.ts 的 SOURCE_MIN_ARTICLES。 */
    sourceQuiet: (n: number) => (n === 0 ? "还没有收录" : `收录过 ${n} 篇`),
    sourceTakes: "摘过的文章",
    sourceSite: "访问原站 →",
    sourceBeat: "常写",
    allSourcesSub: "每天被读一遍的那些博客",

    nothingYet: "还没有任何内容。",

    /**
     * 话题页。见 lib/topics.ts —— 这个站上唯一一组**不随日期过期**的地址。
     *
     * 标题里带「每日精选」而品牌叫「每日严选」，两个词只差一个字，这是知道的：
     * 「精选」说的是这一页里的东西是挑出来的，「严选」是这个站的名字。搜索结果里
     * 两个词一前一后出现，读者看到的是「技术每日精选 · 每日严选」，前半是内容，
     * 后半是出处 —— 这正是来源页 `${source.name} · ${t.brand}` 的同一种排法，而且
     * 主语在前，因为读者搜的是话题，不是这个站的名字。
     *
     * 描述句是**照话题生成**的，不是每个话题手写一遍：手写八句必然有几句是凑的，
     * 而凑出来的描述句正是「为 SEO 造页面」的样子。一句模板 + 话题名，说的是这一页
     * 真正提供的三样东西：中文摘要、核心观点、原文链接。
     */
    /**
     * 话题总入口 `/topic`。
     *
     * 「探索话题」而不是「全部话题」：这一页每一行都带一句这个栏目是什么、以及最近
     * 两篇，它是给第一次来的人看的地图，不是一张目录。「全部」承诺的是完整性，
     * 而这里连没过门槛的话题都不列。
     *
     * 文档标题里把**实际在线的话题名字念一遍**，不是写一句「浏览我们的话题分类」。
     * 这个 URL 在搜索结果里要跟全互联网所有「话题页」抢，唯一让人愿意点的是后面到底
     * 有哪些领域；而且它是从真实过线的话题生成的，站长大了也不会写成假话。
     */
    topicHubTitle: "话题分类",
    /**
     * 话题总览页标题下面那一句。
     *
     * 它和 `topicHubLead` 不是一回事，而这是全站唯一一处「页面上写的」和
     * `<meta name="description">` 不同的地方。原因是两句话对着不同的人说：页面上
     * 这一句是给已经在站里、正在找方向的读者，可以短、可以有腔调；description 是
     * 给一条还没点进来的搜索结果，它必须说清这一页到底有什么。后者是前者的超集，
     * 没有一句在骗人。
     */
    topicHubSub: "从不同角度，发现更大的世界",
    /** 顶栏那两个导航项。「今天」= `/`，「话题」= `/topic`。见 SiteHeader。 */
    navToday: "今天",
    navTopics: "话题",
    navArchive: "归档",
    navAbout: "关于",
    /** 手机上那个抽屉的开关，和它自己的可访问名。 */
    menuOpen: "菜单",
    menuClose: "关闭菜单",

    /**
     * 关于页。
     *
     * 全站第二段「我们自己写的、不是摘别人」的文字（第一段是 `sourcesLead`，而
     * 那一节现在是关着的）。所以它存在的理由不只是补全导航：一个每天发布二十份
     * 他人文章摘要的站，必须有一页说清**这些摘要是谁写的、按什么标准挑的**，否则
     * 从搜索进来的读者看到的就是一个没有主语的聚合器。
     *
     * 邮箱是明文写的，不做任何混淆。混淆能挡住的爬虫早就不存在了，而它挡得住的
     * 是想联系的人 —— 那正好是这一页唯一想要的结果。
     */
    aboutTitle: "关于每日严选",
    aboutLead: "更好的信息，更大的世界",
    aboutBody: [
      "每日严选是 Lab115 的一个内部项目。每天早上从全球几十个优质信息源里抓取过去 24 小时的文章，逐篇打分，为过线的每一篇写一份中文和英文的概要。",
      "它想解决的不是「信息太少」，而是「信息太多而值得读的太少」。所以这个站做的第一件事是**扔掉**：绝大多数抓进来的文章不会出现在页面上。",
      "每一页都是**我们为别人的文章写的概要**，不是原文，也不是转载。每篇文章页都链回原文，并在结构化数据里声明原文的作者与出版方。",
    ],
    /** 关于页那三根柱子。每根一个词加一句解释。 */
    aboutPillars: [
      ["精选优质内容", "来自国际主流媒体与独立作者"],
      ["保持客观中立", "不生产观点，只做筛选和转述"],
      ["关注长期价值", "不追热点，也不做标题党"],
    ],

    /**
     * `/extension`：Chrome 扩展的介绍和隐私政策（商店后台的隐私政策地址指向这里）。
     *
     * 隐私那几段是**对扩展实际行为的陈述**，每一句都要能在 apps/daily-ext 的代码里
     * 对上：存储的键见 `src/shared/store.ts` 开头的清单，网络请求只有
     * `src/shared/feed.ts` 的 `fetchFeed`（`credentials: "omit"`），轮询间隔见
     * `src/background/background.ts`。扩展的权限、存储或网络行为一变，这里要跟着改。
     */
    extTitle: "每日严选 Chrome 扩展",
    extLead: "在浏览器侧边栏里读每天的严选",
    extBody: [
      "点浏览器工具栏上的图标，右侧打开侧边栏，显示最新一期的严选：每篇一张卡片，有栏目、来源、标题和一句话概要。对哪篇感兴趣，点卡片就会在新标签页打开本站这篇的完整概要，侧边栏留在原处。",
      "出了新一期，图标上会显示这一期的篇数，打开看过就消失；侧边栏一直开着的话，新一期会直接换上。中英文随时切换。",
      "内容和本站完全一样：扩展读的就是本站公开的 feed，不另外生成任何东西。",
    ],
    extPrivacyTitle: "隐私说明",
    extPrivacy: [
      "扩展不收集、不上传任何个人信息。没有账号，不含统计、广告或任何第三方代码。",
      "它只和 daily.lab115.com 这一个网站通信：每 30 分钟，以及每次打开侧边栏时，读取一次本站公开的 feed。请求不带 cookie，也不带任何能识别你的标识；和打开普通网页一样，它会经过 Cloudflare，留下常规的访问记录（IP 地址、时间、浏览器类型）。",
      "保存在你电脑上的只有这几样：你选的语言、最近一次读到的中文和英文 feed（用来秒开和离线阅读）、你看过的最新一期的日期（决定图标上要不要显示篇数）。它们存在浏览器给扩展的本地存储里，不跨设备同步，卸载扩展时一起删除。",
      "点卡片打开的是本站的网页，和直接访问本站一样；从那里再点进原文，适用的是原作者网站自己的隐私政策。",
    ],
    extPermsTitle: "它要的四项权限",
    extPerms: [
      ["存储（storage）", "保存上面说的语言、feed 缓存和已读日期。"],
      ["闹钟（alarms）", "每 30 分钟检查一次有没有新一期。"],
      ["侧边栏（sidePanel）", "点工具栏图标时，在浏览器右侧的侧边栏里显示列表。"],
      [
        "访问 daily.lab115.com",
        "Chrome 安装时显示为「读取和更改您在 daily.lab115.com 上的数据」。扩展只用它读取 feed，不改动任何东西，也不读取你访问的其他网站。",
      ],
    ],
    extContact: "有问题请写信到 help@lab115.com。",
    extUpdated: "最后更新：2026 年 11 月 17 日",
    topicHubDocTitle: (names: readonly string[]) =>
      `探索话题：${names.join("、")}等每日精选`,
    topicHubLead:
      "这个站每天从全球优质信息源里挑出值得一读的文章，按领域收在下面这几个话题里。" +
      "每个话题都是一条会一直长下去的流，点进去是我们在那个领域摘过的全部文章。",
    topicDocTitle: (name: string) => `${name}每日精选：观点、摘要与原文`,
    topicLead: (name: string) =>
      `每天从全球优质信息源中筛选${name}领域值得一读的文章，` +
      `提供中文摘要、核心观点和原文链接。`,
    /* 「收录过 N 篇」，和来源页同一个口径，理由也同一个：这不是这个话题下全世界
       发了多少篇，是我们摘过多少篇。 */
    topicPicked: (n: number) => `收录过 ${n} 篇`,
    /** 话题页底部那一行兄弟话题。 */
    topicOthers: "其它话题",
    /** 话题页上那两个排序。「最热」按打分排 —— 那是这个站自己给每篇打的分，不是
     *  阅读量，站上没有任何按篇计数的东西。 */
    topicSortLatest: "最新",
    topicSortHot: "最热",
    /** 话题页报头里的篇数。和卡片上的 `topicPicked` 说的是同一个数，措辞不同：那里
     *  要和来源页对齐口径（收录过 N 篇），这里是这一页自己的规模。 */
    topicArticles: (n: number) => `${n} 篇文章`,

    /**
     * 文章正文下面那一块。
     *
     * 「你可能还想读」而不是「相关文章」：后者是一个栏目名，前者是一句话，说的是
     * 这几篇为什么在这儿。见 lib/related.ts —— 挑选规则是可解释的，文案也就该按
     * 「给你的建议」来写，而不是按「系统生成的板块」。
     */
    related: "你可能还想读",

    /**
     * 「为什么值得读」—— 概要**末尾**那一块的小标题，全站唯一一个还留着的字段标签。
     *
     * 它曾经叫「为什么值得关注」。「关注」是新闻业的词，说的是这条**事情**值不值得
     * 你盯着；这一块回答的不是那个，是**这篇**值不值得你花时间。后者才是读者站在
     * 摘要末尾真正在问的问题，也是这个站唯一能替他回答的问题。少一个字，也更贴
     * 「你可能还想读」的口气。
     *
     * 其余的都删了。`TL;DR`（中文一度定成「划重点」）从五个位置消失了：文章页的
     * 导语、日页卡片、首页 teaser、海报、feed。理由是 label 在那些位置什么也没
     * 说 —— 读者不需要知道这个字段叫什么，而「TL;DR / 摘要 / 一句话看懂」这类词
     * 占掉的正是导语第一行的位置。thesis 现在直接做标题下面的 dek，靠字号和颜色
     * 说明自己是什么，这是出版物的做法；挂个标签是 AI 产品的做法。
     *
     * 这一个**必须留**，而且是同一条理由的另一面：它下面那句话不是文章的复述，是
     * 我们的判断。读者需要被告知这一点，否则它读起来就是第三遍摘要。label 在这里
     * 是有信息的，在导语上没有。
     */
    whyItMatters: "为什么值得读",

    /** 当天唯一一篇长文在列表里的标记。其余几条在列表里就是全文，只有这一条要点进去读，
        所以只有它需要说一声。 */
    longRead: "今日长文",

    /** 当天页面底部那一栏：从当天文章里各摘一句原话。 */
    quotesHeading: "言论",

    /** 开头那张照片的出处，署名行里夹在作者和许可之间。作者名和许可名都是数据，
        只有这个词是文案，所以只有它在这里。 */
    photoSource: "维基共享资源",

    emptyTitle: "今日无更新",
    emptyBody: "过去 24 小时里，订阅的几个源都没有发布新文章。明天再来看看。",

    /**
     * 订阅表单，以及它之后的两种结果页。
     *
     * 这里曾经有 subscribeSub「每天早上一封，五条精选。」和 subscribeNote「每封信里
     * 都有退订链接，随时可以退。」，两句都删了 —— 卡片只剩标题、输入框、按钮。
     *
     * 连带删掉的还有一条提醒：那句「五条」是写死的数字而不是插值，因为它同时是一个
     * 承诺，改 MAIL_TOP_N 就得跟着改。现在站上没有任何一处文案承诺条数，所以那条
     * 提醒也没有对象了 —— MAIL_TOP_N 只对邮件本身负责。
     */
    subscribe: "订阅邮件",
    subscribeEmail: "你的邮箱",
    subscribeGo: "订阅",
    /**
     * 订阅这件事的**价值主张**，换掉表单里那一句站点 tagline。
     *
     * 篇数是插值进来的，不是写死的 —— 上面那段注释记了一笔旧账：这里曾经有一句
     * 「每天早上一封，五条精选」，而「五条」是写死的，改 `MAIL_TOP_N` 就得记得回来
     * 改文案。于是整句被删掉，站上从此不承诺任何条数。现在承诺回来了，但数字由
     * `MAIL_TOP_N` 自己给（见 `SubscribeDialog` 的调用处），所以那笔旧账不会重演。
     *
     * 为什么值得把 tagline 换掉：tagline 说的是这个**站**是什么，而这里要回答的是
     * 「我为什么要把邮箱给你」。同一句话干不了两件事 —— 表单里放站点简介，等于在
     * 转化的那一步什么都没多说。
     */
    subscribePitch: (n: number) => `每天 ${n} 篇真正值得读的文章`,
    subscribePitchSub:
      "从全球优质信息源中筛选，几分钟了解当天最值得关注的观点。",
    /**
     * 按钮上的字。「订阅」说的是读者要做的动作，这句说的是读者会**得到**什么 ——
     * 一个免费邮件列表的提交按钮，说后者转化更高，而且它把「每天」这个频率又说了
     * 一遍，正好是读者在按下去之前最后一个犹豫的点。
     *
     * `subscribeGo`（「订阅」）没有删：顶栏那颗药丸按钮只有 44px 的余量，放不下
     * 这五个字，而且那里是**入口**不是**提交**——入口说动作，提交说结果。
     */
    subscribeCta: "每天发给我",
    subscribeSending: "正在发送",
    subscribeSent: (email: string) =>
      `确认信已经发到 ${email}，点开里面的链接就完成了。`,
    subscribeError: "没发出去，过一会儿再试一次。",
    subscribeBadEmail: "这个邮箱看起来不太对。",
    subscribeTooMany: "试得太频繁了，五分钟后再来。",
    /** Turnstile 没给出 token 或 token 被拒。多半是验证还没跑完就点了，或者脚本没加载出来。 */
    subscribeCaptcha: "人机验证没通过，稍等几秒再点一次；还不行就刷新页面。",

    confirmedTitle: "订阅成功",
    /** 不写钟点也不写「明天」：信按太平洋时间早七点发，北京是晚上十点；七点前确认的人
     *  当天就收到。每天一期，「24 小时内」是对任何时区、任何时刻都成立的那句。 */
    confirmedBody: "24 小时内，第一封就会到。",
    /** 过期、被改过、邮件客户端截断，对读者是同一件事：这个链接现在没用了。 */
    confirmInvalidTitle: "链接失效了",
    confirmInvalidBody:
      "确认链接只在 24 小时内有效。回到首页重新订阅一次就好。",
    backHome: "回到首页",

    /** 收件箱那一行：牌子加日期。篇数不写进去 —— 邮件里是五条，当天可能有二十条，
     *  写哪个数字都会骗人。 */
    mailSubject: (date: string) => `每日严选 · ${date}`,
    /** "8月25日"，只给邮件用。页面上的日期带星期，主题行没那个位置。 */
    mailShortDate: (m: number, d: number) => `${m}月${d}日`,
    mailWhy: "你收到这封信，是因为订阅了 daily.lab115.com。",
    mailUnsubscribe: "退订",

    confirmSubject: "确认订阅每日严选",
    confirmMailLead: "点下面这个链接，订阅就生效了。",
    confirmMailButton: "确认订阅",
    confirmMailExpiry: "链接 24 小时内有效。",
    /** 双向确认的另一半：这封信有可能是别人拿你的邮箱填的表单。 */
    confirmMailIgnore: "如果这不是你本人操作，忽略这封信即可，不会有任何后续。",

    /**
     * THE MASTHEAD'S SUBTITLE, and the description on every page, in the manifest
     * and in the feed's `<subtitle>`.
     *
     * IT USED TO BE THE FOOTER'S LINE — the site's one claim about itself, set in
     * 12px grey under a horizontal rule, below everything a reader had already
     * decided not to keep scrolling for. Moving it to the masthead is what makes
     * the wording below worth arguing about at all: it is now the second thing on
     * the page after the wordmark, and on an article page it is the first thing a
     * reader arriving from a shared link learns about where they have landed.
     *
     * NEITHER COPY NAMES A LANGUAGE. It said 中英双语 back when the claim was
     * false in one direction — one summary, in Chinese, rendered the same on
     * `/zh` and `/en` — and the English copy then said "in Chinese" to be honest
     * about it. `summary.en` exists now (see `summaryFor` in take.ts), so an
     * English reader on `/en` gets English, and a line telling them otherwise is
     * false in the other direction. A tagline that has to keep up with which
     * halves are populated is a tagline that will be wrong again; both copies now
     * describe what the site DOES, and the page the reader is on says the rest.
     *
     * IT NAMED NO MACHINERY AT ALL, which was the harder rule and the one this
     * line kept breaking. Three versions in a row described the PROCESS — when the
     * cron fires (每天早上), what it reads (订阅的博客), what it does to it (读一遍、
     * 提炼、收拢) — none of which is a reason for anyone to open the site. A reader
     * does not want a blog reader; they want to know what is being argued this week
     * in fields they have no time to follow.
     *
     * THE CURRENT LINE BENDS THAT RULE ONCE, and the distinction is which side the
     * mechanism is stated from. 过滤 is a thing the site does, but it is named for
     * what the reader is spared rather than for how the pipeline runs: 信息噪音 is
     * the reason someone opens this page instead of the twenty feeds it reads, and
     * the earlier drafts' 每天早上/订阅的博客/提炼 were the machine describing itself.
     * A rewrite that puts fetching, scoring or summarising back on this line has
     * crossed back over — the test is whether the words name what the READER gets
     * out of the deal.
     *
     * SO IT NAMES THREE THINGS: 过滤信息噪音 (what it takes away), 各领域 (how wide
     * it looks), 犀利见解 (what survives the cut).
     *
     * 各领域 is a claim the content supports — the categories in config.json run
     * 技术/商业/投资/经济/科学/设计/生活/人文, so this is not a tech feed wearing a
     * wider label.
     *
     * 专家 IS GONE, and that one costs something. It was the most falsifiable claim
     * this line ever made — it rested on the source list being signed blogs by
     * people who do the work (a cardiologist, a valuation professor, an
     * epidemiologist, engineers writing about their own systems), which made
     * ADDING A WIRE SERVICE OR AN AGGREGATOR a thing that would turn the tagline
     * false, and that was the hardest argument in the README for keeping them out.
     * 犀利见解 still implies argued, signed writing rather than reporting, so the
     * constraint keeps an anchor here — a weaker one. If the source list is ever
     * argued about again, the README's own reasons now have to carry it.
     *
     * 快速 IS GONE TOO: there is no promise here about the reader's time any more.
     * The slot went to what gets kept out instead.
     *
     * 严选 REPEATS THE WORDMARK sitting directly above it — 每日严选. An earlier
     * version of this line dropped 每天 for exactly that reason, so this is the same
     * objection, accepted rather than answered: 严选 is the verb the brand is named
     * for and the one the sentence is about, and saying it twice is the cost of
     * having the name state the method. If the wordmark ever stops saying 严选,
     * this line gets the slot back.
     *
     * It still names no count, on the same principle as the paragraph above: a
     * number in a tagline is a number that goes stale.
     */
    tagline: "过滤信息噪音，严选各领域的犀利见解",

    /** "2026年8月14日 · 星期五" */
    date: (y: number, m: number, d: number, weekday: number) =>
      `${y}年${m}月${d}日 · 星期${"日一二三四五六"[weekday]}`,
  },

  en: {
    brand: "Daily Picks",
    notFoundTitle: "Not found",

    posts: (n: number) => `${n} new ${n === 1 ? "post" : "posts"}`,
    /* See the Chinese side: a noun phrase rather than the date, with the date
       demoted to the kicker above it. */
    dayHeading: (n: number) => `Today's ${n}`,
    dayLead: "Dozens of blogs and magazines, read for you every morning — the few worth talking about",

    /* The count is MAIL_TOP_N — what the mail sends, not what the day holds.
       See the Chinese note for why the two numbers are different questions. */
    homeHeading: (n: number) => `${n} pieces a day, a bigger picture`,
    /* NOT "Today's picks", which is what this said — the exact string the
       front page's list of picks used as its heading, on a button that went
       somewhere else entirely. The Chinese side reads 查看今日文章 (see today's
       articles) and this now says the same thing. */
    homeSeeToday: "All of today",
    homeSubscribe: "Subscribe",
    /* The block under the hero, promoting the Chrome extension. See the Chinese
       side: every point has to be true of apps/daily-ext. */
    homeExtTitle: "Read Daily Picks in your side panel",
    homeExtPoints: [
      "Click the toolbar icon to open the newest edition beside the page you're on",
      "A count on the icon tells you a new edition is out",
      "Switch between English and Chinese. No personal data collected",
    ],
    homeExtInstall: "Add to Chrome",
    homeExtMore: "About the extension and privacy",
    homeExtNote: "Free · for Chrome on desktop",
    homeExtShotAlt:
      "The extension's side panel: the newest edition as cards, each with its section, source, headline and one-sentence take",
    readTime: (n: number) => `about ${n} min to read`,
    sectionCount: (n: number) => `${n}`,
    readFull: "Read the original →",
    share: "Share",
    /* See the Chinese side. The second line says why you would press it, not
       what it does — the thumbnail beside it already covers what it does. */
    shareCardTitle: "Share this",
    shareCardSub: "Send it to someone who would care",
    preparing: "Preparing images",
    copyLink: "Copy link",
    copied: "Link copied",
    saveImage: "Save image",
    saveAll: "Save all images",
    pressToSave: "Press and hold either image to save it to your photos",
    shareTo: "Share to",
    close: "Close",
    moreApps: "More",

    /**
     * The floating button's label. IT IS NEVER PRINTED — the button is an
     * arrow, and this is its `aria-label` and its tooltip. A word there would
     * be a second thing hovering over the page in a language the reader has to
     * read past to get at the summary underneath.
     */
    backToTop: "Back to top",

    saveApp: "Save as app",
    saveAppTitle: "Save this page as an app",
    installNow: "Install now",
    installManual: "Or add it by hand:",
    installWhy:
      "It gets an icon of its own, opens full screen with no address bar, and the pages you have already opened stay readable with no network.",
    weibo: "Weibo",

    themeToggle: "Switch between light and dark",

    /* The other direction of the same control — see the note on the Chinese
       side. 中文 rather than "Chinese", for the same reason. */
    langSwitch: "Switch to 中文",

    home: "Home",
    breadcrumb: "Breadcrumb",

    /* See the Chinese side — the destination is named by the date beside it, so
       this word only has to say which direction. */
    backToDay: "Back",
    prevArticle: "Previous",
    nextArticle: "Next",

    /* See the Chinese side: these walk PAGES of a topic, the two above walk
       articles within one edition, and reusing those would make the pager say
       "Previous article". */
    prevPage: "Previous page",
    nextPage: "Next page",
    readOriginal: "Read the original",


    archiveTitle: "Archive",
    archiveHeading: "Archive",
    archiveLead: "Every edition, by month",
    monthShort: (m: number) =>
      [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ][m - 1],
    monthTitle: (y: number, m: number) =>
      `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1]} ${y}`,
    monthDay: (m: number, d: number) =>
      `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`,
    pageOf: (page: number, total: number) => `Page ${page} of ${total}`,
    /** A noun phrase, matching the sub line under it — see the Chinese side. */
    wholeDay: "All posts from that day",
    wholeDaySub: (date: string, n: number) => `${date} · ${n} in total`,

    /** See the Chinese side for why `sourcesLead` is written rather than
     *  borrowed — it is the one paragraph on this site that is ours. */
    sourcesTitle: "Sources",
    sourcesLead:
      "Every blog this site subscribes to. Two rules decide what gets in, and " +
      "they pull in opposite directions: nothing that publishes too fast — a " +
      "ten-item feed against forty posts a day means one daily fetch misses " +
      "most of them — and nothing that publishes less than once a month. What " +
      "is left is the list below.",
    sourceCount: (n: number) => `${n} ${n === 1 ? "source" : "sources"}`,
    /** Takes we have written, NOT the blog's own output. See the Chinese note. */
    sourcePicked: (n: number) => `${n} picked`,
    sourceQuiet: (n: number) => (n === 0 ? "none picked yet" : `${n} picked`),
    sourceTakes: "What we picked",
    sourceSite: "Visit the site →",
    sourceBeat: "Usually",
    allSourcesSub: "The blogs that get read every morning",

    nothingYet: "Nothing published yet.",

    /* See the Chinese side for why the subject leads and why the lead sentence
       is generated from the topic rather than written eight times. */
    /* See the Chinese side. "Explore" rather than "All": the page leaves out
       every topic below the threshold, so it does not promise completeness. */
    topicHubTitle: "Topics",
    topicHubSub: "The same world, from a few different angles",
    navToday: "Today",
    navTopics: "Topics",
    navArchive: "Archive",
    navAbout: "About",
    menuOpen: "Menu",
    menuClose: "Close menu",

    /* See the Chinese side — this is the second piece of prose on this site that
       is ours rather than borrowed, and a site that publishes twenty summaries of
       other people's writing a day owes a page saying who wrote them. */
    aboutTitle: "About Daily Picks",
    aboutLead: "Better information, a bigger picture",
    aboutBody: [
      "Daily Picks is an internal project at Lab115. Every morning it fetches the last 24 hours from several dozen high-quality sources, scores each piece, and writes a Chinese and an English summary of everything that clears the bar.",
      "The problem it is built for is not that there is too little to read. It is that there is far too much and very little of it is worth the time. So the first thing this site does is **throw work away**: most of what gets fetched never reaches a page.",
      "Every page here is **our summary of somebody else's article** — not the original, and not a reprint. Each one links back to the source and names its author and publisher in the page's structured data.",
    ],
    aboutPillars: [
      [
        "Picked, not aggregated",
        "From the international press and independent writers",
      ],
      [
        "Summarised, not editorialised",
        "We select and restate; the opinions are the authors'",
      ],
      [
        "Built to keep",
        "No chasing the news cycle, no headlines that oversell",
      ],
    ],

    /* See the Chinese side: every privacy sentence states what apps/daily-ext
       actually does, and changes when its permissions, storage or requests do. */
    extTitle: "Daily Picks for Chrome",
    extLead: "Read each day's picks in your browser's side panel",
    extBody: [
      "Click the icon in your browser toolbar and the newest edition opens in the side panel: one card per article, with its section, its source, its headline and the one-sentence take. Click a card and the full summary opens on this site in a new tab, with the side panel staying where it is.",
      "When a new edition is out, the icon shows how many picks it has, and the number goes away once you have looked; if the side panel is already open, the new edition simply replaces the old one. You can switch between English and Chinese at any time.",
      "The content is exactly what this site publishes: the extension reads the site's public feed and generates nothing of its own.",
    ],
    extPrivacyTitle: "Privacy",
    extPrivacy: [
      "The extension collects and uploads no personal information. There is no account, and no analytics, advertising or third-party code of any kind.",
      "It talks to one website only, daily.lab115.com: every 30 minutes, and each time you open the side panel, it reads the site's public feed. The request carries no cookies and nothing that identifies you; like any web page you open, it passes through Cloudflare and leaves an ordinary access record (IP address, time, browser type).",
      "All it keeps on your computer is: the language you chose, the last Chinese and English feeds it fetched (so the side panel opens instantly and works offline), and the date of the newest edition you have seen (so it knows whether to show the count on the icon). These live in the browser's local storage for the extension, are not synced across devices, and are deleted when you remove the extension.",
      "A card opens a page on this site, the same as visiting it directly; if you go on to the original article from there, the author's own site and its privacy policy apply.",
    ],
    extPermsTitle: "The four permissions it asks for",
    extPerms: [
      ["Storage", "Keeps the language, the feed cache and the last-seen date described above."],
      ["Alarms", "Checks for a new edition every 30 minutes."],
      ["Side panel", "Shows the list in the browser's side panel when you click the toolbar icon."],
      [
        "Access to daily.lab115.com",
        "Chrome shows this as \"Read and change your data on daily.lab115.com\" at install. The extension only uses it to read the feed; it changes nothing and cannot see any other site you visit.",
      ],
    ],
    extContact: "Questions? Write to help@lab115.com.",
    extUpdated: "Last updated: November 17, 2026",
    topicHubDocTitle: (names: readonly string[]) =>
      `Explore topics: ${names.join(", ")} and more, picked daily`,
    topicHubLead:
      "Every day this site picks the writing worth reading from high-quality " +
      "sources and files it under the topics below. Each one is a stream that " +
      "keeps growing — open it for everything we have picked in that field.",

    topicDocTitle: (name: string) =>
      `${name}, picked daily: summaries, takes and sources`,
    topicLead: (name: string) =>
      `Every day, the ${name} writing worth reading — picked from high-quality ` +
      `sources, with a concise summary, the claim it makes, and a link to the ` +
      `original.`,
    topicPicked: (n: number) => `${n} picked`,
    topicOthers: "Other topics",
    topicSortLatest: "Latest",
    topicSortHot: "Top",
    topicArticles: (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`,

    related: "You might also read",

    whyItMatters: "Why it matters",
    longRead: "Long read",
    quotesHeading: "Quotes",

    photoSource: "Wikimedia Commons",

    emptyTitle: "Nothing today",
    emptyBody:
      "No new posts from any source in the last 24 hours. Try again tomorrow.",

    subscribe: "Subscribe by email",
    subscribeEmail: "Your email",
    subscribeGo: "Subscribe",
    /* The count is interpolated, not written in — see the Chinese note for the
       old bug that rule exists to prevent. */
    subscribePitch: (n: number) => `${n} articles worth reading every day`,
    subscribePitchSub:
      "Curated from high-quality sources, with concise summaries and key takeaways.",
    subscribeCta: "Send me the daily picks",
    subscribeSending: "Sending",
    subscribeSent: (email: string) =>
      `A confirmation is on its way to ${email}. Open it and follow the link.`,
    subscribeError: "That did not send. Try again in a moment.",
    subscribeBadEmail: "That address does not look right.",
    subscribeTooMany: "Too many tries. Give it five minutes.",
    subscribeCaptcha: "The bot check did not pass. Wait a few seconds and try again, or reload the page.",

    confirmedTitle: "You are subscribed",
    confirmedBody: "Your first issue arrives within 24 hours.",
    confirmInvalidTitle: "This link has expired",
    confirmInvalidBody:
      "A confirmation link is good for 24 hours. Subscribe again from the front page and a fresh one will arrive.",
    backHome: "Back to the front page",

    mailSubject: (date: string) => `Daily Picks · ${date}`,
    /** "25 Aug" — the day-first order the English date string uses elsewhere. */
    mailShortDate: (m: number, d: number) =>
      `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`,
    mailWhy: "You are getting this because you subscribed at daily.lab115.com.",
    mailUnsubscribe: "Unsubscribe",

    confirmSubject: "Confirm your subscription",
    confirmMailLead: "Follow this link and you are on the list.",
    confirmMailButton: "Confirm subscription",
    confirmMailExpiry: "The link is good for 24 hours.",
    confirmMailIgnore:
      "If this was not you, ignore this email and nothing happens.",

    /* Written tighter than a literal rendering of the Chinese, and deliberately:
       this string is drawn across the bottom of the 1200px OG card (see lib/og.tsx),
       and CJK carries more meaning per character — the two lines land at similar
       widths only if the English is composed rather than translated. The same
       constraint is why this one leads with the verb: the half a reader sees
       first has to carry the claim.

       IT HAS TO FIT ON ONE LINE IN THE MASTHEAD, which is a length limit rather
       than a style note. The mark there is 44px tall and the wordmark plus one
       line of subtitle fills that exactly, so a second line makes the text block
       outgrow the mark (see the measurements on the `<h1>` in Shell.tsx). THE
       BUDGET IS 264px AT 12px — what a 360px phone leaves after the mark and the
       gutters. The previous line ("Read the latest takes from experts in every
       field, fast.") was written to sit exactly on that floor; this one is
       shorter and has slack, which is room for a future rewrite rather than a
       reason to spend it. Below a 340px viewport it wraps, and that is a trade
       taken deliberately: no phone shipping today is that narrow, and shortening
       the line for the ones that were would cost the claim on every phone that
       is not.

       THE TRAILING PERIOD IS ABSENT ON PURPOSE, matching the Chinese, which
       drops its 句号 — six placements and most of them are an isolated line
       (the OG card, the poster lockup) where a final stop reads as debris. The
       period inside the line is a different thing: it is what makes 「Cut the
       noise」 a sentence rather than a fragment, and it stays. */
    tagline: "Cut the noise. The sharpest takes from every field",

    /** "Friday, 14 August 2026" */
    date: (y: number, m: number, d: number, weekday: number) =>
      `${
        [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ][weekday]
      }, ${d} ${
        [
          "January",
          "February",
          "March",
          "April",
          "May",
          "June",
          "July",
          "August",
          "September",
          "October",
          "November",
          "December",
        ][m - 1]
      } ${y}`,
  },
} as const satisfies Record<Lang, unknown>;

export type Strings = (typeof STRINGS)["zh"];

/** The whole dictionary for one language. */
export function strings(lang: Lang): Strings {
  return STRINGS[lang] as Strings;
}
