// Which store this copy of the extension came from. The two stores give the
// same package different extension ids, so the id tells them apart — the
// browser does not: Edge can also install from the Chrome Web Store, and such
// a copy has to be rated there, not on Edge Add-ons.
//
// Side panel only. The background worker has its own copy of this test
// (background.ts explains why it can't import this file); keep the two alike.
const EDGE_ADDONS_ID = "ffhlobpakaflkanhpponcdbkhhjodbcl";

export type Store = "cws" | "edge";

/** "edge" for a copy from Microsoft Edge Add-ons; anything else (the Chrome Web Store, an unpacked build) counts as "cws". */
export function installStore(): Store {
  try {
    return chrome.runtime.id === EDGE_ADDONS_ID ? "edge" : "cws";
  } catch {
    // No extension runtime (the panel previewed as a plain page).
    return "cws";
  }
}
