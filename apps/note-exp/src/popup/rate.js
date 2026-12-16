import { track } from "./stats.js";
import { installStore } from "../utils/store";

// Asking for a store rating. Only people the extension has already worked for
// are asked, never for a reward, and the feedback link sits right beside the
// request: there is no "are you happy?" question that sends only the happy
// ones to the store (store policy forbids both incentives and steering
// ratings).
//
// Since 1.6.0 the request is a card at the top of the side panel. Up to 1.5.8
// it sat on the sheet after a download or export, which people closed or which
// went away by itself when they opened the next note: 54 asks, no "Rate it"
// press.
//
// Since 1.6.5 the card keeps coming back until "Rate it" is pressed: 1.6.0 to
// 1.6.4 asked at most twice, and of the people who used the extension on three
// or more days, 76 saw the card and none pressed it. "Later" only puts it away
// until the next successful download or export. Whether someone really left a
// rating can't be known (the store tells nobody), so pressing the link is what
// counts as done. The card also says how many files it has saved, once that is
// a number worth saying (FILES_WORTH_SAYING).
//
// Everything lives in one chrome.storage.local entry; the privacy policy
// (site/strings.py) lists it, so keep the two in step.

const STATE_KEY = "rate";
// Marks state kept by the "until rated" scheme; scheme 2 (1.6.0–1.6.4) stopped
// after two asks, and older state had its asks on the sheet.
const SCHEME = 3;
// Below this many files the card doesn't mention the number: "saved 3 files
// for you" is no reason to rate anything.
export const FILES_WORTH_SAYING = 10;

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
  // The utm fields are how the store's dashboard tells these visits from people
  // browsing the store: it shows no referrer.
  return `${REVIEWS[installStore()]}?hl=${STORE_HL[lang] || "en"}&utm_source=rednote-ext&utm_medium=extension&utm_campaign=rate`;
}

function normalize(stored) {
  const state = {
    scheme: SCHEME,
    successes: 0, // downloads and exports that worked
    files: 0, // files those downloads saved, counted since 1.6.5
    asks: 0, // times the card has been put up
    pending: false, // the card is showing, waiting for "Rate it" or "Later"
    rated: false, // pressed a rate link: never ask again
    ...(stored || {}),
  };
  if (stored && stored.scheme !== SCHEME) {
    // From an older scheme: successes and "rated" stay. Anyone the extension
    // has worked for who hasn't pressed a rate link gets the card back at
    // once, including those the old two-ask limit had gone quiet for.
    state.scheme = SCHEME;
    state.pending = !state.rated && state.successes > 0;
    // Only the older rules used these.
    delete state.firstDay;
    delete state.lastAskAt;
    delete state.lastAskSuccesses;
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
 * Calls `onChange({ showing, files })` with whether the rating card should
 * show and how many files have been saved so far, now and whenever either
 * changes (a success elsewhere in the panel, an answer from the ⋯ menu, or
 * another window's panel). Returns the unsubscribe function.
 */
export function watchCard(onChange) {
  const report = (state) => onChange({ showing: cardShowing(state), files: state.files });
  readState()
    .then(report)
    .catch(() => {});
  const listener = (changes, area) => {
    if (area === "local" && changes[STATE_KEY]) report(normalize(changes[STATE_KEY].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/**
 * Counts one successful download or export (`where`) and the files it saved
 * (`savedFiles`; an export passes 0, its CSV is not what the card counts),
 * and puts the card up unless it is already up or a rate link was pressed
 * (watchCard sees the change). So after "Later" it is back with the next
 * success.
 */
export async function recordSuccess(where, savedFiles = 0) {
  try {
    const state = await readState();
    state.successes += 1;
    state.files += savedFiles;
    if (!state.rated && !state.pending) {
      state.asks += 1;
      state.pending = true;
      // `where` is where the card shows; `after` is what just succeeded.
      track("rate_prompt", { where: "panel", n: state.asks, after: where });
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

/** Pressed "Later" on the card: hide it until the next success (recordSuccess). */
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
