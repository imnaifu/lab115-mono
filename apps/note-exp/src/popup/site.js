// Links into rednote.lab115.com. Path prefixes per UI language match each
// language's "path" in site/strings.py.
const SITE_PATHS = { zh_CN: '/zh/', zh_TW: '/zh-tw/', en: '/', ko: '/ko/', ja: '/ja/', vi: '/vi/' };

/**
 * A site page ("privacy", "support", "feedback"; "" for the home page) in the UI language. `from`
 * tells the site stats which panel link brought the visit; `extra` adds more
 * query fields (the feedback page takes the version `v` and install id `i`).
 */
export function siteUrl(lang, page, from, extra = {}) {
  const params = new URLSearchParams({ ...(from ? { from } : {}), ...extra });
  const query = params.size ? `?${params}` : '';
  const pagePath = page ? `${page}/` : '';
  return `https://rednote.lab115.com${SITE_PATHS[lang] || '/'}${pagePath}${query}`;
}

/** The feedback page, with the version and (once known) the install id. */
export function feedbackUrl(lang, from, installId) {
  return siteUrl(lang, 'feedback', from, {
    v: chrome.runtime.getManifest().version,
    ...(installId ? { i: installId } : {}),
  });
}
