import { epoch } from './lib/config';
import { useCallback, useEffect, useLayoutEffect, useReducer, useState } from 'react';
import { puzzleNumber } from './lib/daily';
import { answerPool } from './lib/model';
import { fetchAnswers, sendDaily } from './lib/shared';
import { loadDaily, loadFree, loadSolved, recordRound, savePref, saveRound } from './lib/storage';
import type { Challenge, GameData, GameId, Mode, Round } from './lib/types';

/** Resume Free play, or draw another country when the player moves on. */
function freeRound(data: GameData, game: GameId, previous?: string): Round {
  const pool = answerPool(data, game);
  const saved = previous ? null : loadFree(game);
  if (saved && pool.includes(saved.answer)) return saved;
  const solved = new Set(loadSolved(game));
  const others = pool.filter((id) => id !== previous);
  const unsolved = others.filter((id) => !solved.has(id));
  const choices = unsolved.length ? unsolved : others;
  const answer = choices[Math.floor(Math.random() * choices.length)];
  const round: Round = { game, mode: 'free', puzzle: 0, answer, guesses: [], ended: false, won: false };
  saveRound(round);
  return round;
}

export function useRound(data: GameData | null, game: Challenge, mode: Mode) {
  const [current, setRound] = useState<Round | null>(null);
  const [dailyIssue, setDailyIssue] = useState<'missing' | 'failed' | null>(null);
  const [attempt, refresh] = useReducer((n: number) => n + 1, 0);
  const round = current?.game === game && current.mode === mode ? current : null;

  useLayoutEffect(() => {
    if (!data) return;
    savePref('game', game);
    savePref('mode', mode);
    setDailyIssue(null);
    if (game === 'compare') return;
    if (mode === 'free') {
      setRound(freeRound(data, game));
      return;
    }
    const { countries } = data;
    const challenge = game;
    const puzzle = puzzleNumber(epoch);
    const saved = loadDaily(game, puzzle);
    setRound(saved);
    if (saved) return;

    // A slow response for yesterday or another game must never replace a newer round.
    let active = true;
    let timer: number | undefined;
    async function request(tries = 0) {
      const answers = await fetchAnswers(puzzle);
      if (!active) return;
      // Midnight or a save from a second tab can arrive before this response.
      if (puzzleNumber(epoch) !== puzzle) return refresh();
      const progress = loadDaily(challenge, puzzle);
      if (progress) {
        setRound(progress);
        setDailyIssue(null);
        return;
      }
      if (!answers) return setDailyIssue('failed');
      const answer = answers[challenge][puzzle];
      if (answer && countries.some((c) => c.id === answer)) {
        setRound({ game: challenge, mode: 'daily', puzzle, answer, guesses: [], ended: false, won: false });
        setDailyIssue(null);
        return;
      }
      setDailyIssue('missing');
      // The player's clock may be slightly ahead of the server around midnight.
      if (answers.today < puzzle && tries < 24) timer = window.setTimeout(() => request(tries + 1), 5000);
    }
    request();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [data, game, mode, attempt]);

  // At Brussels midnight, leave an unfinished round alone. Let someone reading a
  // finished profile keep it until they come back or select the same game again.
  const canAdvance = mode === 'daily' && !!round && (round.ended || round.guesses.length === 0);
  const refreshIfStale = useCallback(() => {
    if (data && canAdvance && puzzleNumber(epoch) !== round.puzzle) refresh();
  }, [data, canAdvance, round]);
  useEffect(() => {
    if (!canAdvance) return;
    const check = () => {
      if (document.visibilityState === 'visible') refreshIfStale();
    };
    const timer = round.ended ? undefined : window.setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [canAdvance, round, refreshIfStale]);

  function update(result: Round) {
    setRound(result);
    saveRound(result);
    if (result.ended) {
      recordRound(result);
      sendDaily(result);
    }
  }

  function next() {
    if (!data || !round || mode !== 'free') return;
    // Skipping counts as played without revealing the country.
    if (!round.ended) recordRound({ ...round, ended: true, won: false });
    setRound(freeRound(data, round.game, round.answer));
  }

  return { round, dailyIssue, refresh, refreshIfStale, update, next };
}
