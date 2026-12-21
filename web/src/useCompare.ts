import { useLayoutEffect, useReducer } from 'react';
import { choose, nextComparison, practiceQuestion } from './lib/compare';
import { loadCompare, saveCompare } from './lib/storage';
import type { GameData } from './lib/types';

export function useCompare(data: GameData | null) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const progress = loadCompare('free');

  useLayoutEffect(() => {
    if (!data) return;
    const current = loadCompare('free');
    if (!data.compare.some((q) => q.id === current.id)) {
      saveCompare('free', nextComparison(data.compare, current));
      redraw();
    }
  }, [data]);

  const question = data ? practiceQuestion(data.compare, progress) : null;
  const pick = question?.id === progress.id ? progress.pick : null;

  function answer(index: number) {
    if (!question || pick !== null) return;
    // A second tab might have finished this question already.
    const current = loadCompare('free');
    if (current.flipped !== progress.flipped) return redraw();
    const updated = choose(current, question, index);
    if (current !== updated) saveCompare('free', updated);
    redraw();
  }

  function next() {
    if (!data || pick === null) return;
    const current = loadCompare('free');
    if (current.id === progress.id && current.pick !== null && current.played === progress.played) {
      saveCompare('free', nextComparison(data.compare, current));
    }
    redraw();
  }

  return { question, pick, progress, answer, next };
}
