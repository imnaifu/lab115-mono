/**
 * Background Service Worker
 *
 * Owns file downloads so the extension-chosen path (folder + filename) is
 * actually honored. Passing `filename` to chrome.downloads.download is
 * unreliable for remote URLs: a server Content-Disposition header (or another
 * download-related extension) can override it, which made our downloads land
 * flat in the Downloads root with server-derived names. The
 * chrome.downloads.onDeterminingFilename event has the final say on the target
 * path, so we force our intended path there.
 *
 * (CSV export still happens in the side panel via a Blob + <a download>, which
 * names its file reliably and doesn't need this path. The Excel export does
 * come through here, as a blob: URL: see runExportXlsx in usePopup.js.)
 *
 * It also sends the anonymous usage stats (see "Usage stats" below), so an
 * event the side panel reports still goes out after the panel has closed.
 */

// Clicking the toolbar icon opens the side panel (manifest `side_panel`); there
// is no popup since 1.5.0. Called on every service-worker start: it is cheap,
// and the behaviour then never depends on an install event having run.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => {
    console.warn("[rednote-exporter] setPanelBehavior failed:", error);
    logOwnError("panel_behavior", error); // the icon would open nothing
  });

// Maps a download URL to the relative path we want Chrome to save it under.
// Populated just before download() is called and consumed by the listener.
const pendingPaths = new Map<string, string>();

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const desired = pendingPaths.get(item.url) ?? pendingPaths.get(item.finalUrl);
  if (desired) {
    pendingPaths.delete(item.url);
    pendingPaths.delete(item.finalUrl);
    // uniquify: append " (1)", " (2)"… rather than overwrite if it exists.
    suggest({ filename: desired, conflictAction: "uniquify" });
    return;
  }
  // Not one of ours — let Chrome name it as usual.
  suggest();
});

// How long a file may stay without a single byte before the next candidate is
// tried. Generous: the CDN can take several seconds to convert a large image.
const FIRST_BYTE_TIMEOUT_MS = 30_000;
const POLL_MS = 100;

/**
 * A short code for a download Chrome refused outright. Its message is a fixed
 * phrase ("Invalid URL"); anything else is dropped, so that a link or a file
 * name can never end up in the stats.
 */
function rejectionCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return /^[A-Za-z ]{1,40}\.?$/.test(message)
    ? `REJECTED_${message.replace(".", "").replace(/ /g, "_").toUpperCase()}`
    : "REJECTED";
}

/**
 * Starts one download and waits until its data is really arriving.
 * chrome.downloads.download() resolves with an id even when the server answers
 * 404 or can't be reached: the item just turns "interrupted" a moment later.
 * Trusting the id alone (as up to 1.6.5) meant fallbacks were never tried and
 * failed files were reported as saved.
 * `error` says why it didn't start: Chrome's own code (SERVER_FORBIDDEN,
 * NETWORK_FAILED…) or one of ours.
 */
async function startDownload(
  url: string,
  filename: string,
): Promise<{ result: "started" | "failed" | "canceled"; id?: number; error?: string }> {
  // Register the intended path BEFORE download() so onDeterminingFilename
  // (which fires during filename determination) can apply it.
  pendingPaths.set(url, filename);
  let id: number;
  try {
    // A blob: URL (the Excel export) has no server to override the name, and
    // Chrome would otherwise fall back to the blob's random id.
    id = await chrome.downloads.download(url.startsWith("blob:") ? { url, filename } : { url });
  } catch (error) {
    pendingPaths.delete(url);
    return { result: "failed", error: rejectionCode(error) };
  }
  const deadline = Date.now() + FIRST_BYTE_TIMEOUT_MS;
  for (;;) {
    const [item] = await chrome.downloads.search({ id });
    // Gone from the list or canceled: the user's choice, so no fallback.
    if (!item || item.error === "USER_CANCELED") {
      return { result: "canceled", id, error: item ? "USER_CANCELED" : "REMOVED" };
    }
    if (item.state === "interrupted") {
      pendingPaths.delete(url);
      return { result: "failed", id, error: item.error ?? "UNKNOWN" };
    }
    if (item.state === "complete" || item.bytesReceived > 0) return { result: "started", id };
    if (Date.now() > deadline) {
      pendingPaths.delete(url);
      await chrome.downloads.cancel(id).catch(() => {});
      return { result: "failed", id, error: "NO_DATA_TIMEOUT" };
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === "downloadResource") {
    // request: { candidates: { url: string, filename: string }[] }
    // Try each candidate (primary + CDN backups) until one starts. Each brings
    // its own filename: a fallback can be a different format, so a different
    // extension.
    (async () => {
      const candidates: { url: string; filename: string }[] = request.candidates || [];
      const errors: string[] = []; // one per candidate tried, in order
      for (const [index, { url, filename }] of candidates.entries()) {
        const { result, id, error } = await startDownload(url, filename);
        if (result === "started") {
          // `index` tells the popup which candidate started, e.g. whether a
          // video came from the watermark-free original or a fallback stream.
          sendResponse({ ok: true, id, index });
          return;
        }
        errors.push(error ?? "UNKNOWN");
        if (result === "canceled") break;
        // Another candidate follows: drop the dead entry from Chrome's download
        // list, or a file that did arrive would show up there as failed too.
        // The last one stays, so its reason can be seen.
        if (id !== undefined && index < candidates.length - 1) {
          await chrome.downloads.erase({ id }).catch(() => {});
        }
      }
      sendResponse({ ok: false, errors });
    })();
    return true; // keep the message channel open for the async sendResponse
  }
  if (request.action === "track") {
    // request: { name: string, data?: object }; fire-and-forget from the popup.
    track(request.name, request.data);
    return undefined;
  }
  if (request.action === "reportError") {
    // request: { where, step, name, stack }; fire-and-forget, see logError.
    logError(request.where, request.step, request.name, request.stack);
    return undefined;
  }
  return undefined;
});

// ------------------------------------------------------------- Usage stats
// Anonymous feature-usage events sent to our self-hosted Umami
// (stats.lab115.com), so we can see which features people actually use. The
// privacy policy (site/strings.py, "privacy") lists every event and field; keep
// it in step with this file and with the popup's track() calls. Not listed
// there on purpose, being error logs that hold only codes or counts: download's
// `fail_reason` and `reply_lost`, and the `error` event (see "Error log" below).
// Never send note ids, links, titles, authors, search words or file names.
//
// The endpoint answers CORS for any origin, so no host permission is needed —
// adding one would show a new warning and disable the extension on update
// until the user re-approves it.
const STATS_ENDPOINT = "https://stats.lab115.com/api/send";
const STATS_WEBSITE_ID = "af0cd472-303b-4978-b936-b1703ae500bf";
// Up to 1.4.3 the popup had a switch stored under this key. Since 1.5.0 stats
// are always on for everyone, as the privacy policy says, so the stored
// choice is ignored and removed on update.
const LEGACY_STATS_ENABLED_KEY = "statsEnabled";
const INSTALL_ID_KEY = "installId";
const SITE_ORIGIN = "https://rednote.lab115.com";

/** Random 16-hex-digit id, made once per install, to count users and see who comes back. */
let installIdPromise: Promise<string> | null = null;
function getInstallId(): Promise<string> {
  // Cached so the install event and a popup opened right away can't each
  // create their own id.
  installIdPromise ??= (async () => {
    const stored = await chrome.storage.local.get(INSTALL_ID_KEY);
    if (typeof stored[INSTALL_ID_KEY] === "string") return stored[INSTALL_ID_KEY];
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    await chrome.storage.local.set({ [INSTALL_ID_KEY]: id });
    return id;
  })();
  return installIdPromise;
}

type StatsData = Record<string, string | number>;

// The same test as installStore() in utils/store.ts, repeated here on purpose:
// importing a module the side panel also imports makes the build split it into
// a shared chunk, and this worker is a classic script (the manifest has no
// "type": "module"), so an import statement would stop it from loading at all.
const EDGE_ADDONS_ID = "ffhlobpakaflkanhpponcdbkhhjodbcl";
const INSTALL_STORE = chrome.runtime.id === EDGE_ADDONS_ID ? "edge" : "cws";

async function track(name: string, data: StatsData = {}): Promise<void> {
  try {
    const install = await getInstallId();
    const version = chrome.runtime.getManifest().version;
    await fetch(STATS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "event",
        payload: {
          website: STATS_WEBSITE_ID,
          hostname: "extension",
          url: `/${name}`,
          language: chrome.i18n.getUILanguage(),
          name,
          // Umami's distinct id: ties one install's sessions together.
          id: install,
          // `store` tells Edge Add-ons installs from Chrome Web Store ones;
          // the browser Umami reads from the user agent can't (see utils/store).
          data: { ...data, version, install, store: INSTALL_STORE },
        },
      }),
    });
  } catch {
    // Offline or blocked: losing a stat must never affect the extension.
  }
}

// --------------------------------------------------------------- Error log
// An `error` event says where our own code broke: the part it ran in, the step
// it was at, the error's type and its position in the built files, e.g.
// { where: "page", step: "store_note", type: "TypeError", at: "injected.js:1:2345" }.
// scripts/where.mjs turns such a position back into a source line.
//
// The error's message is never sent, as it can quote what was being read (a
// JSON error quotes the text it stopped at). Every field is checked here, at
// the one place that sends them: reports from the page script come through
// window.postMessage, which the page itself could write to.
const OWN_FRAME = /extension:\/\/[a-p]{32}\/([\w./-]+\.js:\d+:\d+)/g;
const MAX_ERRORS_PER_DAY = 20;
const ERRORS_SENT_KEY = "errorsSent";
// Reports wait for each other, so two of the same at once can't both find it
// missing from the list below.
let errorQueue: Promise<void> = Promise.resolve();

/** Sends an `error` event, once a day for the same error. */
function logError(where: unknown, step: unknown, name: unknown, stack: unknown): void {
  const word = (value: unknown) =>
    typeof value === "string" && /^\w{1,40}$/.test(value) ? value : "unknown";
  const frames = [...String(stack ?? "").matchAll(OWN_FRAME)].slice(0, 3).map((frame) => frame[1]);
  const data = {
    where: word(where),
    step: word(step),
    type: word(name),
    at: frames.join("<").slice(0, 300) || "unknown",
  };
  const key = Object.values(data).join("|");
  errorQueue = errorQueue.then(async () => {
    try {
      // Session storage lives in memory and outlasts this worker, which Chrome
      // stops when idle. The panel polls twice a second, so without this list
      // one broken note would send thousands of events.
      const today = new Date().toISOString().slice(0, 10);
      const stored = (await chrome.storage.session.get(ERRORS_SENT_KEY))[ERRORS_SENT_KEY];
      const keys: string[] = stored?.day === today ? stored.keys : [];
      if (keys.includes(key) || keys.length >= MAX_ERRORS_PER_DAY) return;
      await chrome.storage.session.set({ [ERRORS_SENT_KEY]: { day: today, keys: [...keys, key] } });
      await track("error", data);
    } catch {
      // Losing a report must never affect the extension.
    }
  });
}

/** logError for something this worker caught itself. */
function logOwnError(step: string, error: unknown): void {
  const { name, stack } = (error ?? {}) as { name?: unknown; stack?: unknown };
  logError("background", step, name, stack);
}

// Only our own code runs in this worker, so anything uncaught is ours.
self.addEventListener("error", (event) => logOwnError("uncaught", (event as ErrorEvent).error));
self.addEventListener("unhandledrejection", (event) =>
  logOwnError("uncaught", (event as PromiseRejectionEvent).reason),
);

/** The site's path prefix for the browser's language, matching site/strings.py. */
function sitePathForBrowser(): string {
  const ui = chrome.i18n.getUILanguage().toLowerCase();
  if (ui.startsWith("zh")) return /(tw|hk|mo|hant)/.test(ui) ? "/zh-tw/" : "/zh/";
  const base = ui.slice(0, 2);
  return ["ko", "ja", "vi"].includes(base) ? `/${base}/` : "/";
}

/**
 * Chrome opens this page after the extension is removed: it asks why, and the
 * site's own stats count the visit. It carries the version and the install id,
 * so a reason can be matched to what that install used.
 */
async function setUninstallPage(): Promise<void> {
  try {
    const params = new URLSearchParams({ v: chrome.runtime.getManifest().version });
    params.set("i", await getInstallId());
    await chrome.runtime.setUninstallURL(`${SITE_ORIGIN}${sitePathForBrowser()}bye/?${params}`);
  } catch {
    // ignore: the uninstall page is a nicety
  }
}

// ------------------------------------------------------ Already-open tabs
// Chrome only runs the manifest's content script in pages loaded after the
// extension is installed. A RedNote tab that was already open when it got
// installed has no script at all, and one open across an update keeps a copy
// that can no longer talk to the extension — either way the popup can't read
// the page, which used to look like "not a post page" until the user happened
// to reload. So on install and update, put the content script into those tabs.
//
// What a late script can see: the note open right now (it is read from the
// page's own state, see captureInitialStateNote in injected.ts) and every list
// page loaded from then on; list pages fetched before it arrived are gone.
// After an update the page keeps the old injected script with everything it
// captured, and the new content script talks to it, so nothing is lost.
const PAGE_PATTERNS = ["https://www.xiaohongshu.com/*", "https://www.rednote.com/*"];

async function contentScriptAnswers(tabId: number): Promise<boolean> {
  try {
    const reply = await chrome.tabs.sendMessage(tabId, { action: "ping" });
    return reply?.ok === true;
  } catch {
    // No script, or one cut off by an update.
    return false;
  }
}

async function attachToOpenTabs(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ url: PAGE_PATTERNS });
    await Promise.all(
      tabs.map(async (tab) => {
        // A discarded tab reloads (with the manifest script) when it is next shown.
        if (tab.id === undefined || tab.discarded) return;
        if (await contentScriptAnswers(tab.id)) return;
        try {
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
        } catch {
          // Tab closed or navigating meanwhile: the popup offers a reload button.
        }
      }),
    );
  } catch {
    // ignore: the popup still offers a reload button
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    track("install");
    // Show where the icon is and how to start (welcome.jsx); a third of new
    // installs never found the side panel on their own.
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") }).catch(() => {});
  } else if (details.reason === "update") {
    const version = chrome.runtime.getManifest().version;
    // Chrome also fires "update" on a reload with the same version (development).
    if (details.previousVersion !== version) track("update", { from: details.previousVersion ?? "" });
    // Drop the old switch so storage holds only what the privacy policy lists.
    chrome.storage.local.remove(LEGACY_STATS_ENABLED_KEY).catch(() => {});
  }
  if (details.reason === "install" || details.reason === "update") attachToOpenTabs();
  setUninstallPage();
});

export {};
