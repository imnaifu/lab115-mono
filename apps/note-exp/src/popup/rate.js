import { track } from "./stats.js";

// Asking for a Chrome Web Store rating. Only people the extension has already
// worked for are asked, at most twice, never for a reward, and the feedback
// link sits right beside the request: there is no "are you happy?" question
// that sends only the happy ones to the store (store policy forbids both
// incentives and steering ratings).
//
// Everything lives in one chrome.storage.local entry; the privacy policy
// (site/strings.py) lists it, so keep the two in step.

const STATE_KEY = "rate";
// First ask: from the 3rd successful download/export, and not on the day of
// the first one, which skips people who install, bulk-download once and leave.
const FIRST_ASK_SUCCESSES = 3;
// Second (and last) ask: 14 days after the first, with 5 more successes since.
const REASK_DAYS = 14;
const REASK_SUCCESSES = 5;
const MAX_ASKS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

const REVIEWS = "https://chromewebstore.google.com/detail/rednote-exporter/peadpgjojnooldamfigkfbdiahhffjlm/reviews";
// Store UI language per panel language.
const STORE_HL = { zh_CN: "zh-CN", zh_TW: "zh-TW", en: "en", ko: "ko", ja: "ja", vi: "vi" };

/** The store's reviews tab, in the panel's language. */
export function reviewsUrl(lang) {
  return `${REVIEWS}?hl=${STORE_HL[lang] || "en"}`;
}

/** Local calendar day as "YYYY-MM-DD". */
function today() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function readState() {
  const stored = await chrome.storage.local.get(STATE_KEY);
  return {
    successes: 0,
    firstDay: "", // day of the first counted success
    asks: 0,
    lastAskAt: 0,
    lastAskSuccesses: 0,
    rated: false, // pressed a rate link: never ask again
    ...(stored[STATE_KEY] || {}),
  };
}

function writeState(state) {
  return chrome.storage.local.set({ [STATE_KEY]: state });
}

/**
 * Counts one successful download or export (`where`) and resolves true when
 * this is the moment to ask for a rating; the ask is recorded right away, so a
 * sheet closed without an answer still uses it up.
 */
export async function recordSuccess(where) {
  try {
    const state = await readState();
    state.successes += 1;
    const day = today();
    if (!state.firstDay) state.firstDay = day;
    let ask = false;
    if (!state.rated && state.asks < MAX_ASKS) {
      ask =
        state.asks === 0
          ? state.successes >= FIRST_ASK_SUCCESSES && day !== state.firstDay
          : Date.now() - state.lastAskAt >= REASK_DAYS * DAY_MS &&
            state.successes - state.lastAskSuccesses >= REASK_SUCCESSES;
    }
    if (ask) {
      state.asks += 1;
      state.lastAskAt = Date.now();
      state.lastAskSuccesses = state.successes;
      track("rate_prompt", { where, n: state.asks });
    }
    await writeState(state);
    return ask;
  } catch {
    // storage unavailable: just don't ask
    return false;
  }
}

/** Pressed a rate link (`where`: download, export or menu): stop asking. */
export async function markRated(where) {
  track("rate_click", { where });
  try {
    const state = await readState();
    state.rated = true;
    await writeState(state);
  } catch {
    // storage unavailable: at worst it asks once more
  }
}

/** Pressed "Later" on the request. */
export function markLater(where) {
  track("rate_later", { where });
}
