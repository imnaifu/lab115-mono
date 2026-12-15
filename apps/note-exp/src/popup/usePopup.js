import { useEffect, useRef, useState } from "react";
import { completeRow, parseInterceptedDataLocal } from "../utils/note";
import { convertToCSV } from "../utils/csv";
import { formatNoteText, parseNoteDetail } from "../utils/video";
import { pageKind, track } from "./stats.js";
import { recordSuccess } from "./rate.js";

// All side panel state + actions in one hook. Real data is pulled from the content
// script (which relays the page's intercepted API responses); there is no mock
// simulation. List data comes from the note-list endpoints (search, homefeed,
// user_posted) plus the homepage's server-rendered first screen; post data
// comes from the note-detail (feed) endpoint.

/** Parses a count string like "1,937" to a number; leaves "10万+" etc. as-is. */
function toNum(value) {
  const cleaned = String(value ?? "").replace(/,/g, "");
  return /^\d+$/.test(cleaned) ? Number(cleaned) : value;
}

/**
 * Sanitizes text for use in a download folder or file name, cut to `maxLength`
 * characters; may return "". Chrome's downloads API drops the whole relative
 * path (files land flat in Downloads) when a directory segment contains
 * characters it can't handle — emoji, fullwidth punctuation, etc. So we
 * whitelist letters/numbers (incl. CJK), spaces and -_(), and replace
 * everything else, keeping the readable title while guaranteeing a path Chrome
 * will actually create as a subfolder.
 */
function sanitizeName(name, maxLength) {
  const cleaned = (name || "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\-_() ]+/gu, "_") // non-whitelisted runs → '_'
    .replace(/_+/g, "_") // collapse repeats
    .replace(/\s+/g, " ")
    .replace(/^[_\s.]+|[_\s.]+$/g, ""); // no leading/trailing _ . or space
  // Cut by code point so a rare non-BMP character isn't split in half, then
  // re-trim in case the cut lands right after a '_' or space.
  return Array.from(cleaned).slice(0, maxLength).join("").replace(/[_\s.]+$/, "");
}

/**
 * The name a post's download folder and files share: its title; else the
 * start of its body (many notes have no title); else its note ID. Capped at
 * 60 characters because every file repeats it ("<name>/<name>_1.webp"), and a
 * long name would push paths toward Windows' 260-character limit and file
 * names toward the 255-byte limit on macOS/Linux (a CJK character is 3 bytes).
 */
function postBaseName(post) {
  return (
    sanitizeName(post.title, 60) ||
    sanitizeName(post.text?.desc, 20) ||
    sanitizeName(post.noteId, 60) ||
    "rednote"
  );
}

/** Guesses a file extension for an image URL (XHS serves webp by default). */
function imageExt(url) {
  if (/webp/i.test(url)) return "webp";
  if (/\.png|png_/i.test(url)) return "png";
  return "jpg";
}

// Selection keys: "v" = the video, "t" = the post text (.txt), "i<index>" = an image
// (a Live Photo's motion clip rides along with its image).
/** Every selection key a post offers, i.e. the select-all set. */
function allKeys(post) {
  return [
    ...(post.video ? ["v"] : []),
    "t",
    ...post.images.map((_, i) => "i" + i),
  ];
}

/**
 * Current local time as "YYYY-MM-DD HH-MM-SS". Colons are illegal in filenames,
 * so the time uses dashes — this stamps the exported CSV's file name.
 */
function nowStamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `${datePart} ${timePart}`;
}

function getActiveTab() {
  return chrome.tabs
    .query({ active: true, currentWindow: true })
    .then((tabs) => tabs[0] || null);
}

function originOf(tab) {
  try {
    if (tab?.url) return new URL(tab.url).origin;
  } catch {
    // ignore internal/malformed URLs
  }
  return "https://www.xiaohongshu.com";
}

// `lang` is the panel's UI language, only read for the popup_open stat.
export default function usePopup(lang) {
  const [tab, setTabState] = useState("list");
  function setTab(key) {
    if (key !== tab) track("tab", { to: key });
    setTabState(key);
  }

  // list tab (homefeed / search / user profile note lists)
  const [sPhase, setSPhase] = useState("capturing"); // nopage | capturing | exporting | exported
  const [items, setItems] = useState([]); // mapped note rows for the live list
  const [received, setReceived] = useState(0); // raw count before dedup
  const [exportPct, setExportPct] = useState(0);
  const [exportedName, setExportedName] = useState("");
  // Rows in the last export that only have their cover (see completeRow).
  const [exportCoverOnly, setExportCoverOnly] = useState(0);
  // Captured notes whose list gave only a cover and a like count: said in the
  // list view before exporting, so a thin CSV is not a surprise afterwards.
  const [thinCount, setThinCount] = useState(0);

  // post tab
  const [pPhase, setPPhase] = useState("error"); // ready | downloading | done | error
  const [post, setPost] = useState(null); // PostDetail of the currently open note
  const [sel, setSel] = useState(() => new Set());
  const [dlPct, setDlPct] = useState(0);
  const [dlDone, setDlDone] = useState(0);
  // Files in the current download job. Can exceed selCount: a Live Photo
  // saves both its still and its motion clip.
  const [dlTotal, setDlTotal] = useState(0);
  // Download folder name, captured at download time so the "saved to" path
  // shown afterwards matches the folder actually used.
  const [dlFolder, setDlFolder] = useState("");

  // The active tab is a RedNote page but its content script doesn't answer:
  // the tab was open before the extension was installed or updated, and the
  // background couldn't attach to it (see attachToOpenTabs). Only a reload
  // helps, so both tabs say that instead of "not a post / list page". Cleared
  // as soon as a script answers.
  const [pageStale, setPageStale] = useState(false);

  const bodyRef = useRef(null);
  // Kind of page the active tab shows ({ site, page }), for the stats.
  const pageRef = useRef({ site: "other", page: "other" });
  const langRef = useRef(lang);
  langRef.current = lang;

  // Underlying PostData[] of the last list refresh, kept for CSV export.
  const parsedRef = useRef([]);
  // The page's captured note details (raw feed items) from the last poll:
  // list rows of notes the user opened are completed from them.
  const postItemsRef = useRef([]);
  // Phase refs so the poll doesn't stomp an active export/download overlay.
  const sPhaseRef = useRef(sPhase);
  sPhaseRef.current = sPhase;
  const pPhaseRef = useRef(pPhase);
  pPhaseRef.current = pPhase;
  // Track which note the selection belongs to, to reset it when the post changes.
  const postIdRef = useRef(null);
  // What that note held when the selection was made (allKeys joined): a note
  // opened from the feed can first arrive as just its cover and title, then
  // fill in a second later, and the new images must start selected too.
  const postKeysRef = useRef("");
  // Tab the last poll read, to notice the user switching tabs under the panel.
  const tabIdRef = useRef(null);
  // Pending timeouts, cleared on unmount.
  const timers = useRef([]);
  const after = (ms, fn) => {
    const id = setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  };

  // Poll the content script for both list and post data every 500 ms.
  useEffect(() => {
    let alive = true;
    // popup_open goes out once, after the first poll, so it can say what the
    // user found: how many notes were captured and whether a post was open.
    // Since 1.5.0 this is the side panel opening (name kept so the numbers stay
    // in one series); the panel then stays open across tabs and pages, so it
    // fires far less often than the old popup did.
    let openReported = false;

    async function refresh() {
      const activeTab = await getActiveTab();
      if (!alive || !activeTab?.id) return;
      const base = originOf(activeTab);
      pageRef.current = pageKind(activeTab.url);
      // Unlike the popup, the panel stays open when the user switches tabs, so
      // a finished export/download sheet would linger over a page it says
      // nothing about: drop it. The refs are set too, so the phase updates
      // below already see the idle phase in this same poll.
      if (activeTab.id !== tabIdRef.current) {
        if (tabIdRef.current !== null) {
          if (sPhaseRef.current === "exported") {
            sPhaseRef.current = "capturing";
            setSPhase("capturing");
          }
          if (pPhaseRef.current === "done") {
            pPhaseRef.current = "error";
            setPPhase("error");
          }
        }
        tabIdRef.current = activeTab.id;
      }
      // -1: the content script didn't answer (not a RedNote page, or opened
      // before the extension was installed/updated and not reloaded since).
      let noteCount = -1;
      let postKind = "none";

      // --- note list (search / homefeed / user_posted) ---
      let answered = false;
      try {
        const resp = await chrome.tabs.sendMessage(activeTab.id, {
          action: "extractPostData",
        });
        answered = true;
        setPageStale(false);
        // Home feed and profile cards lack the images and most counts (their
        // publish time comes from the note id); a note the user opened has
        // them in its detail.
        const detailCards = new Map(
          postItemsRef.current.map((item) => [item?.note_card?.note_id ?? item?.id, item?.note_card]),
        );
        const parsed = parseInterceptedDataLocal(resp?.data, base).map((row) =>
          completeRow(row, detailCards.get(row.noteId)),
        );
        parsedRef.current = parsed;
        setThinCount(parsed.filter((row) => row.coverOnly).length);
        noteCount = parsed.length;
        setItems(
          parsed.map((p, i) => ({
            id: p.noteUrl || String(i),
            title: p.title,
            author: p.authorName,
            likes: toNum(p.likeCount),
            collects: toNum(p.collectCount),
            comments: toNum(p.commentCount),
            time: p.publishTime,
            cover: p.coverUrl,
            url: p.noteUrl,
          })),
        );
        setReceived(resp?.totalReceived ?? parsed.length);
        // Only auto-drive idle phases; leave exporting/exported alone.
        if (
          sPhaseRef.current === "nopage" ||
          sPhaseRef.current === "capturing"
        ) {
          setSPhase("capturing");
        }
      } catch {
        // Content script unreachable → not on a Xiaohongshu/RedNote page, or
        // on one that was open before install/update (pageStale).
        if (!answered) setPageStale(pageRef.current.site !== "other");
        parsedRef.current = [];
        setThinCount(0);
        setItems([]);
        if (
          sPhaseRef.current === "nopage" ||
          sPhaseRef.current === "capturing"
        ) {
          setSPhase("nopage");
        }
      }

      // --- post (note-detail / feed) ---
      try {
        const resp = await chrome.tabs.sendMessage(activeTab.id, {
          action: "getPostData",
        });
        const list = Array.isArray(resp?.data) ? resp.data : [];
        postItemsRef.current = list;
        const details = list
          .map((raw) => parseNoteDetail(raw, base))
          .filter(Boolean);
        // The most recently captured note is the one the user is viewing.
        let latest = details.length ? details[details.length - 1] : null;
        // The feed API gives no note-scoped xsec_token, so the parsed link
        // can't open standalone. The page the user is currently on does carry a
        // working xsec_token + xsec_source in its own URL — when it points at
        // this note, use it as the canonical, openable link.
        if (latest && activeTab.url && activeTab.url.includes(latest.noteId)) {
          latest = { ...latest, noteUrl: activeTab.url };
        }
        setPost(latest);
        if (latest) postKind = latest.video ? "video" : "images";
        // When the open note changes, select everything by default (allKeys
        // only offers 'v' when the post actually has a video).
        if (latest && latest.noteId !== postIdRef.current) {
          postIdRef.current = latest.noteId;
          postKeysRef.current = allKeys(latest).join();
          setSel(new Set(allKeys(latest)));
          // A finished download belongs to the previous note; the update just
          // below then shows the new one.
          if (pPhaseRef.current === "done") pPhaseRef.current = "error";
        } else if (latest && allKeys(latest).join() !== postKeysRef.current) {
          // Same note, now complete: select everything again.
          postKeysRef.current = allKeys(latest).join();
          setSel(new Set(allKeys(latest)));
        }
        if (pPhaseRef.current === "ready" || pPhaseRef.current === "error") {
          setPPhase(latest ? "ready" : "error");
        }
      } catch {
        postItemsRef.current = [];
        setPost(null);
        if (pPhaseRef.current === "ready" || pPhaseRef.current === "error") {
          setPPhase("error");
        }
      }

      if (!openReported) {
        openReported = true;
        track("popup_open", {
          ...pageRef.current,
          notes: noteCount,
          post: postKind,
          ui_lang: langRef.current || "",
        });
      }
    }

    refresh();
    // Twice a second (1 s up to 1.5.2): a newly opened note replaces the
    // previous one in the panel sooner. A poll is a pair of in-page messages,
    // cheap enough at this rate.
    const id = setInterval(refresh, 500);
    return () => {
      alive = false;
      clearInterval(id);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const total = items.length;
  const duplicates = Math.max(0, received - total);

  // --- export (real CSV via blob) ---
  function runExport() {
    const data = parsedRef.current;
    if (!data.length) return;

    track("export", { ...pageRef.current, notes: data.length });
    // May put up the rating card (RatePrompt watches rate.js's state).
    recordSuccess("export");
    const csv = convertToCSV(data);
    // Filename: "yyyy-mm-dd hh-mm-ss rednote-notes.csv" (nowStamp(): local
    // time, filename-safe dashes). The list can mix sources
    // (homefeed/search/profile), so there is no single keyword to name the
    // file after.
    const name = `${nowStamp()} rednote-notes.csv`;

    // UTF-8 BOM so Excel opens Chinese text correctly (matches the old popup).
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    // The blob download is instant; animate the progress bar briefly for feedback.
    setExportedName(name);
    setExportCoverOnly(data.filter((row) => row.coverOnly).length);
    setSPhase("exporting");
    setExportPct(0);
    const tick = () =>
      setExportPct((p) => {
        const n = Math.min(100, p + 22);
        if (n < 100) after(60, tick);
        else after(220, () => setSPhase("exported"));
        return n;
      });
    after(80, tick);
  }

  // --- reload the active tab, for a page open since before install/update ---
  async function reloadPage() {
    const activeTab = await getActiveTab();
    // The panel stays open; its poll picks the page up once it has loaded.
    if (activeTab?.id) chrome.tabs.reload(activeTab.id);
  }

  // --- clear (drops the page-side caches; nothing auto-clears anymore) ---
  async function runClear() {
    track("clear", { notes: parsedRef.current.length });
    // Ask the page to drop its caches first, so the next poll doesn't
    // repopulate the UI from stale injected-script state.
    try {
      const activeTab = await getActiveTab();
      if (activeTab?.id) {
        await chrome.tabs.sendMessage(activeTab.id, { action: "clearData" });
      }
    } catch {
      // content script unreachable — still clear the panel's local view
    }
    parsedRef.current = [];
    setThinCount(0);
    setItems([]);
    setReceived(0);
  }

  // --- post selection ---
  const selImages = post
    ? post.images.filter((_, i) => sel.has("i" + i)).length
    : 0;
  const selVideo = sel.has("v") && !!post?.video;
  const selLive = post
    ? post.images.filter((img, i) => sel.has("i" + i) && img.liveUrls.length)
        .length
    : 0;
  const selText = sel.has("t") && !!post;
  const selCount = selImages + (selVideo ? 1 : 0) + (selText ? 1 : 0);
  const allSel = post ? selCount === allKeys(post).length : false;

  function toggle(key) {
    setSel((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }
  function selectAll(on) {
    if (!post) return;
    setSel(on ? new Set(allKeys(post)) : new Set());
  }

  // --- download (real, via chrome.downloads) ---
  // `labels` are the .txt field labels in the UI language (L.txt).
  async function runDownload(labels) {
    if (!post || !selCount) return;
    setPPhase("downloading");
    setDlPct(0);
    setDlDone(0);

    // The folder and every file carry the post's name, so a file moved out of
    // the folder still says which post it came from. Each kind is numbered on
    // its own ("<name>_1.mp4", "<name>_1.webp", "<name>_1.txt"). A second
    // download of the same post reuses the folder; Chrome's "uniquify" then
    // adds " (1)" to the new files instead of overwriting.
    const base = postBaseName(post);
    const folder = base;
    setDlFolder(folder);
    const jobs = [];
    if (selVideo && post.video) {
      jobs.push({
        kind: "video",
        urls: [post.video.url, ...post.video.backupUrls],
        name: `${folder}/${base}_1.mp4`,
      });
    }
    // Number images by their position in the post (i + 1) so the filename
    // matches the index shown on each thumbnail in the UI.
    post.images.forEach((img, i) => {
      if (sel.has("i" + i)) {
        jobs.push({
          kind: "image",
          urls: [img.url],
          name: `${folder}/${base}_${i + 1}.${imageExt(img.url)}`,
        });
        if (img.liveUrls.length) {
          jobs.push({
            kind: "live",
            urls: img.liveUrls,
            name: `${folder}/${base}_${i + 1}_live.mp4`,
          });
        }
      }
    });
    if (selText) {
      // A data: URL goes through the same background download path as the
      // media, so the .txt lands in the same folder. The BOM makes older
      // Windows Notepad read it as UTF-8.
      const body = "\uFEFF" + formatNoteText(post, labels);
      jobs.push({
        kind: "text",
        urls: [`data:text/plain;charset=utf-8,${encodeURIComponent(body)}`],
        name: `${folder}/${base}_1.txt`,
      });
    }
    setDlTotal(jobs.length);

    let done = 0;
    let failed = 0;
    // Which video file we got: the original upload or the web player's stream
    // ("stream"; it was "watermarked" up to 1.4.2, though that stream turned
    // out to carry no watermark — only a lower resolution).
    let videoSource = "none";
    for (const job of jobs) {
      // Route through the background worker, which forces the target path via
      // onDeterminingFilename. Calling chrome.downloads.download with `filename`
      // directly here is unreliable: the CDN's Content-Disposition overrides it,
      // dropping the folder and renaming the files.
      let started = false;
      try {
        const resp = await chrome.runtime.sendMessage({
          action: "downloadResource",
          urls: job.urls,
          filename: job.name,
        });
        started = !!resp?.ok;
        if (started && job.kind === "video") {
          videoSource = resp.index < post.video.originalCount ? "original" : "stream";
        }
      } catch {
        // background unreachable — skip this job
      }
      // "Started" is all we learn: a file the CDN refuses later still counts.
      if (!started) failed += 1;
      done += 1;
      setDlDone(done);
      setDlPct(Math.round((done / jobs.length) * 100));
    }
    track("download", {
      video: selVideo ? 1 : 0,
      images: selImages,
      live: selLive,
      text: selText ? 1 : 0,
      all: allSel ? 1 : 0,
      files: jobs.length,
      failed,
      video_source: videoSource,
    });
    // At least one file started: that counts as the extension having worked.
    if (failed < jobs.length) {
      recordSuccess("download", jobs.length - failed);
    }
    after(300, () => setPPhase("done"));
  }

  return {
    tab,
    setTab,
    // list
    sPhase,
    setSPhase,
    items,
    total,
    received,
    duplicates,
    exportPct,
    exportedName,
    exportCoverOnly,
    thinCount,
    runExport,
    runClear,
    bodyRef,
    pageStale,
    reloadPage,
    // post
    pPhase,
    setPPhase,
    post,
    sel,
    toggle,
    selectAll,
    allSel,
    selImages,
    selVideo,
    selLive,
    selText,
    selCount,
    dlPct,
    dlDone,
    dlTotal,
    runDownload,
    dlFolder,
  };
}
