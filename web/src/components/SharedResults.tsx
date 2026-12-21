import { hosted } from '../lib/config';
import { useEffect, useId, useState } from 'react';
import { afterSend, fetchDaily, summarise, type SharedDaily } from '../lib/shared';
import type { GameId } from '../lib/types';
import { CloseMark, Fold, MissMark } from './common';

const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export type SharedState = { state: 'loading' } | { state: 'error' } | { state: 'ok'; data: SharedDaily };

/** Everyone's results for one challenge. The request starts when Statistics opens; it waits only while the
 *  player's own result is still being sent, so that result is counted. */
export function useShared(game: GameId): SharedState {
  const [s, setS] = useState<SharedState>({ state: 'loading' });
  useEffect(() => {
    if (!hosted) return;
    let live = true;
    setS({ state: 'loading' });
    afterSend()
      .then(() => (live ? fetchDaily(game) : null))
      .then((x) => live && setS(x ? { state: 'ok', data: x } : { state: 'error' }));
    return () => {
      live = false;
    };
  }, [game]);
  return s;
}

/** The drawn "not solved" mark, so it matches the figures on every device (the fonts have no ✕). */
export function NotSolvedMark() {
  return (
    <span className="ns-mark" aria-hidden="true">
      <CloseMark />
    </span>
  );
}

export function ResultMark({ correct }: { correct: boolean }) {
  if (!correct) return <MissMark size={16} />;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M2 8l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
    </svg>
  );
}

export interface DistRow {
  /** guesses used (1..6) or 0 for not solved */
  k: number;
  n: number;
  /** the figure printed after the bar */
  value: string;
  /** what a screen reader hears for the row */
  sr: string;
}

/**
 * A guess-distribution chart: one row per number of guesses, then "not solved". Bars are scaled to the
 * largest row. The personal result shares its colour and tag with Compare. A label distinguishes
 * lists that share a visible caption for screen readers.
 */
export function DistChart({ caption, label, rows, mark, markLabel }: { caption: string; label?: string; rows: DistRow[]; mark?: number | null; markLabel?: string }) {
  const id = useId();
  const mx = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="dist-block">
      <p className="dist-cap" id={id}>
        {caption}
      </p>
      <ul className="dist" {...(label ? { 'aria-label': label } : { 'aria-labelledby': id })}>
        {rows.map((r) => {
          const mine = mark != null && mark === r.k;
          return (
            <li key={r.k} className={'dist-row' + (mine ? ' mine' : '') + (r.k === 0 ? ' unsolved' : '') + (r.n ? '' : ' zero')}>
              <span className="dist-k num" aria-hidden="true">
                {r.k === 0 ? <NotSolvedMark /> : r.k}
              </span>
              <span className="dist-track" aria-hidden="true">
                <span className="dist-bar" style={{ '--w': r.n / mx } as React.CSSProperties} />
                <span className="dist-v num">{r.value}</span>
                {mine && markLabel && (
                  <b className="result-tag">{markLabel}<ResultMark correct={r.k !== 0} /></b>
                )}
              </span>
              <span className="sr-only">
                {r.sr}
                {mine && markLabel ? `. ${markLabel === 'You' ? 'Your result' : markLabel}.` : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const guessWord = (k: number) => (k === 0 ? 'Not solved' : `Solved in ${k} ${k === 1 ? 'guess' : 'guesses'}`);

/** Everyone's results for one daily (today's or yesterday's), with the player's own row tagged "You" once they
 *  have played it. Both panels omit the answer. */
export function EveryoneDay({ shared, puzzle, mine, when, note = false }: { shared: SharedState; puzzle: number; mine: number | null; when: 'today' | 'yesterday'; note?: boolean }) {
  const head = (n?: number) => (
    <h3 className="stats-h">
      Everyone {when}
      {n ? ` · ${n} ${n === 1 ? 'player' : 'players'}` : ''}
    </h3>
  );
  if (shared.state === 'loading')
    return (
      <section className="stats-sec everyone loading" aria-busy="true">
        {head()}
        <p className="small13 muted">Loading everyone’s results…</p>
      </section>
    );
  if (shared.state === 'error')
    return (
      <section className="stats-sec everyone">
        {head()}
        <p className="small13 muted">Everyone’s results could not be loaded just now. Close Statistics and open it again to retry.</p>
      </section>
    );
  const s = summarise(puzzle, shared.data.days[puzzle]);
  return (
    <section className="stats-sec everyone">
      {head(s.players)}
      {s.players === 0 ? (
        <p className="small13 muted">{when === 'today' ? 'Nobody has finished today’s daily yet.' : 'Nobody finished yesterday’s daily.'}</p>
      ) : (
        <DistChart
          caption="Share of players by guesses needed"
          label={`Everyone ${when}: share of players by guesses needed`}
          mark={mine}
          markLabel="You"
          rows={[...s.dist.map((n, i) => ({ k: i + 1, n })), { k: 0, n: s.players - s.solved }].map(({ k, n }) => ({
            k,
            n,
            value: `${pc(n, s.players)}%`,
            sr: `${guessWord(k)}: ${pc(n, s.players)}% of players`,
          }))}
        />
      )}
      {/* The note applies to both panels and appears below the last one. */}
      {note && (
        <Fold label="About these counts">
          <p>Anonymous: one result per browser per daily, with no account, cookie or IP address kept. Anyone can send a result, so treat the figures as indicative.</p>
        </Fold>
      )}
    </section>
  );
}
