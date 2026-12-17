#!/usr/bin/env python3
"""Builds rednote.lab115.com's static pages from strings.py.

Every page is generated — home and privacy policy in each language, the
how-to guides (guides.py), the 404 page and sitemap.xml — so a wording change
goes in strings.py or guides.py and a layout change goes here; never hand-edit
the HTML in public/.

    python3 site/build.py            # pages (+ uninstall pages) + sitemap
    python3 site/build.py --images   # also re-cut preview shots and og images
                                     # from branding/v2/out (needs cwebp, sips)
"""
import html
import json
import os
import re
import subprocess
import sys

sys.dont_write_bytecode = True  # importing strings.py must not leave __pycache__ in the repo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from strings import BYE, EDGE_STORE, FEEDBACK, GITHUB, KOFI, LANGS, S, STORE, SUPPORT  # noqa: E402
from guides import GUIDES, ORDER as GUIDE_ORDER, UI as GUIDE_UI  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, "public")
SHOTS = os.path.join(HERE, "..", "branding", "v2", "out")
ORIGIN = "https://rednote.lab115.com"
# Cache-busting query for every static asset: nginx and Cloudflare keep images
# and CSS for a day, so bump this whenever a file keeps its name but changes.
V = "v=15"
PREVIEWS = ["01-post-download", "02-one-folder", "03-note-list", "04-csv"]

# ----------------------------------------------------------------- artwork
SVG_OPEN = '<svg viewBox="0 0 96 96" aria-hidden="true" fill="none" stroke="var(--art-line)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">'
ART = {
    "post": """<rect x="28" y="10" width="38" height="70" rx="7" fill="#fff"/>
<rect x="34" y="18" width="26" height="30" rx="3" fill="var(--well)"/>
<circle cx="53" cy="26" r="3.5" fill="var(--brand)"/>
<path d="M34 46 43 35l6 6 4-4 7 8v1H34Z" fill="var(--fill-mint)"/>
<path d="M35 57h20M35 64h13"/>
<circle cx="66" cy="70" r="13" fill="var(--brand)"/>
<path d="M66 63v13m-5-5 5 5 5-5"/>""",
    "folder": """<path d="M14 30a4 4 0 0 1 4-4h18l6 6h36a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4Z" fill="var(--brand-deep)"/>
<rect x="26" y="20" width="24" height="28" rx="3" fill="var(--fill-pink)" transform="rotate(-8 38 34)"/>
<rect x="46" y="18" width="24" height="28" rx="3" fill="var(--fill-sky)" transform="rotate(7 58 32)"/>
<path d="M12 44a4 4 0 0 1 4-4h64a4 4 0 0 1 4 4l-3 30a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4Z" fill="var(--brand)"/>
<path d="M40 58h16"/>""",
    "list": """<rect x="18" y="12" width="52" height="70" rx="6" fill="#fff"/>
<rect x="24" y="19" width="13" height="15" rx="2.5" fill="var(--fill-pink)"/><path d="M43 23h20M43 30h12"/>
<rect x="24" y="40" width="13" height="15" rx="2.5" fill="var(--fill-sky)"/><path d="M43 44h20M43 51h12"/>
<rect x="24" y="61" width="13" height="15" rx="2.5" fill="var(--fill-lilac)"/><path d="M43 65h14"/>
<circle cx="70" cy="70" r="13" fill="var(--brand)"/>
<path d="M70 63v13m-5-5 5 5 5-5"/>""",
    "csv": """<rect x="12" y="18" width="64" height="56" rx="5" fill="#fff"/>
<path d="M12 23a5 5 0 0 1 5-5h54a5 5 0 0 1 5 5v9H12Z" fill="var(--fill-mint)"/>
<path d="M12 46h64M12 60h64M34 18v56M56 18v56"/>
<circle cx="74" cy="72" r="13" fill="var(--brand)"/>
<path d="M68 77v-4M74 77v-9M80 77v-6"/>""",
    # step 1: a RedNote feed in a browser window
    "browser": """<rect x="8" y="16" width="80" height="64" rx="6" fill="#fff"/>
<path d="M8 22a6 6 0 0 1 6-6h68a6 6 0 0 1 6 6v6H8Z" fill="var(--fill-sky)"/>
<circle cx="16" cy="22" r="1.5" fill="var(--art-line)" stroke="none"/><circle cx="22" cy="22" r="1.5" fill="var(--art-line)" stroke="none"/><circle cx="28" cy="22" r="1.5" fill="var(--art-line)" stroke="none"/>
<rect x="16" y="35" width="18" height="22" rx="3" fill="var(--fill-pink)"/>
<rect x="39" y="35" width="18" height="30" rx="3" fill="var(--fill-mint)"/>
<rect x="62" y="35" width="18" height="17" rx="3" fill="var(--fill-yellow)"/>
<rect x="16" y="62" width="18" height="11" rx="3" fill="var(--fill-lilac)"/>
<rect x="62" y="57" width="18" height="16" rx="3" fill="var(--fill-sky)"/>""",
    # step 2: clicking the extension's icon in the toolbar
    "click": """<rect x="8" y="18" width="80" height="26" rx="13" fill="#fff"/>
<path d="M20 31h28"/>
<rect x="58" y="22" width="18" height="18" rx="5" fill="var(--fill-pink)"/>
<circle cx="67" cy="32" r="5" fill="#d94b5c" stroke-width="2"/>
<rect x="12" y="52" width="46" height="32" rx="5" fill="#fff"/>
<path d="M18 61h14" stroke="var(--brand)" stroke-width="4"/><path d="M38 61h14M18 71h34M18 78h22"/>
<path d="M66 40v26l6-6 5 11 5-2-5-11h8Z" fill="#fff"/>""",
    # step 3: the CSV and the photos land on the computer
    "saved": """<path d="M14 16h28l12 12v48a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V20a4 4 0 0 1 4-4Z" fill="#fff"/>
<path d="M42 16v12h12M17 42h30M17 53h30M17 64h30M30 36v34"/>
<rect x="50" y="26" width="30" height="36" rx="4" fill="var(--fill-pink)" transform="rotate(9 65 44)"/>
<rect x="44" y="32" width="30" height="36" rx="4" fill="var(--fill-sky)"/>
<circle cx="66" cy="41" r="3" fill="var(--brand)"/>
<path d="M44 62 53 51l6 6 4-4 11 10v1H44Z" fill="var(--fill-mint)"/>
<circle cx="74" cy="74" r="12" fill="var(--brand)"/>
<path d="M74 67v13m-5-5 5 5 5-5"/>""",
    "lock": """<path d="M34 44V34a14 14 0 0 1 28 0v10"/>
<rect x="24" y="44" width="48" height="36" rx="7" fill="var(--brand)"/>
<circle cx="48" cy="58" r="4.5" fill="var(--art-line)" stroke="none"/><path d="M48 61v8"/>""",
    "cloudoff": """<path d="M30 70h36a13 13 0 0 0 2-26 18 18 0 0 0-34-4 15 15 0 0 0-4 30Z" fill="#fff"/>
<path d="M20 22 76 78" stroke-width="3.5"/>""",
    "shield": """<path d="M48 14 74 24v20c0 18-11 31-26 37-15-6-26-19-26-37V24Z" fill="#fff"/>
<path d="M36 47l8 8 16-17" stroke-width="3"/>""",
}


def art(name):
    return f"{SVG_OPEN}\n{ART[name]}\n</svg>"


CHECK = '<svg class="sk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
ARROW = '<svg class="sk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>'
GLOBE = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"/></svg>'
CHEVRON = '<svg class="chev" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>'
LOGO = f'<img src="/img/icon.svg?{V}" alt="" width="28" height="28">'

# Closes the language menu on an outside click or Escape. Without JS the
# <details> still opens and closes on its own button.
MENU_JS = """<script>
    document.addEventListener("click", function (e) {
      document.querySelectorAll("details.lang-menu[open]").forEach(function (d) { if (!d.contains(e.target)) d.open = false; });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      document.querySelectorAll("details.lang-menu[open]").forEach(function (d) { d.open = false; d.querySelector("summary").focus(); });
    });
  </script>"""

# On Edge, every install link (marked by edge_attrs) points at Edge Add-ons and
# says so; other browsers, and anyone without JS, keep the Chrome Web Store
# link. The click is still the `add_to_chrome` event, with store=edge, so the
# existing numbers stay comparable. Empty until EDGE_STORE is set.
# It starts on a new line of its own, so it can follow a page's last script.
STORE_JS = f"""
  <script>
    if (/ Edg\\//.test(navigator.userAgent)) document.querySelectorAll("a[data-edge-label]").forEach(function (a) {{
      a.href = "{EDGE_STORE}"; a.textContent = a.dataset.edgeLabel; a.setAttribute("data-umami-event-store", "edge");
    }});
  </script>""" if EDGE_STORE else ""
# Every page with a header has an install button in it, and ends with MENU_JS.
MENU_JS += STORE_JS


# ------------------------------------------------------------------ helpers
def url(code, page):
    """A page's path in one language. `page` is "home", "privacy", … or "guide/<slug>"."""
    if page.startswith("guide/"):
        # A guide not written in this language: its language-menu entry leads
        # to that language's home page rather than to a 404.
        return S[code]["path"] + (page + "/" if code in GUIDES[page[len("guide/"):]] else "")
    return S[code]["path"] + {"privacy": "privacy/", "support": "support/", "feedback": "feedback/"}.get(page, "")


def page_langs(page):
    """The languages a page exists in: all of them, except for a guide written in only some."""
    if page.startswith("guide/"):
        return [c for c in LANGS if c in GUIDES[page[len("guide/"):]]]
    return LANGS


def alternates(page):
    # Only real versions are alternates: a language the page falls back to
    # home in must not be announced as a translation of it.
    links = [f'<link rel="alternate" hreflang="{S[c]["hreflang"]}" href="{ORIGIN}{url(c, page)}">' for c in page_langs(page)]
    links.append(f'<link rel="alternate" hreflang="x-default" href="{ORIGIN}{url("en", page)}">')
    return "\n  ".join(links)


def guide_links(code, skip=None):
    """<li> links to this language's guides, in GUIDE_ORDER, without the one being read."""
    return "".join(f'<li><a href="{url(code, "guide/" + slug)}">{GUIDES[slug][code]["h1"]}</a></li>'
                   for slug in GUIDE_ORDER if code in GUIDES[slug] and slug != skip)


def plain(text):
    """HTML snippet → plain text for JSON-LD."""
    return html.unescape(re.sub(r"<[^>]+>", "", text))


def icons(with_touch=True):
    out = [f'<link rel="icon" href="/img/icon.svg?{V}" type="image/svg+xml">',
           f'<link rel="icon" href="/favicon.png?{V}" type="image/png" sizes="32x32">']
    if with_touch:
        out.append(f'<link rel="apple-touch-icon" href="/img/icon128.png?{V}">')
    return "\n  ".join(out)


CSS = f'<link rel="stylesheet" href="/sokosoko.css?{V}">\n  <link rel="stylesheet" href="/style.css?{V}">'

# Visit stats: the self-hosted Umami at stats.lab115.com (no cookies), the
# "This website" section of the privacy page. data-domains keeps local
# previews out of the numbers.
STATS_SITE_ID = "1e8bb563-6b26-430c-90a2-e57b75549da7"


def stats_tag(exclude_search=False):
    # The uninstall page's query string (?v=&i=) goes into its events instead
    # of every pageview URL.
    extra = ' data-exclude-search="true"' if exclude_search else ""
    return (f'<script defer src="https://stats.lab115.com/script.js" data-website-id="{STATS_SITE_ID}"'
            f' data-domains="rednote.lab115.com"{extra}></script>')


def edge_attrs(edge_label):
    """Marks an install link for STORE_JS, with its label on Edge; nothing until EDGE_STORE is set."""
    return f' data-edge-label="{edge_label}"' if EDGE_STORE else ""


def tagged(link, where):
    """A link off this site, as an href value, saying where on the site it was pressed.

    The Chrome Web Store's own dashboard only attributes a visit by these
    parameters (it shows no referrer), and Umami on lab115.com reads them too.
    The campaign is the same `where` the click event carries, so the two line up.
    """
    return f"{link}?utm_source=rednote.lab115.com&amp;utm_medium=website&amp;utm_campaign={where}"


def store_link(code, where, cls="sk-btn sk-btn--primary"):
    """An "Add to Chrome" button; Umami counts its clicks by where they came from."""
    t = S[code]
    return (f'<a class="{cls}" href="{tagged(STORE, where)}" rel="noopener" data-umami-event="add_to_chrome"'
            f' data-umami-event-where="{where}"{edge_attrs(t["add_edge"])}>{t["add"]}</a>')


def lang_menu(code, page):
    t = S[code]
    items = "".join(
        f'<li><a href="{url(c, page)}" hreflang="{S[c]["hreflang"]}" lang="{S[c]["hreflang"]}"'
        f'{" aria-current=" + chr(34) + "page" + chr(34) if c == code else ""}>{S[c]["label"]}</a></li>'
        for c in LANGS)
    return f'''<details class="lang-menu">
        <summary aria-label="{t["lang_label"]}: {t["label"]}">{GLOBE}<span>{t["label"]}</span>{CHEVRON}</summary>
        <ul>{items}</ul>
      </details>'''


def header(code, page):
    t = S[code]
    prefix = "" if page == "home" else t["path"]
    nav = "".join(f'<li><a href="{prefix}{href}">{label}</a></li>' for href, label in t["nav"])
    return f'''<header class="sk-header">
    <a class="sk-logo" href="{t["path"]}">{LOGO}{t["brand"]}</a>
    <nav aria-label="{t["nav_label"]}"><ul class="sk-nav">{nav}</ul></nav>
    <div class="hdr-actions">
      {lang_menu(code, page)}
      {store_link(code, "header", "sk-btn sk-btn--primary sk-btn--sm")}
    </div>
  </header>'''


def footer(code, page):
    t = S[code]
    prefix = "" if page == "home" else t["path"]
    p_title, (f1, f2, f3) = t["foot_product"]
    h_title, (faq, privacy, mail) = t["foot_help"]
    # the footer grid holds four columns, so "Made by LAB115" sits under the blurb
    _, m_href, m_label = t["foot_more"]
    langs = "".join(f'<li><a href="{url(c, page)}" hreflang="{S[c]["hreflang"]}" lang="{S[c]["hreflang"]}">{S[c]["label"]}</a></li>' for c in LANGS)
    return f'''<footer class="sk-footer">
    <div class="sk-footer__cols">
      <div><a class="sk-logo" href="{t["path"]}">{LOGO}{t["brand"]}</a><p class="foot-desc">{t["foot_desc"]}</p><p class="foot-made"><a href="{tagged(m_href, "footer")}">{m_label}</a></p></div>
      <div><h4>{p_title}</h4><ul><li><a href="{prefix}#features">{f1}</a></li><li><a href="{prefix}#preview">{f2}</a></li><li><a href="{prefix}#how">{f3}</a></li></ul></div>
      <div><h4>{h_title}</h4><ul><li><a href="{prefix}#faq">{faq}</a></li><li><a href="{url(code, "privacy")}">{privacy}</a></li><li><a href="{url(code, "support")}">{SUPPORT[code]["foot"]}</a></li><li><a href="{url(code, "feedback")}?from=footer">{FEEDBACK[code]["h1"]}</a></li><li><a href="mailto:help@lab115.com">{mail}</a></li><li><a href="{GITHUB}" rel="noopener">GitHub</a></li></ul></div>
      <div><h4>{t["lang_label"]}</h4><ul>{langs}</ul></div>
    </div>
    <div class="sk-footer__base"><span>{t["disclaimer"]}</span><span>© 2026 LAB115</span></div>
  </footer>'''


def heading(title, kicker, hid):
    return f'<div class="sk-h2-wrap"><h2 class="sk-h2" id="{hid}">{title}</h2><span class="sk-h2-sub" aria-hidden="true">{kicker}</span></div>'


# -------------------------------------------------------------------- pages
def home_head(code):
    t = S[code]
    app = {
        "@type": "SoftwareApplication",
        "@id": f"{ORIGIN}{t['path']}#app",
        "name": plain(t["app_name"]),
        "alternateName": t["app_alt"],
        "url": f"{ORIGIN}{t['path']}",
        "applicationCategory": "BrowserApplication",
        "operatingSystem": "Chrome, Microsoft Edge",
        "description": t["app_description"],
        "image": f"{ORIGIN}/img/icon128.png",
        "inLanguage": t["hreflang"],
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        "installUrl": [STORE, EDGE_STORE],
        "sameAs": [STORE, EDGE_STORE, GITHUB],
        "publisher": {"@type": "Organization", "name": "LAB115", "url": "https://lab115.com"},
    }
    faq = {
        "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": plain(q), "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for q, a in t["faqs"]],
    }
    ld = json.dumps({"@context": "https://schema.org", "@graph": [app, faq]}, ensure_ascii=False, indent=2)
    return f'''<!doctype html>
<!--
  {t["head_comment"]} Generated by site/build.py from site/strings.py: edit
  those and rebuild, never this file.
-->
<html lang="{t["hreflang"]}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t["title"]}</title>
  <meta name="description" content="{t["description"]}">
  <link rel="canonical" href="{ORIGIN}{t["path"]}">
  {alternates("home")}
  {icons()}
  <meta name="theme-color" content="#ffffff">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="{t["og_site_name"]}">
  <meta property="og:title" content="{t["og_title"]}">
  <meta property="og:description" content="{t["og_description"]}">
  <meta property="og:url" content="{ORIGIN}{t["path"]}">
  <meta property="og:image" content="{ORIGIN}/img/og-{code}.jpg?{V}">
  <meta property="og:image:width" content="1400">
  <meta property="og:image:height" content="560">
  <meta property="og:locale" content="{t["og_locale"]}">
  <meta name="twitter:card" content="summary_large_image">

  {CSS}
  {stats_tag()}

  <script type="application/ld+json">
{ld}
  </script>
</head>
'''


def home_body(code):
    t = S[code]
    tags = "".join(f'<span class="sk-tag">{x}</span>' for x in t["hero_tags"])
    feats = "".join(
        f'<article class="art-card"><div class="sk-card__well" style="background:var(--{bg})">{art(a)}</div><h3>{h}</h3><p>{p}</p></article>'
        for a, bg, h, p in t["feats"])
    tabs, panels = "", ""
    for i, ((key, tab, alt, h, p, pts), shot) in enumerate(zip(t["pv"], PREVIEWS)):
        tabs += f'<button class="sk-tab" role="tab" id="tab-{key}" aria-controls="pv-{key}" aria-selected="{"true" if i == 0 else "false"}">{tab}</button>'
        points = "".join(f'<li><span class="pt-ic">{CHECK}</span>{x}</li>' for x in pts)
        loading = "" if i == 0 else ' loading="lazy"'
        panels += f'''<div class="pv-panel" role="tabpanel" id="pv-{key}" aria-labelledby="tab-{key}">
          <div class="pv-shot"><img src="/img/{code}-{shot}.webp?{V}" width="712" height="745"{loading} alt="{alt}"></div>
          <div class="pv-copy"><h3>{h}</h3><p>{p}</p><ul class="points">{points}</ul>
            {store_link(code, "preview")}</div>
        </div>'''
    steps = "".join(
        f'<li class="art-card"><div class="sk-card__well" style="background:var(--{bg})">{art(a)}</div><span class="step-no">{i + 1}</span><h3>{h}</h3><p>{p}</p></li>'
        for i, (a, bg, h, p) in enumerate(t["steps"]))
    privs = "".join(
        f'<li><span class="sk-cat__disc" style="background:var(--{bg})">{art(a)}</span><h3>{h}</h3><p>{p}</p></li>'
        for a, bg, h, p in t["privs"])
    faqs = "".join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in t["faqs"])
    return f'''<body>
  {header(code, "home")}

  <main>
    <section class="sk-hero" aria-labelledby="hero-title">
      <span class="sk-hero__blob" style="width:220px;height:220px;background:var(--fill-sky);left:-60px;top:-40px"></span>
      <span class="sk-hero__blob" style="width:140px;height:140px;background:var(--fill-pink);right:80px;bottom:-50px"></span>
      <span class="sk-hero__blob" style="width:90px;height:90px;background:var(--fill-mint);right:-20px;top:40px"></span>
      <h1 class="sk-hero__title" id="hero-title">{t["hero_title"]}</h1>
      <p class="sk-hero__sub">{t["hero_sub"]}</p>
      <div class="cta">
        {store_link(code, "hero")}
        <a class="sk-btn sk-btn--secondary" href="#how">{t["hero_how"]}</a>
      </div>
      <div class="sk-tags">{tags}</div>
    </section>

    <section class="sk-section" id="features" aria-labelledby="features-title">
      <div class="sk-container">
        {heading(t["feat_h"], "FEATURES", "features-title")}
        <div class="card-grid card-grid--4">{feats}</div>
      </div>
    </section>

    <section class="sk-section sk-section--soft" id="preview" aria-labelledby="preview-title">
      <div class="sk-container">
        {heading(t["pv_h"], "PREVIEW", "preview-title")}
        <div class="pv" data-tabs>
          <div class="sk-tabs pv-tabs" role="tablist" aria-label="{t["pv_label"]}">{tabs}</div>
          {panels}
        </div>
      </div>
    </section>

    <section class="sk-section" id="how" aria-labelledby="how-title">
      <div class="sk-container">
        {heading(t["how_h"], "HOW IT WORKS", "how-title")}
        <ol class="card-grid card-grid--3">{steps}</ol>
      </div>
    </section>

    <section class="sk-section sk-section--soft" aria-labelledby="privacy-title">
      <div class="sk-container">
        {heading(t["priv_h"], "PRIVACY", "privacy-title")}
        <ul class="priv">{privs}</ul>
        <p class="more"><a class="sk-btn sk-btn--ghost" href="{url(code, "privacy")}">{t["priv_more"]} {ARROW}</a></p>
      </div>
    </section>

    <section class="sk-section" id="faq" aria-labelledby="faq-title">
      <div class="sk-container">
        {heading(t["faq_h"], "FAQ", "faq-title")}
        <div class="faq">{faqs}</div>
        <div class="guide-list">
          <h3>{GUIDE_UI[code]["guides"]}</h3>
          <ul>{guide_links(code)}</ul>
        </div>
      </div>
    </section>

    <section class="sk-section sk-section--soft closing" aria-labelledby="closing-title">
      <div class="sk-container">
        <img src="/img/icon.svg?{V}" alt="" width="72" height="72">
        <div class="sk-h2-wrap"><h2 class="sk-h2" id="closing-title">{t["close_h"]}</h2></div>
        <p>{t["close_p"]}</p>
        {store_link(code, "closing")}
        <p class="closing-tip">{SUPPORT[code]["closing"][0]} <a href="{url(code, "support")}?from=home">♡ {SUPPORT[code]["closing"][1]}</a></p>
      </div>
    </section>
  </main>

  {footer(code, "home")}
  <script>
    // Preview tabs: without JS every panel simply stacks; with it, one shows at a time.
    document.documentElement.classList.add("js");
    document.querySelectorAll("[data-tabs]").forEach(function (root) {{
      var tabs = Array.prototype.slice.call(root.querySelectorAll("[role=tab]"));
      function show(tab) {{
        tabs.forEach(function (t) {{
          var on = t === tab;
          t.setAttribute("aria-selected", on);
          t.tabIndex = on ? 0 : -1;
          document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
        }});
      }}
      tabs.forEach(function (t, i) {{
        t.addEventListener("click", function () {{ show(t); }});
        t.addEventListener("keydown", function (e) {{
          var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          var next = tabs[(i + step + tabs.length) % tabs.length];
          show(next); next.focus();
        }});
      }});
      show(tabs[0]);
    }});
  </script>
  {MENU_JS}
</body>
</html>
'''


def privacy_page(code):
    t = S[code]
    return f'''<!doctype html>
<!--
  Privacy policy ({t["label"]}). This is the privacy URL given to the Chrome Web
  Store, so every line must match what src/ actually does. Generated by
  site/build.py from site/strings.py: edit those and rebuild, never this file.
-->
<html lang="{t["hreflang"]}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t["privacy_title"]}</title>
  <meta name="description" content="{t["privacy_description"]}">
  <link rel="canonical" href="{ORIGIN}{url(code, "privacy")}">
  {alternates("privacy")}
  {icons(with_touch=False)}
  <meta name="theme-color" content="#ffffff">
  {CSS}
  {stats_tag()}
</head>
<body>
  {header(code, "privacy")}

  <main class="sk-container">
    <article class="prose">
      {t["privacy"]}
    </article>
  </main>

  {footer(code, "privacy")}
  {MENU_JS}
</body>
</html>
'''


def guide_page(code, slug):
    # One how-to guide (guides.py). The screenshot is one of the home page's
    # previews, so guides need no images of their own.
    t, ui, g = S[code], GUIDE_UI[code], GUIDES[slug][code]
    page = "guide/" + slug
    here = ORIGIN + url(code, page)
    shot = f'/img/{code}-{PREVIEWS[g["shot"]]}.webp?{V}'
    steps = "".join(f"<li><strong>{title}</strong><p>{text}</p></li>" for title, text in g["steps"])
    notes = "".join(f"<li>{note}</li>" for note in g["notes"])
    more = guide_links(code, skip=slug)
    more_block = f'<h2>{ui["more"]}</h2>\n      <ul>{more}</ul>' if more else ""
    ld = json.dumps({
        "@context": "https://schema.org",
        "@type": "HowTo",
        "name": plain(g["h1"]),
        "description": plain(g["description"]),
        "inLanguage": t["hreflang"],
        "image": f"{ORIGIN}{shot}",
        "tool": {"@type": "HowToTool", "name": plain(t["app_name"])},
        "step": [{"@type": "HowToStep", "position": i, "name": plain(title), "text": plain(text)}
                 for i, (title, text) in enumerate(g["steps"], 1)],
    }, ensure_ascii=False, indent=2)
    return f'''<!doctype html>
<!--
  Guide "{slug}" ({t["label"]}). Generated by site/build.py from site/guides.py:
  edit those and rebuild, never this file.
-->
<html lang="{t["hreflang"]}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{g["title"]} - {t["brand"]}</title>
  <meta name="description" content="{g["description"]}">
  <link rel="canonical" href="{here}">
  {alternates(page)}
  {icons(with_touch=False)}
  <meta name="theme-color" content="#ffffff">

  <meta property="og:type" content="article">
  <meta property="og:site_name" content="{t["og_site_name"]}">
  <meta property="og:title" content="{g["title"]}">
  <meta property="og:description" content="{g["description"]}">
  <meta property="og:url" content="{here}">
  <meta property="og:image" content="{ORIGIN}/img/og-{code}.jpg?{V}">
  <meta property="og:locale" content="{t["og_locale"]}">
  <meta name="twitter:card" content="summary_large_image">

  {CSS}
  {stats_tag()}

  <script type="application/ld+json">
{ld}
  </script>
</head>
<body>
  {header(code, page)}

  <main class="sk-container">
    <article class="prose guide">
      <ol class="sk-crumbs"><li><a href="{t["path"]}">{ui["home"]}</a></li><li>{ui["guides"]}</li></ol>
      <h1>{g["h1"]}</h1>
      <p class="lead">{g["lead"]}</p>
      <p class="guide-cta">{store_link(code, "guide")}</p>

      <h2>{ui["steps"]}</h2>
      <ol class="guide-steps">{steps}</ol>
      <figure class="guide-shot"><img src="{shot}" alt="{t["pv"][g["shot"]][2]}" width="712" height="745" loading="lazy"></figure>

      <h2>{ui["notes"]}</h2>
      <ul>{notes}</ul>

      <div class="summary guide-close">
        <p>{t["close_p"]}</p>
        <p>{store_link(code, "guide_end")}</p>
      </div>

      {more_block}
    </article>
  </main>

  {footer(code, page)}
  {MENU_JS}
</body>
</html>
'''


def support_page(code):
    # The extension links here rather than to Ko-fi, so the provider can change
    # with a site deploy alone. Tipping happens in place, in Ko-fi's embedded
    # tip panel (the only page that loads anything from Ko-fi); the link under
    # it opens Ko-fi itself if the frame is blocked.
    # Umami counts pageviews (with the popup's ?from=) and `tip_go` clicks on
    # that link; what happens inside the cross-origin panel can't be counted.
    t, sp = S[code], SUPPORT[code]
    ask, open_label = sp["fallback"]
    return f'''<!doctype html>
<!--
  Support page ({t["label"]}). Generated by site/build.py from site/strings.py:
  edit those and rebuild, never this file.
-->
<html lang="{t["hreflang"]}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{sp["title"]}</title>
  <meta name="description" content="{sp["description"]}">
  <link rel="canonical" href="{ORIGIN}{url(code, "support")}">
  {alternates("support")}
  {icons(with_touch=False)}
  <meta name="theme-color" content="#ffffff">
  {CSS}
  {stats_tag()}
</head>
<body>
  {header(code, "support")}

  <main class="sk-container">
    <article class="prose support">
      <h1>{sp["h1"]}</h1>
      <p>{sp["lead"]}</p>
      <iframe class="kofi-panel" src="{KOFI}/?hidefeed=true&amp;widget=true&amp;embed=true&amp;preview=true" title="Ko-fi" height="712"></iframe>
      <p class="kofi-open">{ask} <a href="{KOFI}" rel="noopener" data-umami-event="tip_go">{open_label}</a></p>
      <p class="updated">{sp["note"]}</p>
    </article>
  </main>

  {footer(code, "support")}
  {MENU_JS}
</body>
</html>
'''


def notfound_page():
    # One 404 for every language: say it in each and link each home page.
    titles = " · ".join(
        S[c]["notfound"] if c == "en" else f'<span lang="{S[c]["hreflang"]}">{S[c]["notfound"]}</span>' for c in LANGS[:2])
    links = " · ".join(f'<a href="{S[c]["path"]}" hreflang="{S[c]["hreflang"]}" lang="{S[c]["hreflang"]}">{S[c]["label"]}</a>' for c in LANGS)
    return f'''<!doctype html>
<!-- Generated by site/build.py: edit there and rebuild, never this file. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page not found - RedNote Exporter</title>
  <meta name="robots" content="noindex">
  <link rel="icon" href="/img/icon.svg?{V}" type="image/svg+xml">
  {CSS}
  {stats_tag()}
</head>
<body>
  <main class="notfound">
    <div class="sk-empty">
      <div class="sk-empty__art">{art("browser")}</div>
      <h1 class="sk-empty__title">{titles}</h1>
      <p class="sk-empty__text">{links}</p>
    </div>
  </main>
</body>
</html>
'''


def bye_page(code):
    # Not linked anywhere and not in the sitemap: only Chrome opens it, after
    # the extension is removed. One tap on a reason is the whole ask; the
    # comment box is extra. Events (Umami, website stats): `uninstall` on load,
    # `uninstall_reason` per tap, `uninstall_comment` on send, each with the
    # extension version `v` and, if its stats were on, its install id `i`.
    t, b = S[code], BYE[code]
    reasons = "".join(f'<button type="button" class="sk-tag bye-reason" aria-pressed="false" data-reason="{key}">{label}</button>'
                      for key, label in b["reasons"])
    return f'''<!doctype html>
<!--
  Uninstall page ({t["label"]}). Generated by site/build.py from site/strings.py
  (BYE): edit those and rebuild, never this file.
-->
<html lang="{t["hreflang"]}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{b["title"]}</title>
  <meta name="robots" content="noindex">
  {icons(with_touch=False)}
  <meta name="theme-color" content="#ffffff">
  {CSS}
  {stats_tag(exclude_search=True)}
</head>
<body>
  <header class="sk-header">
    <a class="sk-logo" href="{t["path"]}">{LOGO}{t["brand"]}</a>
  </header>

  <main class="sk-container">
    <article class="prose bye">
      <h1>{b["h1"]}</h1>
      <p>{b["lead"]}</p>
      <div class="bye-reasons" role="group" aria-label="{b["h1"]}">{reasons}</div>
      <form class="bye-more" hidden>
        <label class="sk-field">
          <span class="sk-field__label">{b["more"]}</span>
          <textarea class="sk-textarea" name="comment" maxlength="500"></textarea>
        </label>
        <button type="submit" class="sk-btn sk-btn--primary">{b["send"]}</button>
      </form>
      <p class="bye-thanks" role="status" hidden>{b["thanks"]}</p>
      <p class="bye-back">{b["back"]} <a href="{tagged(STORE, "bye")}" rel="noopener" data-umami-event="add_to_chrome" data-umami-event-where="bye"{edge_attrs(b["reinstall_edge"])}>{b["reinstall"]}</a></p>
    </article>
  </main>
  <script>
    (function () {{
      var query = new URLSearchParams(location.search);
      var base = {{ v: (query.get("v") || "").slice(0, 20), i: (query.get("i") || "").slice(0, 32) }};
      // Umami's script loads deferred; wait for it a little rather than drop the event.
      function track(name, data, tries) {{
        var payload = Object.assign({{}}, base, data || {{}});
        if (window.umami) window.umami.track(name, payload);
        else if ((tries || 0) < 20) setTimeout(function () {{ track(name, data, (tries || 0) + 1); }}, 500);
      }}
      track("uninstall");
      var picked = "";
      var form = document.querySelector(".bye-more");
      var thanks = document.querySelector(".bye-thanks");
      document.querySelectorAll(".bye-reason").forEach(function (button) {{
        button.addEventListener("click", function () {{
          if (button.getAttribute("aria-pressed") === "true") return;
          button.setAttribute("aria-pressed", "true");
          picked = picked ? picked + "," + button.dataset.reason : button.dataset.reason;
          track("uninstall_reason", {{ reason: button.dataset.reason }});
          form.hidden = false;
          thanks.hidden = false;
        }});
      }});
      form.addEventListener("submit", function (event) {{
        event.preventDefault();
        var comment = form.comment.value.trim().slice(0, 500);
        if (comment) track("uninstall_comment", {{ comment: comment, reason: picked }});
        form.hidden = true;
        thanks.hidden = false;
      }});
    }})();
  </script>{STORE_JS}
</body>
</html>
'''


def feedback_page(code):
    # Linked from the extension's ⋯ menu (?from=menu&v=&i=) and the footer
    # (?from=footer); noindex and not in the sitemap. Events (Umami, website
    # stats): `feedback_open` on load, `feedback` on send with kind, text,
    # contact, from and, from the extension, its version `v` and install id `i`.
    # Umami keeps at most 500 characters per value, hence the maxlengths. If
    # Umami never loads (an ad blocker), the page says so and offers the mail
    # address instead of pretending it was sent.
    t, f = S[code], FEEDBACK[code]
    kinds = "".join(f'<button type="button" class="sk-tag fb-kind" aria-pressed="false" data-kind="{key}">{label}</button>'
                    for key, label in f["kinds"])
    privacy_label = t["foot_help"][1][1]
    return f'''<!doctype html>
<!--
  Feedback page ({t["label"]}). Generated by site/build.py from site/strings.py
  (FEEDBACK): edit those and rebuild, never this file.
-->
<html lang="{t["hreflang"]}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{f["h1"]} · {t["brand"]}</title>
  <meta name="robots" content="noindex">
  {icons(with_touch=False)}
  <meta name="theme-color" content="#ffffff">
  {CSS}
  {stats_tag(exclude_search=True)}
</head>
<body>
  <header class="sk-header">
    <a class="sk-logo" href="{t["path"]}">{LOGO}{t["brand"]}</a>
  </header>

  <main class="sk-container">
    <article class="prose fb">
      <h1>{f["h1"]}</h1>
      <p>{f["lead"]}</p>
      <form class="fb-form" novalidate>
        <div class="sk-field">
          <span class="sk-field__label" id="fb-kind-label">{f["kind_label"]}</span>
          <div class="fb-kinds" role="group" aria-labelledby="fb-kind-label">{kinds}</div>
        </div>
        <label class="sk-field">
          <span class="sk-field__label">{f["text_label"]}</span>
          <textarea class="sk-textarea" name="text" maxlength="500" rows="6" aria-describedby="fb-empty"></textarea>
          <span class="sk-field__error" id="fb-empty" hidden>{f["empty"]}</span>
        </label>
        <label class="sk-field">
          <span class="sk-field__label">{f["contact_label"]}</span>
          <input class="sk-input" name="contact" maxlength="120" autocomplete="email" aria-describedby="fb-contact-hint">
          <span class="sk-field__hint" id="fb-contact-hint">{f["contact_hint"]}</span>
        </label>
        <button type="submit" class="sk-btn sk-btn--primary">{f["send"]}</button>
      </form>
      <p class="fb-thanks" role="status" hidden>{f["thanks"]}</p>
      <p class="fb-fail" role="alert" hidden>{f["fail"]}</p>
      <p class="fb-note">{f["note"]}<a href="{url(code, "privacy")}">{privacy_label}</a></p>
    </article>
  </main>
  <script>
    (function () {{
      var query = new URLSearchParams(location.search);
      var base = {{
        v: (query.get("v") || "").slice(0, 20),
        i: (query.get("i") || "").slice(0, 32),
        from: (query.get("from") || "").slice(0, 20),
      }};
      // Umami's script loads deferred; wait up to 10 s for it, then report
      // failure rather than drop the message silently.
      function track(name, data, done, failed, tries) {{
        if (window.umami) {{
          window.umami.track(name, Object.assign({{}}, base, data || {{}}));
          if (done) done();
        }} else if ((tries || 0) < 20) {{
          setTimeout(function () {{ track(name, data, done, failed, (tries || 0) + 1); }}, 500);
        }} else if (failed) {{
          failed();
        }}
      }}
      track("feedback_open");
      var kind = "";
      var form = document.querySelector(".fb-form");
      var empty = document.getElementById("fb-empty");
      document.querySelectorAll(".fb-kind").forEach(function (button) {{
        button.addEventListener("click", function () {{
          document.querySelectorAll(".fb-kind").forEach(function (other) {{
            other.setAttribute("aria-pressed", String(other === button));
          }});
          kind = button.dataset.kind;
        }});
      }});
      form.text.addEventListener("input", function () {{
        form.text.removeAttribute("aria-invalid");
        empty.hidden = true;
      }});
      form.addEventListener("submit", function (event) {{
        event.preventDefault();
        var text = form.text.value.trim().slice(0, 500);
        if (!text) {{
          form.text.setAttribute("aria-invalid", "true");
          empty.hidden = false;
          form.text.focus();
          return;
        }}
        var button = form.querySelector("button[type=submit]");
        button.disabled = true;
        track("feedback", {{ kind: kind || "other", text: text, contact: form.contact.value.trim().slice(0, 120) }},
          function () {{
            form.hidden = true;
            document.querySelector(".fb-thanks").hidden = false;
          }},
          function () {{
            // Keep the form so the text can still be copied into an email.
            button.disabled = false;
            document.querySelector(".fb-fail").hidden = false;
          }});
      }});
    }})();
  </script>
</body>
</html>
'''


def sitemap():
    entries = ""
    for page in ("home", "privacy"):
        alts = "".join(f'\n    <xhtml:link rel="alternate" hreflang="{S[c]["hreflang"]}" href="{ORIGIN}{url(c, page)}"/>' for c in LANGS)
        alts += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{ORIGIN}{url("en", page)}"/>'
        for code in LANGS:
            entries += f'\n  <url>\n    <loc>{ORIGIN}{url(code, page)}</loc>{alts}\n  </url>'
    for slug in GUIDE_ORDER:
        page = "guide/" + slug
        alts = "".join(f'\n    <xhtml:link rel="alternate" hreflang="{S[c]["hreflang"]}" href="{ORIGIN}{url(c, page)}"/>' for c in page_langs(page))
        alts += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{ORIGIN}{url("en", page)}"/>'
        for code in page_langs(page):
            entries += f'\n  <url>\n    <loc>{ORIGIN}{url(code, page)}</loc>{alts}\n  </url>'
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by site/build.py: every page, each listed with all its language versions. English is the default (root). -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">{entries}
</urlset>
'''


def llms_txt():
    # /llms.txt: a plain-Markdown summary of the site for AI assistants that
    # read it (llmstxt.org). English, like the default pages, with every
    # guide's own-language title so a question in that language finds its
    # page. The facts repeat the home page FAQ and guides.py: change them
    # there and here together.
    en = S["en"]
    homes = "\n".join(f'- [{S[c]["label"]}]({ORIGIN}{S[c]["path"]})' for c in LANGS)
    guides = ""
    for slug in GUIDE_ORDER:
        for code in page_langs("guide/" + slug):
            guides += f'- [{plain(GUIDES[slug][code]["h1"])}]({ORIGIN}{url(code, "guide/" + slug)}) ({S[code]["label"]})\n'
    faqs = "\n".join(f"- {plain(q)} {plain(a)}" for q, a in en["faqs"])
    return f'''# RedNote Exporter

> {plain(en["app_description"])} A free browser extension for Chrome, Microsoft Edge and other Chromium-based browsers, made by LAB115. It works on xiaohongshu.com and rednote.com, needs no account, and processes everything in the user's own browser.

## What it does

- Downloads the images, Live Photos (still image plus motion clip), video and text of the RedNote (Xiaohongshu, 小红书) post that is open, into one folder named after the post title. One post at a time.
- Saves the original uploaded video when the page offers it (rednote.com currently does); otherwise the stream the site's web player uses (what xiaohongshu.com usually offers), which can be lower resolution.
- Collects the notes on a home feed, search results page, profile or Collections page as the user scrolls, and exports them to a CSV file that opens in Excel, Numbers or Google Sheets: title, author, publish time, like, collect, comment and share counts, and links.
- Interface in English, 简体中文, 繁體中文, 한국어, 日本語 and Tiếng Việt.

## Install

- [Chrome Web Store]({STORE})
- [Microsoft Edge Add-ons]({EDGE_STORE})
- [GitHub]({GITHUB}) (README and issue tracker)

## Guides

{guides}
## Questions

{faqs}

## Pages

{homes}
- [Privacy policy]({ORIGIN}{url("en", "privacy")})

## Contact

- help@lab115.com
'''


def write(rel, text):
    path = os.path.join(PUB, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def build_images():
    # Preview shots: the popup half of each store screenshot. og image: the
    # store's marquee tile, as JPEG.
    for code in LANGS:
        src = os.path.join(SHOTS, S[code]["shots"])
        for shot in PREVIEWS:
            subprocess.run(["cwebp", "-quiet", "-q", "85", "-m", "6", "-crop", "548", "40", "712", "745",
                            os.path.join(src, f"{shot}.png"), "-o", os.path.join(PUB, "img", f"{code}-{shot}.webp")], check=True)
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "85", os.path.join(src, "marquee-1400x560.png"),
                        "--out", os.path.join(PUB, "img", f"og-{code}.jpg")], check=True, stdout=subprocess.DEVNULL)


def main():
    if "--images" in sys.argv:
        build_images()
    for code in LANGS:
        prefix = S[code]["path"].strip("/")
        write(os.path.join(prefix, "index.html"), home_head(code) + home_body(code))
        write(os.path.join(prefix, "privacy", "index.html"), privacy_page(code))
        write(os.path.join(prefix, "support", "index.html"), support_page(code))
        write(os.path.join(prefix, "bye", "index.html"), bye_page(code))
        write(os.path.join(prefix, "feedback", "index.html"), feedback_page(code))
    guide_count = 0
    for slug in GUIDE_ORDER:
        # x-default points at the English version, so every guide needs one.
        assert "en" in GUIDES[slug], f"guide {slug} has no English version"
        for code in page_langs("guide/" + slug):
            write(os.path.join(S[code]["path"].strip("/"), "guide", slug, "index.html"), guide_page(code, slug))
            guide_count += 1
    write("404.html", notfound_page())
    write("sitemap.xml", sitemap())
    write("llms.txt", llms_txt())
    print(f"built {len(LANGS) * 3} pages + {guide_count} guides + {len(LANGS)} uninstall + {len(LANGS)} feedback pages + 404 + sitemap")


if __name__ == "__main__":
    main()
