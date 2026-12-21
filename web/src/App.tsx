import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DomainMove } from './components/DomainMove';
import { ExportsClue } from './components/ExportsClue';
import { PowerClue } from './components/PowerClue';
import { Tips } from './components/Tips';
import { scrollBehavior, useNarrow } from './components/common';
import { WorldMap } from './components/WorldMap';
import { GiveUp, GuessPanel } from './components/GuessPanel';
import { Profile } from './components/Profile';
import { Compare } from './components/Compare';
import { useCompare } from './useCompare';
import { CHARTS, GAMES, GamesDrawer, GamesRail } from './components/GameMenu';
import { Footer, Header, SiteActions, useTheme } from './components/SiteLayout';
import { AboutDialog, type InfoSectionId } from './components/dialogs/AboutDialog';
import { FeedbackDialog } from './components/dialogs/FeedbackDialog';
import { HowToDialog } from './components/dialogs/HowToDialog';
import { loadedNotice, StatsDialog } from './components/dialogs/StatsDialog';
import { GAME_NAMES, MAX_GUESSES, epoch, hosted } from './lib/config';
import { puzzleNumber } from './lib/daily';
import { setBaseYear } from './lib/format';
import { guessCountry, outOfGuesses } from './lib/model';
import { loadDaily, loadPref } from './lib/storage';
import type { Challenge, Country, Mode } from './lib/types';
import { useGameData } from './useGameData';
import { useRound } from './useRound';

export default function App() {
  const narrow = useNarrow();
  // The games rail needs room beside the clue and the guesses: from 1100 px.
  const wide = !useNarrow(1099);
  const { data, failed, profile, world } = useGameData();
  const { theme, setTheme, cycleTheme } = useTheme();
  // An old or edited save may contain a preference this version doesn't recognise.
  const [game, setGame] = useState<Challenge>(() => GAMES.find((g) => g === loadPref('game', 'exports')) ?? 'exports');
  const [mode, setMode] = useState<Mode>(() => !hosted || game === 'compare' || loadPref<string>('mode', 'daily') === 'free' ? 'free' : 'daily');
  const { round, dailyIssue, refresh, refreshIfStale, update, next: nextRound } = useRound(data, game, mode);
  const compare = useCompare(game === 'compare' ? data : null);
  const comparing = game === 'compare';
  const compareEnded = comparing && compare.pick !== null;
  const [picked, setPicked] = useState<string | null>(null);
  // After loading saved statistics the page reloads; Statistics reopens to confirm it.
  const [dialog, setDialog] = useState<'stats' | 'transfer' | 'about' | 'feedback' | 'howto' | 'games' | null>(() => (loadedNotice() ? 'stats' : null));
  // The Information dialog's section to open first, for links that point at one (Privacy, Sources, data).
  const [aboutAt, setAboutAt] = useState<InfoSectionId | undefined>(undefined);
  const openAbout = (at?: InfoSectionId) => {
    setAboutAt(at);
    setDialog('about');
  };
  const profileRef = useRef<HTMLDivElement | null>(null);
  // Scroll to the answer only when a round ends in play, not when an already finished round is opened.
  const scrollOnEnd = useRef(false);

  // A different puzzle starts on its clue, with no pending guess.
  useEffect(() => {
    setPicked(null);
  }, [game, mode, round?.puzzle, round?.answer]);

  const { request: getWorld } = world;
  const { request: getProfile } = profile;
  useEffect(() => {
    if (!round) return;
    getWorld();
    // Start the large profile download once play is underway. A first-try
    // win, Give up or a saved finish needs it even without a previous miss.
    if (round.ended || round.guesses.length) getProfile();
  }, [round, getWorld, getProfile]);

  const byId = useMemo<Record<string, Country>>(() => Object.fromEntries((data?.countries ?? []).map((c) => [c.id, c])), [data]);

  const phoneGuess = narrow && !!round && !round.ended && !outOfGuesses(round);
  const [showShortcut, setShowShortcut] = useState(false);
  useLayoutEffect(() => {
    if (!phoneGuess) return;
    const el = document.getElementById('guess-input');
    if (!el) return;
    const header = document.querySelector('header.top');
    const viewport = window.visualViewport;
    // Measure against the visible screen below the sticky header. A browser
    // intersection report alone can be stale by the time the delay expires.
    const visibleFraction = () => {
      const box = el.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const start = Math.max(box.top, top, header?.getBoundingClientRect().bottom ?? 0);
      return Math.max(0, Math.min(box.bottom, bottom) - start) / box.height;
    };
    // Measure before paint even for short clues that put the input just below the fold.
    let shown = visibleFraction() < 0.99;
    setShowShortcut(shown);

    // Keep the previous state near the edge. Recheck after the delay so a stale
    // measurement cannot cover a field that has since come into view.
    const shouldSwitch = () => shown ? visibleFraction() >= 0.99 : visibleFraction() < 0.5;
    let timer: number | undefined;
    const check = () => {
      if (!shouldSwitch()) {
        window.clearTimeout(timer);
        timer = undefined;
      } else if (timer === undefined) {
        timer = window.setTimeout(() => {
          timer = undefined;
          if (!shouldSwitch()) return;
          shown = !shown;
          setShowShortcut(shown);
        }, shown ? 120 : 220);
      }
    };
    // Clue details and tips can move the field without a scroll. Keep the
    // floating button itself out of the measurements and resize notifications.
    const sizes = new ResizeObserver(check);
    for (const part of [header, document.querySelector('.main-col'), el]) {
      if (part) sizes.observe(part);
    }
    window.addEventListener('scroll', check);
    window.addEventListener('resize', check);
    viewport?.addEventListener('scroll', check);
    viewport?.addEventListener('resize', check);
    return () => {
      window.clearTimeout(timer);
      sizes.disconnect();
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      viewport?.removeEventListener('scroll', check);
      viewport?.removeEventListener('resize', check);
    };
  }, [phoneGuess, round?.answer, round?.puzzle, game, mode]);

  // Phone dock: bring the guess box into view with the tips just above it, without
  // focusing the box, which would open the keyboard and move the box to the top of the screen.
  const toGuessArea = () => {
    const tips = document.querySelector<HTMLElement>('section.tips');
    const box = document.getElementById('guess-input') ?? document.querySelector<HTMLElement>('aside.guesses');
    if (!box) return;
    const bar = document.querySelector<HTMLElement>('header.top')?.getBoundingClientRect().height ?? 0;
    const boxBottom = box.getBoundingClientRect().bottom + window.scrollY;
    const tipsTop = tips ? tips.getBoundingClientRect().top + window.scrollY : boxBottom;
    // The tips' top just under the top bar, so the guess box sits below them with room for the latest guess;
    // further down only if an open tip would push the guess box off the screen.
    const top = Math.max(0, tipsTop - bar - 10, boxBottom - window.innerHeight + 24);
    window.scrollTo({ top, behavior: scrollBehavior() });
    document.querySelector<HTMLElement>('aside.guesses')?.focus({ preventScroll: true });
  };
  const toGuess = () => {
    const el = document.getElementById('guess-input');
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
    el.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!round?.ended || !scrollOnEnd.current) return;
    scrollOnEnd.current = false;
    setTimeout(() => {
      profileRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      // Move keyboard and screen-reader focus to the result, which also announces it.
      document.getElementById('answer-heading')?.focus({ preventScroll: true });
    }, 60);
  }, [round?.ended]);

  const close = () => setDialog(null);
  const onFeedback = () => setDialog('feedback');
  const onStats = () => setDialog('stats');
  const dailyNo = data && hosted ? puzzleNumber(epoch) : 0;
  const pickGame = (m: Mode, g: Challenge) => {
    if (m === mode && g === game) refreshIfStale();
    setMode(m);
    setGame(g);
    if (window.scrollY > 0) window.scrollTo(0, 0);
  };
  const next = () => {
    if (comparing) compare.next();
    else nextRound();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  // Keep the header and dialogs mounted through loading and puzzle changes. The whole
  // page stays inert behind an open dialog, including controls that appear later.
  const navigation = data && { data, mode, game, dailyNo, onPick: pickGame };
  const hasDock = compareEnded || (round && (round.ended || outOfGuesses(round)));
  // Only feedback can open before the country data arrives.
  const dialogOpen = dialog === 'feedback' || (!!data && !!dialog);
  const actions = <SiteActions ready={!!data} onStats={onStats} openAbout={() => openAbout()} onFeedback={onFeedback} />;
  const page = (content: ReactNode) => (
    <>
      <div inert={dialogOpen} className={'shell' + (data ? ' mode-' + mode : '') + (wide ? ' has-rail' : '') + (hasDock ? ' has-dock' : '')}>
        {comparing && compare.question && <a className="skip" href={compareEnded ? '#answer-heading' : '#compare-question'}>
          {compareEnded ? 'Skip to the answer' : 'Skip to the question'}
        </a>}
        {round && (round.ended ? (
          <a className="skip" href="#answer-heading">Skip to the country profile</a>
        ) : outOfGuesses(round) ? (
          <a className="skip" href="#dock-reveal">Skip to the end of the round</a>
        ) : (
          <a className="skip" href="#guess-input" onClick={(e) => { e.preventDefault(); toGuess(); }}>
            Skip to your guess
          </a>
        ))}
        <Header actions={actions} menu={data ? {
          game, mode, dailyNo, wide, theme, cycleTheme, onGames: () => setDialog('games'),
          onHome: () => pickGame(hosted ? 'daily' : 'free', 'exports'),
        } : undefined} />
        {data && <DomainMove onTransfer={() => setDialog('transfer')} />}
        <div className={'body' + (wide && navigation ? ' with-rail' : '')}>
          {wide && navigation && <GamesRail {...navigation} />}
          <div className="body-main">
            <main id="main">{content}</main>
          </div>
        </div>
        {(round || compare.question) && <Footer openAbout={openAbout} onFeedback={onFeedback} onStats={onStats} />}
      </div>
      {dialog === 'feedback' && <FeedbackDialog game={game} mode={mode} onClose={close} />}
      {(dialog === 'stats' || dialog === 'transfer') && data && (
        <StatsDialog openBackup={dialog === 'transfer'} data={data} game={game} mode={mode} today={dailyNo} onClose={close} onNext={mode === 'free' && (round?.ended || compareEnded) ? next : undefined} />
      )}
      {dialog === 'about' && data && <AboutDialog data={data} at={aboutAt} onClose={close} />}
      {dialog === 'howto' && <HowToDialog comparing={comparing} onClose={close} />}
      {dialog === 'games' && navigation && (
        <GamesDrawer {...navigation} wide={wide} theme={theme} setTheme={setTheme} actions={actions} onClose={close} />
      )}
    </>
  );

  const loading = <div className="game-loading muted" role="status">Loading the game…</div>;
  if (failed) return page(
    <div className="card pad notice" role="alert">
      The game could not be loaded. Check your connection, then reload the page.
      <div style={{ marginTop: 12 }}>
        <button className="btn-primary" style={{ width: 'auto' }} onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    </div>
  );
  if (!data) return page(loading);
  setBaseYear(data.year);
  if (comparing ? !compare.question : !round) {
    if (mode === 'free' || !dailyIssue) return page(loading);
    return page(
      <div className="card pad notice" role="alert">
        {dailyIssue === 'missing'
          ? 'Today’s daily puzzle is not available yet. Free play works without it.'
          : 'Today’s daily could not be loaded: the site’s server did not answer. Free play works without it.'}
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button className="btn-outline" style={{ width: 'auto' }} onClick={refresh}>
            Try again
          </button>
          <button className="btn-primary" style={{ width: 'auto' }} onClick={() => setMode('free')}>
            Go to Free play
          </button>
        </div>
      </div>
    );
  }

  const otherDaily = mode === 'daily' && CHARTS.find((g) => g !== game && !loadDaily(g, dailyNo)?.ended);
  const nextAction = mode === 'free' ? (
    <button onClick={next}>{comparing ? 'Next question' : 'Next country'} →</button>
  ) : otherDaily ? (
    <button onClick={() => pickGame('daily', otherDaily)}>Play today’s {GAME_NAMES[otherDaily]} →</button>
  ) : (
    <button onClick={() => pickGame('free', game)}>Free play →</button>
  );
  const dock = (
    <div className="guess-dock out-dock round-dock" role="group" aria-label="Next">
      {nextAction}
      <button onClick={onStats}>Statistics</button>
    </div>
  );

  if (comparing && compare.question) return page(
    <>
      <Compare {...compare} question={compare.question} byId={byId} onHelp={() => setDialog('howto')} />
      {compareEnded && dock}
    </>
  );
  if (!round) return page(loading);

  const onGuess = (id: string) => {
    const result = guessCountry(round, id);
    if (result === round) return;
    setPicked(null);
    scrollOnEnd.current = result.ended;
    update(result);
  };
  const giveUp = () => {
    scrollOnEnd.current = true;
    update({ ...round, ended: true, won: false });
  };

  const answer = byId[round.answer];
  const exportsClue = data.exports[round.answer];
  const powerClue = data.power[round.answer];

  return page(
    <>
      <div className="layout">
        <div className="main-col">
          <div className="qrow">
            {/* Framed, so first-time players find it. */}
            <button className="howto-btn" onClick={() => setDialog('howto')}>
              <span className="howto-q" aria-hidden="true">?</span>
              How to play
            </button>
            <h1 className="serif question">Which country is this?</h1>
          </div>

          {game === 'exports' && exportsClue ? (
            <ExportsClue key={round.answer} data={data} clue={exportsClue} narrow={narrow} />
          ) : game === 'power' && powerClue ? (
            <PowerClue clue={powerClue} />
          ) : (
            <div className="card pad">No data for this round.</div>
          )}

          <Tips data={data} round={round} narrow={narrow} />
        </div>

        <GuessPanel
          data={data}
          round={round}
          byId={byId}
          picked={picked}
          setPicked={setPicked}
          onGuess={onGuess}
          map={
            world.data ? (
              <WorldMap world={world.data} byId={byId} picked={picked} guessed={round.guesses} narrow onPick={setPicked} />
            ) : (
              <div className="card pad small muted map-wait" role="status">
                {world.failed ? 'The map could not be loaded. Type a name instead.' : 'Loading the map…'}
              </div>
            )
          }
          onGiveUp={!narrow && mode === 'free' ? giveUp : undefined}
        />
      </div>
      {narrow && !round.ended && !outOfGuesses(round) && mode === 'free' && <GiveUp key={round.answer} onGiveUp={giveUp} />}

      {round.ended && answer && (
        <div ref={profileRef}>
          <Profile
            data={data}
            profile={profile.data}
            retryProfile={profile.failed ? getProfile : undefined}
            world={world.data}
            round={round}
            byId={byId}
            narrow={narrow}
          />
          <div className="round-end" id="round-end">
            {/* Keep the round's next actions in the dock on every screen size. */}
            <button className="btn-outline" onClick={() => window.scrollTo({ top: 0, behavior: scrollBehavior() })}>
              Back to the top
            </button>
          </div>
        </div>
      )}
      {phoneGuess && showShortcut && (
        <button className="guess-dock" onClick={toGuessArea}>
          <span>Make a guess</span>
          <span className="num">
            {round.guesses.length + 1} of {MAX_GUESSES}
          </span>
        </button>
      )}

      {outOfGuesses(round) && (
        <div className="guess-dock out-dock" role="group" aria-label="All 6 guesses used">
          <button id="dock-reveal" onClick={giveUp}>
            Show the answer
          </button>
          {nextAction}
        </div>
      )}
      {round.ended && dock}
    </>
  );
}
