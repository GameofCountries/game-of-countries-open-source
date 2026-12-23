// Each challenge has its own address, the same as on gameofcountries.org. Links rely on these, so never rename one.
// They are relative, so the build still works in a sub-folder. vite.config.ts builds a page for each.
import type { Challenge, Mode } from './types';

export const HOME = './';
export const HOME_TITLE = 'Game of Countries';

export const PAGES: Record<Challenge, { path: string; title: string; description: string }> = {
  exports: {
    path: 'exports',
    title: 'Game of Countries – Guess the country by its exports',
    description: 'Which country is this? Guess it from the goods it sells abroad. You have six guesses, and each miss gives a distance and direction.',
  },
  power: {
    path: 'electricity',
    title: 'Game of Countries – Guess the country by its electricity mix',
    description: 'Which country is this? Guess it from how it makes its electricity. You have six guesses, and each miss gives a distance and direction.',
  },
  compare: {
    path: 'compare',
    title: 'Game of Countries – Compare two countries',
    description: 'Two countries, one question, one pick. Then see both figures and the story behind them.',
  },
};

export interface Selection {
  game: Challenge;
  mode: Mode;
}

interface Address {
  pathname: string;
  search: string;
}

function challengeAt(pathname: string): Challenge | undefined {
  const page = pathname.replace(/\/$/, '').split('/').pop();
  return (Object.keys(PAGES) as Challenge[]).find((game) => PAGES[game].path === page);
}

/** What an address opens. Without a Daily service every address opens Free play, as Compare always does here.
 *  With one, a plain link opens Daily and `?play=free` opens Free play. */
export function readAddress({ pathname, search }: Address, daily: boolean): Selection {
  const game = challengeAt(pathname);
  const free = !daily || game === 'compare' || (!!game && new URLSearchParams(search).get('play') === 'free');
  return { game: game ?? 'exports', mode: free ? 'free' : 'daily' };
}

export function addressOf({ game, mode }: Selection, daily: boolean): string {
  return PAGES[game].path + (daily && mode === 'free' ? '?play=free' : '');
}

export function titleOf({ pathname }: Address): string {
  const game = challengeAt(pathname);
  return game ? PAGES[game].title : HOME_TITLE;
}
