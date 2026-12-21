import { useLayoutEffect, useRef } from 'react';
import { accuracy, type CompareProgress } from '../lib/compare';
import { isCompareTemporary } from '../lib/storage';
import type { Comparison, Country } from '../lib/types';
import { ResultMark } from './SharedResults';
import { Flag, SourceNotes } from './common';

// Only move a short viewport as far as necessary. Keep both cards above the fact.
// On very short screens expose the cards first and leave the rest scrollable.
function revealComparison(pair: HTMLElement) {
  const top = (document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0) + 10;
  const dock = document.querySelector('.round-dock')?.getBoundingClientRect();
  const bottom = Math.min(dock?.top ?? window.innerHeight, window.innerHeight) - 10;
  const cards = pair.getBoundingClientRect();
  const fact = document.querySelector('.compare-reveal p')?.getBoundingClientRect();
  const results = document.querySelector('.compare-results')?.getBoundingClientRect();
  if (!fact || !results) return;
  // Keep the source and score together whenever the whole reveal fits.
  const full = Math.max(results.bottom, fact.bottom);
  const end = full - cards.top <= bottom - top ? full : fact.bottom;
  let offset = Math.min(cards.top - top, Math.max(0, end - bottom));
  // Align to a whole question or to the cards instead of clipping the help row.
  const question = document.getElementById('compare-question')?.getBoundingClientRect();
  if (offset > 0 && question) {
    if (question.top - offset >= top) offset = question.top - top;
    else if (question.bottom - offset > top) offset = cards.top - top;
  }
  if (offset) window.scrollBy(0, offset);
}

export function Compare({ question, pick, progress, byId, answer, onHelp }: {
  question: Comparison; pick: number | null; progress: CompareProgress;
  byId: Record<string, Country>; answer: (i: number) => void; onHelp: () => void;
}) {
  const finished = pick !== null;
  const previous = useRef({ id: question.id, pick });
  useLayoutEffect(() => {
    if (previous.current.id !== question.id || previous.current.pick !== pick) {
      const heading = document.getElementById(finished ? 'answer-heading' : 'compare-question');
      heading?.focus({ preventScroll: true });
      if (finished && heading) revealComparison(heading);
    }
    previous.current = { id: question.id, pick };
  }, [question.id, pick, finished]);

  useLayoutEffect(() => {
    if (!finished) return;
    const landscape = window.matchMedia('(orientation: landscape)');
    const rotate = () => {
      const pair = document.getElementById('answer-heading');
      // Refit a visible reveal without pulling a reader back from notes or a dialog.
      if (!pair || pair.closest('[inert]')) return;
      const cards = pair.getBoundingClientRect();
      const top = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0;
      if (cards.top >= top && cards.top < window.innerHeight) revealComparison(pair);
    };
    landscape.addEventListener('change', rotate);
    return () => landscape.removeEventListener('change', rotate);
  }, [finished]);

  return (
    <article className="comparison gg-free">
      <div className="qrow">
        <button className="howto-btn" onClick={onHelp}>
          <span className="howto-q" aria-hidden="true">?</span> How to play
        </button>
        <p className="compare-date muted">{question.period} data{!finished && ' · First pick counts'}</p>
      </div>
      <h1 className="question" tabIndex={-1} id="compare-question">{question.question}</h1>
      <div className="compare-pair" {...(finished && {
        id: 'answer-heading', tabIndex: -1, role: 'group',
        'aria-label': [
          question.options[pick].iso3 === question.answer ? 'Correct!' : 'Incorrect.',
          'You picked ' + byId[question.options[pick].iso3].name + '.',
          'The answer is ' + byId[question.answer].name + '.',
          question.options.map((o) => byId[o.iso3].name + ' ' + o.display).join(', ') + '.',
        ].join(' '),
      })}>
        {question.options.map(({ iso3, display }, i) => {
          const country = byId[iso3];
          const winner = iso3 === question.answer;
          const selected = pick === i;
          const label = <><Flag big a2={country.a2} /><span className="compare-name">{country.name}</span></>;
          return finished ? (
            <div key={iso3} className={'compare-option card' + (selected ? (winner ? ' winner' : ' missed') : '')}>
              {label}
              <strong className="num">{display}</strong>
              <span className={'compare-tag' + (winner ? ' correct' : '')}>
                {(winner || selected) && <ResultMark correct={winner} />}
                {selected && winner && <span><span className="pick-prefix">Your pick · </span>Correct</span>}
                {selected && !winner && 'Your pick'}
                {!selected && winner && 'Correct answer'}
              </span>
            </div>
          ) : (
            <button key={iso3} onClick={() => answer(i)} className="compare-option card">{label}</button>
          );
        })}
      </div>
      {finished && (
        <div className="compare-details">
          <div className="compare-reveal">
            <p>{question.explanation}</p>
            {isCompareTemporary('free') && (
              <p className="warn-text" role="status">This pick is only saved in this tab. Back it up in Statistics before reloading or closing the tab.</p>
            )}
            <SourceNotes
              key={question.id}
              source={question.sources.map(([measure, credit]) => (
                <p key={measure}><strong>{measure}</strong> · {credit}</p>
              ))}
            >
              {(question.notes.length > 0 || !!question.products?.length) && <>
                {question.notes.map((note) => <p key={note}>{note}</p>)}
                {question.products && <>
                  <p>The Harmonized System (HS) gives each product group a code.</p>
                  <ul>
                    {question.products.map(([code, label]) => (
                      <li key={code}>{label} <span className="nowrap">(HS {code})</span></li>
                    ))}
                  </ul>
                </>}
              </>}
            </SourceNotes>
          </div>
          <dl className="compare-results compare-tally">
            <div>
              <dt className="st-k">Correct</dt>
              <dd className={progress.played >= 1000 ? 'num long-score' : 'num'}>
                {progress.correct} <span>of</span> {progress.played}
              </dd>
            </div>
            <div>
              <dt className="st-k">Accuracy</dt>
              <dd className="num">{accuracy(progress)}</dd>
            </div>
            <div>
              <dt className="st-k">Win streak</dt>
              <dd className="num">{progress.streak}</dd>
            </div>
            <div>
              <dt className="st-k">Best streak</dt>
              <dd className="num">{progress.best}</dd>
            </div>
          </dl>
        </div>
      )}
    </article>
  );
}
