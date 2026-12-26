import Icon from './Icon.jsx';
import NoteRow from './NoteRow.jsx';
import TipLink from './TipLink.jsx';
import { Spinner, Btn, Progress, Overlay, Sheet, SheetIcon, EmptyState, Notice } from './ui.jsx';

export default function ListTab({ L, s }) {
  // A RedNote page the extension can't read until it is reloaded. Not while an
  // export is on screen: that runs from data already in the panel.
  if (s.pageStale && (s.sPhase === 'nopage' || s.sPhase === 'capturing')) {
    return <EmptyState art="browser" title={L.reloadT} sub={L.reloadS} btn={L.reloadBtn} onBtn={s.reloadPage} />;
  }

  if (s.sPhase === 'nopage') {
    return <EmptyState art="browser" title={L.nopageT} sub={L.nopageS} />;
  }

  return (
    <>
      {/* capture counter on the warm cream band */}
      <div className="px-4 pt-3 pb-3.5 bg-paper-soft border-b border-line">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[12px] text-ink-muted font-medium">
            <span className="w-2 h-2 rounded-full bg-success shrink-0" />
            {L.connected}
          </div>
          <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink bg-brand-soft px-2.5 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-brand-deep rx-pulse-dot" />
            {L.capturing}
          </div>
        </div>
        <div className="flex items-center gap-4 mt-2">
          <div className="shrink-0">
            <div className="text-[12px] font-medium text-ink-muted">{L.captured}</div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <b className="font-display text-[32px] font-extrabold text-ink leading-none">{s.total}</b>
              <span className="text-[13px] text-ink-muted font-bold">{L.unit}</span>
            </div>
          </div>
          {/* The scroll hint sits in the room beside the count (it used to be a
              notice of its own below this band, pushing the list down). */}
          <div className="ml-auto flex-1 max-w-[210px] min-w-0 flex gap-1.5 text-[12px] leading-[18px] text-ink-muted">
            <Icon name="arrowdown" size={14} className="mt-[2px]" />
            <span>{L.pageHint}</span>
          </div>
        </div>
        <div className="text-[12px] text-ink-muted mt-1">{L.dedup(s.received, s.duplicates)}</div>
        {/* Said while collecting, not only on the sheet after the export:
            people who exported a profile and then found most columns empty
            removed the extension within minutes. */}
        {s.thinCount > 0 && (
          <div className="flex gap-1.5 text-[12px] leading-[18px] text-ink-muted mt-2 [text-wrap:pretty]">
            <Icon name="alert" size={14} className="mt-[2px] shrink-0" />
            <span>{L.thinHint(s.thinCount)}</span>
          </div>
        )}
      </div>

      {/* live preview list */}
      <div>
        {s.items.map((n) => (
          <NoteRow key={n.id} n={n} L={L} />
        ))}
        {s.total === 0 && (
          <div className="flex items-center justify-center gap-2 text-[13px] text-ink-muted py-6">
            <Spinner /> {L.capturing}
          </div>
        )}
      </div>

      {/* export overlay */}
      {(s.sPhase === 'exporting' || s.sPhase === 'exported') && (
        <Overlay>
          <Sheet>
            {s.sPhase === 'exporting' ? (
              <>
                <SheetIcon />
                <div className="font-bold text-[16px] mb-3">{L.exporting(s.exportRows)}</div>
                <Progress pct={s.exportPct} />
                <div className="font-display font-bold text-[13px] text-ink-muted mt-2">{Math.round(s.exportPct)}%</div>
              </>
            ) : s.exportFailed ? (
              <>
                <SheetIcon warn />
                <div className="font-bold text-[16px] mb-3">{L.exportFail}</div>
                <Btn kind="primary" className="w-full" onClick={() => s.setSPhase('capturing')}>
                  {L.done}
                </Btn>
              </>
            ) : (
              <>
                <SheetIcon ok />
                <div className="font-bold text-[16px] mb-3">{L.exportDone}</div>
                <Notice icon="file" tone="success" className="mt-1.5">
                  <div className="flex gap-2">
                    <span className="flex-1 truncate">{s.exportedName}</span>
                    <b className="font-bold">{L.rows(s.exportRows)}</b>
                  </div>
                  <div className="text-[12px] text-ink-muted">{L.savedTo}</div>
                </Notice>
                {s.coversMissing > 0 && (
                  <div className="text-[12px] leading-[18px] text-ink-muted text-left mt-2.5">
                    {L.coversMissing(s.coversMissing)}
                  </div>
                )}
                {/* Why some rows' image and count columns are thin. */}
                {s.exportCoverOnly > 0 && (
                  <div className="text-[12px] leading-[18px] text-ink-muted text-left mt-2.5">
                    {L.coverOnly(s.exportCoverOnly)}
                  </div>
                )}
                <div className="flex gap-2.5 mt-4">
                  <Btn kind="primary" className="flex-1" onClick={() => s.setSPhase('capturing')}>
                    {L.done}
                  </Btn>
                </div>
                <TipLink where="export" />
              </>
            )}
          </Sheet>
        </Overlay>
      )}
    </>
  );
}
