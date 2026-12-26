import { useEffect, useRef, useState } from "react";
import { completeRow, parseInterceptedDataLocal } from "../utils/note";
import { convertToCSV } from "../utils/csv";
import { fetchCovers } from "../utils/cover";
import { buildXlsx } from "../utils/xlsx";
import { formatNoteText, parseNoteDetail } from "../utils/video";
import { pageKind, reportError, track } from "./stats.js";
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

// How many files of one post are requested at the same time.
const DOWNLOADS_AT_ONCE = 4;

/**
 * Why a download request never got the background worker's answer, as a code
 * for fail_reason. Up to 1.6.7 all of these were one "NO_BACKGROUND", which hid
 * the cause. Chrome's messages are fixed phrases; only the code is sent.
 */
function lostReplyCode(error) {
  const message = String(error?.message ?? error ?? "");
  // The worker was stopped while the request waited for its async answer: the
  // requests in flight (up to DOWNLOADS_AT_ONCE) all fail together, and the
  // files they had started still arrive, outside the post's folder.
  if (/message (channel|port) closed/i.test(message)) return "CHANNEL_CLOSED";
  // No worker took the message at all.
  if (/receiving end does not exist|could not establish connection/i.test(message)) {
    return "NO_RECEIVER";
  }
  return "SEND_FAILED";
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
  // Set once the user picks a tab, so the first poll doesn't move them off it.
  const tabPickedRef = useRef(false);
  function setTab(key) {
    tabPickedRef.current = true;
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
  // The last export: its row count (the live total may grow meanwhile), covers
  // that couldn't be fetched, and whether the file failed altogether.
  const [exportRows, setExportRows] = useState(0);
  const [coversMissing, setCoversMissing] = useState(0);
  const [exportFailed, setExportFailed] = useState(false);

  // post tab
  const [pPhase, setPPhase] = useState("error"); // ready | downloading | done | error
  const [post, setPost] = useState(null); // PostDetail of the currently open note
  const [sel, setSel] = useState(() => new Set());
  const [dlPct, setDlPct] = useState(0);
  const [dlDone, setDlDone] = useState(0);
  // Files in the current download job. Can exceed selCount: a Live Photo
  // saves both its still and its motion clip.
  const [dlTotal, setDlTotal] = useState(0);
  // Files of the finished download that didn't start, and whether they are now
  // the ones ticked, ready for another press of Download.
  const [dlFailed, setDlFailed] = useState(0);
  const [dlRetryReady, setDlRetryReady] = useState(false);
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
      } catch (error) {
        // It did answer, so this is our own parsing that broke.
        if (answered) reportError("list_parse", error);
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
      let postAnswered = false;
      try {
        const resp = await chrome.tabs.sendMessage(activeTab.id, {
          action: "getPostData",
        });
        postAnswered = true;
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
      } catch (error) {
        if (postAnswered) reportError("post_parse", error);
        postItemsRef.current = [];
        setPost(null);
        if (pPhaseRef.current === "ready" || pPhaseRef.current === "error") {
          setPPhase("error");
        }
      }

      if (!openReported) {
        openReported = true;
        // Opened over a note: show that note. Of the openings that found one,
        // nine in ten went straight to this tab by hand and almost none
        // exported the list. Only on opening, so a note opened later doesn't
        // pull someone collecting a list off it.
        if (postKind !== "none" && !tabPickedRef.current) setTabState("post");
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

    // Only now: up to 1.6.5 these came first, so an export that broke while
    // building the file still counted as one that worked.
    track("export", { ...pageRef.current, notes: data.length, format: "csv" });
    // May put up the rating card (RatePrompt watches rate.js's state).
    recordSuccess("export");

    // The blob download is instant; animate the progress bar briefly for feedback.
    setExportedName(name);
    setExportRows(data.length);
    setExportCoverOnly(data.filter((row) => row.coverOnly).length);
    setExportFailed(false);
    setCoversMissing(0);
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

  // --- export with covers (.xlsx) ---
  async function runExportXlsx() {
    // The poll replaces the array rather than changing it, so these rows stay
    // as they are now even if more notes load while the covers download.
    const data = parsedRef.current;
    if (!data.length) return;
    const page = pageRef.current;
    const name = `${nowStamp()} rednote-notes.xlsx`;
    setExportedName(name);
    setExportRows(data.length);
    setExportCoverOnly(data.filter((row) => row.coverOnly).length);
    setExportFailed(false);
    setCoversMissing(0);
    setExportPct(0);
    setSPhase("exporting");
    try {
      const covers = await fetchCovers(
        data.map((row) => row.coverUrl),
        (done) => setExportPct((done / data.length) * 100),
      );
      const url = URL.createObjectURL(buildXlsx(data, covers));
      // Through the background, not <a download>: the click that started this is
      // long over, and Chrome may block repeated downloads without one.
      const resp = await chrome.runtime.sendMessage({
        action: "downloadResource",
        candidates: [{ url, filename: name }],
      });
      // Chrome may still be copying the file when the reply comes.
      after(60_000, () => URL.revokeObjectURL(url));
      if (!resp?.ok) throw new Error("xlsx download did not start");
      const missing = covers.filter((cover) => !cover).length;
      setCoversMissing(missing);
      // covers_failed: would show the image CDN refusing us, which users only
      // see as empty cells.
      track("export", { ...page, notes: data.length, format: "xlsx", covers_failed: missing });
      recordSuccess("export");
    } catch (error) {
      reportError("export_xlsx", error);
      setExportFailed(true);
    }
    setSPhase("exported");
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
    const jobs = []; // `key` is the selection key the file belongs to
    const sameName = (urls, filename) => urls.map((url) => ({ url, filename }));
    if (selVideo && post.video) {
      jobs.push({
        kind: "video",
        key: "v",
        candidates: sameName([post.video.url, ...post.video.backupUrls], `${folder}/${base}_1.mp4`),
      });
    }
    // Number images by their position in the post (i + 1) so the filename
    // matches the index shown on each thumbnail in the UI.
    post.images.forEach((img, i) => {
      if (sel.has("i" + i)) {
        jobs.push({
          kind: "image",
          key: "i" + i,
          // Full size first; the page's smaller rendition if that won't start.
          candidates: [
            ...sameName(img.fullUrls, `${folder}/${base}_${i + 1}.jpg`),
            ...sameName([img.url], `${folder}/${base}_${i + 1}.${imageExt(img.url)}`),
          ],
        });
        if (img.liveUrls.length) {
          jobs.push({
            kind: "live",
            key: "i" + i,
            candidates: sameName(img.liveUrls, `${folder}/${base}_${i + 1}_live.mp4`),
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
        key: "t",
        candidates: sameName(
          [`data:text/plain;charset=utf-8,${encodeURIComponent(body)}`],
          `${folder}/${base}_1.txt`,
        ),
      });
    }
    setDlTotal(jobs.length);

    let done = 0;
    let failed = 0;
    let replyLost = 0; // files whose request got no answer from the background
    const failedKeys = new Set();
    const failReasons = []; // per failed file, see fail_reason below
    // Which video file we got: the original upload or a stream re-encode
    // ("stream"; it was "watermarked" up to 1.4.2). Whether a stream carries
    // the site's watermark depends on the variant (see rankVideoVariants), so
    // videoStream keeps which one it was.
    let videoSource = "none";
    let videoStream = "";
    async function runJob(job) {
      // Route through the background worker, which forces the target path via
      // onDeterminingFilename. Calling chrome.downloads.download with `filename`
      // directly here is unreliable: the CDN's Content-Disposition overrides it,
      // dropping the folder and renaming the files.
      let started = false;
      let errors = [];
      let lost = false; // no answer came back from the background
      try {
        const resp = await chrome.runtime.sendMessage({
          action: "downloadResource",
          candidates: job.candidates,
        });
        started = !!resp?.ok;
        if (resp?.errors?.length) {
          errors = resp.errors;
        } else if (!resp) {
          // Resolved with nothing: no listener answered.
          errors = ["NO_RESPONSE"];
          lost = true;
        } else if (!started) {
          // Answered, but had no address to try: the background reports one
          // error per address it tried.
          errors = ["NO_CANDIDATES"];
        }
        if (started && job.kind === "video") {
          videoSource = resp.index < post.video.originalCount ? "original" : "stream";
          videoStream = post.video.streams?.[resp.index] ?? "";
        }
      } catch (error) {
        // Background unreachable or stopped midway: skip this job.
        errors = [lostReplyCode(error)];
        lost = true;
      }
      if (lost) replyLost += 1;
      // "Started" means its first bytes arrived (see startDownload). A
      // connection lost halfway still counts; Chrome's own list shows that.
      if (!started) {
        failed += 1;
        failedKeys.add(job.key);
        failReasons.push(`${job.kind}:${errors.join(">")}`);
      }
      done += 1;
      setDlDone(done);
      setDlPct(Math.round((done / jobs.length) * 100));
    }
    // A few at a time: a file counts as started once the CDN answers, and it
    // takes a second or two to convert a full-size image, which would add up
    // if a post's images waited for each other.
    const queue = [...jobs];
    await Promise.all(
      Array.from({ length: DOWNLOADS_AT_ONCE }, async () => {
        while (queue.length) await runJob(queue.shift());
      }),
    );
    setDlFailed(failed);
    // Leave only what failed ticked, so pressing Download again fetches just
    // that instead of saving the rest twice. Not if the page has moved on to
    // another note meanwhile: the ticks are that note's by now.
    const retryReady = failed > 0 && postIdRef.current === post.noteId;
    setDlRetryReady(retryReady);
    if (retryReady) setSel(failedKeys);
    track("download", {
      video: selVideo ? 1 : 0,
      images: selImages,
      live: selLive,
      text: selText ? 1 : 0,
      all: allSel ? 1 : 0,
      files: jobs.length,
      failed,
      video_source: videoSource,
      // The stream variant a stream download came from, e.g. "fhd_268" or the
      // watermarked "WEB_259", to see how often a clean one exists. It's the
      // site's own label: kept to letters, digits and _ so nothing else can
      // ride along.
      ...(videoSource === "stream"
        ? { video_stream: videoStream.replace(/[^A-Za-z0-9_]/g, "").slice(0, 40) || "unknown" }
        : {}),
      // Error log: the kind of file and the code each address tried ended with,
      // e.g. "image:SERVER_FAILED>SERVER_FAILED>SERVER_FORBIDDEN". Codes only,
      // never an address or a name. Repeats are counted as `failed` already;
      // cut to what Umami stores for a text value.
      ...(failed ? { fail_reason: [...new Set(failReasons)].join(",").slice(0, 500) } : {}),
      // How many of `failed` never got the background's answer (CHANNEL_CLOSED,
      // NO_RECEIVER, NO_RESPONSE, SEND_FAILED). fail_reason lists each code
      // once, so it can't tell how many files each one hit.
      ...(replyLost ? { reply_lost: replyLost } : {}),
    });
    // Only a complete download counts as the extension having worked: asking
    // for a rating right after files went missing is asking for a bad one.
    if (!failed) recordSuccess("download", jobs.length);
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
    exportRows,
    coversMissing,
    exportFailed,
    runExport,
    runExportXlsx,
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
    dlFailed,
    dlRetryReady,
    runDownload,
    dlFolder,
  };
}
