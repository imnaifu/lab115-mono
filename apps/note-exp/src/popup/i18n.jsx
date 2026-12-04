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
    menu: "更多",
    language: "语言",
    privacy: "隐私政策",
    feedback: "意见反馈",
    rateMenu: "去商店评价",
    rateAsk: "用得顺手的话，去商店给个评价？对我们帮助很大。",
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
    pageHint: "在网页上继续向下滚动，新加载的笔记会自动采集",
    simScroll: "模拟页面滚动 +1 页",
    pageEnd: (t) => `页面已到底 · 共 ${t} 条`,
    nopageT: "未检测到笔记列表",
    nopageS:
      "打开小红书的首页推荐、搜索结果、用户主页或收藏页，笔记加载出来后会自动显示在这里。",
    back: "返回",
    footRows: (t, p) => `${t} 条 · ${p} 页`,
    exportCsv: "导出 CSV",
    clear: "清空",
    exporting: (t) => `正在导出 ${t} 条数据…`,
    exportDone: "导出完成",
    rows: (t) => `${t} 行`,
    savedTo: "已保存到 下载文件夹",
    coverOnly: (n) =>
      `有 ${n} 条只有封面图：首页推荐和用户主页的列表不带全部图片、发布时间和收藏、评论、分享数，点开过的笔记和搜索结果才有。`,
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
    savedPath: (name) => `下载/${name}`,
    dedup: (r, d) => (d > 0 ? `已接收 ${r} · 跳过 ${d} 条重复` : `已接收 ${r}`),
    errT: "当前不是笔记详情页",
    errS: "打开一篇小红书笔记，它的视频、图片和正文会自动显示在这里。",
    // A RedNote tab opened before install/update whose script couldn't be attached.
    reloadT: "刷新一下页面就能用",
    reloadS:
      "这个页面是在插件安装或更新之前打开的，插件还读不到它，刷新一下就好。",
    reloadBtn: "刷新页面",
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
    menu: "More",
    language: "Language",
    privacy: "Privacy policy",
    feedback: "Send feedback",
    rateMenu: "Rate on Chrome Web Store",
    rateAsk: "Enjoying it? A rating on the Chrome Web Store helps a lot.",
    rateGo: "Rate it",
    rateLater: "Later",
    rateThanks: "Thank you!",
    rateIssue: "Something wrong?",
    tip: "Buy me a coffee",
    tipDone: "Found it useful? Buy me a coffee",
    tabList: "Export Note List",
    tabPost: "Download Single Post",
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
    pageHint:
      "Scroll down on the page — newly loaded notes are captured automatically",
    simScroll: "Simulate page scroll +1",
    pageEnd: (t) => `end of page · ${t} items total`,
    nopageT: "No note list detected",
    nopageS:
      "Open RedNote's home feed, a search results page, a user profile or a Collections tab. Notes show up here as soon as they load.",
    back: "Back",
    footRows: (t, p) => `${t} items · ${p} ${p > 1 ? "pages" : "page"}`,
    exportCsv: "Export CSV",
    clear: "Clear",
    exporting: (t) => `Exporting ${t} items…`,
    exportDone: "Export complete",
    rows: (t) => `${t} rows`,
    savedTo: "Saved to your Downloads folder",
    coverOnly: (n) =>
      `${n} ${n === 1 ? "row has" : "rows have"} only the cover image: home feed and profile lists don't include all images, the publish time or collect, comment and share counts. Notes you opened and search results do.`,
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
    savedPath: (name) => `Downloads/${name}`,
    dedup: (r, d) =>
      d > 0 ? `${r} received · ${d} duplicate(s) skipped` : `${r} received`,
    errT: "Not a post detail page",
    errS: "Open a Xiaohongshu post and its video, images and text show up here automatically.",
    reloadT: "Reload this page",
    reloadS:
      "This page was open before the extension was installed or updated, so the extension can't read it yet. Reload it and it will work.",
    reloadBtn: "Reload page",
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
    menu: "更多",
    language: "語言",
    privacy: "隱私權政策",
    feedback: "意見回饋",
    rateMenu: "去商店評價",
    rateAsk: "用得順手的話，去商店給個評價？對我們幫助很大。",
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
    pageHint: "在網頁上繼續往下捲動，新載入的筆記會自動收集",
    nopageT: "未偵測到筆記列表",
    nopageS:
      "開啟小紅書的首頁推薦、搜尋結果、使用者主頁或收藏頁，筆記載入後會自動顯示在這裡。",
    exportCsv: "匯出 CSV",
    clear: "清空",
    exporting: (t) => `正在匯出 ${t} 則資料…`,
    exportDone: "匯出完成",
    rows: (t) => `${t} 列`,
    savedTo: "已儲存到「下載」資料夾",
    coverOnly: (n) =>
      `有 ${n} 則只有封面圖：首頁推薦和使用者主頁的列表不帶全部圖片、發布時間和收藏、留言、分享數，點開過的筆記和搜尋結果才有。`,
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
    savedPath: (name) => `下載/${name}`,
    dedup: (r, d) => (d > 0 ? `已接收 ${r} · 略過 ${d} 則重複` : `已接收 ${r}`),
    errT: "目前不是筆記頁面",
    errS: "開啟一篇小紅書筆記，它的影片、圖片和內文會自動顯示在這裡。",
    reloadT: "重新整理一下頁面就能用",
    reloadS:
      "這個頁面是在擴充功能安裝或更新之前開啟的，擴充功能還讀不到它，重新整理一下就好。",
    reloadBtn: "重新整理頁面",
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
    menu: "더 보기",
    language: "언어",
    privacy: "개인정보처리방침",
    feedback: "의견 보내기",
    rateMenu: "스토어에서 평가하기",
    rateAsk: "잘 쓰고 계신가요? Chrome 웹 스토어에 평가를 남겨 주시면 큰 도움이 됩니다.",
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
      "페이지를 계속 아래로 스크롤하면 새로 불러온 노트가 자동으로 수집됩니다",
    nopageT: "노트 목록을 찾을 수 없습니다",
    nopageS:
      "샤오홍슈 홈 피드, 검색 결과, 프로필 또는 저장 탭을 열면 노트가 불러와지는 대로 여기에 자동으로 표시됩니다.",
    exportCsv: "CSV 내보내기",
    clear: "지우기",
    exporting: (t) => `${t}개 항목 내보내는 중…`,
    exportDone: "내보내기 완료",
    rows: (t) => `${t}행`,
    savedTo: "다운로드 폴더에 저장됨",
    coverOnly: (n) =>
      `${n}개 행은 커버 이미지만 있습니다. 홈 피드와 프로필 목록에는 전체 이미지, 게시 시간, 저장·댓글·공유 수가 없고, 열어 본 노트와 검색 결과에만 있습니다.`,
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
    savedPath: (name) => `다운로드/${name}`,
    dedup: (r, d) =>
      d > 0 ? `${r}개 받음 · 중복 ${d}개 건너뜀` : `${r}개 받음`,
    errT: "게시물 페이지가 아닙니다",
    errS: "샤오홍슈 게시물을 열면 동영상, 이미지, 본문이 여기에 자동으로 표시됩니다.",
    reloadT: "페이지를 새로고침해 주세요",
    reloadS:
      "이 페이지는 확장 프로그램을 설치하거나 업데이트하기 전에 열려 있어서 아직 읽을 수 없습니다. 새로고침하면 바로 사용할 수 있어요.",
    reloadBtn: "페이지 새로고침",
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
    menu: "その他",
    language: "言語",
    privacy: "プライバシーポリシー",
    feedback: "フィードバック",
    rateMenu: "ストアで評価する",
    rateAsk: "気に入っていただけたら、Chrome ウェブストアで評価していただけると助かります。",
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
      "ページを下にスクロールすると、新しく読み込まれたノートが自動で収集されます",
    nopageT: "ノート一覧が見つかりません",
    nopageS:
      "小紅書のフィード、検索結果、プロフィール、またはコレクションを開くと、読み込まれたノートが自動でここに表示されます。",
    exportCsv: "CSV を出力",
    clear: "クリア",
    exporting: (t) => `${t} 件を出力中…`,
    exportDone: "出力が完了しました",
    rows: (t) => `${t} 行`,
    savedTo: "ダウンロードフォルダに保存しました",
    coverOnly: (n) =>
      `${n} 件はカバー画像のみです。フィードとプロフィールの一覧には全画像・投稿日時・コレクト／コメント／シェア数が含まれず、開いたノートと検索結果にだけあります。`,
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
    savedPath: (name) => `ダウンロード/${name}`,
    dedup: (r, d) =>
      d > 0 ? `${r} 件受信 · 重複 ${d} 件をスキップ` : `${r} 件受信`,
    errT: "投稿ページではありません",
    errS: "小紅書の投稿を開くと、動画・画像・本文が自動でここに表示されます。",
    reloadT: "ページを再読み込みしてください",
    reloadS:
      "このページは拡張機能をインストールまたは更新する前に開かれていたため、まだ読み取れません。再読み込みすると使えるようになります。",
    reloadBtn: "ページを再読み込み",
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
    menu: "Thêm",
    language: "Ngôn ngữ",
    privacy: "Chính sách quyền riêng tư",
    feedback: "Gửi góp ý",
    rateMenu: "Đánh giá trên cửa hàng",
    rateAsk: "Thấy hữu ích? Đánh giá trên Chrome Web Store sẽ giúp chúng tôi rất nhiều.",
    rateGo: "Đánh giá",
    rateLater: "Để sau",
    rateThanks: "Cảm ơn bạn!",
    rateIssue: "Gặp vấn đề?",
    tip: "Mời tác giả cà phê",
    tipDone: "Thấy hữu ích? Mời tác giả một ly cà phê",
    tabList: "Xuất danh sách ghi chú",
    tabPost: "Tải bài viết",
    openNote: "Mở bài gốc",
    connected: "Đã kết nối",
    captured: "Đã thu thập",
    unit: "ghi chú",
    capturing: "Đang thu thập…",
    pageHint:
      "Tiếp tục cuộn trang xuống — ghi chú mới tải sẽ được thu thập tự động",
    nopageT: "Không tìm thấy danh sách ghi chú",
    nopageS:
      "Hãy mở trang chủ, kết quả tìm kiếm, trang cá nhân hoặc mục đã lưu trên Xiaohongshu. Ghi chú sẽ tự hiện ở đây ngay khi tải xong.",
    exportCsv: "Xuất CSV",
    clear: "Xóa",
    exporting: (t) => `Đang xuất ${t} mục…`,
    exportDone: "Đã xuất xong",
    rows: (t) => `${t} dòng`,
    savedTo: "Đã lưu vào thư mục Tải xuống",
    coverOnly: (n) =>
      `${n} dòng chỉ có ảnh bìa: danh sách trang chủ và trang cá nhân không có đủ ảnh, thời gian đăng hay số lưu, bình luận, chia sẻ — chỉ ghi chú bạn đã mở và kết quả tìm kiếm mới có.`,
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
    // The folder on disk is "Downloads" on most Vietnamese systems.
    savedPath: (name) => `Downloads/${name}`,
    dedup: (r, d) =>
      d > 0 ? `Đã nhận ${r} · bỏ qua ${d} trùng lặp` : `Đã nhận ${r}`,
    errT: "Đây không phải trang bài viết",
    errS: "Mở một bài viết Xiaohongshu là video, ảnh và nội dung của bài sẽ tự hiện ở đây.",
    reloadT: "Hãy tải lại trang",
    reloadS:
      "Trang này được mở trước khi cài đặt hoặc cập nhật tiện ích nên tiện ích chưa đọc được. Tải lại trang là dùng được ngay.",
    reloadBtn: "Tải lại trang",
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
