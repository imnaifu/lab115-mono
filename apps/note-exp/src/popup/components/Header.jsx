import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { LANGS } from '../i18n.jsx';
import { feedbackUrl, siteUrl } from '../site.js';
import { markRated, reviewsUrl } from '../rate.js';
import useInstallId from '../useInstallId.js';
import { track } from '../stats.js';

// Language as the first row of the ⋯ menu (up to 1.5.0 it was a pill in the
// header). The UI already follows the browser language and only ~3% of
// installs ever switch, so the header slot went to the tip link. Still a native
// <select>, laid invisibly over the whole row so a click anywhere opens it:
// keyboard and screen-reader support come for free, and Chrome draws the option
// list, so a narrow side panel doesn't clip it.
function LangRow({ L, lang, setLang }) {
  const current = LANGS.find(({ code }) => code === lang)?.label || lang;
  return (
    <div className="relative flex items-center gap-1 px-3.5 py-2.5 text-[12px] font-bold text-ink hover:bg-paper-sunk focus-within:bg-paper-sunk transition-colors duration-[120ms]">
      <Icon name="globe" size={12} className="text-ink-muted" />
      {L.language}
      <span className="ml-auto pl-6 text-ink-muted">{current}</span>
      <Icon name="chevrondown" size={12} className="text-ink-muted" />
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        aria-label={L.language}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      >
        {LANGS.map(({ code, label }) => (
          <option key={code} value={code}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

// "Buy me a coffee" up front (since 1.5.1). In the ⋯ menu it was hardly ever
// seen; this keeps the old language pill's look so the bar weighs the same.
function TipPill({ L, lang }) {
  return (
    <a
      href={siteUrl(lang, 'support', 'header')}
      target="_blank"
      rel="noreferrer"
      onClick={() => track('tip_click', { where: 'header' })}
      className="flex items-center gap-1.5 min-w-0 h-[30px] pl-2.5 pr-3 rounded-full bg-paper-sunk text-[12px] font-bold text-ink hover:text-brand transition-colors duration-[120ms]"
    >
      <Icon name="coffee" size={14} />
      <span className="truncate">{L.tip}</span>
    </a>
  );
}

// "…" menu: language, the website and the welcome page (since 1.6.0, so the
// how-to can be found again after install), feedback, store rating, the privacy
// policy, and the version at the foot. (Up to 1.4.3 it also held an
// anonymous-stats switch; since 1.5.0 stats are always on, see background.ts.
// Up to 1.5.0 the tip link sat here too.)
function MoreMenu({ L, lang, setLang }) {
  const [open, setOpen] = useState(false);
  const installId = useInstallId();
  const rootRef = useRef(null);

  // Close on a click outside or Escape, like the native menus around it.
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        onClick={() => setOpen(!open)}
        aria-label={L.menu}
        aria-expanded={open}
        className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
      >
        <Icon name="dots" size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-[36px] z-40 w-max max-w-[272px] overflow-hidden bg-paper border border-line rounded-md shadow-pop text-left rx-fade">
          {/* one link per row with a hairline between; each has an icon so the
              labels line up. Plain ink, not link blue: these are menu items,
              and overflow-hidden keeps the hover fill inside the corners */}
          <LangRow L={L} lang={lang} setLang={setLang} />
          <div className="h-px bg-line" />
          <a
            href={siteUrl(lang, '', 'menu')}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 px-3.5 py-2.5 text-[12px] font-bold text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
          >
            <Icon name="link" size={12} className="text-ink-muted" />
            {L.website}
          </a>
          <div className="h-px bg-line" />
          {/* from=menu keeps these openings apart from the one after install */}
          <a
            href={chrome.runtime.getURL('welcome.html?from=menu')}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 px-3.5 py-2.5 text-[12px] font-bold text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
          >
            <Icon name="help" size={12} className="text-ink-muted" />
            {L.howTo}
          </a>
          <div className="h-px bg-line" />
          <a
            href={feedbackUrl(lang, 'menu', installId)}
            target="_blank"
            rel="noreferrer"
            onClick={() => track('feedback_click', { where: 'menu' })}
            className="flex items-center gap-1 px-3.5 py-2.5 text-[12px] font-bold text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
          >
            <Icon name="comment" size={12} className="text-ink-muted" />
            {L.feedback}
          </a>
          <div className="h-px bg-line" />
          <a
            href={reviewsUrl(lang)}
            target="_blank"
            rel="noreferrer"
            onClick={() => markRated('menu')}
            className="flex items-center gap-1 px-3.5 py-2.5 text-[12px] font-bold text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
          >
            <Icon name="star" size={12} className="text-ink-muted" />
            {L.rateMenu}
          </a>
          <div className="h-px bg-line" />
          <a
            href={siteUrl(lang, 'privacy')}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 px-3.5 py-2.5 text-[12px] font-bold text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
          >
            <Icon name="file" size={12} className="text-ink-muted" />
            {L.privacy}
          </a>
          <div className="h-px bg-line" />
          <div className="px-3.5 py-2 text-[11px] leading-[16px] text-ink-muted">
            {L.version} {chrome.runtime.getManifest().version}
          </div>
        </div>
      )}
    </div>
  );
}

// No logo or name here: Chrome's own side panel bar above already shows both,
// so this row only carries the tip link and the ⋯ menu.
export default function Header({ L, lang, setLang }) {
  return (
    <header className="flex items-center justify-between gap-3 bg-paper px-4 h-[44px] shrink-0">
      <TipPill L={L} lang={lang} />
      <MoreMenu L={L} lang={lang} setLang={setLang} />
    </header>
  );
}
