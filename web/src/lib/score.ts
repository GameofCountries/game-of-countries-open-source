import { MAX_GUESSES } from './config';

export const SOLVE_POINTS = 10;
export const UNUSED_GUESS_POINTS = 2;

/** The chart lists solves in 1–6 guesses, then unsolved rounds (k = 0). */
export function score20(rows: readonly { k: number; n: number }[], played: number) {
  // An older or edited save may have totals that disagree with the chart.
  if (!played || rows.some(({ n }) => !Number.isSafeInteger(n) || n < 0)) return null;
  const rounds = rows.reduce((sum, row) => sum + row.n, 0);
  if (rounds !== played) return null;

  const terms = rows
    .filter(({ n }) => n > 0)
    .map(({ k, n }) => ({
      count: n,
      points: k === 0 ? 0 : SOLVE_POINTS + (MAX_GUESSES - k) * UNUSED_GUESS_POINTS,
    }));
  const points = terms.reduce((sum, term) => sum + term.count * term.points, 0);
  // Multiply before dividing so a tie such as 738 / 40 rounds up to 18.5.
  const tenths = Math.round((points * 10) / rounds);
  return { rounds, points, average: (tenths / 10).toFixed(1), terms };
}
