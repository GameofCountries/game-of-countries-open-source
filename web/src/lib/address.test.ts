import { describe, expect, it } from 'vitest';
import { addressOf, HOME_TITLE, PAGES, readAddress, titleOf } from './address';
import type { Challenge } from './types';

const at = (address: string) => new URL(address, 'https://local.test');
const games = Object.keys(PAGES) as Challenge[];

describe('challenge addresses', () => {
  it('never changes a published address', () => {
    expect(Object.fromEntries(games.map((game) => [game, PAGES[game].path]))).toEqual({
      exports: 'exports', power: 'electricity', compare: 'compare',
    });
  });

  it('opens Free play from every address without a Daily service', () => {
    for (const game of games) {
      expect(addressOf({ game, mode: 'free' }, false)).toBe(PAGES[game].path);
      for (const folder of ['/', '/some/folder/']) {
        for (const search of ['', '?play=free', '?utm_source=x']) {
          expect(readAddress(at(folder + PAGES[game].path + search), false)).toEqual({ game, mode: 'free' });
        }
      }
    }
    for (const address of ['/', '/index.html', '/some/folder/', '/power', '/compare/free']) {
      expect(readAddress(at(address), false)).toEqual({ game: 'exports', mode: 'free' });
      expect(titleOf(at(address))).toBe(HOME_TITLE);
    }
  });

  it('separates Daily from Free play when a Daily service is configured', () => {
    for (const game of ['exports', 'power'] as const) {
      for (const mode of ['daily', 'free'] as const) {
        expect(readAddress(at('/' + addressOf({ game, mode }, true)), true)).toEqual({ game, mode });
      }
    }
    expect(readAddress(at('/'), true)).toEqual({ game: 'exports', mode: 'daily' });
    expect(readAddress(at('/compare'), true)).toEqual({ game: 'compare', mode: 'free' });
  });
});
