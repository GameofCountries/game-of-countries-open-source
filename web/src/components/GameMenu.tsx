import { useId } from 'react';
import { Icon } from './common';
import { Dialog } from './dialogs/Dialog';
import { GAME_ICONS, GAME_NAMES } from '../lib/config';
import { answerPool } from '../lib/model';
import { answeredQuestions } from '../lib/compare';
import { currentStreak, loadCompare, loadDaily, loadSolved } from '../lib/storage';
import type { GameData, Challenge, Mode } from '../lib/types';

export const CHARTS = ['exports', 'power'] as const;
export const GAMES: Challenge[] = [...CHARTS, 'compare'];
const SUB: Record<Challenge, string> = { exports: 'What a country sells abroad', power: 'How a country makes its electricity', compare: 'Two countries, one pick' };

export type Theme = 'system' | 'light' | 'dark';
export const THEME_LABEL: Record<Theme, string> = { system: 'Auto', light: 'Light', dark: 'Dark' };

type Pick = (mode: Mode, game: Challenge) => void;

/** True while one of today's daily puzzles is not finished: the menu button shows a dot. */
export function dailyLeft(dailyNo: number): boolean {
  return dailyNo > 0 && CHARTS.some((g) => !loadDaily(g, dailyNo)?.ended);
}

function Streak({ n, size = 15 }: { n: number; size?: number }) {
  if (n <= 0) return null;
  return (
    <span className="streak live" title="Daily streak: daily puzzles finished in a row, kept in your browser">
      <Icon name="flame" size={size} />
      <b className="num">{n}</b>
      <span className="sr"> day streak</span>
    </span>
  );
}

function GameLabel({ game, mode, compact }: { game: Challenge; mode: Mode; compact: boolean }) {
  if (!compact) return (
    <>
      <span className="gm-name">{GAME_NAMES[game]}</span>
      <span className="gm-sub">{SUB[game]}</span>
    </>
  );
  return (
    <span className="gm-name">
      <span className="sr">{mode === 'daily' ? 'Daily' : 'Free play'} </span>
      {game === 'power' ? <>Electricity<span className="sr"> mix</span></> : GAME_NAMES[game]}
    </span>
  );
}

function GameList({
  data,
  mode,
  game,
  dailyNo,
  onPick,
  compact = false,
}: {
  data: GameData;
  mode: Mode;
  game: Challenge;
  dailyNo: number;
  onPick: Pick;
  compact?: boolean;
}) {
  const H = compact ? 'h2' : 'h3';
  const answered = new Set(answeredQuestions(loadCompare('free')));
  const played = data.compare.filter((q) => answered.has(q.id)).length;
  const id = useId();
  return (
    <div className="games">
      {dailyNo > 0 && (
        <div className="games-group gg-daily" role="group" aria-labelledby={id + '-daily'}>
          <H className="games-head" id={id + '-daily'}>
            <Icon name="daily" size={18} />
            <span>{compact ? 'Daily' : 'Today'}</span>
            {!compact && <span className="games-head-sub num">Daily #{dailyNo}</span>}
          </H>
          <ul className="games-rows">
            {CHARTS.map((g) => {
              const saved = loadDaily(g, dailyNo);
              const status = saved?.ended ? 'done' : saved?.guesses?.length ? 'started' : 'todo';
              const statusLabel = status === 'done' ? 'Done today' : status === 'started' ? 'In progress' : 'Not played';
              const streak = currentStreak(g, dailyNo);
              const on = mode === 'daily' && game === g;
              return (
                <li key={g}>
                  <button
                    className={'gm-row' + (on ? ' on' : '')}
                    aria-current={on ? 'true' : undefined}
                    title={compact ? `Daily #${dailyNo} · ${GAME_NAMES[g]} · ${statusLabel}` : undefined}
                    onClick={() => onPick('daily', g)}
                  >
                    <span className="gm-icon">
                      <Icon name={GAME_ICONS[g]} size={20} />
                    </span>
                    <span className="gm-text">
                      <GameLabel game={g} mode="daily" compact={compact} />
                      <span className="gm-status">
                        <span className={'done-tag ' + status}>
                          <span className={compact ? 'sr' : undefined}>{statusLabel}</span>
                        </span>
                        {!compact && <Streak n={streak} />}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="games-group gg-free" role="group" aria-labelledby={id + '-free'}>
        <H className="games-head" id={id + '-free'}>
          <Icon name="free" size={18} />
          <span>Free play</span>
        </H>
        <ul className="games-rows">
          {GAMES.map((g) => {
            const pool = g === 'compare' ? [] : answerPool(data, g);
            const solvedN = g === 'compare' ? 0 : loadSolved(g).filter((id) => pool.includes(id)).length;
            const on = mode === 'free' && game === g;
            return (
              <li key={g}>
                <button className={'gm-row' + (on ? ' on' : '')} aria-current={on ? 'true' : undefined} onClick={() => onPick('free', g)}>
                  <span className="gm-icon">
                    <Icon name={GAME_ICONS[g]} size={20} />
                  </span>
                  <span className="gm-text">
                    <GameLabel game={g} mode="free" compact={compact} />
                    {g === 'compare' && (
                      <span className={compact ? 'sr' : 'gm-status gm-free num'} title="Different Compare questions answered in Free play">
                        {played} of {data.compare.length} played
                      </span>
                    )}
                    {pool.length > 0 && (
                      <span className={compact ? 'sr' : 'gm-status gm-free num'} title="Countries you have solved in free play, out of all the countries this challenge can ask. Kept in your browser.">
                        {solvedN} of {pool.length} solved
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Desktop shortcuts switch games directly. The header opens the full list. */
export function GamesRail(props: { data: GameData; mode: Mode; game: Challenge; dailyNo: number; onPick: Pick }) {
  return (
    <nav className="games-rail" aria-label="Games">
      <GameList {...props} compact />
    </nav>
  );
}

/** The same menu button on every screen. Desktop keeps site actions in the header. */
export function MenuButton({ wide, dailyNo, now, onOpen }: { wide: boolean; dailyNo: number; now: string; onOpen: () => void }) {
  const left = dailyLeft(dailyNo);
  const label = wide ? 'Games menu' : 'Menu: games, statistics, information and colour theme';
  return (
    <button
      className="menu-burger"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${label}. Now playing: ${now}` + (left ? '. A daily puzzle is unfinished' : '')}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M3 5.5h18M3 12h18M3 18.5h18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
      </svg>
      {left && <span className="burger-dot" aria-hidden="true" />}
    </button>
  );
}

/** The colour theme as three choices (Auto follows the device). */
export function ThemeSwitch({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <div className="theme-switch" role="group" aria-label="Colour theme">
      <span className="theme-switch-label">Theme</span>
      <div className="theme-seg">
        {(['system', 'light', 'dark'] as const).map((t) => (
          <button key={t} aria-pressed={theme === t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>
            {THEME_LABEL[t]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The menu as a drawer from the left; picking a game closes it. */
export function GamesDrawer({
  data,
  mode,
  game,
  dailyNo,
  wide,
  theme,
  setTheme,
  onPick,
  actions,
  onClose,
}: {
  data: GameData;
  mode: Mode;
  game: Challenge;
  dailyNo: number;
  wide: boolean;
  theme: Theme;
  setTheme: (t: Theme) => void;
  onPick: Pick;
  actions: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog title={wide ? 'Games' : 'Menu'} onClose={onClose} drawer>
      {!wide && <nav className="drawer-actions" aria-label="Menus">{actions}</nav>}
      <GameList
        data={data}
        mode={mode}
        game={game}
        dailyNo={dailyNo}
        onPick={(m, g) => {
          onPick(m, g);
          onClose();
        }}
      />
      {!wide && <ThemeSwitch theme={theme} setTheme={setTheme} />}
    </Dialog>
  );
}
