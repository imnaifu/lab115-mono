import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LangProvider, useLang } from './i18n.jsx';
import { pageKind, reportUncaught, track } from './stats.js';
import CrashGuard from './components/CrashGuard.jsx';
import Icon from './components/Icon.jsx';
import { Btn } from './components/ui.jsx';
import './index.css';

// The page background.ts opens once, right after install. A third of new
// installs never opened the side panel (Chrome tucks a new extension under the
// puzzle button and nothing pointed at it), so this says where the icon is and
// offers one click that opens the site together with the panel.
// Many install with the note they want already open, and the background attaches
// to such tabs without a reload. So when there is one, the button goes back to
// it: up to 1.7.1 it could only open the site's home page.
// Since 1.6.0 the ⋯ menu's "How to use" opens it too, as welcome.html?from=menu.
// Events: `welcome_open` on load (with from=menu when opened from the menu, and
// in `tab` the kind of page already open on either site, or "none"),
// `welcome_click` with the site and `to`: that tab ("tab") or a home page ("home").

const SITES = {
  xhs: 'https://www.xiaohongshu.com/',
  rednote: 'https://www.rednote.com/',
};

// StrictMode runs effects twice in development: count one opening per load.
let openTracked = false;

/**
 * The tab to go back to, or null: a note rather than any other page of the two
 * sites, and the one looked at last if there are several.
 */
async function findOpenTab() {
  try {
    const tabs = await chrome.tabs.query({ url: Object.values(SITES).map((site) => `${site}*`) });
    const isNote = (tab) => (pageKind(tab.url).page === 'note' ? 1 : 0);
    tabs.sort(
      (left, right) =>
        isNote(right) - isNote(left) ||
        // Not there before Chrome 121.
        (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0),
    );
    return tabs[0] ?? null;
  } catch {
    return null; // offer the home pages, as if nothing were open
  }
}

const fromMenu = new URLSearchParams(window.location.search).get('from') === 'menu';

function Step({ n, title, children }) {
  return (
    <section className="flex gap-4 rounded-lg border border-line bg-paper px-5 py-4">
      <span className="w-8 h-8 shrink-0 rounded-full bg-brand text-on-brand font-display font-extrabold text-[15px] flex items-center justify-center">
        {n}
      </span>
      <div className="flex-1 min-w-0">
        <h2 className="font-bold text-[16px] leading-[24px] text-ink mt-1">{title}</h2>
        <div className="mt-1.5 text-[14px] leading-[22px] text-ink-muted [text-wrap:pretty]">{children}</div>
      </div>
    </section>
  );
}

function Welcome() {
  const { L, lang } = useLang();
  const W = L.wel;
  // "You're all set" only fits right after install, not a later visit from the menu.
  const title = fromMenu ? W.titleMenu : W.title;
  const windowIdRef = useRef(null);
  // undefined until looked up, so the button never changes under the cursor.
  const [openTab, setOpenTab] = useState(undefined);
  const openPage = openTab ? pageKind(openTab.url) : null;
  // Chinese readers mostly use xiaohongshu.com; everyone else gets rednote.com first.
  const order = lang === 'zh_CN' || lang === 'zh_TW' ? ['xhs', 'rednote'] : ['rednote', 'xhs'];

  useEffect(() => {
    findOpenTab().then((tab) => {
      setOpenTab(tab);
      if (openTracked) return;
      openTracked = true;
      track('welcome_open', {
        ...(fromMenu ? { from: 'menu' } : {}),
        tab: tab ? pageKind(tab.url).page : 'none',
      });
    });
    // Back on this page after a look at another tab: that one may be the note.
    const onShow = () => {
      if (!document.hidden) findOpenTab().then(setOpenTab);
    };
    document.addEventListener('visibilitychange', onShow);
    // Fetched now because sidePanel.open must be called straight from the
    // click: awaiting anything first would lose the user gesture it needs.
    chrome.windows
      .getCurrent()
      .then((win) => {
        windowIdRef.current = win.id;
      })
      .catch(() => {});
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  useEffect(() => {
    document.title = title;
  }, [title]);

  function go(site) {
    track('welcome_click', { site, to: 'home' });
    const opening =
      windowIdRef.current === null
        ? Promise.resolve()
        : chrome.sidePanel.open({ windowId: windowIdRef.current }).catch(() => {});
    // The panel is per window, so it stays open as this tab goes to the site.
    opening.finally(() => {
      window.location.href = SITES[site];
    });
  }

  function goBack() {
    const { site } = openPage;
    track('welcome_click', { site, to: 'tab' });
    // Not one after the other: the panel looks at the tab in front when it
    // loads, and only shows the note right away if that is the note's tab.
    chrome.sidePanel.open({ windowId: openTab.windowId }).catch(() => {});
    chrome.tabs.update(openTab.id, { active: true }).then(
      // The tab may be in another window.
      () => chrome.windows.update(openTab.windowId, { focused: true }).catch(() => {}),
      // Closed meanwhile.
      () => {
        window.location.href = SITES[site];
      },
    );
  }

  if (openTab === undefined) return null;
  const [backTitle, backText, backButton] = openPage?.page === 'note' ? W.backNote : W.backPage;

  return (
    <main className="font-sans text-ink antialiased max-w-[600px] mx-auto px-5 py-12">
      <div className="flex items-center gap-3">
        <img src="/icons/icon128.png" alt="" width="48" height="48" className="rounded-md" />
        <h1 className="font-display font-extrabold text-[26px] leading-[34px]">{title}</h1>
      </div>

      <div className="mt-8 flex flex-col gap-3">
        {/* First, not last: seven in ten closed this page without pressing it. */}
        {openTab ? (
          <Step n={1} title={backTitle}>
            <p>{backText}</p>
            <div className="mt-3">
              <Btn onClick={goBack}>{backButton}</Btn>
            </div>
          </Step>
        ) : (
          <Step n={1} title={W.goT}>
            <p>{W.goS}</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {order.map((site, i) => (
                <Btn key={site} kind={i === 0 ? 'primary' : 'secondary'} onClick={() => go(site)}>
                  {W[site]}
                </Btn>
              ))}
            </div>
          </Step>
        )}

        <Step n={2} title={W.useT}>
          <p>
            <b className="text-ink">{W.useDl[0]}</b> · {W.useDl[1]}
          </p>
          <p className="mt-1.5">
            <b className="text-ink">{W.useCsv[0]}</b> · {W.useCsv[1]}
          </p>
        </Step>

        <Step n={3} title={W.pinT}>
          <p>{W.pinS}</p>
          {/* What to look for: the puzzle button, then the pin beside our icon. */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-md bg-paper-sunk px-3 py-2 text-ink">
            <Icon name="puzzle" size={18} />
            <span className="text-ink-muted">→</span>
            <img src="/icons/icon48.png" alt="" width="20" height="20" />
            <Icon name="pin" size={18} />
          </div>
        </Step>
      </div>

      <p className="mt-5 text-[13px] leading-[20px] text-ink-muted">{W.noPanel}</p>
    </main>
  );
}

reportUncaught();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CrashGuard>
      <LangProvider>
        <Welcome />
      </LangProvider>
    </CrashGuard>
  </React.StrictMode>,
);
