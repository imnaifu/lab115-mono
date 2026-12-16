// Anonymous usage stats from the side panel. The background worker does the
// sending, so an event fired just before the panel closes still goes out.
// There is no off switch since 1.5.0. Every event and field is listed in
// the privacy policy (site/strings.py); keep the two in step. The error log
// (reportError) isn't: it holds only codes, see background.ts.

/** Fire-and-forget: a lost stat must never get in the way of the panel. */
export function track(name, data = {}) {
  try {
    chrome.runtime.sendMessage({ action: "track", name, data }).catch(() => {});
  } catch {
    // runtime unavailable (e.g. the popup previewed outside the extension)
  }
}

/**
 * Reports an error to the background's error log, which keeps its type and
 * position and drops the message. `step` names what was being done.
 */
export function reportError(step, error) {
  const where = window.location.pathname.includes("welcome") ? "welcome" : "panel";
  try {
    chrome.runtime
      .sendMessage({ action: "reportError", where, step, name: error?.name, stack: error?.stack })
      .catch(() => {});
  } catch {
    // runtime unavailable, as in track()
  }
}

/** Logs whatever nothing else catches: our pages run no one else's code. */
export function reportUncaught() {
  // Notices such as "ResizeObserver loop completed" come without an error.
  window.addEventListener("error", (event) => event.error && reportError("uncaught", event.error));
  window.addEventListener("unhandledrejection", (event) => reportError("uncaught", event.reason));
}

/**
 * The kind of page a tab shows, from its URL — only the kind is reported,
 * never the URL. `site` is "xhs" (xiaohongshu.com), "rednote" (rednote.com) or
 * "other".
 */
export function pageKind(url) {
  let parsed;
  try {
    parsed = new URL(url || "");
  } catch {
    return { site: "other", page: "other" };
  }
  const host = parsed.hostname;
  const site = host.endsWith("xiaohongshu.com") ? "xhs" : host.endsWith("rednote.com") ? "rednote" : "other";
  if (site === "other") return { site, page: "other" };
  const path = parsed.pathname;
  let page = "other";
  if (path === "/" || path === "/explore" || path === "/explore/") page = "home";
  else if (/^\/(explore|discovery\/item)\/[^/]+/.test(path)) page = "note";
  else if (path.startsWith("/search_result")) page = "search";
  // Collections are a tab of a profile page, so they count as profile here,
  // and so do the albums (/board/<id>) inside them: the privacy page names
  // only home, search, profile, post and other.
  else if (path.startsWith("/user/profile/") || path.startsWith("/board/")) page = "profile";
  return { site, page };
}
