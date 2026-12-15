import { track } from "./stats.js";
import { installStore } from "../utils/store";

// Asking for a Chrome Web Store rating. Only people the extension has already
// worked for are asked, at most twice, never for a reward, and the feedback
// link sits right beside the request: there is no "are you happy?" question
// that sends only the happy ones to the store (store policy forbids both
// incentives and steering ratings).
//
// Since 1.6.0 the request is a card at the top of the side panel that stays
// until it is answered. Up to 1.5.8 it sat on the sheet after a download or
// export, which people closed or which went away by itself when they opened
// the next note: 54 asks, no "Rate it" press. A request nobody saw shouldn't
// use up an ask, so state from that scheme starts over (see readState).
//
// Everything lives in one chrome.storage.local entry; the privacy policy
// (site/strings.py) lists it, so keep the two in step.

const STATE_KEY = "rate";
// Marks state kept by the card scheme; older state had its asks on the sheet.
const SCHEME = 2;
// First ask: right after the first successful download/export, while the
// extension has just done its job. (Up to 1.5.8 it waited for the 3rd success
// on a later day, which most people never reach: many install, use it once and
// remove it within minutes.)
const FIRST_ASK_SUCCESSES = 1;
// Second (and last) ask: 14 days after the first, with 5 more successes since.
const REASK_DAYS = 14;
const REASK_SUCCESSES = 5;
const MAX_ASKS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

// A rating can only be left in the store the copy came from, so each store's
// copy links to its own page. Edge Add-ons has no separate reviews tab: the
// ratings sit on the item's page.
const REVIEWS = {
  cws: "https://chromewebstore.google.com/detail/rednote-exporter/peadpgjojnooldamfigkfbdiahhffjlm/reviews",
  edge: "https://microsoftedge.microsoft.com/addons/detail/ffhlobpakaflkanhpponcdbkhhjodbcl",
};
// Store UI language per panel language.
const STORE_HL = { zh_CN: "zh-CN", zh_TW: "zh-TW", en: "en", ko: "ko", ja: "ja", vi: "vi" };

/** Where to rate this copy: its own store's page, in the panel's language. */
export function reviewsUrl(lang) {
  return `${REVIEWS[installStore()]}?hl=${STORE_HL[lang] || "en"}`;
}

function normalize(stored) {
  const state = {
    scheme: SCHEME,
    successes: 0,
    asks: 0,
    lastAskAt: 0,
    lastAskSuccesses: 0,
    pending: false, // the card is showing, waiting for "Rate it" or "Later"
    rated: false, // pressed a rate link: never ask again
    ...(stored || {}),
  };
  if (stored && stored.scheme !== SCHEME) {
    // Asks made on the old sheet don't count; successes and "rated" stay.
    state.scheme = SCHEME;
    state.asks = 0;
    state.lastAskAt = 0;
    state.lastAskSuccesses = 0;
    state.pending = false;
    delete state.firstDay; // only the old "not on the first day" rule used it
  }
  return state;
}

async function readState() {
  const stored = await chrome.storage.local.get(STATE_KEY);
  return normalize(stored[STATE_KEY]);
}

function writeState(state) {
  return chrome.storage.local.set({ [STATE_KEY]: state });
}

/** Whether the card should show: asked and not yet answered. */
function cardShowing(state) {
  return state.pending && !state.rated;
}

/**
 * Calls `onChange(showing)` with whether the rating card should show now and
 * whenever that changes (a success elsewhere in the panel, an answer from the
 * ⋯ menu, or another window's panel). Returns the unsubscribe function.
 */
export function watchCard(onChange) {
  readState()
    .then((state) => onChange(cardShowing(state)))
    .catch(() => {});
  const listener = (changes, area) => {
    if (area === "local" && changes[STATE_KEY]) onChange(cardShowing(normalize(changes[STATE_KEY].newValue)));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/**
 * Counts one successful download or export (`where`) and, when it is time to
 * ask, puts the card up (watchCard sees the change). The ask counts from the
 * moment the card appears, answered or not.
 */
export async function recordSuccess(where) {
  try {
    const state = await readState();
    state.successes += 1;
    if (!state.rated && !state.pending && state.asks < MAX_ASKS) {
      const ask =
        state.asks === 0
          ? state.successes >= FIRST_ASK_SUCCESSES
          : Date.now() - state.lastAskAt >= REASK_DAYS * DAY_MS &&
            state.successes - state.lastAskSuccesses >= REASK_SUCCESSES;
      if (ask) {
        state.asks += 1;
        state.lastAskAt = Date.now();
        state.lastAskSuccesses = state.successes;
        state.pending = true;
        // `where` is where the card shows; `after` is what just succeeded.
        track("rate_prompt", { where: "panel", n: state.asks, after: where });
      }
    }
    await writeState(state);
  } catch {
    // storage unavailable: just don't ask
  }
}

/** Pressed a rate link (`where`: panel or menu): stop asking. */
export async function markRated(where) {
  track("rate_click", { where });
  try {
    const state = await readState();
    state.rated = true;
    state.pending = false;
    await writeState(state);
  } catch {
    // storage unavailable: at worst it asks once more
  }
}

/** Pressed "Later" on the card: hide it until the second ask is due. */
export async function markLater() {
  track("rate_later", { where: "panel" });
  try {
    const state = await readState();
    state.pending = false;
    await writeState(state);
  } catch {
    // storage unavailable: the card comes back next time
  }
}
