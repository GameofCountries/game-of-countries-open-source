import { useEffect, useId, useRef, useState } from 'react';
import { GAME_ICONS, GAME_NAMES, MAX_GUESSES } from '../../lib/config';
import { accuracy } from '../../lib/compare';
import { GAMES } from '../GameMenu';
import { answerPool } from '../../lib/model';
import { dailyDateKey } from '../../lib/daily';
import { statisticsText } from '../../lib/download';
import { listAnd } from '../../lib/format';
import { score20, SOLVE_POINTS, UNUSED_GUESS_POINTS } from '../../lib/score';
import { applySave, recoverySave, countRounds, exportSave, dailyResult, loadCompare, loadFree, loadSolved, ownDailyResult, loadStats, parseSave, type SaveFile } from '../../lib/storage';
import type { Challenge, GameData, GameId, Mode, Round } from '../../lib/types';
import { DistChart, EveryoneDay, useShared } from '../SharedResults';
import { Caret, Icon, InfoMark, scrollBehavior, type IconName } from '../common';
import { Dialog } from './Dialog';

/** A switch with arrow keys inside (one Tab stop), used for the mode and the challenge. */
function Switch<T extends string>({ label, value, options, onChange, short }: { label: string; value: T; options: { v: T; label: string; cls?: string; icon: IconName }[]; onChange: (v: T) => void; short?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + options.length) % options.length;
    onChange(options[j].v);
    refs.current[j]?.focus();
  };
  return (
    <div className="seg-group stats-switch" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={o.v}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="radio"
          aria-checked={value === o.v}
          tabIndex={value === o.v ? 0 : -1}
          className={'seg big' + (o.cls ? ' ' + o.cls : '') + (value === o.v ? ' on' : '')}
          onClick={() => onChange(o.v)}
          onKeyDown={(e) => onKey(e, i)}
        >
          <Icon name={o.icon} size={18} /> {short && o.label.endsWith(' mix') ? (
            <span>
              {o.label.slice(0, -4)}
              <span className="seg-more"> mix</span>
            </span>
          ) : (
            o.label
          )}
        </button>
      ))}
    </div>
  );
}

const LOADED_KEY = 'goc:loaded';
/** Set just before the reload that follows loading saved statistics, so Statistics reopens and confirms it. */
// Carry recovery through the reload in this tab only. The dialog consumes it on open.
export function loadedNotice(): { rounds: number | null; before: SaveFile } | null {
  try {
    const notice = JSON.parse(window.sessionStorage.getItem(LOADED_KEY) ?? 'null');
    if (notice?.rounds !== null && !Number.isSafeInteger(notice?.rounds)) return null;
    const before = parseSave(JSON.stringify(notice.before));
    return before.ok ? { rounds: notice.rounds, before: before.file } : null;
  } catch {
    return null;
  }
}

export function StatsDialog({
  openBackup = false,
  data,
  game: initialGame,
  mode: initialMode,
  today,
  onClose,
  onNext,
}: {
  data: GameData;
  game: Challenge;
  mode: Mode;
  openBackup?: boolean;
  today: number;
  onClose: () => void;
  /** offered at the foot after a Free play round */
  onNext?: () => void;
}) {
  const [game, setGame] = useState<Challenge>(initialGame);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [moveOpen, setMoveOpen] = useState(openBackup);
  const [loaded, setLoaded] = useState(loadedNotice);
  const [undoFailed, setUndoFailed] = useState(false);
  const moveRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(LOADED_KEY);
    } catch {
      /* nothing to clear */
    }
  }, []);
  const showNext = onNext && mode === initialMode && game === initialGame;
  const openMove = () => {
    setMoveOpen(true);
    window.setTimeout(() => moveRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }), 0);
  };
  return (
    <Dialog
      title="Statistics"
      onClose={onClose}
      foot={
        <>
          {showNext && (
            <button
              className="btn-primary stats-next"
              aria-label={game === 'compare' ? 'Next question' : 'Next country'}
              onClick={() => {
                onClose();
                onNext();
              }}
            >
              Next<span>{game === 'compare' ? ' question' : ' country'}</span> →
            </button>
          )}
          <button className={showNext ? 'btn-outline' : 'btn-outline wide'} onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      {/* Keep backup and restore above the results so players can find them. */}
      <div ref={moveRef}>
        <SaveSection data={data} open={moveOpen} onToggle={setMoveOpen} onFailure={(before) => {
          setMoveOpen(false);
          setLoaded({ rounds: null, before });
        }} />
      </div>
      {loaded && (
        <div className="stats-loaded" role="status">
          {loaded.rounds === null ? 'The import failed. Restore your previous statistics now.' : `Loaded ${roundsWord(loaded.rounds)}. Wrong save?`}{' '} You can undo this until you close Statistics or reload.
          <div>
            <button className="btn-secondary" onClick={() => {
              if (applySave(loaded.before) === 'saved') {
                try { window.sessionStorage.removeItem(LOADED_KEY); } catch { /* storage unavailable */ }
                window.location.reload();
              }
              else setUndoFailed(true);
            }}>Undo import</button>
          </div>
          {undoFailed && <p role="alert">Could not restore your previous statistics. Check browser storage and retry before closing.</p>}
        </div>
      )}
      <div className="stats-switches">
        {today > 0 && game !== 'compare' && (
          <Switch
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { v: 'daily', label: 'Daily', cls: 'seg-daily', icon: 'daily' },
              { v: 'free', label: 'Free play', cls: 'seg-free', icon: 'free' },
            ]}
          />
        )}
        <Switch
          label="Challenge"
          value={game}
          onChange={(g) => { if (g === 'compare') setMode('free'); setGame(g); }}
          options={GAMES.map((g) => ({ v: g, label: GAME_NAMES[g], icon: GAME_ICONS[g] }))}
          short
        />
      </div>
      {game === 'compare'
        ? <CompareStats />
        : <CountryStats key={game} data={data} game={game} mode={mode} today={today} openMove={openMove} />}
    </Dialog>
  );
}

type StatTile = [string, string | number];

function StatTiles({ tiles }: { tiles: StatTile[] }) {
  return (
    <div className={'st-tiles n' + tiles.length}>
      {tiles.map(([label, value]) => (
        <div className="st-tile" key={label}>
          <span className="st-k">{label}</span>
          <strong className="num st-v">{value}</strong>
        </div>
      ))}
    </div>
  );
}

function CompareStats() {
  const s = loadCompare('free');
  const tiles: StatTile[] = [
    ['Played', s.played], ['Correct', s.correct], ['Accuracy', accuracy(s)],
    ['Win streak', s.streak],
    ['Best streak', s.best],
  ];
  return (
    <section className="stats-sec compare-stats">
      <h3 className="stats-h">Your overall results</h3>
      {s.played ? (
        <StatTiles tiles={tiles} />
      ) : <p className="small13 muted stats-empty">You haven’t answered a question in Free play yet.</p>}
      <p className="small13 muted">Your win streak counts correct picks in a row. A miss resets it to zero. Free play results stay in this browser.</p>
    </section>
  );
}

function CountryStats({ data, game, mode, today, openMove }: {
  data: GameData; game: GameId; mode: Mode; today: number; openMove: () => void;
}) {
  const shared = useShared(game);
  const waiting = mode === 'daily' && shared.state === 'loading';
  const s = loadStats(game, mode);
  const rows = [...s.dist.slice(0, MAX_GUESSES).map((n, i) => ({ k: i + 1, n })), { k: 0, n: s.played - s.won }];
  const score = score20(rows, s.played);
  const mine = dailyResult(game, today);
  // Not when the device clock is ahead of the server's day (just before midnight): its "yesterday" would be the
  // server's today, still being played.
  const hasYesterday = today > 1 && shared.state === 'ok' && today <= shared.data.today;
  const mineYesterday = ownDailyResult(game, today - 1);
  const free = loadFree(game);
  const latest = mode === 'daily' ? mine : free?.ended ? (free.won ? Math.min(free.guesses.length + 1, MAX_GUESSES) : 0) : null;
  const pool = mode === 'free' ? answerPool(data, game) : [];
  const solvedN = mode === 'free' ? loadSolved(game).filter((id) => pool.includes(id)).length : 0;
  const rate = s.played ? Math.round((s.won / s.played) * 100) + '%' : '0%';
  const tiles: StatTile[] = mode === 'daily' ? [
    ['Played', s.played], ['Solved', rate],
    ['Streak', s.lastPuzzle >= today - 1 ? s.streak : 0], ['Best streak', s.maxStreak],
  ] : [
    ['Played', s.played], ['Solve rate', rate], ['Countries solved', `${solvedN} of ${pool.length}`],
  ];
  return (
    <>
      <section className="stats-sec">
        <ResultsHeading score={score} mode={mode} />
        {s.played === 0 ? (
          <p className="small13 muted stats-empty">
            No {mode === 'daily' ? 'daily' : 'free play'} rounds finished in your browser yet.{' '}
            {countRounds() === 0 && (
              <>
                Played on another device?{' '}
                <button className="link inline-link" onClick={openMove}>
                  Load your statistics
                </button>
                .
              </>
            )}
          </p>
        ) : (
          <>
            <StatTiles tiles={tiles} />
            <DistChart
              caption="Your rounds by guesses needed"
              mark={latest}
              markLabel={mode === 'daily' ? 'Today' : 'Latest'}
              rows={rows.map(({ k, n }) => ({
                k,
                n,
                value: String(n),
                sr: `${k === 0 ? 'Not solved' : `${k} ${k === 1 ? 'guess' : 'guesses'}`}: ${n} ${n === 1 ? 'round' : 'rounds'}`,
              }))}
            />
          </>
        )}
      </section>
      {/* While everyone's results load, one line stands in for both sections and nothing is drawn under
          it, so the arriving results are added below what is on screen instead of pushing it around. */}
      {mode === 'daily' && waiting ? (
        <p className="small13 muted stats-wait" role="status">
          Loading everyone’s results…
        </p>
      ) : mode === 'daily' ? (
        <>
          {/* Yesterday's panel: from puzzle 2 on, and only once the results have loaded,
              so a failed request is reported once, under today. */}
          <EveryoneDay shared={shared} puzzle={today} mine={mine} when="today" note={!hasYesterday} />
          {hasYesterday && <EveryoneDay shared={shared} puzzle={today - 1} mine={mineYesterday} when="yesterday" note />}
        </>
      ) : (
        <p className="small13 muted">Free play is practice: it is not part of everyone’s results.</p>
      )}
    </>
  );
}

const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const roundsWord = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`;

function ResultsHeading({ score, mode }: { score: ReturnType<typeof score20>; mode: Mode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const title = <h3 className="stats-h">Your overall results</h3>;
  if (!score) return title;

  return (
    <>
      <div className="stats-head">
        {title}
        <button
          type="button"
          className="score-tap"
          aria-label={`Your score: ${score.average} out of 20. How it is counted`}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <InfoMark />
          <span className="num score-fig">
            {score.average}<span>/20</span>
          </span>
        </button>
      </div>
      <div id={id} className="note-body" hidden={!open}>
        <p>
          Solving a round earns {SOLVE_POINTS} points plus {UNUSED_GUESS_POINTS} for each unused guess.
          That gives you 20 points on the first guess and {SOLVE_POINTS} on the last.{' '}
          {mode === 'free' ? 'Unsolved rounds, including those you give up or skip, score 0.' : 'Unsolved rounds score 0.'} Tips do not affect your score.
        </p>
        <p>
          You earned {score.points} points in {roundsWord(score.rounds)}
          {score.rounds > 1 && ` (${listAnd(score.terms.map(({ count, points }) => `${count} at ${points}`))})`}.
          Your average is <span className="num score-sum">{score.points} ÷ {score.rounds} = {score.average}</span>.
        </p>
      </div>
    </>
  );
}

/** Moving statistics to another device: folded, since it is needed rarely. Loading replaces everything. */
function SaveSection({ data, open, onToggle, onFailure }: {
  data: GameData;
  open: boolean;
  onToggle: (open: boolean) => void;
  onFailure: (before: SaveFile) => void;
}) {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pending, setPending] = useState<{
    file: SaveFile;
    rounds: number;
  } | null>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement | null>(null);
  const readId = useRef(0);
  const discard = () => {
    readId.current++;
    setPending(null);
    say('');
  };

  const say = (m: string, isErr = false) => {
    setMsg(isErr ? '' : m);
    setErr(isErr ? m : '');
  };
  const json = () => statisticsText(exportSave());
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([json()], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `game-of-countries-stats-${dailyDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say('File saved. If nothing downloaded, use Copy as text instead.');
    } catch {
      say('This browser blocked the download. Use Copy as text instead.', true);
    }
  };
  const copy = () =>
    navigator.clipboard
      .writeText(json())
      .then(() => say('Copied. Paste it into a note or a message to yourself.'))
      .catch(() => say('This browser blocked copying. Use Save to file instead.', true));
  const check = (t: string, from: 'file' | 'text') => {
    const r = parseSave(t);
    const countries = new Set(data.countries.map((c) => c.id));
    const valid = r.ok && Object.entries(r.file.data).every(([key, value]) => {
      if (key === 'compare:free') return data.compare.some((q) => q.id === (value as { id: string }).id);
      if (!/^(daily|free):/.test(key)) return true;
      const round = value as Round;
      return answerPool(data, round.game).includes(round.answer) && round.guesses.every((id) => countries.has(id));
    });
    if (r.ok && valid && Object.keys(r.file.data).length > 0) {
      setPending({ file: r.file, rounds: r.rounds });
      say('');
    } else {
      setPending(null);
      say(
        !r.ok && r.error.includes('newer version')
          ? `This ${from} comes from a newer version of the game. Reload this page, then try again.`
          : `This ${from} isn’t a Game of Countries save, or part of it is missing or changed. On the other device, use Save to file or Copy as text again, then load all of it.`,
        true,
      );
    }
  };
  const onFile = (f: File | undefined) => {
    discard();
    if (!f) return;
    if (input.current) input.current.value = '';
    if (f.size > 1_000_000) return say('This file is too large to be a Game of Countries save.', true);
    const id = readId.current;
    f.text().then(
      (t) => { if (id === readId.current) check(t, 'file'); },
      () => { if (id === readId.current) say('The file could not be read. Try Paste text instead.', true); },
    );
  };
  const replace = () => {
    if (!pending) return;
    let before: SaveFile;
    try {
      before = recoverySave();
      window.sessionStorage.setItem(LOADED_KEY, JSON.stringify({ rounds: pending.rounds, before }));
    } catch {
      return say('Could not make a safety copy in this tab. Your statistics have not changed. Check browser storage and try again.', true);
    }
    const result = applySave(pending.file);
    if (result === 'saved') {
      window.location.reload();
    } else if (result === 'incomplete') {
      discard();
      onFailure(before);
      try {
        window.sessionStorage.setItem(LOADED_KEY, JSON.stringify({ rounds: null, before }));
      } catch {
        // The dialog also holds the recovery copy in memory.
      }
    } else {
      try {
        window.sessionStorage.removeItem(LOADED_KEY);
      } catch {
        // Keep the recovery copy if storage is no longer available.
      }
      say('Could not load the save. Keep your backup and check your statistics before playing.', true);
    }
  };
  const when = pending?.file.exported ? new Date(pending.file.exported) : null;
  const current = countRounds();

  return (
    <section className="move-sec">
      <button type="button" className="note-tap move-tap" aria-expanded={open} aria-controls="move-body" onClick={() => onToggle(!open)}>
        Back up or restore your statistics
        <Caret open={open} />
      </button>
      <div id="move-body" className="move-body" hidden={!open}>
        <p className="small muted">
          Your statistics stay in this browser, with no account. Clearing site data deletes them. Save them here and load them on another device. The backup covers all three challenges. If past results are missing, you can edit a copy of your save file and load it back into the game.
        </p>
        <div className="save-actions">
          <button className="btn-secondary" onClick={download}>
            Save to file
          </button>
          <button className="btn-secondary" onClick={copy}>
            Copy as text
          </button>
          <button className="btn-secondary" onClick={() => { discard(); input.current?.click(); }}>
            Load from file
          </button>
          <button className="btn-secondary" onClick={() => { discard(); setPasting((p) => !p); }} aria-expanded={pasting}>
            Paste text
          </button>
          <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        {pasting && (
          <div className="save-paste">
            <textarea value={text} onChange={(e) => { discard(); setText(e.target.value); }} rows={4} placeholder="Paste the copied text here" aria-label="Copied statistics" />
            <button className="btn-secondary" onClick={() => { discard(); check(text, 'text'); }} disabled={!text.trim()}>
              Check
            </button>
          </div>
        )}
        {pending && (
          <div className="save-confirm">
            <p className="small">
              This browser holds {roundsWord(current)}. The save holds {roundsWord(pending.rounds)}
              {when && !Number.isNaN(when.getTime()) ? `, saved ${fmtDate(when)}` : ''}. Loading replaces your game progress and preferences here. You can undo it immediately in Statistics.
            </p>
            {pending.rounds < current && (
              <p className="small save-caution">
                The save has fewer rounds than your browser: {roundsWord(current - pending.rounds)} would be lost.
              </p>
            )}
            <div className="save-actions">
              <button className="btn-primary" onClick={replace}>
                Replace my statistics
              </button>
              <button className="btn-secondary" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <p className="small save-error" role="alert">
          {err}
        </p>
        <p className="small muted save-msg" role="status">
          {msg}
        </p>
      </div>
    </section>
  );
}
