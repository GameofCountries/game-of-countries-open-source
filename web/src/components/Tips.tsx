import { useEffect, useRef, useState } from 'react';
import type { GameData, Round } from '../lib/types';
import { PlusMinus, scrollBehavior, SourceNotes } from './common';
import { JobsPanel } from './ExportsClue';
import { money, people } from '../lib/format';
import { LandPanel } from './Land';

type TipKey = 'hint' | 'tip2';

/** Two optional tips under the clue, as two folder tabs on one box: one opens at a time, under its own tab.
 *  They only show or hide: nothing is counted or sent. */
export function Tips({ data, round, narrow }: { data: GameData; round: Round; narrow: boolean }) {
  const [open, setOpen] = useState<TipKey | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  // A new round starts with the tips closed.
  useEffect(() => setOpen(null), [round.answer, round.mode, round.game]);
  // Phone: an opened tip is scrolled just far enough to clear the docked "Make a guess" bar, never past its tabs.
  useEffect(() => {
    if (!open || !narrow) return;
    const id = requestAnimationFrame(() => {
      const p = panelRef.current?.getBoundingClientRect();
      const b = boxRef.current?.getBoundingClientRect();
      if (!p || !b) return;
      const over = p.bottom - (window.innerHeight - 72);
      const room = b.top - 70; // keep the tabs below the sticky top bar
      const dy = Math.min(over, room);
      if (dy > 0) window.scrollBy({ top: dy, behavior: scrollBehavior() });
    });
    return () => cancelAnimationFrame(id);
  }, [open, narrow]);

  const { game } = round;
  const h = data.hints[round.answer];
  const items = [
    { k: 'Population', v: h?.pop ? people(h.pop[0]) : 'No data', y: h?.pop?.[1] },
    { k: 'GDP', v: h?.gdp ? money(h.gdp[0]) : 'No data', y: h?.gdp?.[1] },
  ];

  const tabs: { k: TipKey; label: string }[] = [
    { k: 'hint', label: 'Population & GDP' },
    { k: 'tip2', label: game === 'exports' ? 'Where people work' : 'Land and resources' },
  ];
  const panelId = (k: TipKey) => `tip-panel-${k}`;

  return (
    <section className="tips" aria-labelledby="tips-h">
      <h2 className="tips-h" id="tips-h">
        Tips
      </h2>
      <div ref={boxRef} className={'tipbox' + (open ? ' has-open open-' + open : '')}>
        <div className="tip-tabs">
          {tabs.map((t) => (
            <button
              key={t.k}
              type="button"
              className={'tip-btn' + (open === t.k ? ' on' : '')}
              aria-expanded={open === t.k}
              aria-controls={panelId(t.k)}
              onClick={() => setOpen(open === t.k ? null : t.k)}
            >
              <span className="tip-name">{t.label}</span>
              <PlusMinus open={open === t.k} />
            </button>
          ))}
        </div>
        {open && (
          <div ref={panelRef} id={panelId(open)} className="tip-panel" role="region" aria-label={tabs.find((t) => t.k === open)!.label}>
            {open === 'hint' ? (
              <>
                <div className="hint-grid">
                  {items.map((h) => (
                    <div key={h.k} className="hint">
                      <div className="hint-k">{h.k}</div>
                      <div className="num hint-v">{h.v}</div>
                      {h.y && <div className="tiny muted">{h.y}</div>}
                    </div>
                  ))}
                </div>
                {/* The same words for every answer: a credit for this country alone would give Taiwan away. */}
                <div className="hint-notes">
                  <SourceNotes
                    source={
                      <>
                        <p><strong>Population and GDP</strong> · World Bank.</p>
                        {data.hints.TWN?.s === 'dgbas' && <p>For Taiwan we use its statistics agency (DGBAS).</p>}
                        <p>GDP is in current US dollars.</p>
                      </>
                    }
                  />
                </div>
              </>
            ) : game === 'exports' ? (
              <JobsPanel jobs={data.jobs[round.answer]} bare />
            ) : (
              <LandPanel data={data} id={round.answer} narrow={narrow} bare />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
