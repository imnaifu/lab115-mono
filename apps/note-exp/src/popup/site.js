// Links into rednote.lab115.com. Path prefixes per UI language match each
// language's "path" in site/strings.py.
const SITE_PATHS = { zh_CN: '/zh/', zh_TW: '/zh-tw/', en: '/', ko: '/ko/', ja: '/ja/', vi: '/vi/' };

/**
 * A site page ("privacy", "support") in the UI language. `from` lands in the
 * support page's pageview query, so the site stats can tell which popup link
 * brought the visit.
 */
export function siteUrl(lang, page, from) {
  const query = from ? `?from=${from}` : '';
  return `https://rednote.lab115.com${SITE_PATHS[lang] || '/'}${page}/${query}`;
}
