import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { track } from "./stats.js";

// UI languages in menu order. Codes match the _locales folders; labels are each
// language's own name so people can find theirs whatever is showing.
export const LANGS = [
  { code: "zh_CN", label: "简体中文" },
  { code: "zh_TW", label: "繁體中文" },
  { code: "en", label: "English" },
  { code: "ko", label: "한국어" },
  { code: "ja", label: "日本語" },
  { code: "vi", label: "Tiếng Việt" },
];

// UI strings. Functions take args; components apply emphasis. zh_CN and en are
// complete; the other languages only translate keys the panel renders, and
// anything missing (the demo-only keys) falls back to English.
export const STR = {
  zh_CN: {
    // Welcome page (welcome.jsx), opened once after install.
    wel: {
      title: "装好了，三步用起来",
      titleMenu: "使用说明：三步用起来",
      pinT: "把它固定到工具栏",
      pinS: "点浏览器右上角的拼图图标，在列表里找到「小红书下载器」，点它旁边的图钉。以后点工具栏上的这个图标，就能打开侧边栏。",
      useT: "在侧边栏里下载或导出",
      useDl: ["下载单帖", "在网页上点开一篇笔记，侧边栏会显示它的视频、图片和正文，勾选后点「下载选中」。"],
      useCsv: ["导出列表", "打开首页推荐、搜索结果或用户主页，往下滚动加载笔记，再导出 Excel 或 CSV。"],
      goT: "现在去试试",
      goS: "点下面的按钮，网站和侧边栏会一起打开。",
      // When the site is already open: title, text, button.
      backNote: ["回到刚才的笔记", "不用刷新页面。点下面的按钮回到那篇笔记，侧边栏会一起打开，直接就能下载。", "回到笔记，打开侧边栏"],
      backPage: ["回到刚才的页面", "不用刷新页面。点下面的按钮回到那一页，侧边栏会一起打开。", "回到页面，打开侧边栏"],
      xhs: "打开小红书",
      rednote: "打开 RedNote",
      noPanel: "侧边栏没出来？点工具栏上的图标就能打开。",
    },
    menu: "更多",
    language: "语言",
    privacy: "隐私政策",
    feedback: "意见反馈",
    rateMenu: "去商店评价",
    website: "官网",
    howTo: "使用说明",
    version: "版本",
    rateAsk: "这是个免费的小工具。用着顺手的话，去商店留个评价吧，能帮它被更多人找到。",
    rateAskFiles: (n) => `已经帮你保存了 ${n} 个文件。这是个免费的小工具，评价能帮它被更多人找到。`,
    rateGo: "去评价",
    rateLater: "以后再说",
    rateThanks: "谢谢你！",
    rateIssue: "遇到问题？",
    tip: "请作者喝杯咖啡",
    tipDone: "好用的话，请作者喝杯咖啡",
    tabList: "导出笔记列表",
    tabPost: "下载单帖资源",
    openNote: "打开原帖",
    demoH: "跳转到状态 · 演示",
    demoSearch: [
      ["nopage", "未检测到页面"],
      ["capturing", "采集中"],
      ["exporting", "导出中"],
      ["exported", "导出完成"],
    ],
    demoPost: [
      ["ready", "笔记详情"],
      ["downloading", "下载中"],
      ["done", "下载完成"],
      ["error", "非详情页"],
    ],
    connected: "已连接",
    captured: "已采集",
    unit: "条",
    fromPages: (m) => `来自 ${m} 页`,
    capturing: "采集中…",
    pageHint: "在网页上继续往下滚，笔记会自动加进来；采够了点下方按钮导出",
    simScroll: "模拟页面滚动 +1 页",
    pageEnd: (t) => `页面已到底 · 共 ${t} 条`,
    nopageT: "先打开一个笔记列表",
    nopageS:
      "小红书的首页推荐、搜索结果、用户主页或收藏页都行。在网页上往下滚，加载出来的笔记会自动加进来，采够了就可以导出 Excel 或 CSV。",
    back: "返回",
    footRows: (t, p) => `${t} 条 · ${p} 页`,
    exportCsv: "导出 CSV",
    exportXlsx: "导出 Excel",
    coversMissing: (n) => `有 ${n} 张封面图没下载成功，表格里留空。`,
    exportFail: "导出没有成功，请再试一次。",
    clear: "清空",
    exporting: (t) => `正在导出 ${t} 条数据…`,
    exportDone: "导出完成",
    rows: (t) => `${t} 行`,
    savedTo: "已保存到 下载文件夹",
    thinHint: (n) =>
      `其中 ${n} 条只有封面图和点赞数：首页推荐、用户主页和精选视频的列表不带全部图片和收藏、评论、分享数。先点开笔记，或者用搜索结果页，这些才会有。`,
    coverOnly: (n) =>
      `有 ${n} 条只有封面图：首页推荐、用户主页和精选视频的列表不带全部图片和收藏、评论、分享数，点开过的笔记和搜索结果才有。`,
    openFolder: "打开文件夹",
    done: "完成",
    videoUnit: "个视频",
    imageUnit: "张图片",
    videoWord: "视频",
    imagesWord: "图片",
    selAll: "全选",
    deselAll: "取消全选",
    dlSel: (n) => `下载选中 · ${n}`,
    downloading: (d, t) => `正在下载 ${d}/${t}`,
    dlSub: ({ video, images, live, text }) =>
      [video && "视频", images && `${images} 张图片${live ? `（含 ${live} 张实况）` : ""}`, text && "正文"]
        .filter(Boolean)
        .join(" + "),
    savedN: (n) => `已保存 ${n} 个文件`,
    // Some (or all, ok = 0) of a download's files didn't start.
    savedSome: (ok, failed) => (ok ? `已保存 ${ok} 个，${failed} 个没下载成功` : "没有下载成功"),
    retryHint: "没下载成功的已经帮你勾好了，关掉这个提示，再点一次「下载选中」。",
    savedPath: (name) => `下载/${name}`,
    dedup: (r, d) => (d > 0 ? `已接收 ${r} · 跳过 ${d} 条重复` : `已接收 ${r}`),
    errT: "先在网页上点开一篇笔记",
    errS: "首页、搜索结果、用户主页里点开都行。点开后，它的视频、图片和正文会显示在这里，勾选要的内容，再点「下载选中」。",
    postHint: "要下载别的笔记，在网页上点开它，这里会自动换过去",
    // A RedNote tab opened before install/update whose script couldn't be attached.
    reloadT: "刷新一下页面就能用",
    reloadS:
      "这个页面是在插件安装或更新之前打开的，插件还读不到它，刷新一下就好。",
    reloadBtn: "刷新页面",
    // The panel itself broke while drawing (CrashGuard).
    crashT: "出错了",
    crashBtn: "重新加载",
    liveBadge: "实况",
    liveCount: (n) => `${n} 张实况`,
    textWord: "正文",
    textHint: "保存为 .txt 文本文件",
    // .txt field labels; each carries its own separator.
    txt: {
      author: "作者：",
      published: "发布时间：",
      ip: "IP 属地：",
      counts: "点赞 / 收藏 / 评论 / 分享：",
      tags: "话题：",
      link: "链接：",
    },
    fmt: (n) =>
      n >= 10000
        ? (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "") + "w"
        : n >= 1000
          ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k"
          : "" + n,
  },
  en: {
    // Welcome page (welcome.jsx), opened once after install.
    wel: {
      title: "You're all set: three steps to get going",
      titleMenu: "How to use: three steps to get going",
      pinT: "Pin it to the toolbar",
      pinS: "Click the puzzle icon at the top right of Chrome, find “RedNote Exporter” in the list and click the pin next to it. From then on, clicking its icon in the toolbar opens the side panel.",
      useT: "Download or export in the side panel",
      useDl: ["Download a post", "Open a note on the page. The side panel shows its video, images and text; tick what you want and click “Download”."],
      useCsv: ["Export a list", "Open the home feed, search results or a profile, scroll down to load notes, then export to Excel or CSV."],
      goT: "Try it now",
      goS: "The button opens the site together with the side panel.",
      // When the site is already open: title, text, button.
      backNote: ["Go back to your note", "No need to reload it. The button takes you back to the note with the side panel open, ready to download.", "Back to the note, with the side panel"],
      backPage: ["Go back to your page", "No need to reload it. The button takes you back to the page with the side panel open.", "Back to the page, with the side panel"],
      xhs: "Open Xiaohongshu",
      rednote: "Open RedNote",
      noPanel: "No side panel? Click the extension's icon in the toolbar to open it.",
    },
    menu: "More",
    language: "Language",
    privacy: "Privacy policy",
    feedback: "Send feedback",
    rateMenu: "Rate on Chrome Web Store",
    website: "Website",
    howTo: "How to use",
    version: "Version",
    rateAsk: "Finding it handy? It's a free tool, and a review in the store helps more people find it.",
    rateAskFiles: (n) => `It has saved ${n} files for you. It's a free tool, and a review in the store helps more people find it.`,
    rateGo: "Rate it",
    rateLater: "Later",
    rateThanks: "Thank you!",
    rateIssue: "Something wrong?",
    tip: "Buy me a coffee",
    tipDone: "Found it useful? Buy me a coffee",
    tabList: "Export Note List",
    tabPost: "Download Post",
    openNote: "Open the post",
    demoH: "Jump to state · Demo",
    demoSearch: [
      ["nopage", "No page"],
      ["capturing", "Capturing"],
      ["exporting", "Exporting"],
      ["exported", "Export done"],
    ],
    demoPost: [
      ["ready", "Post detail"],
      ["downloading", "Downloading"],
      ["done", "Download done"],
      ["error", "Not a post"],
    ],
    connected: "Connected",
    captured: "Captured",
    unit: "items",
    fromPages: (m) => `from ${m} ${m > 1 ? "pages" : "page"}`,
    capturing: "Capturing…",
    pageHint: "Keep scrolling the page to add notes; export below when done",
    simScroll: "Simulate page scroll +1",
    pageEnd: (t) => `end of page · ${t} items total`,
    nopageT: "Open a note list first",
    nopageS:
      "RedNote's home feed, search results, a user profile or a Collections tab all work. Scroll down the page and loaded notes are added here; export to Excel or CSV when you have enough.",
    back: "Back",
    footRows: (t, p) => `${t} items · ${p} ${p > 1 ? "pages" : "page"}`,
    exportCsv: "Export CSV",
    exportXlsx: "Export Excel",
    coversMissing: (n) => `${n} cover image(s) couldn’t be downloaded; those cells are empty.`,
    exportFail: "The export didn’t work. Please try again.",
    clear: "Clear",
    exporting: (t) => `Exporting ${t} items…`,
    exportDone: "Export complete",
    rows: (t) => `${t} rows`,
    savedTo: "Saved to your Downloads folder",
    thinHint: (n) =>
      `${n} of these ${n === 1 ? "has" : "have"} only a cover image and a like count: home feed, profile and featured video lists don't include all images or collect, comment and share counts. Open a note, or use search results, to get them.`,
    coverOnly: (n) =>
      `${n} ${n === 1 ? "row has" : "rows have"} only the cover image: home feed, profile and featured video lists don't include all images or collect, comment and share counts. Notes you opened and search results do.`,
    openFolder: "Open folder",
    done: "Done",
    videoUnit: "video",
    imageUnit: "images",
    videoWord: "Video",
    imagesWord: "Images",
    selAll: "Select all",
    deselAll: "Deselect",
    dlSel: (n) => `Download · ${n}`,
    downloading: (d, t) => `Downloading ${d}/${t}`,
    dlSub: ({ video, images, live, text }) =>
      [video && "video", images && `${images} images${live ? ` (${live} Live)` : ""}`, text && "text"]
        .filter(Boolean)
        .join(" + "),
    savedN: (n) => `Saved ${n} files`,
    savedSome: (ok, failed) => (ok ? `Saved ${ok}, ${failed} didn't download` : "Nothing was downloaded"),
    retryHint: "What didn't download is ticked for you. Close this and click Download again.",
    savedPath: (name) => `Downloads/${name}`,
    dedup: (r, d) =>
      d > 0 ? `${r} received · ${d} duplicate(s) skipped` : `${r} received`,
    errT: "Open a post on the page first",
    errS: "Open one from the home feed, search results or a profile. Its video, images and text show up here; tick what you want, then click Download.",
    postHint: "To download another post, open it on the page and this switches to it",
    reloadT: "Reload this page",
    reloadS:
      "This page was open before the extension was installed or updated, so the extension can't read it yet. Reload it and it will work.",
    reloadBtn: "Reload page",
    crashT: "Something went wrong",
    crashBtn: "Reload",
    liveBadge: "LIVE",
    liveCount: (n) => `${n} Live`,
    textWord: "Text",
    textHint: "Saved as a .txt file",
    txt: {
      author: "Author: ",
      published: "Published: ",
      ip: "IP location: ",
      counts: "Likes / Collects / Comments / Shares: ",
      tags: "Topics: ",
      link: "Link: ",
    },
    fmt: (n) =>
      n >= 1000000
        ? (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M"
        : n >= 1000
          ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k"
          : "" + n,
  },
  zh_TW: {
    wel: {
      title: "裝好了，三步開始用",
      titleMenu: "使用說明：三步開始用",
      pinT: "把它釘選到工具列",
      pinS: "點瀏覽器右上角的拼圖圖示，在清單裡找到「小紅書下載器」，點它旁邊的圖釘。之後點工具列上的這個圖示，就能開啟側邊欄。",
      useT: "在側邊欄下載或匯出",
      useDl: ["下載單篇", "在網頁上點開一篇筆記，側邊欄會顯示它的影片、圖片和內文，勾選後點「下載所選」。"],
      useCsv: ["匯出列表", "開啟首頁推薦、搜尋結果或使用者主頁，往下捲動載入筆記，再匯出 Excel 或 CSV。"],
      goT: "現在試試看",
      goS: "點下面的按鈕，網站和側邊欄會一起開啟。",
      // When the site is already open: title, text, button.
      backNote: ["回到剛才的筆記", "不用重新整理頁面。點下面的按鈕回到那篇筆記，側邊欄會一起開啟，直接就能下載。", "回到筆記，開啟側邊欄"],
      backPage: ["回到剛才的頁面", "不用重新整理頁面。點下面的按鈕回到那一頁，側邊欄會一起開啟。", "回到頁面，開啟側邊欄"],
      xhs: "開啟小紅書",
      rednote: "開啟 RedNote",
      noPanel: "側邊欄沒出現？點工具列上的圖示就能開啟。",
    },
    menu: "更多",
    language: "語言",
    privacy: "隱私權政策",
    feedback: "意見回饋",
    rateMenu: "去商店評價",
    website: "官網",
    howTo: "使用說明",
    version: "版本",
    rateAsk: "這是個免費的小工具。用得順手的話，去商店留個評價吧，能幫它被更多人找到。",
    rateAskFiles: (n) => `已經幫你儲存了 ${n} 個檔案。這是個免費的小工具，評價能幫它被更多人找到。`,
    rateGo: "去評價",
    rateLater: "以後再說",
    rateThanks: "謝謝你！",
    rateIssue: "遇到問題？",
    tip: "請作者喝杯咖啡",
    tipDone: "好用的話，請作者喝杯咖啡",
    tabList: "匯出筆記列表",
    tabPost: "下載單篇資源",
    openNote: "開啟原貼文",
    connected: "已連線",
    captured: "已收集",
    unit: "則",
    capturing: "收集中…",
    pageHint: "在網頁上繼續往下捲動，筆記會自動加進來；收集夠了點下方按鈕匯出",
    nopageT: "先開啟一個筆記列表",
    nopageS:
      "小紅書的首頁推薦、搜尋結果、使用者主頁或收藏頁都可以。在網頁上往下捲動，載入的筆記會自動加進來，收集夠了就可以匯出 Excel 或 CSV。",
    exportCsv: "匯出 CSV",
    exportXlsx: "匯出 Excel",
    coversMissing: (n) => `有 ${n} 張封面圖沒下載成功，表格裡留空。`,
    exportFail: "匯出沒有成功，請再試一次。",
    clear: "清空",
    exporting: (t) => `正在匯出 ${t} 則資料…`,
    exportDone: "匯出完成",
    rows: (t) => `${t} 列`,
    savedTo: "已儲存到「下載」資料夾",
    thinHint: (n) =>
      `其中 ${n} 則只有封面圖和按讚數：首頁推薦、使用者主頁和精選影片的列表不帶全部圖片和收藏、留言、分享數。先點開筆記，或是用搜尋結果頁，這些才會有。`,
    coverOnly: (n) =>
      `有 ${n} 則只有封面圖：首頁推薦、使用者主頁和精選影片的列表不帶全部圖片和收藏、留言、分享數，點開過的筆記和搜尋結果才有。`,
    done: "完成",
    videoUnit: "部影片",
    imageUnit: "張圖片",
    videoWord: "影片",
    imagesWord: "圖片",
    selAll: "全選",
    deselAll: "取消全選",
    dlSel: (n) => `下載所選 · ${n}`,
    downloading: (d, t) => `正在下載 ${d}/${t}`,
    dlSub: ({ video, images, live, text }) =>
      [video && "影片", images && `${images} 張圖片${live ? `（含 ${live} 張實況）` : ""}`, text && "內文"]
        .filter(Boolean)
        .join(" + "),
    savedN: (n) => `已儲存 ${n} 個檔案`,
    savedSome: (ok, failed) => (ok ? `已儲存 ${ok} 個，${failed} 個沒下載成功` : "沒有下載成功"),
    retryHint: "沒下載成功的已經幫你勾好了，關掉這個提示，再點一次「下載所選」。",
    savedPath: (name) => `下載/${name}`,
    dedup: (r, d) => (d > 0 ? `已接收 ${r} · 略過 ${d} 則重複` : `已接收 ${r}`),
    errT: "先在網頁上點開一篇筆記",
    errS: "首頁、搜尋結果、使用者主頁裡點開都可以。點開後，它的影片、圖片和內文會顯示在這裡，勾選要的內容，再點「下載所選」。",
    postHint: "要下載別的筆記，在網頁上點開它，這裡會自動換過去",
    reloadT: "重新整理一下頁面就能用",
    reloadS:
      "這個頁面是在擴充功能安裝或更新之前開啟的，擴充功能還讀不到它，重新整理一下就好。",
    reloadBtn: "重新整理頁面",
    crashT: "出錯了",
    crashBtn: "重新載入",
    liveBadge: "實況",
    liveCount: (n) => `${n} 張實況`,
    textWord: "內文",
    textHint: "儲存為 .txt 文字檔",
    txt: {
      author: "作者：",
      published: "發布時間：",
      ip: "IP 屬地：",
      counts: "按讚 / 收藏 / 留言 / 分享：",
      tags: "話題：",
      link: "連結：",
    },
    fmt: (n) =>
      n >= 10000
        ? (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "") + "萬"
        : n >= 1000
          ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k"
          : "" + n,
  },
  // Counts render as "<number> <unit>", so units are worded to read naturally
  // after the number in each language.
  ko: {
    wel: {
      title: "설치 완료! 세 단계로 시작하세요",
      titleMenu: "사용 방법: 세 단계로 시작하세요",
      pinT: "툴바에 고정하기",
      pinS: "Chrome 오른쪽 위의 퍼즐 아이콘을 누르고, 목록에서 「샤오홍슈 다운로더」를 찾아 옆의 핀을 누르세요. 그다음부터는 툴바의 아이콘을 누르면 측면 패널이 열립니다.",
      useT: "측면 패널에서 다운로드하거나 내보내기",
      useDl: ["게시물 다운로드", "페이지에서 노트를 열면 측면 패널에 동영상, 이미지, 본문이 표시됩니다. 원하는 항목을 선택하고 「다운로드」를 누르세요."],
      useCsv: ["목록 내보내기", "홈 피드, 검색 결과 또는 프로필을 열고 아래로 스크롤해 노트를 불러온 뒤 Excel 또는 CSV로 내보내세요."],
      goT: "지금 해 보기",
      goS: "아래 버튼을 누르면 사이트와 측면 패널이 함께 열립니다.",
      // When the site is already open: title, text, button.
      backNote: ["보던 노트로 돌아가기", "새로고침하지 않아도 됩니다. 아래 버튼을 누르면 보던 노트로 돌아가면서 측면 패널이 함께 열리고, 바로 다운로드할 수 있습니다.", "노트로 돌아가 측면 패널 열기"],
      backPage: ["보던 페이지로 돌아가기", "새로고침하지 않아도 됩니다. 아래 버튼을 누르면 보던 페이지로 돌아가면서 측면 패널이 함께 열립니다.", "페이지로 돌아가 측면 패널 열기"],
      xhs: "샤오홍슈 열기",
      rednote: "RedNote 열기",
      noPanel: "측면 패널이 안 보이나요? 툴바의 아이콘을 누르면 열립니다.",
    },
    menu: "더 보기",
    language: "언어",
    privacy: "개인정보처리방침",
    feedback: "의견 보내기",
    rateMenu: "스토어에서 평가하기",
    website: "웹사이트",
    howTo: "사용 방법",
    version: "버전",
    rateAsk: "잘 쓰고 계신가요? 무료 도구라서, 스토어에 평가를 남겨 주시면 더 많은 분이 찾는 데 도움이 됩니다.",
    rateAskFiles: (n) => `지금까지 파일 ${n}개를 저장해 드렸습니다. 무료 도구라서, 스토어에 평가를 남겨 주시면 더 많은 분이 찾는 데 도움이 됩니다.`,
    rateGo: "평가하기",
    rateLater: "나중에",
    rateThanks: "감사합니다!",
    rateIssue: "문제가 있나요?",
    tip: "커피 한 잔 사주기",
    tipDone: "유용했다면 개발자에게 커피 한 잔 사주세요",
    tabList: "노트 목록 내보내기",
    tabPost: "게시물 다운로드",
    openNote: "원본 게시물 열기",
    connected: "연결됨",
    captured: "수집됨",
    unit: "개",
    capturing: "수집 중…",
    pageHint:
      "페이지를 계속 아래로 스크롤하면 노트가 자동으로 추가됩니다. 다 모았으면 아래 버튼으로 내보내세요",
    nopageT: "먼저 노트 목록을 여세요",
    nopageS:
      "샤오홍슈 홈 피드, 검색 결과, 프로필, 저장 탭 모두 됩니다. 페이지를 아래로 스크롤하면 불러온 노트가 자동으로 추가되고, 다 모았으면 Excel 또는 CSV로 내보내세요.",
    exportCsv: "CSV 내보내기",
    exportXlsx: "Excel 내보내기",
    coversMissing: (n) => `커버 이미지 ${n}개를 다운로드하지 못해 해당 칸을 비워 두었습니다.`,
    exportFail: "내보내지 못했습니다. 다시 시도해 주세요.",
    clear: "지우기",
    exporting: (t) => `${t}개 항목 내보내는 중…`,
    exportDone: "내보내기 완료",
    rows: (t) => `${t}행`,
    savedTo: "다운로드 폴더에 저장됨",
    thinHint: (n) =>
      `이 중 ${n}개는 커버 이미지와 좋아요 수만 있습니다. 홈 피드, 프로필, 추천 동영상 목록에는 전체 이미지와 저장·댓글·공유 수가 없습니다. 노트를 열어 보거나 검색 결과 페이지를 이용하면 함께 담깁니다.`,
    coverOnly: (n) =>
      `${n}개 행은 커버 이미지만 있습니다. 홈 피드, 프로필, 추천 동영상 목록에는 전체 이미지와 저장·댓글·공유 수가 없고, 열어 본 노트와 검색 결과에만 있습니다.`,
    done: "완료",
    videoUnit: "동영상",
    imageUnit: "이미지",
    videoWord: "동영상",
    imagesWord: "이미지",
    selAll: "전체 선택",
    deselAll: "선택 해제",
    dlSel: (n) => `다운로드 · ${n}`,
    downloading: (d, t) => `다운로드 중 ${d}/${t}`,
    dlSub: ({ video, images, live, text }) =>
      [video && "동영상", images && `이미지 ${images}장${live ? `(라이브 ${live}장 포함)` : ""}`, text && "본문"]
        .filter(Boolean)
        .join(" + "),
    savedN: (n) => `파일 ${n}개 저장됨`,
    savedSome: (ok, failed) => (ok ? `${ok}개 저장됨, ${failed}개 실패` : "다운로드하지 못했습니다"),
    retryHint: "받지 못한 항목만 선택해 두었습니다. 이 창을 닫고 ‘다운로드’를 다시 눌러 주세요.",
    savedPath: (name) => `다운로드/${name}`,
    dedup: (r, d) =>
      d > 0 ? `${r}개 받음 · 중복 ${d}개 건너뜀` : `${r}개 받음`,
    errT: "먼저 페이지에서 게시물을 여세요",
    errS: "홈 피드, 검색 결과, 프로필 어디서 열어도 됩니다. 게시물을 열면 동영상, 이미지, 본문이 여기에 표시되고, 원하는 항목을 고른 뒤 '다운로드'를 누르세요.",
    postHint: "다른 게시물을 받으려면 페이지에서 그 게시물을 여세요. 여기가 자동으로 바뀝니다",
    reloadT: "페이지를 새로고침해 주세요",
    reloadS:
      "이 페이지는 확장 프로그램을 설치하거나 업데이트하기 전에 열려 있어서 아직 읽을 수 없습니다. 새로고침하면 바로 사용할 수 있어요.",
    reloadBtn: "페이지 새로고침",
    crashT: "문제가 발생했습니다",
    crashBtn: "다시 불러오기",
    liveBadge: "LIVE",
    liveCount: (n) => `라이브 ${n}장`,
    textWord: "본문",
    textHint: ".txt 파일로 저장",
    txt: {
      author: "작성자: ",
      published: "게시일: ",
      ip: "IP 위치: ",
      counts: "좋아요 / 저장 / 댓글 / 공유: ",
      tags: "주제: ",
      link: "링크: ",
    },
    fmt: (n) =>
      n >= 10000
        ? (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "") + "만"
        : n >= 1000
          ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "천"
          : "" + n,
  },
  ja: {
    wel: {
      title: "インストール完了。3 ステップで使えます",
      titleMenu: "使い方：3 ステップで使えます",
      pinT: "ツールバーに固定する",
      pinS: "Chrome 右上のパズルアイコンを押し、一覧から「小紅書ダウンローダー」を探して、横のピンを押してください。以後はツールバーのアイコンを押すとサイドパネルが開きます。",
      useT: "サイドパネルでダウンロード・出力",
      useDl: ["投稿をダウンロード", "ページでノートを開くと、サイドパネルに動画・画像・本文が表示されます。必要なものを選んで「ダウンロード」を押します。"],
      useCsv: ["一覧を出力", "ホームフィード、検索結果、プロフィールのどれかを開き、下へスクロールしてノートを読み込んでから、Excel または CSV に出力します。"],
      goT: "さっそく試す",
      goS: "下のボタンを押すと、サイトとサイドパネルが一緒に開きます。",
      // When the site is already open: title, text, button.
      backNote: ["さっきのノートに戻る", "再読み込みは不要です。下のボタンを押すとノートに戻り、サイドパネルも一緒に開いて、すぐにダウンロードできます。", "ノートに戻ってサイドパネルを開く"],
      backPage: ["さっきのページに戻る", "再読み込みは不要です。下のボタンを押すとページに戻り、サイドパネルも一緒に開きます。", "ページに戻ってサイドパネルを開く"],
      xhs: "小紅書を開く",
      rednote: "RedNote を開く",
      noPanel: "サイドパネルが出ないときは、ツールバーのアイコンを押すと開きます。",
    },
    menu: "その他",
    language: "言語",
    privacy: "プライバシーポリシー",
    feedback: "フィードバック",
    rateMenu: "ストアで評価する",
    website: "公式サイト",
    howTo: "使い方",
    version: "バージョン",
    rateAsk: "使いやすいと感じたら、ストアにレビューを残してください。無料のツールなので、より多くの人に見つけてもらう助けになります。",
    rateAskFiles: (n) => `これまでに ${n} 個のファイルを保存しました。無料のツールなので、ストアにレビューがあると、より多くの人に見つけてもらえます。`,
    rateGo: "評価する",
    rateLater: "あとで",
    rateThanks: "ありがとうございます！",
    rateIssue: "問題がありますか？",
    tip: "コーヒーをおごる",
    tipDone: "役に立ったら、作者にコーヒーをおごってください",
    tabList: "ノート一覧を出力",
    tabPost: "投稿をダウンロード",
    openNote: "元の投稿を開く",
    connected: "接続済み",
    captured: "収集済み",
    unit: "件",
    capturing: "収集中…",
    pageHint:
      "ページを下にスクロールすると、ノートが自動で追加されます。集まったら下のボタンで出力してください",
    nopageT: "まずノート一覧を開いてください",
    nopageS:
      "小紅書のフィード、検索結果、プロフィール、コレクションのどれでも使えます。ページを下にスクロールすると読み込まれたノートが自動で追加され、集まったら Excel または CSV に出力できます。",
    exportCsv: "CSV を出力",
    exportXlsx: "Excel を出力",
    coversMissing: (n) => `カバー画像 ${n} 枚をダウンロードできなかったため、そのセルは空欄です。`,
    exportFail: "出力できませんでした。もう一度お試しください。",
    clear: "クリア",
    exporting: (t) => `${t} 件を出力中…`,
    exportDone: "出力が完了しました",
    rows: (t) => `${t} 行`,
    savedTo: "ダウンロードフォルダに保存しました",
    thinHint: (n) =>
      `このうち ${n} 件はカバー画像といいね数のみです。フィード、プロフィール、おすすめ動画の一覧には全画像とコレクト／コメント／シェア数が含まれません。ノートを開くか、検索結果ページを使うと取得できます。`,
    coverOnly: (n) =>
      `${n} 件はカバー画像のみです。フィード、プロフィール、おすすめ動画の一覧には全画像とコレクト／コメント／シェア数が含まれず、開いたノートと検索結果にだけあります。`,
    done: "完了",
    videoUnit: "本の動画",
    imageUnit: "枚の画像",
    videoWord: "動画",
    imagesWord: "画像",
    selAll: "すべて選択",
    deselAll: "選択を解除",
    dlSel: (n) => `ダウンロード · ${n}`,
    downloading: (d, t) => `ダウンロード中 ${d}/${t}`,
    dlSub: ({ video, images, live, text }) =>
      [video && "動画", images && `画像 ${images} 枚${live ? `（ライブ ${live} 枚を含む）` : ""}`, text && "本文"]
        .filter(Boolean)
        .join(" + "),
    savedN: (n) => `${n} 個のファイルを保存しました`,
    savedSome: (ok, failed) =>
      ok ? `${ok} 個を保存、${failed} 個は失敗しました` : "ダウンロードできませんでした",
    retryHint: "失敗したものだけを選択してあります。この画面を閉じて、もう一度「ダウンロード」を押してください。",
    savedPath: (name) => `ダウンロード/${name}`,
    dedup: (r, d) =>
      d > 0 ? `${r} 件受信 · 重複 ${d} 件をスキップ` : `${r} 件受信`,
    errT: "まずページで投稿を開いてください",
    errS: "フィード、検索結果、プロフィールのどこから開いても大丈夫です。開くと動画・画像・本文がここに表示されるので、欲しいものを選んで「ダウンロード」を押してください。",
    postHint: "別の投稿を保存するときは、ページでその投稿を開くと自動で切り替わります",
    reloadT: "ページを再読み込みしてください",
    reloadS:
      "このページは拡張機能をインストールまたは更新する前に開かれていたため、まだ読み取れません。再読み込みすると使えるようになります。",
    reloadBtn: "ページを再読み込み",
    crashT: "問題が発生しました",
    crashBtn: "再読み込み",
    liveBadge: "LIVE",
    liveCount: (n) => `ライブ ${n} 枚`,
    textWord: "本文",
    textHint: ".txt ファイルとして保存",
    txt: {
      author: "投稿者：",
      published: "投稿日時：",
      ip: "IP 所在地：",
      counts: "いいね / コレクト / コメント / シェア：",
      tags: "トピック：",
      link: "リンク：",
    },
    fmt: (n) =>
      n >= 10000
        ? (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "") + "万"
        : n.toLocaleString("ja-JP"),
  },
  vi: {
    wel: {
      title: "Đã cài xong! Bắt đầu với ba bước",
      titleMenu: "Cách dùng: bắt đầu với ba bước",
      pinT: "Ghim tiện ích lên thanh công cụ",
      pinS: "Nhấn biểu tượng mảnh ghép ở góc trên bên phải Chrome, tìm “Tải ảnh & video Xiaohongshu” trong danh sách và nhấn chiếc ghim bên cạnh. Từ đó, nhấn biểu tượng trên thanh công cụ là mở được bảng điều khiển bên.",
      useT: "Tải xuống hoặc xuất trong bảng điều khiển bên",
      useDl: ["Tải bài viết", "Mở một ghi chú trên trang, bảng điều khiển bên sẽ hiện video, ảnh và nội dung của nó; chọn những gì bạn cần rồi nhấn “Tải xuống”."],
      useCsv: ["Xuất danh sách", "Mở trang chủ, kết quả tìm kiếm hoặc trang cá nhân, cuộn xuống để tải thêm ghi chú, rồi xuất ra Excel hoặc CSV."],
      goT: "Thử ngay",
      goS: "Nút bên dưới sẽ mở trang web cùng với bảng điều khiển bên.",
      // When the site is already open: title, text, button.
      backNote: ["Quay lại ghi chú vừa xem", "Không cần tải lại trang. Nút bên dưới đưa bạn về ghi chú đó và mở luôn bảng điều khiển bên để tải xuống ngay.", "Về ghi chú và mở bảng điều khiển bên"],
      backPage: ["Quay lại trang vừa xem", "Không cần tải lại trang. Nút bên dưới đưa bạn về trang đó và mở luôn bảng điều khiển bên.", "Về trang và mở bảng điều khiển bên"],
      xhs: "Mở Xiaohongshu",
      rednote: "Mở RedNote",
      noPanel: "Không thấy bảng điều khiển bên? Nhấn biểu tượng tiện ích trên thanh công cụ để mở.",
    },
    menu: "Thêm",
    language: "Ngôn ngữ",
    privacy: "Chính sách quyền riêng tư",
    feedback: "Gửi góp ý",
    rateMenu: "Đánh giá trên cửa hàng",
    website: "Trang web",
    howTo: "Cách dùng",
    version: "Phiên bản",
    rateAsk: "Nếu thấy dùng tiện, hãy để lại đánh giá trên cửa hàng nhé. Đây là công cụ miễn phí, và đánh giá giúp nhiều người tìm thấy nó hơn.",
    rateAskFiles: (n) => `Tiện ích đã lưu giúp bạn ${n} tệp. Đây là công cụ miễn phí, và một đánh giá trên cửa hàng sẽ giúp nhiều người tìm thấy nó hơn.`,
    rateGo: "Đánh giá",
    rateLater: "Để sau",
    rateThanks: "Cảm ơn bạn!",
    rateIssue: "Gặp vấn đề?",
    tip: "Mời tác giả cà phê",
    tipDone: "Thấy hữu ích? Mời tác giả một ly cà phê",
    tabList: "Xuất danh sách",
    tabPost: "Tải bài viết",
    openNote: "Mở bài gốc",
    connected: "Đã kết nối",
    captured: "Đã thu thập",
    unit: "ghi chú",
    capturing: "Đang thu thập…",
    pageHint:
      "Cứ cuộn trang xuống, ghi chú sẽ tự được thêm vào; đủ rồi thì bấm nút bên dưới để xuất",
    nopageT: "Hãy mở một danh sách ghi chú",
    nopageS:
      "Trang chủ, kết quả tìm kiếm, trang cá nhân hoặc mục đã lưu trên Xiaohongshu đều được. Cuộn trang xuống, ghi chú tải ra sẽ tự được thêm vào đây; đủ rồi thì xuất ra Excel hoặc CSV.",
    exportCsv: "Xuất CSV",
    exportXlsx: "Xuất Excel",
    coversMissing: (n) => `Không tải được ${n} ảnh bìa; các ô đó để trống.`,
    exportFail: "Xuất không thành công. Vui lòng thử lại.",
    clear: "Xóa",
    exporting: (t) => `Đang xuất ${t} mục…`,
    exportDone: "Đã xuất xong",
    rows: (t) => `${t} dòng`,
    savedTo: "Đã lưu vào thư mục Tải xuống",
    thinHint: (n) =>
      `Trong số này có ${n} ghi chú chỉ có ảnh bìa và số lượt thích: danh sách trang chủ, trang cá nhân và video nổi bật không có đủ ảnh hay số lưu, bình luận, chia sẻ. Hãy mở ghi chú, hoặc dùng trang kết quả tìm kiếm, để có những dữ liệu đó.`,
    coverOnly: (n) =>
      `${n} dòng chỉ có ảnh bìa: danh sách trang chủ, trang cá nhân và video nổi bật không có đủ ảnh hay số lưu, bình luận, chia sẻ — chỉ ghi chú bạn đã mở và kết quả tìm kiếm mới có.`,
    done: "Xong",
    videoUnit: "video",
    imageUnit: "ảnh",
    videoWord: "Video",
    imagesWord: "Ảnh",
    selAll: "Chọn tất cả",
    deselAll: "Bỏ chọn",
    dlSel: (n) => `Tải xuống · ${n}`,
    downloading: (d, t) => `Đang tải ${d}/${t}`,
    dlSub: ({ video, images, live, text }) =>
      [video && "video", images && `${images} ảnh${live ? ` (gồm ${live} ảnh Live)` : ""}`, text && "nội dung"]
        .filter(Boolean)
        .join(" + "),
    savedN: (n) => `Đã lưu ${n} tệp`,
    savedSome: (ok, failed) => (ok ? `Đã lưu ${ok} tệp, ${failed} tệp bị lỗi` : "Chưa tải được tệp nào"),
    retryHint: "Những mục bị lỗi đã được chọn sẵn. Đóng thông báo này rồi bấm “Tải xuống” lần nữa.",
    // The folder on disk is "Downloads" on most Vietnamese systems.
    savedPath: (name) => `Downloads/${name}`,
    dedup: (r, d) =>
      d > 0 ? `Đã nhận ${r} · bỏ qua ${d} trùng lặp` : `Đã nhận ${r}`,
    errT: "Hãy mở một bài viết trên trang",
    errS: "Mở từ trang chủ, kết quả tìm kiếm hay trang cá nhân đều được. Video, ảnh và nội dung của bài sẽ hiện ở đây; chọn những gì cần rồi bấm Tải xuống.",
    postHint: "Muốn tải bài khác, chỉ cần mở bài đó trên trang, phần này sẽ tự chuyển sang",
    reloadT: "Hãy tải lại trang",
    reloadS:
      "Trang này được mở trước khi cài đặt hoặc cập nhật tiện ích nên tiện ích chưa đọc được. Tải lại trang là dùng được ngay.",
    reloadBtn: "Tải lại trang",
    crashT: "Đã xảy ra lỗi",
    crashBtn: "Tải lại",
    liveBadge: "LIVE",
    liveCount: (n) => `${n} ảnh Live`,
    textWord: "Nội dung",
    textHint: "Lưu thành tệp .txt",
    txt: {
      author: "Tác giả: ",
      published: "Ngày đăng: ",
      ip: "Vị trí IP: ",
      counts: "Thích / Lưu / Bình luận / Chia sẻ: ",
      tags: "Chủ đề: ",
      link: "Liên kết: ",
    },
  },
};

// Only a language the user picked in the menu is stored. A new key, because the
// old "rx-lang" was written on every open and so says nothing about choice.
const PICKED_KEY = "rx-ui-lang";

/** Browser UI language → one of our codes; anything we don't ship gets English. */
function browserLang() {
  const ui = (
    globalThis.chrome?.i18n?.getUILanguage?.() ||
    navigator.language ||
    "en"
  ).toLowerCase();
  if (ui.startsWith("zh")) {
    // Taiwan, Hong Kong and Macau read Traditional Chinese.
    return /(tw|hk|mo|hant)/.test(ui) ? "zh_TW" : "zh_CN";
  }
  const base = ui.slice(0, 2);
  return STR[base] ? base : "en";
}

function readPicked() {
  try {
    const saved = localStorage.getItem(PICKED_KEY);
    return STR[saved] ? saved : null;
  } catch {
    return null;
  }
}

/** The current language's strings for code outside LangProvider (CrashGuard). */
export function currentStrings() {
  return { ...STR.en, ...STR[readPicked() || browserLang()] };
}

const LangCtx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => readPicked() || browserLang());
  const setLang = (code) => {
    if (code !== lang) track("lang_change", { from: lang, to: code });
    setLangState(code);
    try {
      localStorage.setItem(PICKED_KEY, code);
    } catch {
      // Storage blocked: the pick still applies for this popup session.
    }
  };
  // <html lang> picks the right CJK glyph forms and the matching font stack in
  // index.css (Japanese kanji must not render in Chinese shapes).
  useEffect(() => {
    document.documentElement.lang = lang.replace("_", "-");
  }, [lang]);
  const L = useMemo(() => ({ ...STR.en, ...STR[lang] }), [lang]);
  return (
    <LangCtx.Provider value={{ lang, setLang, L }}>{children}</LangCtx.Provider>
  );
}

export const useLang = () => useContext(LangCtx);
