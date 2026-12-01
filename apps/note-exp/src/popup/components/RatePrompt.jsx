import { useState } from 'react';
import { useLang } from '../i18n.jsx';
import { markLater, markRated, reviewsUrl } from '../rate.js';
import { feedbackUrl } from '../site.js';
import { track } from '../stats.js';
import useInstallId from '../useInstallId.js';
import Icon from './Icon.jsx';

// The rating request, in place of the "Buy me a coffee" line on a finished
// download or export when rate.js says it is time (`where` is "download" or
// "export"). The feedback link is always beside it, so nobody is steered: an
// unhappy user sees an equal way to speak up. "Rate it" is a secondary pill,
// since "Done" above it is the sheet's one primary button.
export default function RatePrompt({ where }) {
  const { L, lang } = useLang();
  const installId = useInstallId();
  const [answer, setAnswer] = useState(''); // '' | 'rated' | 'later'

  if (answer === 'later') return null;
  return (
    <div className="mt-3 rounded-md bg-paper-soft px-3.5 py-3">
      {answer === 'rated' ? (
        <div className="text-[13px] leading-[20px] font-bold text-success">{L.rateThanks}</div>
      ) : (
        <>
          <div className="text-[13px] leading-[20px] text-ink [text-wrap:pretty]">{L.rateAsk}</div>
          <div className="mt-2.5 flex items-center justify-center gap-2">
            <a
              href={reviewsUrl(lang)}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                markRated(where);
                setAnswer('rated');
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-[13px] h-8 px-3.5 rounded-full border-2 border-line-strong bg-paper text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
            >
              <Icon name="star" size={14} />
              {L.rateGo}
            </a>
            <button
              onClick={() => {
                markLater(where);
                setAnswer('later');
              }}
              className="whitespace-nowrap font-bold text-[13px] h-8 px-3 rounded-full text-ink-muted hover:text-ink hover:bg-paper-sunk transition-colors duration-[120ms]"
            >
              {L.rateLater}
            </button>
          </div>
        </>
      )}
      <div className="mt-2 text-[12px] text-ink-muted">
        {L.rateIssue}{' '}
        <a
          href={feedbackUrl(lang, where, installId)}
          target="_blank"
          rel="noreferrer"
          onClick={() => track('feedback_click', { where })}
          className="font-bold text-link hover:underline"
        >
          {L.feedback}
        </a>
      </div>
    </div>
  );
}
