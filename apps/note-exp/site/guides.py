"""How-to guides: /<lang>/guide/<slug>/, built by build.py.

Each guide answers one thing people type into a search engine ("how to save a
RedNote video") and ends at the install button. A guide need not exist in every
language: it is listed, linked and put in the sitemap only for the languages it
has an entry for.

Every claim here has to match what the extension does, the same as the FAQ on
the home page. In particular:
- Video: the original upload is saved when the page offers it (rednote.com
  does); otherwise the web player's stream (what xiaohongshu.com offers), which
  can be lower resolution. Never promise the original on xiaohongshu.com.
- Downloads are one post at a time. There is no "download a whole profile".
- CSV: only search results (and posts that were opened) carry collect, comment
  and share counts; the home feed and profiles carry likes only.
Button and tab names are the side panel's own (src/popup/i18n.jsx); keep them
in step with it.

`shot` picks one of the home page's preview images (build.py PREVIEWS) by its
position, and the image's alt text comes from that preview's entry in
strings.py. Text is HTML: escape & as &amp;.
"""

# Slugs in the order the guides are listed.
ORDER = ["save-video", "save-images", "export-csv", "rednote-vs-xiaohongshu"]

# Words every guide page shares.
UI = {
    "en": {"guides": "Guides", "steps": "Steps", "notes": "Good to know", "more": "More guides", "home": "Home"},
    "zh": {"guides": "使用教程", "steps": "操作步骤", "notes": "需要知道的", "more": "更多教程", "home": "首页"},
    "zh-tw": {"guides": "使用教學", "steps": "操作步驟", "notes": "需要知道的", "more": "更多教學", "home": "首頁"},
    "ko": {"guides": "사용 가이드", "steps": "따라 하기", "notes": "알아 두면 좋은 점", "more": "다른 가이드", "home": "홈"},
    "ja": {"guides": "使い方ガイド", "steps": "手順", "notes": "知っておきたいこと", "more": "ほかのガイド", "home": "ホーム"},
    "vi": {"guides": "Hướng dẫn", "steps": "Các bước", "notes": "Điều nên biết", "more": "Hướng dẫn khác", "home": "Trang chủ"},
}

GUIDES = {}

# ------------------------------------------------------------- save a video
GUIDES["save-video"] = {
    "en": {
        "shot": 0,
        "title": "How to Download a RedNote (Xiaohongshu) Video to Your Computer",
        "description": "Save a RedNote / Xiaohongshu video as an MP4 from Chrome in four steps: open the post, open the side panel, tick the video, download. Free, no account.",
        "h1": "How to download a RedNote (Xiaohongshu) video to your computer",
        "lead": "RedNote's website has no download button. With the free RedNote Exporter extension for Chrome you can save a post's video as an MP4 in a few clicks. There is no account to create, and the video goes straight from RedNote to your computer.",
        "steps": [
            ("Install the extension", "Add RedNote Exporter to Chrome from the Chrome Web Store. It is free."),
            ("Open the video post", "Go to xiaohongshu.com or rednote.com and click the post you want, so that it opens on the page."),
            ("Open the side panel", "Click the extension's icon in the toolbar. The side panel opens on the <strong>Download Post</strong> tab and lists the post's video, images and text."),
            ("Tick the video and download", "Leave the video ticked, untick what you don't need, and click <strong>Download</strong>. The MP4 lands in your Downloads folder, inside a folder named after the post title."),
        ],
        "notes": [
            "<strong>Original file or player stream.</strong> The extension saves the original upload whenever the page offers it, which rednote.com currently does. On xiaohongshu.com the page usually offers only the stream its web player uses. We haven't seen a watermark on that stream, but its resolution can be lower than the original's, for example 720p.",
            "<strong>One post at a time.</strong> To save another video, click it on the page and the side panel switches to it.",
            "<strong>If the side panel asks you to refresh.</strong> The page was opened before the extension was installed. Reload it once.",
            "<strong>Other people's work.</strong> Save videos for your own use, and ask the creator before reposting them.",
        ],
    },
    "zh": {
        "shot": 0,
        "title": "小红书视频怎么保存到电脑（网页版下载方法）",
        "description": "用 Chrome 四步把小红书视频保存成 MP4：打开笔记、打开侧边栏、勾选视频、下载。免费，不用注册账号，rednote.com 上能拿到无水印原片。",
        "h1": "小红书视频怎么保存到电脑",
        "lead": "小红书网页版没有下载按钮。装一个免费的 Chrome 扩展「小红书导出工具」，点几下就能把笔记里的视频保存成 MP4。不用注册账号，视频从小红书直接下到你的电脑。",
        "steps": [
            ("安装扩展", "在 Chrome 应用商店把「小红书导出工具（RedNote Exporter）」添加到 Chrome，免费。"),
            ("打开视频笔记", "进入 xiaohongshu.com 或 rednote.com，点开要保存的那篇笔记，让它在页面上打开。"),
            ("打开侧边栏", "点工具栏上的扩展图标，侧边栏会打开在<strong>「下载单帖资源」</strong>页，列出这篇笔记的视频、图片和正文。"),
            ("勾选视频并下载", "保持视频勾选，去掉不需要的，点<strong>「下载选中」</strong>。MP4 会保存到「下载」文件夹里以笔记标题命名的文件夹中。"),
        ],
        "notes": [
            "<strong>原片还是播放流。</strong>页面提供原片时，扩展下载的就是无水印原片，目前 rednote.com 是这样。xiaohongshu.com 的页面通常只提供网页播放器用的视频流，我们没在这种视频流上见过水印，但清晰度可能比原片低，比如 720p。",
            "<strong>一次一篇。</strong>要保存别的视频，在网页上点开它，侧边栏会自动换过去。",
            "<strong>侧边栏提示刷新页面。</strong>说明这个页面是在装扩展之前打开的，刷新一次就好。",
            "<strong>别人的作品。</strong>保存下来自己看没问题，转载前请先征得作者同意。",
        ],
    },
    "zh-tw": {
        "shot": 0,
        "title": "小紅書影片怎麼下載到電腦（網頁版儲存方法）",
        "description": "用 Chrome 四步把小紅書影片存成 MP4：打開筆記、打開側邊欄、勾選影片、下載。免費，不用註冊帳號，rednote.com 上能拿到無浮水印原檔。",
        "h1": "小紅書影片怎麼下載到電腦",
        "lead": "小紅書網頁版沒有下載按鈕。裝一個免費的 Chrome 擴充功能「小紅書匯出工具」，點幾下就能把筆記裡的影片存成 MP4。不用註冊帳號，影片從小紅書直接下載到你的電腦。",
        "steps": [
            ("安裝擴充功能", "在 Chrome 線上應用程式商店把「小紅書匯出工具（RedNote Exporter）」加到 Chrome，免費。"),
            ("打開影片筆記", "進入 xiaohongshu.com 或 rednote.com，點開要儲存的那篇筆記，讓它在頁面上打開。"),
            ("打開側邊欄", "點工具列上的擴充功能圖示，側邊欄會打開在<strong>「下載單篇資源」</strong>頁，列出這篇筆記的影片、圖片和內文。"),
            ("勾選影片並下載", "保持影片勾選，取消不需要的，點<strong>「下載所選」</strong>。MP4 會存到「下載」資料夾裡以筆記標題命名的資料夾中。"),
        ],
        "notes": [
            "<strong>原檔還是播放串流。</strong>頁面提供原檔時，擴充功能下載的就是無浮水印原檔，目前 rednote.com 是這樣。xiaohongshu.com 的頁面通常只提供網頁播放器用的影片串流，我們沒在這種串流上見過浮水印，但畫質可能比原檔低，例如 720p。",
            "<strong>一次一篇。</strong>要儲存別的影片，在網頁上點開它，側邊欄會自動切換過去。",
            "<strong>側邊欄提示重新整理頁面。</strong>表示這個頁面是在安裝擴充功能之前打開的，重新整理一次就好。",
            "<strong>別人的作品。</strong>存下來自己看沒問題，轉載前請先徵得作者同意。",
        ],
    },
    "ko": {
        "shot": 0,
        "title": "샤오홍슈(RedNote) 동영상 PC에 저장하는 방법",
        "description": "Chrome에서 네 단계로 샤오홍슈(RedNote) 동영상을 MP4로 저장하세요: 게시물 열기, 측면 패널 열기, 동영상 선택, 다운로드. 무료이며 가입이 필요 없습니다.",
        "h1": "샤오홍슈(RedNote) 동영상을 PC에 저장하는 방법",
        "lead": "샤오홍슈 웹사이트에는 다운로드 버튼이 없습니다. 무료 Chrome 확장 프로그램 RedNote Exporter를 쓰면 몇 번의 클릭으로 게시물의 동영상을 MP4로 저장할 수 있습니다. 가입할 필요가 없고, 동영상은 샤오홍슈에서 내 컴퓨터로 바로 내려받습니다.",
        "steps": [
            ("확장 프로그램 설치", "Chrome 웹 스토어에서 RedNote Exporter를 Chrome에 추가합니다. 무료입니다."),
            ("동영상 게시물 열기", "rednote.com 또는 xiaohongshu.com에서 저장할 게시물을 클릭해 페이지에 띄웁니다."),
            ("측면 패널 열기", "툴바의 확장 프로그램 아이콘을 클릭합니다. 측면 패널이 <strong>「게시물 다운로드」</strong> 탭으로 열리고 게시물의 동영상, 이미지, 본문이 표시됩니다."),
            ("동영상을 선택하고 다운로드", "동영상은 선택된 상태로 두고 필요 없는 항목은 해제한 뒤 <strong>「다운로드」</strong>를 누릅니다. MP4는 다운로드 폴더 안, 게시물 제목으로 된 폴더에 저장됩니다."),
        ],
        "notes": [
            "<strong>원본 파일과 플레이어 스트림.</strong> 페이지가 원본을 제공하면 확장 프로그램은 워터마크 없는 원본을 저장합니다. 현재 rednote.com이 그렇습니다. xiaohongshu.com은 대개 웹 플레이어용 스트림만 제공합니다. 이 스트림에서 워터마크를 본 적은 없지만 해상도가 원본보다 낮을 수 있습니다(예: 720p).",
            "<strong>한 번에 게시물 하나.</strong> 다른 동영상을 저장하려면 페이지에서 그 게시물을 클릭하세요. 측면 패널이 자동으로 바뀝니다.",
            "<strong>측면 패널이 새로고침을 요청할 때.</strong> 확장 프로그램을 설치하기 전에 열어 둔 페이지입니다. 한 번 새로고침하면 됩니다.",
            "<strong>다른 사람의 창작물.</strong> 개인적으로 보관하는 용도로 쓰고, 다시 올리려면 먼저 작성자의 허락을 받으세요.",
        ],
    },
    "ja": {
        "shot": 0,
        "title": "小紅書（RED）の動画をパソコンに保存する方法",
        "description": "Chrome で小紅書（RED / RedNote）の動画を MP4 として保存する 4 ステップ：投稿を開く、サイドパネルを開く、動画を選ぶ、ダウンロード。無料、登録不要。",
        "h1": "小紅書（RED）の動画をパソコンに保存する方法",
        "lead": "小紅書の Web サイトにはダウンロードボタンがありません。無料の Chrome 拡張機能 RedNote Exporter を使えば、数クリックで投稿の動画を MP4 として保存できます。アカウント登録は不要で、動画は小紅書からお使いのパソコンへ直接ダウンロードされます。",
        "steps": [
            ("拡張機能をインストール", "Chrome ウェブストアで RedNote Exporter を Chrome に追加します。無料です。"),
            ("動画の投稿を開く", "rednote.com または xiaohongshu.com で、保存したい投稿をクリックしてページ上に開きます。"),
            ("サイドパネルを開く", "ツールバーの拡張機能アイコンをクリックします。サイドパネルが<strong>「投稿をダウンロード」</strong>タブで開き、投稿の動画・画像・本文が一覧表示されます。"),
            ("動画を選んでダウンロード", "動画にチェックを入れたまま、不要なもののチェックを外して<strong>「ダウンロード」</strong>を押します。MP4 はダウンロードフォルダ内の、投稿タイトルの名前が付いたフォルダに保存されます。"),
        ],
        "notes": [
            "<strong>元ファイルとプレーヤー用ストリーム。</strong>ページが元ファイルを提供している場合は、透かしなしの元ファイルを保存します。現在 rednote.com がこれに当たります。xiaohongshu.com では多くの場合、Web プレーヤー用のストリームしか提供されません。このストリームに透かしが入っているのは確認していませんが、解像度が元ファイルより低いことがあります（例：720p）。",
            "<strong>1 回に 1 投稿。</strong>別の動画を保存するには、ページ上でその投稿をクリックしてください。サイドパネルが自動で切り替わります。",
            "<strong>サイドパネルに再読み込みの案内が出たら。</strong>拡張機能を入れる前に開いたページです。一度再読み込みしてください。",
            "<strong>他の人の作品です。</strong>個人で楽しむ範囲で保存し、転載する前に投稿者の許可を得てください。",
        ],
    },
    "vi": {
        "shot": 0,
        "title": "Cách tải video Xiaohongshu (RedNote) về máy tính",
        "description": "Lưu video Xiaohongshu / RedNote thành MP4 trên Chrome qua bốn bước: mở bài viết, mở bảng bên, chọn video, tải xuống. Miễn phí, không cần tài khoản.",
        "h1": "Cách tải video Xiaohongshu (RedNote) về máy tính",
        "lead": "Trang web Xiaohongshu không có nút tải xuống. Với tiện ích Chrome miễn phí RedNote Exporter, bạn có thể lưu video của một bài viết thành MP4 chỉ bằng vài cú nhấp. Không cần tạo tài khoản, và video được tải thẳng từ Xiaohongshu về máy tính của bạn.",
        "steps": [
            ("Cài tiện ích", "Thêm RedNote Exporter vào Chrome từ Cửa hàng Chrome trực tuyến. Tiện ích miễn phí."),
            ("Mở bài viết có video", "Vào rednote.com hoặc xiaohongshu.com rồi nhấp vào bài viết bạn muốn để mở nó trên trang."),
            ("Mở bảng bên", "Nhấp vào biểu tượng tiện ích trên thanh công cụ. Bảng bên mở ở thẻ <strong>“Tải bài viết”</strong> và liệt kê video, ảnh và nội dung của bài."),
            ("Chọn video rồi tải xuống", "Giữ dấu chọn ở video, bỏ chọn những gì không cần rồi nhấn <strong>“Tải xuống”</strong>. Tệp MP4 nằm trong thư mục Tải xuống, bên trong một thư mục mang tên tiêu đề bài viết."),
        ],
        "notes": [
            "<strong>Video gốc hay luồng phát.</strong> Tiện ích lưu video gốc không logo khi trang cung cấp nó; hiện rednote.com làm vậy. Trên xiaohongshu.com, trang thường chỉ cung cấp luồng dùng cho trình phát web. Chúng tôi chưa thấy logo trên luồng này, nhưng độ phân giải có thể thấp hơn bản gốc, ví dụ 720p.",
            "<strong>Mỗi lần một bài.</strong> Muốn lưu video khác, hãy nhấp vào bài đó trên trang; bảng bên sẽ tự chuyển sang.",
            "<strong>Nếu bảng bên yêu cầu tải lại trang.</strong> Trang đó được mở trước khi cài tiện ích. Chỉ cần tải lại một lần.",
            "<strong>Tác phẩm của người khác.</strong> Hãy lưu để dùng cá nhân và xin phép tác giả trước khi đăng lại.",
        ],
    },
}

# ------------------------------------------------- save a post's images
GUIDES["save-images"] = {
    "en": {
        "shot": 1,
        "title": "How to Save All Images From a RedNote (Xiaohongshu) Post, Live Photos Included",
        "description": "Download every image of a RedNote / Xiaohongshu post at once from Chrome, with Live Photos and the post text, into one tidy folder. Free, no account.",
        "h1": "How to save all images from a RedNote (Xiaohongshu) post",
        "lead": "Saving a post's photos one by one with right-click is slow, and Live Photos lose their motion. The free RedNote Exporter extension for Chrome saves every image of a post in one go, into a folder named after the post.",
        "steps": [
            ("Install the extension", "Add RedNote Exporter to Chrome from the Chrome Web Store. It is free."),
            ("Open the post", "On xiaohongshu.com or rednote.com, click the post so that it opens on the page."),
            ("Open the side panel", "Click the extension's icon in the toolbar. The <strong>Download Post</strong> tab shows every image of the post, with a checkbox on each."),
            ("Select and download", "Click <strong>Select all</strong>, or tick only the images you want, then click <strong>Download</strong>."),
        ],
        "notes": [
            "<strong>One folder per post.</strong> Files go to your Downloads folder, in a folder named after the post title, and are numbered in the post's order: title_1, title_2 and so on. Nothing already there is overwritten.",
            "<strong>Live Photos.</strong> Images marked LIVE are saved as the still image plus its short motion clip.",
            "<strong>The text too.</strong> Tick <strong>Text</strong> to save the post's words as a .txt file, with the author, publish time, counts, tags and link.",
            "<strong>One post at a time.</strong> Click another post on the page and the side panel switches to it.",
        ],
    },
    "zh": {
        "shot": 1,
        "title": "小红书图片怎么一次保存整篇笔记（含实况图）",
        "description": "用 Chrome 一次下载小红书一篇笔记的全部图片，实况图和正文也能一起存，自动放进同一个文件夹。免费，不用注册账号。",
        "h1": "小红书图片怎么一次保存整篇笔记",
        "lead": "一张一张右键另存太慢，实况图存下来还不会动。免费的 Chrome 扩展「小红书导出工具」可以把一篇笔记的图片一次全部保存，放进以笔记标题命名的文件夹里。",
        "steps": [
            ("安装扩展", "在 Chrome 应用商店把「小红书导出工具（RedNote Exporter）」添加到 Chrome，免费。"),
            ("打开笔记", "在 xiaohongshu.com 或 rednote.com 上点开那篇笔记，让它在页面上打开。"),
            ("打开侧边栏", "点工具栏上的扩展图标。<strong>「下载单帖资源」</strong>页会列出这篇笔记的每一张图片，每张都能单独勾选。"),
            ("勾选并下载", "点<strong>「全选」</strong>，或只勾想要的几张，再点<strong>「下载选中」</strong>。"),
        ],
        "notes": [
            "<strong>一篇一个文件夹。</strong>文件保存在「下载」文件夹里以笔记标题命名的文件夹中，按笔记里的顺序编号：标题_1、标题_2……不会覆盖已有的文件。",
            "<strong>实况图。</strong>带「实况」标记的图片会连同它的那一小段动态视频一起保存。",
            "<strong>正文也能存。</strong>勾选<strong>「正文」</strong>，笔记文字会存成 .txt 文件，带作者、发布时间、互动数、话题和链接。",
            "<strong>一次一篇。</strong>在网页上点开另一篇笔记，侧边栏会自动换过去。",
        ],
    },
    "zh-tw": {
        "shot": 1,
        "title": "小紅書圖片怎麼一次下載整篇筆記（含實況照片）",
        "description": "用 Chrome 一次下載小紅書一篇筆記的全部圖片，實況照片和內文也能一起存，自動放進同一個資料夾。免費，不用註冊帳號。",
        "h1": "小紅書圖片怎麼一次下載整篇筆記",
        "lead": "一張一張按右鍵另存太慢，實況照片存下來還不會動。免費的 Chrome 擴充功能「小紅書匯出工具」可以把一篇筆記的圖片一次全部存下來，放進以筆記標題命名的資料夾裡。",
        "steps": [
            ("安裝擴充功能", "在 Chrome 線上應用程式商店把「小紅書匯出工具（RedNote Exporter）」加到 Chrome，免費。"),
            ("打開筆記", "在 xiaohongshu.com 或 rednote.com 上點開那篇筆記，讓它在頁面上打開。"),
            ("打開側邊欄", "點工具列上的擴充功能圖示。<strong>「下載單篇資源」</strong>頁會列出這篇筆記的每一張圖片，每張都能單獨勾選。"),
            ("勾選並下載", "點<strong>「全選」</strong>，或只勾想要的幾張，再點<strong>「下載所選」</strong>。"),
        ],
        "notes": [
            "<strong>一篇一個資料夾。</strong>檔案存在「下載」資料夾裡以筆記標題命名的資料夾中，依筆記裡的順序編號：標題_1、標題_2……不會覆蓋已有的檔案。",
            "<strong>實況照片。</strong>帶「實況」標記的圖片會連同它的那一小段動態影片一起儲存。",
            "<strong>內文也能存。</strong>勾選<strong>「內文」</strong>，筆記文字會存成 .txt 檔，帶作者、發布時間、互動數、話題和連結。",
            "<strong>一次一篇。</strong>在網頁上點開另一篇筆記，側邊欄會自動切換過去。",
        ],
    },
    "ko": {
        "shot": 1,
        "title": "샤오홍슈(RedNote) 게시물 사진 한 번에 저장하는 방법 (라이브 포토 포함)",
        "description": "Chrome에서 샤오홍슈(RedNote) 게시물의 모든 이미지를 한 번에 다운로드하세요. 라이브 포토와 본문도 함께 한 폴더에 저장됩니다. 무료, 가입 불필요.",
        "h1": "샤오홍슈(RedNote) 게시물의 사진을 한 번에 저장하는 방법",
        "lead": "사진을 한 장씩 우클릭으로 저장하면 오래 걸리고, 라이브 포토는 움직임이 사라집니다. 무료 Chrome 확장 프로그램 RedNote Exporter는 게시물의 모든 이미지를 한 번에, 게시물 제목으로 된 폴더에 저장합니다.",
        "steps": [
            ("확장 프로그램 설치", "Chrome 웹 스토어에서 RedNote Exporter를 Chrome에 추가합니다. 무료입니다."),
            ("게시물 열기", "rednote.com 또는 xiaohongshu.com에서 게시물을 클릭해 페이지에 띄웁니다."),
            ("측면 패널 열기", "툴바의 확장 프로그램 아이콘을 클릭합니다. <strong>「게시물 다운로드」</strong> 탭에 게시물의 모든 이미지가 체크박스와 함께 표시됩니다."),
            ("선택하고 다운로드", "<strong>「전체 선택」</strong>을 누르거나 원하는 이미지만 선택한 뒤 <strong>「다운로드」</strong>를 누릅니다."),
        ],
        "notes": [
            "<strong>게시물마다 폴더 하나.</strong> 파일은 다운로드 폴더 안, 게시물 제목으로 된 폴더에 저장되며 게시물 순서대로 제목_1, 제목_2처럼 번호가 붙습니다. 기존 파일을 덮어쓰지 않습니다.",
            "<strong>라이브 포토.</strong> LIVE 표시가 있는 이미지는 사진과 짧은 움직임 영상이 함께 저장됩니다.",
            "<strong>본문도 함께.</strong> <strong>「본문」</strong>을 선택하면 게시물 글이 작성자, 게시 시간, 반응 수, 태그, 링크와 함께 .txt 파일로 저장됩니다.",
            "<strong>한 번에 게시물 하나.</strong> 페이지에서 다른 게시물을 클릭하면 측면 패널이 자동으로 바뀝니다.",
        ],
    },
    "ja": {
        "shot": 1,
        "title": "小紅書（RED）の投稿の画像をまとめて保存する方法（Live Photos 対応）",
        "description": "Chrome で小紅書（RED / RedNote）の投稿の画像をまとめてダウンロード。Live Photos と本文も一緒に 1 つのフォルダへ保存できます。無料、登録不要。",
        "h1": "小紅書（RED）の投稿の画像をまとめて保存する方法",
        "lead": "画像を 1 枚ずつ右クリックで保存するのは手間がかかり、Live Photos は動きが失われます。無料の Chrome 拡張機能 RedNote Exporter なら、投稿の画像をまとめて、投稿タイトルの名前が付いたフォルダに保存できます。",
        "steps": [
            ("拡張機能をインストール", "Chrome ウェブストアで RedNote Exporter を Chrome に追加します。無料です。"),
            ("投稿を開く", "rednote.com または xiaohongshu.com で投稿をクリックしてページ上に開きます。"),
            ("サイドパネルを開く", "ツールバーの拡張機能アイコンをクリックします。<strong>「投稿をダウンロード」</strong>タブに、投稿のすべての画像がチェックボックス付きで表示されます。"),
            ("選んでダウンロード", "<strong>「すべて選択」</strong>を押すか、必要な画像だけにチェックを入れて、<strong>「ダウンロード」</strong>を押します。"),
        ],
        "notes": [
            "<strong>1 投稿 1 フォルダ。</strong>ファイルはダウンロードフォルダ内の、投稿タイトルの名前が付いたフォルダに保存され、投稿の順にタイトル_1、タイトル_2…と番号が付きます。既存のファイルは上書きしません。",
            "<strong>Live Photos。</strong>LIVE マークの付いた画像は、静止画と短い動きの動画の両方が保存されます。",
            "<strong>本文も保存できます。</strong><strong>「本文」</strong>にチェックを入れると、投稿の文章が投稿者・投稿日時・各種カウント・タグ・リンク付きの .txt ファイルとして保存されます。",
            "<strong>1 回に 1 投稿。</strong>ページ上で別の投稿をクリックすると、サイドパネルが自動で切り替わります。",
        ],
    },
    "vi": {
        "shot": 1,
        "title": "Cách lưu toàn bộ ảnh của một bài Xiaohongshu (RedNote), kể cả Live Photo",
        "description": "Tải toàn bộ ảnh của một bài Xiaohongshu / RedNote trong một lần trên Chrome, kèm Live Photo và nội dung bài, gọn trong một thư mục. Miễn phí, không cần tài khoản.",
        "h1": "Cách lưu toàn bộ ảnh của một bài Xiaohongshu (RedNote)",
        "lead": "Nhấp chuột phải để lưu từng ảnh thì chậm, còn Live Photo thì mất phần chuyển động. Tiện ích Chrome miễn phí RedNote Exporter lưu toàn bộ ảnh của một bài trong một lần, vào thư mục mang tên tiêu đề bài viết.",
        "steps": [
            ("Cài tiện ích", "Thêm RedNote Exporter vào Chrome từ Cửa hàng Chrome trực tuyến. Tiện ích miễn phí."),
            ("Mở bài viết", "Trên rednote.com hoặc xiaohongshu.com, nhấp vào bài viết để mở nó trên trang."),
            ("Mở bảng bên", "Nhấp vào biểu tượng tiện ích trên thanh công cụ. Thẻ <strong>“Tải bài viết”</strong> hiện mọi ảnh của bài, mỗi ảnh có một ô chọn."),
            ("Chọn rồi tải xuống", "Nhấn <strong>“Chọn tất cả”</strong>, hoặc chỉ chọn những ảnh bạn muốn, rồi nhấn <strong>“Tải xuống”</strong>."),
        ],
        "notes": [
            "<strong>Mỗi bài một thư mục.</strong> Tệp nằm trong thư mục Tải xuống, bên trong thư mục mang tên tiêu đề bài viết, và được đánh số theo thứ tự trong bài: tiêu đề_1, tiêu đề_2… Không ghi đè lên tệp đã có.",
            "<strong>Live Photo.</strong> Ảnh có nhãn LIVE được lưu gồm ảnh tĩnh và đoạn video chuyển động ngắn của nó.",
            "<strong>Cả nội dung bài.</strong> Chọn <strong>“Nội dung”</strong> để lưu phần chữ của bài thành tệp .txt, kèm tác giả, thời gian đăng, số tương tác, hashtag và liên kết.",
            "<strong>Mỗi lần một bài.</strong> Nhấp vào bài khác trên trang, bảng bên sẽ tự chuyển sang.",
        ],
    },
}

# ------------------------------------------------- export a note list
GUIDES["export-csv"] = {
    "en": {
        "shot": 3,
        "title": "How to Export RedNote (Xiaohongshu) Notes to Excel or CSV",
        "description": "Export the notes on a RedNote / Xiaohongshu profile, search results page or home feed to a CSV that opens in Excel: titles, authors, publish times, likes and links. Free.",
        "h1": "How to export RedNote (Xiaohongshu) notes to Excel (CSV)",
        "lead": "For content research or keeping an eye on competitors, it helps to have a profile's notes or a search's results in a spreadsheet. The free RedNote Exporter extension for Chrome collects the notes you scroll past and exports them to a CSV file.",
        "steps": [
            ("Install the extension", "Add RedNote Exporter to Chrome from the Chrome Web Store. It is free."),
            ("Open a list of notes", "On xiaohongshu.com or rednote.com, open a profile, a search results page, the home feed, or your Collections."),
            ("Open the side panel", "Click the extension's icon in the toolbar and choose the <strong>Export Note List</strong> tab."),
            ("Scroll to collect", "Scroll down the page as usual. Each note that loads is added to the list, duplicates are skipped, and the count goes up as you go."),
            ("Export", "Click <strong>Export CSV</strong>. The file is saved to your Downloads folder and opens in Excel, Numbers or Google Sheets."),
        ],
        "notes": [
            "<strong>What the spreadsheet holds.</strong> Title, author, publish time, likes, collects, comments and shares, plus links to the note, its cover, the author's profile and the images.",
            "<strong>Why some columns are empty.</strong> Every note gets its publish time, but only search results return the full collect, comment and share counts. The home feed and profile pages return the like count only. A blank cell means RedNote didn't provide the number, not that it is zero.",
            "<strong>You get what you scroll past.</strong> The extension only reads what the page has already loaded and never sends requests of its own, so to export a whole profile, scroll to its end first.",
            "<strong>The list lives in the tab.</strong> Closing the tab or clicking <strong>Clear</strong> discards it, so export before you leave.",
        ],
    },
    "zh": {
        "shot": 3,
        "title": "小红书笔记怎么导出 Excel（博主主页、搜索结果导出 CSV）",
        "description": "把小红书博主主页、搜索结果或首页推荐的笔记列表导出成 CSV，用 Excel 直接打开：标题、作者、发布时间、点赞数和链接。免费，不用注册账号。",
        "h1": "小红书笔记怎么导出 Excel（CSV）",
        "lead": "做选题调研、看竞品账号时，把一个博主的笔记或一次搜索的结果放进表格里会方便很多。免费的 Chrome 扩展「小红书导出工具」会把你滚动经过的笔记收集起来，导出成 CSV 文件。",
        "steps": [
            ("安装扩展", "在 Chrome 应用商店把「小红书导出工具（RedNote Exporter）」添加到 Chrome，免费。"),
            ("打开一个笔记列表", "在 xiaohongshu.com 或 rednote.com 上打开博主主页、搜索结果页、首页推荐，或者你的收藏。"),
            ("打开侧边栏", "点工具栏上的扩展图标，切到<strong>「导出笔记列表」</strong>页。"),
            ("往下滚动采集", "像平时一样往下滚。加载出来的笔记会自动加进列表，重复的会跳过，数量会跟着涨。"),
            ("导出", "点<strong>「导出 CSV」</strong>。文件保存到「下载」文件夹，可以用 Excel、Numbers 或 Google 表格直接打开。"),
        ],
        "notes": [
            "<strong>表格里有什么。</strong>标题、作者、发布时间、点赞、收藏、评论、分享数，以及笔记链接、封面、作者主页和图片的链接。",
            "<strong>为什么有的列是空的。</strong>每条笔记都有发布时间，但只有搜索结果会返回完整的收藏、评论、分享数；首页推荐和博主主页只返回点赞数。空着表示小红书没给这个数，不是 0。",
            "<strong>滚到哪采到哪。</strong>扩展只读取页面已经加载出来的内容，不会自己去请求，所以要导出整个主页，得先把它滚到底。",
            "<strong>列表只在当前标签页里。</strong>关掉标签页或点<strong>「清空」</strong>就没了，离开前记得先导出。",
        ],
    },
    "zh-tw": {
        "shot": 3,
        "title": "小紅書筆記怎麼匯出 Excel（博主主頁、搜尋結果匯出 CSV）",
        "description": "把小紅書博主主頁、搜尋結果或首頁推薦的筆記列表匯出成 CSV，用 Excel 直接打開：標題、作者、發布時間、按讚數和連結。免費，不用註冊帳號。",
        "h1": "小紅書筆記怎麼匯出 Excel（CSV）",
        "lead": "做選題研究、觀察競品帳號時，把一個博主的筆記或一次搜尋的結果放進試算表會方便很多。免費的 Chrome 擴充功能「小紅書匯出工具」會把你捲動經過的筆記收集起來，匯出成 CSV 檔。",
        "steps": [
            ("安裝擴充功能", "在 Chrome 線上應用程式商店把「小紅書匯出工具（RedNote Exporter）」加到 Chrome，免費。"),
            ("打開一個筆記列表", "在 xiaohongshu.com 或 rednote.com 上打開博主主頁、搜尋結果頁、首頁推薦，或是你的收藏。"),
            ("打開側邊欄", "點工具列上的擴充功能圖示，切到<strong>「匯出筆記列表」</strong>頁。"),
            ("往下捲動採集", "像平常一樣往下捲。載入出來的筆記會自動加進列表，重複的會略過，數量會跟著增加。"),
            ("匯出", "點<strong>「匯出 CSV」</strong>。檔案存到「下載」資料夾，可以用 Excel、Numbers 或 Google 試算表直接打開。"),
        ],
        "notes": [
            "<strong>試算表裡有什麼。</strong>標題、作者、發布時間、按讚、收藏、留言、分享數，以及筆記連結、封面、作者主頁和圖片的連結。",
            "<strong>為什麼有的欄位是空的。</strong>每則筆記都有發布時間，但只有搜尋結果會回傳完整的收藏、留言、分享數；首頁推薦和博主主頁只回傳按讚數。空著表示小紅書沒提供這個數字，不是 0。",
            "<strong>捲到哪採到哪。</strong>擴充功能只讀取頁面已經載入的內容，不會自己發出請求，所以要匯出整個主頁，得先把它捲到底。",
            "<strong>列表只在目前的分頁裡。</strong>關掉分頁或點<strong>「清空」</strong>就沒了，離開前記得先匯出。",
        ],
    },
}

# ------------------------------------------ rednote.com and xiaohongshu.com
GUIDES["rednote-vs-xiaohongshu"] = {
    "en": {
        "shot": 0,
        "title": "rednote.com vs xiaohongshu.com: Saving Videos and Photos From Either",
        "description": "RedNote (Xiaohongshu) has two web addresses, rednote.com and xiaohongshu.com. What differs when you save a post's video or photos from each, and how to do it in Chrome.",
        "h1": "rednote.com vs xiaohongshu.com: saving posts from either site",
        "lead": "Xiaohongshu (小红书), called RedNote in English, can be opened on the web at two addresses: www.rednote.com and www.xiaohongshu.com. The free RedNote Exporter extension for Chrome works the same way on both, with one difference worth knowing about when you save videos.",
        "steps": [
            ("Install the extension", "Add RedNote Exporter to Chrome from the Chrome Web Store. It is free and has no account."),
            ("Open a post on either site", "On rednote.com or xiaohongshu.com, click a post so that it opens on the page."),
            ("Open the side panel", "Click the extension's icon in the toolbar. The <strong>Download Post</strong> tab lists the post's video, images and text."),
            ("Download", "Tick what you want and click <strong>Download</strong>. Everything is saved to your Downloads folder, in a folder named after the post title."),
        ],
        "notes": [
            "<strong>Video quality is the difference.</strong> rednote.com currently gives the page the original uploaded video, and that is what the extension saves. xiaohongshu.com usually gives only the stream its web player uses, which can be lower resolution, for example 720p. If the original file matters to you, open the post on rednote.com.",
            "<strong>Images are the same.</strong> On both sites the extension saves every image of the post, and Live Photos keep their short motion clip.",
            "<strong>Exporting lists works on both.</strong> The <strong>Export Note List</strong> tab collects notes from the home feed, search results, profiles and Collections on either site and exports them to CSV.",
            "<strong>Logging in.</strong> The extension itself never asks you to log in. If the site asks you to log in before showing a page, that is the site's own rule.",
        ],
    },
    "ko": {
        "shot": 0,
        "title": "rednote.com과 xiaohongshu.com 차이: 샤오홍슈 동영상·사진 저장 방법",
        "description": "샤오홍슈(RedNote)는 rednote.com과 xiaohongshu.com 두 주소로 열 수 있습니다. 동영상과 사진을 저장할 때 무엇이 다른지, Chrome에서 저장하는 방법을 정리했습니다.",
        "h1": "rednote.com과 xiaohongshu.com, 어디서든 게시물 저장하기",
        "lead": "샤오홍슈(小红书, RedNote)는 웹에서 www.rednote.com과 www.xiaohongshu.com 두 주소로 열 수 있습니다. 무료 Chrome 확장 프로그램 RedNote Exporter는 두 사이트에서 똑같이 작동하며, 동영상을 저장할 때 알아 둘 차이가 하나 있습니다.",
        "steps": [
            ("확장 프로그램 설치", "Chrome 웹 스토어에서 RedNote Exporter를 Chrome에 추가합니다. 무료이며 가입이 필요 없습니다."),
            ("어느 사이트에서든 게시물 열기", "rednote.com 또는 xiaohongshu.com에서 게시물을 클릭해 페이지에 띄웁니다."),
            ("측면 패널 열기", "툴바의 확장 프로그램 아이콘을 클릭합니다. <strong>「게시물 다운로드」</strong> 탭에 게시물의 동영상, 이미지, 본문이 표시됩니다."),
            ("다운로드", "원하는 항목을 선택하고 <strong>「다운로드」</strong>를 누릅니다. 모두 다운로드 폴더 안, 게시물 제목으로 된 폴더에 저장됩니다."),
        ],
        "notes": [
            "<strong>차이는 동영상 화질입니다.</strong> 현재 rednote.com은 페이지에 업로드된 원본 동영상을 제공하고, 확장 프로그램은 그 원본을 저장합니다. xiaohongshu.com은 대개 웹 플레이어용 스트림만 제공하며 해상도가 더 낮을 수 있습니다(예: 720p). 원본 파일이 필요하면 rednote.com에서 게시물을 여세요.",
            "<strong>이미지는 같습니다.</strong> 두 사이트 모두 게시물의 모든 이미지를 저장하며, 라이브 포토는 짧은 움직임 영상도 함께 저장됩니다.",
            "<strong>목록 내보내기도 두 사이트 모두 됩니다.</strong> <strong>「노트 목록 내보내기」</strong> 탭은 홈 피드, 검색 결과, 프로필, 저장 탭의 노트를 모아 CSV로 내보냅니다.",
            "<strong>로그인.</strong> 확장 프로그램은 로그인을 요구하지 않습니다. 사이트가 페이지를 보여 주기 전에 로그인을 요구한다면 그것은 사이트의 규칙입니다.",
        ],
    },
    "ja": {
        "shot": 0,
        "title": "rednote.com と xiaohongshu.com の違い：小紅書の動画・画像を保存する方法",
        "description": "小紅書（RED / RedNote）は rednote.com と xiaohongshu.com の 2 つのアドレスで開けます。動画や画像を保存するときの違いと、Chrome での保存方法をまとめました。",
        "h1": "rednote.com と xiaohongshu.com、どちらからでも投稿を保存する",
        "lead": "小紅書（小红书、RED / RedNote）は、Web では www.rednote.com と www.xiaohongshu.com の 2 つのアドレスで開けます。無料の Chrome 拡張機能 RedNote Exporter はどちらのサイトでも同じように使えますが、動画を保存するときに知っておきたい違いが 1 つあります。",
        "steps": [
            ("拡張機能をインストール", "Chrome ウェブストアで RedNote Exporter を Chrome に追加します。無料で、アカウント登録は不要です。"),
            ("どちらかのサイトで投稿を開く", "rednote.com または xiaohongshu.com で投稿をクリックしてページ上に開きます。"),
            ("サイドパネルを開く", "ツールバーの拡張機能アイコンをクリックします。<strong>「投稿をダウンロード」</strong>タブに投稿の動画・画像・本文が一覧表示されます。"),
            ("ダウンロード", "必要なものにチェックを入れて<strong>「ダウンロード」</strong>を押します。すべてダウンロードフォルダ内の、投稿タイトルの名前が付いたフォルダに保存されます。"),
        ],
        "notes": [
            "<strong>違いは動画の画質です。</strong>現在、rednote.com はアップロードされた元の動画をページに提供しており、拡張機能はその元ファイルを保存します。xiaohongshu.com は多くの場合 Web プレーヤー用のストリームしか提供せず、解像度が低いことがあります（例：720p）。元ファイルが必要なら、rednote.com で投稿を開いてください。",
            "<strong>画像は同じです。</strong>どちらのサイトでも投稿のすべての画像を保存でき、Live Photos は短い動きの動画も一緒に保存されます。",
            "<strong>一覧の出力もどちらでも使えます。</strong><strong>「ノート一覧を出力」</strong>タブは、ホームフィード・検索結果・プロフィール・コレクションのノートを集めて CSV に出力します。",
            "<strong>ログインについて。</strong>拡張機能がログインを求めることはありません。ページを表示する前にサイトがログインを求める場合、それはサイト側の仕様です。",
        ],
    },
    "vi": {
        "shot": 0,
        "title": "rednote.com và xiaohongshu.com khác gì nhau: cách lưu video, ảnh Xiaohongshu",
        "description": "Xiaohongshu (RedNote) có hai địa chỉ web là rednote.com và xiaohongshu.com. Khi lưu video hay ảnh từ mỗi trang thì khác nhau ở đâu, và cách làm trên Chrome.",
        "h1": "rednote.com và xiaohongshu.com: lưu bài viết từ trang nào cũng được",
        "lead": "Xiaohongshu (小红书, tên tiếng Anh là RedNote) có thể mở trên web ở hai địa chỉ: www.rednote.com và www.xiaohongshu.com. Tiện ích Chrome miễn phí RedNote Exporter hoạt động giống nhau trên cả hai, chỉ có một điểm khác nên biết khi lưu video.",
        "steps": [
            ("Cài tiện ích", "Thêm RedNote Exporter vào Chrome từ Cửa hàng Chrome trực tuyến. Tiện ích miễn phí và không cần tài khoản."),
            ("Mở một bài viết trên trang nào cũng được", "Trên rednote.com hoặc xiaohongshu.com, nhấp vào bài viết để mở nó trên trang."),
            ("Mở bảng bên", "Nhấp vào biểu tượng tiện ích trên thanh công cụ. Thẻ <strong>“Tải bài viết”</strong> liệt kê video, ảnh và nội dung của bài."),
            ("Tải xuống", "Chọn những gì bạn muốn rồi nhấn <strong>“Tải xuống”</strong>. Mọi thứ được lưu vào thư mục Tải xuống, bên trong thư mục mang tên tiêu đề bài viết."),
        ],
        "notes": [
            "<strong>Khác nhau ở chất lượng video.</strong> Hiện rednote.com cung cấp cho trang video gốc đã tải lên, và tiện ích lưu đúng tệp đó. xiaohongshu.com thường chỉ cung cấp luồng dùng cho trình phát web, độ phân giải có thể thấp hơn, ví dụ 720p. Nếu cần tệp gốc, hãy mở bài viết trên rednote.com.",
            "<strong>Ảnh thì như nhau.</strong> Trên cả hai trang, tiện ích lưu toàn bộ ảnh của bài, và Live Photo giữ được đoạn video chuyển động ngắn.",
            "<strong>Xuất danh sách cũng dùng được trên cả hai.</strong> Thẻ <strong>“Xuất danh sách”</strong> gom ghi chú từ trang chủ, kết quả tìm kiếm, trang cá nhân và mục Đã lưu rồi xuất ra CSV.",
            "<strong>Đăng nhập.</strong> Tiện ích không bao giờ yêu cầu bạn đăng nhập. Nếu trang web yêu cầu đăng nhập trước khi hiện một trang, đó là quy định của chính trang web.",
        ],
    },
}
