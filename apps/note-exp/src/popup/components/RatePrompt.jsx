import { useEffect, useState } from 'react';
import { useLang } from '../i18n.jsx';
import { FILES_WORTH_SAYING, markLater, markRated, reviewsUrl, watchCard } from '../rate.js';
import { feedbackUrl } from '../site.js';
import { track } from '../stats.js';
import useInstallId from '../useInstallId.js';
import Icon from './Icon.jsx';

// How long "Thank you!" stays before the card goes.
const THANKS_MS = 3000;

// The rating request: a card at the top of the side panel, from the first
// successful download or export until "Rate it" is pressed (rate.js decides
// when; "Later" puts it away until the next success). It stays across panel
// openings, since a request that vanishes with the next note was never seen.
// Once enough files have been saved it says how many: a concrete reason reads
// better than "if you like it". The feedback link is always beside it, so nobody is
// steered: an unhappy user sees an equal way to speak up. "Rate it" is a
// secondary pill, since the footer already holds the view's one primary
// button. `deferred` holds the card back while a finished export/download
// sheet is up: the sheet's scrim dims only the body, so a card appearing at
// that moment would sit undimmed above it.
export default function RatePrompt({ deferred = false }) {
  const { L, lang } = useLang();
  const installId = useInstallId();
  const [card, setCard] = useState({ showing: false, files: 0 });
  const [thanks, setThanks] = useState(false);

  useEffect(() => watchCard(setCard), []);

  useEffect(() => {
    if (!thanks) return undefined;
    const timer = setTimeout(() => setThanks(false), THANKS_MS);
    return () => clearTimeout(timer);
  }, [thanks]);

  if (thanks) {
    return (
      <div className="mx-4 my-3 shrink-0 rounded-md bg-success-soft px-3.5 py-2.5 text-[13px] leading-[20px] font-bold text-success rx-fade">
        {L.rateThanks}
      </div>
    );
  }
  if (!card.showing || deferred) return null;
  return (
    <div className="mx-4 my-3 shrink-0 rounded-md bg-brand-soft px-3.5 py-3 rx-fade">
      {/* Hanging indent: the actions and the feedback line align with the
          text, not with the star. */}
      <div className="flex gap-2.5 items-start">
        <Icon name="star" size={18} className="mt-px text-brand shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] leading-[20px] text-ink [text-wrap:pretty]">
            {card.files >= FILES_WORTH_SAYING ? L.rateAskFiles(card.files) : L.rateAsk}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-1 gap-y-1.5">
            <a
              href={reviewsUrl(lang)}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                // Thanks first: markRated's storage write hides the card itself.
                setThanks(true);
                markRated('panel');
              }}
              className="inline-flex items-center whitespace-nowrap font-bold text-[13px] h-8 px-4 rounded-full border border-line bg-paper text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
            >
              {L.rateGo}
            </a>
            <button
              onClick={() => markLater()}
              className="whitespace-nowrap font-bold text-[13px] h-8 px-3 rounded-full text-ink-muted hover:text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
            >
              {L.rateLater}
            </button>
          </div>
          <div className="mt-2 text-[12px] leading-[18px] text-ink-muted">
            {L.rateIssue}{' '}
            <a
              href={feedbackUrl(lang, 'rate', installId)}
              target="_blank"
              rel="noreferrer"
              onClick={() => track('feedback_click', { where: 'rate' })}
              className="font-bold text-link hover:underline"
            >
              {L.feedback}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
