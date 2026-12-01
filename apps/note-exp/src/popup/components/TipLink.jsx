import { useLang } from '../i18n.jsx';
import { siteUrl } from '../site.js';
import { track } from '../stats.js';
import Icon from './Icon.jsx';

// "Buy me a coffee" under a finished download or export: a quiet line, never a
// dialog, shown right after the extension did something useful. Every feature
// stays free, so it is only a reminder. `where` is "download" or "export".
export default function TipLink({ where }) {
  const { L, lang } = useLang();
  return (
    <a
      href={siteUrl(lang, 'support', where)}
      target="_blank"
      rel="noreferrer"
      onClick={() => track('tip_click', { where })}
      className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-ink-muted hover:text-ink hover:underline"
    >
      <Icon name="heart" size={12} />
      {L.tipDone}
    </a>
  );
}
