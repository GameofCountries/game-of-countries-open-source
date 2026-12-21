import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { compassWords } from '../lib/geo';
import { km, pct, money } from '../lib/format';
import { catTotals, feedback, outcomeText, outOfGuesses, powerShares } from '../lib/model';
import { exact, search, type Match } from '../lib/search';
import type { Country, GameData, GameId, Round } from '../lib/types';
import { Arrow, Flag, MissMark, scrollBehavior } from './common';
import { MAX_GUESSES } from '../lib/config';
import { loadPref, savePref } from '../lib/storage';

/** How many rounds show the longer explanation of the distance and the arrow under the first miss. */
const MISS_TIPS = 3;

function MiniBar({ data, game, id }: { data: GameData; game: GameId; id: string }) {
  if (game === 'exports') {
    const g = data.exports[id]?.g;
    if (!g) return <div className="small muted">No goods data for this country.</div>;
    const t = catTotals(g);
    const [top, second] = t;
    const all = t.map((x) => `${x.label} ${pct((x.v / g.t) * 100)}`).join(', ');
    return (
      <>
        <div className="mini" role="img" aria-label={`Goods by category: ${all}`} title={all}>
          {t.map((x) => (
            <div key={x.key} style={{ flex: `0 0 ${Math.max(0, (x.v / g.t) * 100 - 0.2).toFixed(2)}%`, background: x.bg }} />
          ))}
        </div>
        <div className="small muted">
          Their goods: mostly {top.label.toLowerCase()} ({pct((top.v / g.t) * 100)})
          {second && second.v / g.t >= 0.1 ? `, then ${second.label.toLowerCase()} (${pct((second.v / g.t) * 100)})` : ''}, {money(g.t)} in total
        </div>
      </>
    );
  }
  const p = data.power[id];
  if (!p) return <div className="small muted">No electricity data for this country.</div>;
  const s = powerShares(p);
  const [top, second] = [...s].sort((a, b) => b.share - a.share);
  const all = s.map((x) => `${x.label} ${pct(x.share)}`).join(', ');
  return (
    <>
      <div className="mini" role="img" aria-label={`Electricity by source: ${all}`} title={all}>
        {s.map((x) => (
          <div key={x.key} style={{ flex: `0 0 ${Math.max(0, x.share - 0.2).toFixed(2)}%`, background: x.bg }} />
        ))}
      </div>
      <div className="small muted">
        Their electricity: mostly {top.label.toLowerCase()} ({pct(top.share)})
        {second && second.share >= 10 ? `, then ${second.label.toLowerCase()} (${pct(second.share)})` : ''}
      </div>
    </>
  );
}

/** Under the guess box after a miss: says plainly that it was wrong, and what the distance and the arrow tell. */
function MissNote({ name, f, tip, left }: { name: string; f: ReturnType<typeof feedback>; tip: boolean; left: number }) {
  const far = Number.isFinite(f.km);
  return (
    <div className="miss-note">
      <div className="miss-line">
        <MissMark />
        <span className="miss-text">
          <strong>Not {name}.</strong>{' '}
          {far ? (
            <>
              The answer is <b className="num nowrap">{km(f.km)}</b> away, to the {compassWords(f.dir)}.
            </>
          ) : (
            'No distance for this country.'
          )}
        </span>
        {far && (
          <span className="row-dir miss-dir" aria-hidden="true">
            <Arrow deg={f.bearing} size={22} />
          </span>
        )}
      </div>
      {tip && (
        <p className="miss-tip small13">
          Each wrong guess shows how far the answer is and which way to go. Aim the next guess with them! {left}{' '}
          {left === 1 ? 'guess' : 'guesses'} left.
        </p>
      )}
    </div>
  );
}

/** Free play: give up and see the answer, after one confirming step. */
export function GiveUp({ onGiveUp, className }: { onGiveUp: () => void; className?: string }) {
  const [ask, setAsk] = useState(false);
  const lossNote = useId();
  const yesRef = useRef<HTMLButtonElement>(null);
  const askRef = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (ask) yesRef.current?.focus();
    else if (asked.current) askRef.current?.focus();
    asked.current = ask;
  }, [ask]);
  return (
    <div className={'giveup' + (className ? ' ' + className : '')}>
      {ask ? (
        <span className="giveup-ask small13" role="group" aria-label="Give up">
          <span>Show the answer?</span>
          <span id={lossNote} className="small muted">Giving up counts as a loss in your statistics.</span>
          <button ref={yesRef} className="link small13" aria-describedby={lossNote} onClick={onGiveUp}>
            Yes, show it
          </button>
          <button className="link small13" onClick={() => setAsk(false)}>
            Keep playing
          </button>
        </span>
      ) : (
        <button ref={askRef} className="link small13" onClick={() => setAsk(true)}>
          Give up and show the answer
        </button>
      )}
    </div>
  );
}

export function GuessPanel({
  data,
  round,
  byId,
  picked,
  setPicked,
  onGuess,
  map,
  onGiveUp,
}: {
  data: GameData;
  round: Round;
  byId: Record<string, Country>;
  picked: string | null;
  setPicked: (id: string | null) => void;
  onGuess: (id: string) => void;
  map: ReactNode;
  /** Desktop, free play: Give up sits in the panel, under the guess box. */
  onGiveUp?: () => void;
}) {
  // Phones and tablets have no Enter key to mention.
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [said, setSaid] = useState('');
  const [listMax, setListMax] = useState<number | undefined>(undefined);
  // Explain distance and direction on the first miss while a player is learning.
  const [tipFor, setTipFor] = useState('');
  // The newest row is marked for a moment when it is added, not when a saved round is opened.
  const [freshRow, setFreshRow] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // After the 6th miss the guess box goes away: focus moves to "Show the answer" instead of the page.
  const out = outOfGuesses(round);
  // Only when the sixth miss happens in this round, and without scrolling: switching back to a round whose
  // guesses are used up does not move the page.
  const last = useRef({ key: round.mode + round.game + round.answer, n: round.guesses.length });
  useEffect(() => {
    const key = round.mode + round.game + round.answer;
    // The choice itself is the docked bar: focus its "Show the answer".
    if (out && key === last.current.key && round.guesses.length > last.current.n) document.getElementById('dock-reveal')?.focus({ preventScroll: true });
    last.current = { key, n: round.guesses.length };
  }, [out, round.mode, round.game, round.answer, round.guesses.length]);

  const list = data.countries;
  const lastMiss = !round.ended && round.guesses.length > 0 ? round.guesses[round.guesses.length - 1] : null;
  const answer = byId[round.answer];
  const matches: Match[] = useMemo(() => (open ? search(q, list) : []), [open, q, list]);
  const noMatches = open && q.trim() !== '' && !matches.length;
  const pickC = picked ? byId[picked] : null;
  // A pick made on the map shows its name in the box.
  useEffect(() => {
    if (picked && exact(q, list)?.id !== picked) {
      setQ(byId[picked]?.name ?? '');
      setStatus('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  const choose = (c: Country) => {
    setPicked(c.id);
    setQ(c.name);
    setOpen(false);
    setStatus('');
  };
  const submit = () => {
    if (!picked) {
      setStatus('Choose a country from the list or on the map first.');
      return;
    }
    if (round.guesses.includes(picked)) {
      setStatus(`You already guessed ${byId[picked].name}.`);
      return;
    }
    // Tell screen readers what the miss showed (a win moves focus to the answer instead).
    if (picked !== round.answer) {
      const f = feedback(byId[picked], answer);
      const left = MAX_GUESSES - round.guesses.length - 1;
      setSaid(`${byId[picked].name}: not it. ${Number.isFinite(f.km) ? km(f.km) + ', ' : ''}go ${compassWords(f.dir)}. ${left} ${left === 1 ? 'guess' : 'guesses'} left.`);
      setFreshRow(picked);
      const shown = loadPref<number>('missTips', 0);
      if (round.guesses.length === 0 && shown < MISS_TIPS) {
        setTipFor(round.mode + round.game + round.answer);
        savePref('missTips', shown + 1);
      }
    }
    onGuess(picked);
    setQ('');
    setOpen(false);
    setStatus('');
  };
  // An exact alias (e.g. UK) may follow another country's name in the list.
  const hiIdx = Math.max(0, hi !== null && hi < matches.length ? hi : matches.findIndex((m) => m.c.id === picked));
  useEffect(() => {
    if (!matches.length) return;
    const option = document.getElementById(`opt-${hiIdx}`);
    if (hi !== null) option?.scrollIntoView({ block: 'nearest' });
    else if (option?.parentElement) option.parentElement.scrollTop = option.offsetTop;
  }, [hi, hiIdx, matches]);

  // Phone: the on-screen keyboard covers the lower half of the screen. Bring the box to the top of
  // what stays visible and size the suggestion list to the space between the box and the keyboard.
  const narrow = () => window.matchMedia('(max-width: 559px)').matches;
  const fitList = () => {
    const el = inputRef.current;
    const vv = window.visualViewport;
    if (!el || !vv || !narrow()) return setListMax(undefined);
    const bottom = el.getBoundingClientRect().bottom;
    setListMax(Math.max(132, Math.min(320, vv.offsetTop + vv.height - bottom - 12)));
  };
  const toTop = () => {
    if (!narrow()) return;
    window.setTimeout(() => {
      inputRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
      window.setTimeout(fitList, 350);
    }, 250);
  };
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !open) return;
    vv.addEventListener('resize', fitList);
    vv.addEventListener('scroll', fitList);
    return () => {
      vv.removeEventListener('resize', fitList);
      vv.removeEventListener('scroll', fitList);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const guessing = !round.ended && !out;
  const latestAboveMap = guessing && round.guesses.length > 0;
  const rowsKey = (
    <div className="rows-key small13" aria-hidden="true">
      <span>Guesses</span>
      <span>Distance · way to the answer</span>
    </div>
  );
  const missRow = (id: string, i: number) => {
    const c = byId[id];
    const f = feedback(c, answer);
    return (
      <li key={id} className={'row row-miss' + (id === freshRow ? ' row-fresh' : '')}>
        <div className="row-head">
          <span className="row-no num" aria-hidden="true">
            {i + 1}
          </span>
          <span className="sr">Wrong: </span>
          <Flag a2={c.a2} />
          <span className="row-name">{c.name}</span>
          <span className="num">{Number.isFinite(f.km) ? km(f.km) : '–'}</span>
          <span className="row-dir" title={`Go ${compassWords(f.dir)}`}>
            <Arrow deg={f.bearing} />
            <span className="dir">{f.dir}</span>
            <span className="sr">go {compassWords(f.dir)}</span>
          </span>
        </div>
        <MiniBar data={data} game={round.game} id={id} />
      </li>
    );
  };

  return (
    <aside className="card guesses" aria-label="Your guesses" tabIndex={-1}>
      <div className="panel-head">
        <h2 className="serif h2">Your guesses</h2>
        <span className="num small13">{outcomeText(round)}</span>
      </div>

      {out && (
        <div className="out-of-guesses" role="status">
          <div className="small">
            <strong>All 6 guesses used.</strong> Show the answer and its profile, or move to the next country without seeing it.
          </div>
        </div>
      )}
      {guessing && (
        <>
          <form
            className="guess-row"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="combo">
              <label htmlFor="guess-input" className="sr">
                Country name
              </label>
              {pickC && (
                <span className="combo-flag">
                  <Flag a2={pickC.a2} />
                </span>
              )}
              <input
                id="guess-input"
                role="combobox"
                aria-expanded={matches.length > 0}
                aria-controls={matches.length ? 'guess-list' : undefined}
                aria-autocomplete="list"
                aria-activedescendant={matches.length ? `opt-${hiIdx}` : undefined}
                value={q}
                placeholder="Type a country"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                style={{ paddingLeft: pickC ? 42 : 12, borderColor: pickC ? 'var(--goc-correct)' : 'var(--goc-input-border)' }}
                onChange={(e) => {
                  const v = e.target.value;
                  const ex = exact(v, list);
                  setQ(v);
                  setPicked(ex ? ex.id : null);
                  setOpen(true);
                  setHi(null);
                  setStatus('');
                }}
                ref={inputRef}
                onFocus={() => {
                  if (q && !picked) setOpen(true);
                  toTop();
                }}
                onBlur={() => setOpen(false)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setOpen(true);
                    setHi(Math.min(hiIdx + 1, Math.max(0, matches.length - 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHi(Math.max(hiIdx - 1, 0));
                  } else if (e.key === 'Escape') {
                    setOpen(false);
                  } else if (e.key === 'Enter' && !picked && q.trim() === '') {
                    // A habitual second Enter after a guess: nothing to say.
                    e.preventDefault();
                  } else if (e.key === 'Enter' && open && matches.length && matches[hiIdx].c.id !== picked) {
                    e.preventDefault();
                    choose(matches[hiIdx].c);
                  }
                }}
              />
              {pickC && (
                <svg className="tick" width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--goc-correct)' }} strokeWidth="3" role="img" aria-label="Country recognised">
                  <path d="M5 12l5 5 9-10" />
                </svg>
              )}
              {matches.length > 0 && (
                <div id="guess-list" role="listbox" aria-label="Country suggestions" className="options" style={listMax ? { maxHeight: listMax } : undefined}>
                  {matches.map((m, i) => (
                    <button
                      type="button"
                      id={`opt-${i}`}
                      key={m.c.id}
                      role="option"
                      tabIndex={-1}
                      aria-selected={i === hiIdx}
                      className={'opt' + (i === hiIdx ? ' active' : '')}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        choose(m.c);
                      }}
                    >
                      <Flag a2={m.c.a2} />
                      <span className="grow">
                        {m.c.name}
                        {m.alias && <span className="opt-alias">matches “{m.alias}”</span>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div role="status" className={noMatches ? 'options opt-none' : 'sr'}>
                {noMatches && 'No country matches. Check the spelling.'}
              </div>
            </div>
            {/* Pressable while greyed, so a press can say why nothing happened. */}
            <button type="submit" className="btn-primary" aria-disabled={!pickC}>
              Guess
            </button>
          </form>
          <div className="status" style={{ color: status ? 'var(--goc-wrong)' : 'var(--goc-correct)' }} aria-live="polite">
            {status || (pickC ? `${pickC.name} recognised. ${touch ? 'Tap Guess.' : 'Press Guess or Enter.'}` : '')}
          </div>
          {lastMiss && (
            <MissNote
              name={byId[lastMiss].name}
              f={feedback(byId[lastMiss], answer)}
              tip={tipFor === round.mode + round.game + round.answer && round.guesses.length === 1}
              left={MAX_GUESSES - round.guesses.length}
            />
          )}
          {latestAboveMap && (
            <>
              {rowsKey}
              <ol className="rows rows-latest" start={round.guesses.length}>
                {missRow(round.guesses[round.guesses.length - 1], round.guesses.length - 1)}
              </ol>
            </>
          )}
          {map}
        </>
      )}

      <div className="sr" aria-live="polite">
        {said}
      </div>
      {/* During play the latest miss sits above the map. Keep the remaining guesses in reverse order. */}
      {round.guesses.length > 0 && !latestAboveMap && rowsKey}
      <ol className="rows" reversed start={latestAboveMap ? round.guesses.length - 1 : undefined}>
        {round.ended && round.won && (
          <li className="row row-win">
            <div className="row-head">
              <span className="row-no num" aria-hidden="true">
                {round.guesses.length + 1}
              </span>
              <Flag a2={answer.a2} />
              <span className="row-name">{answer.name}</span>
              <span className="win">Correct</span>
            </div>
          </li>
        )}
        {round.guesses
          .map((id, i) => [id, i] as const)
          .reverse()
          .slice(latestAboveMap ? 1 : 0)
          .map(([id, i]) => missRow(id, i))}
      </ol>
      {/* Desktop, free play: Give up at the foot of the panel, out of the reading path. */}
      {onGiveUp && guessing && <GiveUp key={round.answer} onGiveUp={onGiveUp} className="giveup-panel" />}
    </aside>
  );
}
