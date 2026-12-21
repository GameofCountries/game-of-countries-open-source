import { describe, expect, it, vi } from 'vitest';
import { applySave, recordRound, currentStreak, ownDailyResult, validEntry, exportSave, loadCompare, parseSave, recoverySave, saveCompare } from './storage';

describe('saved free-play progress', () => {
  it('accepts a list of country ids per challenge', () => {
    expect(validEntry('solved:exports', ['ARG', 'FRA'])).toBe(true);
    expect(validEntry('solved:power', [])).toBe(true);
  });
  it('refuses other shapes and unknown challenges', () => {
    expect(validEntry('solved:exports', 'ARG')).toBe(false);
    expect(validEntry('solved:exports', [1])).toBe(false);
    expect(validEntry('solved:other', ['ARG'])).toBe(false);
    expect(validEntry('solved:exports:x', ['ARG'])).toBe(false);
  });
});

describe('saved daily history', () => {
  it('accepts results 0..6 by puzzle number', () => {
    expect(validEntry('hist:exports', { 1: 3, 12: 0, 200: 6 })).toBe(true);
    expect(validEntry('hist:power', {})).toBe(true);
  });
  it('refuses other shapes, results and keys', () => {
    expect(validEntry('hist:exports', [3, 4])).toBe(false);
    expect(validEntry('hist:exports', { 1: 7 })).toBe(false);
    expect(validEntry('hist:exports', { 1: 2.5 })).toBe(false);
    expect(validEntry('hist:exports', { 0: 1 })).toBe(false);
    expect(validEntry('hist:exports', { x: 1 })).toBe(false);
    expect(validEntry('hist:other', { 1: 1 })).toBe(false);
  });
});

describe("the player's own result for a past daily", () => {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
  };
  const round = (puzzle: number, won: boolean, guesses: number) => ({ game: 'exports', mode: 'daily', puzzle, answer: 'FRA', guesses: Array(guesses).fill({ id: 'DEU' }), won, ended: true });

  it.each(['exports', 'power'] as const)('counts finished %s Dailies once, regardless of score', (game) => {
    store.clear();
    const finish = (puzzle: number, won: boolean) => recordRound({
      game, mode: 'daily', puzzle, won, ended: true, guesses: [], answer: 'AAA',
    });
    expect(finish(4, false)).toMatchObject({ played: 1, streak: 1, won: 0 });
    expect(finish(4, true)).toMatchObject({ played: 1, streak: 1, won: 0 });
    expect(finish(5, true)).toMatchObject({ streak: 2, won: 1 });
    expect(finish(6, false)).toMatchObject({ streak: 3, won: 1, maxStreak: 3 });
    expect(currentStreak(game, 7)).toBe(3);
    expect(currentStreak(game, 8)).toBe(0);
    expect(finish(8, false)).toMatchObject({ streak: 1, maxStreak: 3 });
  });

  it('credits consecutive finishes in old chart histories, including misses', () => {
    store.clear();
    store.set('cg1:hist:exports', JSON.stringify({ 4: 2, 6: 3, 7: 0 }));
    store.set('cg1:stats:exports:daily', JSON.stringify({ played: 3, won: 2, lastPuzzle: 7, streak: 0 }));
    expect(currentStreak('exports', 8)).toBe(2);
  });

  it('reads the per-puzzle history, keeping 0 for not solved', () => {
    store.clear();
    store.set('cg1:hist:exports', JSON.stringify({ 7: 0, 8: 3 }));
    expect(ownDailyResult('exports', 7)).toBe(0);
    expect(ownDailyResult('exports', 8)).toBe(3);
  });
  it("falls back to the saved round when the history lacks it", () => {
    store.clear();
    store.set('cg1:daily:exports', JSON.stringify(round(7, true, 1)));
    expect(ownDailyResult('exports', 7)).toBe(2);
    store.set('cg1:daily:exports', JSON.stringify(round(7, false, 6)));
    expect(ownDailyResult('exports', 7)).toBe(0);
  });
  it('is null when the puzzle was not finished in this browser', () => {
    store.clear();
    store.set('cg1:daily:exports', JSON.stringify(round(8, true, 1)));
    expect(ownDailyResult('exports', 7)).toBeNull();
    expect(ownDailyResult('power', 7)).toBeNull();
  });
});

it('restores overwritten and newly written keys if a statistics import runs out of space', () => {
  const values = new Map([['cg1:pref:mode', '"daily"'], ['cg1:solved:power', '["ITA"]'], ['cg1:sent:power:1', '1']]);
  const before = new Map(values);
  const localStorage = {
    get length() { return values.size; },
    key: (i: number) => [...values.keys()][i],
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem(key: string, value: string) {
      if (key === 'cg1:solved:exports') throw new Error('QuotaExceededError');
      values.set(key, value);
    },
  };
  vi.stubGlobal('window', { localStorage });
  try {
    expect(applySave({
      app: 'country-game', format: 1, exported: '',
      data: { 'pref:mode': 'free', 'pref:theme': 'dark', 'solved:exports': ['CAN'] },
    })).toBe('unchanged');
    expect(values).toEqual(before);
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('Compare backups', () => {
  const daily = { id: 'Q020', played: 3, correct: 1, pick: 0, puzzle: 7, streak: 0, best: 1 };
  const free = { ...daily, puzzle: 0, streak: 0, best: 0, pick: null };

  it('checks one-pick progress separately from the six-guess games', () => {
    expect(validEntry('compare:daily', daily)).toBe(true);
    expect(validEntry('compare:free', free)).toBe(true);
    expect(validEntry('compare:free', { ...free, streak: 1, best: 1 })).toBe(true);
    expect(validEntry('compare:free', { ...free, streak: 1, best: 0 })).toBe(false);
    expect(validEntry('compare:free', { ...free, best: 2 })).toBe(false);
    for (const bad of [free, { ...daily, pick: 2 }, { ...daily, correct: 4 }, { ...daily, streak: 3 }, { ...daily, id: 'x' }]) {
      expect(validEntry('compare:daily', bad)).toBe(false);
    }
    expect(validEntry('compare:daily', { ...daily, streak: 3, best: 3 })).toBe(true);
    expect(validEntry('compare:daily', { ...daily, best: 4 })).toBe(false);
    expect(validEntry('compare:daily', { ...daily, flipped: true })).toBe(false);
    for (const previous of [null, { id: 'Q012', pick: 2 }, { id: 'x', pick: 0 }, { id: 'Q012', pick: 1, extra: true }]) {
      expect(validEntry('compare:daily', { ...daily, previous })).toBe(false);
    }
    expect(validEntry('compare:free', { ...free, previous: { id: 'Q012', pick: 0 } })).toBe(false);
    expect(validEntry('compare:daily', { ...daily, answered: ['Q020'] })).toBe(false);
    for (const answered of [['Q001'], ['Q020', 'Q020'], ['Q020', 'Q021', 'Q022', 'Q023'], [1], false]) {
      expect(validEntry('compare:free', { ...free, pick: 1, answered })).toBe(false);
    }
    expect(validEntry('compare:free', daily)).toBe(false);
    for (const bad of [{ flipped: 1 }, { remaining: ['Q020'] }, { remaining: ['Q001', 'Q001'] }, { remaining: [1] }]) {
      expect(validEntry('compare:free', { ...free, ...bad })).toBe(false);
    }
    expect(validEntry('compare:daily:extra', daily)).toBe(false);
    expect(validEntry('daily:compare', daily)).toBe(false);
  });

  it('backs up the picks shown in Statistics when storage is full, including for Undo', () => {
    const values = new Map([['cg1:compare:free', JSON.stringify(free)]]);
    let full = true;
    vi.stubGlobal('window', { localStorage: {
      get length() { return values.size; }, key: (i: number) => [...values.keys()][i],
      getItem: (key: string) => values.get(key) ?? null,
      setItem(key: string, value: string) {
        if (full) throw new Error('QuotaExceededError');
        values.set(key, value);
      },
      removeItem: (key: string) => values.delete(key),
    } });
    try {
      const latest = { ...free, pick: 1, played: 4, flipped: true };
      saveCompare('free', latest);
      saveCompare('daily', daily);
      const backup = exportSave();
      expect(backup.data).toEqual({ 'compare:free': latest, 'compare:daily': daily });
      expect(parseSave(JSON.stringify(backup))).toMatchObject({ ok: true, rounds: 7 });
      const undo = recoverySave();
      expect(undo.data).toEqual(backup.data);
      const replacement = { ...backup, data: { 'compare:free': free } };
      expect(applySave(replacement)).toBe('unchanged');
      expect(loadCompare('free')).toEqual(latest);
      full = false;
      expect(applySave(replacement)).toBe('saved');
      expect(loadCompare('free')).toEqual(free);
      expect(loadCompare('daily').played).toBe(0);
      expect(applySave(undo)).toBe('saved');
      expect(loadCompare('free')).toEqual(latest);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('counts both modes in a backup and leaves sent markers on the device', () => {
    const values = new Map([['cg1:sent:compare:7', '1']]);
    vi.stubGlobal('window', { localStorage: {
      get length() { return values.size; }, key: (i: number) => [...values.keys()][i],
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    } });
    try {
      const consecutive = { ...daily, previous: { id: 'Q012', pick: 0 } };
      saveCompare('daily', consecutive);
      const shuffled = { ...free, streak: 1, best: 1, flipped: true, remaining: ['Q001'], answered: ['Q010', 'Q020', 'Q001'] };
      saveCompare('free', shuffled);
      const backup = exportSave();
      expect(backup.data).toEqual({ 'compare:daily': consecutive, 'compare:free': shuffled });
      expect(parseSave(JSON.stringify(backup))).toMatchObject({ ok: true, rounds: 6 });
      expect(applySave({ ...backup, data: {} })).toBe('saved');
      expect(loadCompare('daily').played).toBe(0);
      expect(values.get('cg1:sent:compare:7')).toBe('1');
      expect(applySave(backup)).toBe('saved');
      expect(loadCompare('free')).toEqual(shuffled);
      expect(loadCompare('daily')).toEqual({ ...consecutive, streak: 1 });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
