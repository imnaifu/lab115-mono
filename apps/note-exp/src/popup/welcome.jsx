import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { LangProvider, useLang } from './i18n.jsx';
import { reportUncaught, track } from './stats.js';
import CrashGuard from './components/CrashGuard.jsx';
import Icon from './components/Icon.jsx';
import { Btn } from './components/ui.jsx';
import './index.css';

// The page background.ts opens once, right after install. A third of new
// installs never opened the side panel (Chrome tucks a new extension under the
// puzzle button and nothing pointed at it), so this says where the icon is and
// offers one click that opens the site together with the panel.
// Since 1.6.0 the ⋯ menu's "How to use" opens it too, as welcome.html?from=menu.
// Events: `welcome_open` on load (with from=menu when opened from the menu),
// `welcome_click` with the site picked.

const SITES = {
  xhs: 'https://www.xiaohongshu.com/',
  rednote: 'https://www.rednote.com/',
};

// StrictMode runs effects twice in development: count one opening per load.
let openTracked = false;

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
  // Chinese readers mostly use xiaohongshu.com; everyone else gets rednote.com first.
  const order = lang === 'zh_CN' || lang === 'zh_TW' ? ['xhs', 'rednote'] : ['rednote', 'xhs'];

  useEffect(() => {
    if (!openTracked) {
      openTracked = true;
      track('welcome_open', fromMenu ? { from: 'menu' } : {});
    }
    // Fetched now because sidePanel.open must be called straight from the
    // click: awaiting anything first would lose the user gesture it needs.
    chrome.windows
      .getCurrent()
      .then((win) => {
        windowIdRef.current = win.id;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    document.title = title;
  }, [title]);

  function go(site) {
    track('welcome_click', { site });
    const opening =
      windowIdRef.current === null
        ? Promise.resolve()
        : chrome.sidePanel.open({ windowId: windowIdRef.current }).catch(() => {});
    // The panel is per window, so it stays open as this tab goes to the site.
    opening.finally(() => {
      window.location.href = SITES[site];
    });
  }

  return (
    <main className="font-sans text-ink antialiased max-w-[600px] mx-auto px-5 py-12">
      <div className="flex items-center gap-3">
        <img src="/icons/icon128.png" alt="" width="48" height="48" className="rounded-md" />
        <h1 className="font-display font-extrabold text-[26px] leading-[34px]">{title}</h1>
      </div>

      <div className="mt-8 flex flex-col gap-3">
        <Step n={1} title={W.pinT}>
          <p>{W.pinS}</p>
          {/* What to look for: the puzzle button, then the pin beside our icon. */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-md bg-paper-sunk px-3 py-2 text-ink">
            <Icon name="puzzle" size={18} />
            <span className="text-ink-muted">→</span>
            <img src="/icons/icon48.png" alt="" width="20" height="20" />
            <Icon name="pin" size={18} />
          </div>
        </Step>

        <Step n={2} title={W.useT}>
          <p>
            <b className="text-ink">{W.useDl[0]}</b> · {W.useDl[1]}
          </p>
          <p className="mt-1.5">
            <b className="text-ink">{W.useCsv[0]}</b> · {W.useCsv[1]}
          </p>
        </Step>

        <Step n={3} title={W.goT}>
          <p>{W.goS}</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {order.map((site, i) => (
              <Btn key={site} kind={i === 0 ? 'primary' : 'secondary'} onClick={() => go(site)}>
                {W[site]}
              </Btn>
            ))}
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
