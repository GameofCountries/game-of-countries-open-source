import { useRef, useState } from 'react';
import { tight } from '../lib/format';
import { answerPool } from '../lib/model';
import { loadSolved } from '../lib/storage';
import type { Country, GameData, ProfileData, Round, WorldData } from '../lib/types';
import { Cmp, Flag, Notes, scrollBehavior } from './common';
import { NeighbourMap } from './NeighbourMap';
import { profileFigures, type Section } from './profile/figures';
import { exportsProfile } from './profile/exports';
import { electricityProfile } from './profile/electricity';

export function Profile({
  data,
  profile,
  retryProfile,
  world,
  round,
  byId,
  narrow,
}: {
  data: GameData;
  profile: ProfileData | null;
  retryProfile?: () => void;
  world: WorldData | null;
  round: Round;
  byId: Record<string, Country>;
  narrow: boolean;
}) {
  const [tab, setTab] = useState(0);
  const country = byId[round.answer];
  const trade = round.game === 'exports';
  const figures = profileFigures(data, profile, country);
  const { nameWithArticle } = figures;
  const { stats, statNote, highlights, sections, caveats } = trade
    ? exportsProfile(figures, byId, narrow)
    : electricityProfile(figures);

  // Phone: the tabs read row by row, three to a row, and each column holds a pair, top over bottom
  // (Top exports over Top imports; Electricity over Over time, All energy over Self-sufficiency, Carbon over Economy).
  // Desktop: the same pairs stand side by side, in the order pushed.
  const phoneOrder = trade ? ['Top exports', 'Exports to', 'People', 'Top imports', 'Imports from', 'Context'] : ['Electricity', 'All energy', 'Carbon', 'Over time', 'Self-sufficiency', 'Economy'];
  const phoneSections = phoneOrder.map((t) => sections.find((s) => s.tab === t)).filter((s): s is Section => !!s);
  const tabs = narrow ? phoneSections : sections;
  const cur = tabs[Math.min(tab, tabs.length - 1)];
  const lost = round.ended && !round.won;
  const tabCols = 3;
  const pagerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const secId = (t: string) => 'sec-' + t.toLowerCase().replace(/[^a-z]+/g, '-');
  // Switching section while deep in a long one: the new section starts just under the tabs.
  const goTo = (i: number, focus = false) => {
    setTab(i);
    if (focus) tabRefs.current[i]?.focus();
    requestAnimationFrame(() => {
      const el = pagerRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const stick = 58; // the sticky top bar's height on phones
      if (top < stick - 1) window.scrollTo({ top: window.scrollY + top - stick, behavior: scrollBehavior() });
    });
  };
  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    const n = tabs.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'ArrowDown' ? Math.min(i + tabCols, n - 1) : e.key === 'ArrowUp' ? Math.max(i - tabCols, 0) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    goTo(to, true);
  };
  const jump = (t: string) => document.getElementById(secId(t))?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  const toEnd = (e: React.MouseEvent) => {
    e.preventDefault();
    const end = document.getElementById('round-end');
    end?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    end?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  };
  // Free play: progress through all the countries of this challenge, shown at the moment of solving.
  const pool = round.mode === 'free' && round.won ? answerPool(data, round.game) : [];
  const solvedN = pool.length ? loadSolved(round.game).filter((id) => pool.includes(id)).length : 0;

  return (
    <article className="profile" id="profile">
      <header className={'pf-head ' + (lost ? 'pf-lost' : 'pf-won')}>
        {world && <NeighbourMap world={world} id={country.id} name={country.name} narrow={narrow} />}
        <div className="pf-title">
          <div className="pf-name">
            <Flag a2={country.a2} big label={`Flag of ${nameWithArticle}`} />
            <h2 className="serif" id="answer-heading" tabIndex={-1}>
              <span className="sr">{lost ? 'Not solved. The answer was ' : `Solved in ${round.guesses.length + 1}: `}</span>
              {country.name}
            </h2>
          </div>
          <div className="pf-meta">
            <span className={'pill pf-stamp ' + (lost ? 'pill-lost' : 'pill-won')} aria-hidden="true">
              {lost ? 'Not solved' : `Solved in ${round.guesses.length + 1}`}
            </span>
            <span className="small13 muted">
              {trade ? 'Exports' : 'Electricity mix'}
              {round.mode === 'daily' ? ` · Daily #${round.puzzle}` : ' · Free play'}
            </span>
            {pool.length > 0 && (
              <span className="small13 pf-progress num">
                {solvedN} of {pool.length} countries solved
              </span>
            )}
          </div>
        </div>
      </header>

      <a className="skip-inline" href="#round-end" onClick={toEnd}>
        Skip to the end of the profile
      </a>
      {/* Labels, values and ranks share rows so ranks stay aligned when a comparison opens. */}
      <div className={trade ? 'stats' : 'stats stats-power'}>
        {stats.map((t) => (
          <div key={t.k} className="stat">
            <div className="small muted">{t.k}</div>
            <div className="num serif stat-v">{typeof t.v === 'string' ? tight(t.v) : t.v}</div>
            <div>{t.cmp ? <Cmp {...t.cmp} /> : <span className="tiny muted">No data</span>}</div>
          </div>
        ))}
      </div>
      <Notes
        className="stat-note"
        items={[
          { label: 'About these figures', body: statNote },
          ...(caveats.length ? [{
            label: 'Data notes',
            warn: true,
            body: caveats.length === 1 ? <p>{caveats[0]}</p> : (
              <ul>
                {caveats.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            ),
          }] : []),
        ]}
      />

      <section className="pf-highlights">
        <h3 className="serif">What the data say</h3>
        <ul>
          {highlights.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </section>

      {!profile && (
        <div role="status" className="small muted">
          {retryProfile ? (
            <>
              Some country details could not be loaded.{' '}
              <button className="link inline-link" onClick={retryProfile}>Try again</button>
            </>
          ) : 'Loading the profile details…'}
        </div>
      )}

      {/* Desktop: an index of the sections, as jump links (not sticky). */}
      {!narrow && (
        <nav className="pf-index" aria-label="Profile sections">
          {sections.map((s) => (
            <button key={s.tab} type="button" onClick={() => jump(s.tab)}>
              {s.tab}
            </button>
          ))}
        </nav>
      )}

      <div className={'pager' + (narrow ? ' pager-folder' : '')} ref={pagerRef}>
        {narrow && (
          <div role="tablist" aria-label="Profile sections" className="ptabs" style={{ gridTemplateColumns: `repeat(${tabCols}, minmax(0,1fr))` }}>
            {tabs.map((s, i) => (
              <button
                key={s.tab}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                role="tab"
                id={'tab-' + secId(s.tab)}
                aria-selected={s === cur}
                aria-controls={secId(s.tab)}
                tabIndex={s === cur ? 0 : -1}
                className={'ptab' + (s === cur ? ' on' : '')}
                onClick={() => goTo(i)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {s.tab}
              </button>
            ))}
          </div>
        )}
        {/* Phone: only the chosen section, under its tab, in one frame with the tabs. Desktop: every section, in pairs. */}
        <div className={narrow ? 'pf-one' : 'pf-grid'}>
          {(narrow ? (cur ? [cur] : []) : sections).map((s) => (
            <section
              key={s.tab}
              id={secId(s.tab)}
              className={'pcard' + (narrow ? ' pcard-in' : '')}
              role={narrow ? 'tabpanel' : undefined}
              aria-labelledby={narrow ? 'tab-' + secId(s.tab) : undefined}
              aria-label={narrow ? undefined : s.tab}
            >
              {!narrow && <h3>{s.tab}</h3>}
              {s.node}
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
