// Derived figures shared by the clue screens, the guess list and the profiles.
import { CAT, GOODS_CATS, MAX_GUESSES, POW, POWER_SOURCES } from './config';
import { bearingDeg, compass, distanceKm } from './geo';
import type { Country, GameData, GameId, GoodsBlock, PowerClue, Round } from './types';

export interface CatTotal {
  key: string;
  label: string;
  bg: string;
  fg: string;
  v: number;
}

/** Goods by the 8 display categories, largest first. */
export function catTotals(g: GoodsBlock): CatTotal[] {
  return GOODS_CATS.map(([key]) => ({ key, ...CAT[key], v: g.groups[key] || 0 }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
}

export interface PowerShare {
  key: string;
  label: string;
  bg: string;
  fossil: boolean;
  twh: number;
  share: number;
}

/** Generation by source, largest share first, so the country's main
 *  source leads the waffle, its legend and the guess-row bars. Ties keep the design order (fossil, nuclear, renewables). */
export function powerShares(p: PowerClue): PowerShare[] {
  const m = Object.fromEntries(p.src);
  return POWER_SOURCES.map(([key]) => ({ key, ...POW[key], twh: m[key] || 0, share: ((m[key] || 0) / p.t) * 100 }))
    .filter((x) => x.share > 0.05)
    .sort((a, b) => b.share - a.share);
}

/** 100 waffle cells by largest remainder, so the squares add up to exactly 100. */
export function waffleCells(shares: PowerShare[]): PowerShare[] {
  const cells = shares.map((x) => ({ x, n: Math.floor(x.share), r: x.share - Math.floor(x.share) }));
  const used = cells.reduce((a, b) => a + b.n, 0);
  [...cells]
    .sort((a, b) => b.r - a.r)
    .slice(0, Math.max(0, 100 - used))
    .forEach((o) => (o.n += 1));
  const out: PowerShare[] = [];
  for (const o of cells) for (let k = 0; k < o.n; k++) out.push(o.x);
  return out;
}

export interface GuessFeedback {
  id: string;
  km: number;
  bearing: number;
  dir: string;
  correct: boolean;
}

export function feedback(guess: Country, answer: Country): GuessFeedback {
  const ok = guess.lat != null && guess.lon != null && answer.lat != null && answer.lon != null;
  const d = ok ? distanceKm(guess.lat!, guess.lon!, answer.lat!, answer.lon!) : NaN;
  const b = ok ? bearingDeg(guess.lat!, guess.lon!, answer.lat!, answer.lon!) : 0;
  return { id: guess.id, km: d, bearing: b, dir: compass(b), correct: guess.id === answer.id };
}

/** Countries that can be the answer in a game: the game's daily or free pool, with the game's data. */
export function answerPool(data: GameData, game: GameId): string[] {
  return data.countries
    .filter((c) => c.pools?.[game] && (game === 'exports' ? data.exports[c.id]?.g : data.power[c.id]))
    .map((c) => c.id);
}

/** Only misses are stored. A win on the last guess still counts as a win in both modes. */
export function guessCountry(round: Round, id: string): Round {
  if (round.ended || outOfGuesses(round) || round.guesses.includes(id)) return round;
  if (id === round.answer) return { ...round, ended: true, won: true };
  const guesses = [...round.guesses, id];
  return { ...round, guesses, ended: round.mode === 'daily' && guesses.length >= MAX_GUESSES };
}

/** Free play: all guesses used, waiting for the player to reveal the answer or move on. */
export function outOfGuesses(r: Round): boolean {
  return !r.ended && r.guesses.length >= MAX_GUESSES;
}

export function outcomeText(r: Round): string {
  if (outOfGuesses(r)) return 'No guesses left';
  if (!r.ended) return `Guess ${r.guesses.length + 1} of ${MAX_GUESSES}`;
  if (!r.won) return r.guesses.length < MAX_GUESSES ? 'Gave up' : `Not solved in ${MAX_GUESSES} guesses`;
  const n = r.guesses.length + 1;
  return `Solved in ${n}`;
}
