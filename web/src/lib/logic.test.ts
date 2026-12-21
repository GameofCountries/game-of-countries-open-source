import { describe, expect, it } from 'vitest';
import { statisticsText } from './download';
import { km, pct, pointChange, money, softHyphens, tight } from './format';
import { POW, POWER_GROUP_NOTES } from './config';
import { feedback, guessCountry, waffleCells, outcomeText, outOfGuesses } from './model';
import { exact, search } from './search';
import { squarify } from './squarify';
import { parseSave } from './storage';
import type { Country, Round } from './types';

const C = (id: string, name: string, al: string[] = []): Country => ({ id, a2: id.slice(0, 2), name, al, lat: 0, lon: 0, pin: null, pools: { exports: 'daily', power: 'daily' }, cont: null, sub: null, cap: null });
const LIST = [C('CIV', "Côte d'Ivoire", ['Ivory Coast']), C('GBR', 'United Kingdom', ['UK', 'Britain']), C('NER', 'Niger'), C('NGA', 'Nigeria'), C('GNQ', 'Equatorial Guinea'), C('GIN', 'Guinea')];

describe('squarify', () => {
  it('keeps areas proportional to values and inside the box', () => {
    const vals = [50, 25, 15, 10];
    const r = squarify(vals, 0, 0, 400, 300);
    const area = r.map((q) => q.w * q.h);
    vals.forEach((v, i) => expect(area[i] / (400 * 300)).toBeCloseTo(v / 100, 6));
    for (const q of r) {
      expect(q.x).toBeGreaterThanOrEqual(-1e-9);
      expect(q.y).toBeGreaterThanOrEqual(-1e-9);
      expect(q.x + q.w).toBeLessThanOrEqual(400 + 1e-6);
      expect(q.y + q.h).toBeLessThanOrEqual(300 + 1e-6);
    }
  });
});

describe('guess directions', () => {
  it('points from Hungary towards Mexico and reverses the arrow when the countries swap', () => {
    const hun = { ...C('HUN', 'Hungary'), lat: 47.0868, lon: 19.4479 };
    const mex = { ...C('MEX', 'Mexico'), lat: 23.92, lon: -102.2894 };
    const miss = feedback(hun, mex);
    expect(km(miss.km)).toBe('10,202 km');
    expect(miss.dir).toBe('WSW');
    const reverse = feedback(mex, hun);
    expect(reverse.km).toBeCloseTo(miss.km);
    expect(reverse.dir).toBe('ENE');
  });
});

describe('search', () => {
  it('matches names without accents and aliases', () => {
    expect(search('cote', LIST)[0].c.id).toBe('CIV');
    const m = search('ivory', LIST)[0];
    expect(m.c.id).toBe('CIV');
    expect(m.alias).toBe('Ivory Coast');
    expect(search('niger', LIST).map((x) => x.c.id).slice(0, 2)).toEqual(['NER', 'NGA']);
    expect(search('guinea', LIST)[0].c.id).toBe('GIN');
  });
  it('confirms exact spellings only', () => {
    expect(exact('uk', LIST)?.id).toBe('GBR');
    expect(exact('niger', LIST)?.id).toBe('NER');
    expect(exact('nige', LIST)).toBeNull();
    expect(exact("COTE D'IVOIRE", LIST)?.id).toBe('CIV');
  });
});

describe('model', () => {
  it('waffle has exactly 100 cells', () => {
    const s = [33.3, 33.3, 33.4].map((share, i) => ({ key: String(i), label: '', bg: '', fossil: false, twh: 1, share }));
    expect(waffleCells(s)).toHaveLength(100);
  });
  it('outcome text counts the winning guess', () => {
    const r: Round = { game: 'exports', mode: 'free', puzzle: 0, answer: 'NOR', guesses: ['SWE', 'FIN'], ended: true, won: true };
    expect(outcomeText(r)).toBe('Solved in 3');
  });
  it('formats money and shares', () => {
    expect(money(4.686e12)).toBe('$4.69 tn');
    expect(money(45.2e9)).toBe('$45 bn');
    expect(money(2.5e9)).toBe('$2.5 bn');
    expect(pct(0.4)).toBe('<1%');
    expect(pct(12.6)).toBe('13%');
    expect(pct(99.7)).toBe('>99%');
    expect(pct(100)).toBe('100%');
  });
});

describe('save file', () => {
  // Files exported before tips stopped being counted still carry hinted and hint: they stay valid.
  const stats = { played: 3, won: 2, dist: [0, 1, 1, 0, 0, 0], hinted: 1, streak: 2, maxStreak: 2, lastPuzzle: 2 };
  const round = { game: 'exports', mode: 'free', puzzle: 0, answer: 'DEU', guesses: ['FRA'], hint: false, ended: true, won: true };
  const file = (data: Record<string, unknown>, extra = {}) => JSON.stringify({ app: 'country-game', format: 1, exported: '2025-01-30T10:00:00Z', data, ...extra });

  it('accepts a valid file and counts rounds', () => {
    const r = parseSave(file({ 'stats:exports:daily': stats, 'stats:power:free': { ...stats, played: 4 }, 'free:exports': round, 'pref:game': 'power' }));
    expect(r.ok && r.rounds).toBe(7);
  });

  it('puts Free play totals first and imports only the data, including manual corrections', () => {
    const free = { ...stats, streak: 0, maxStreak: 0, lastPuzzle: 0 };
    const data = { 'free:exports': round, 'stats:power:free': free, 'stats:exports:free': free };
    const original = JSON.parse(file(data));
    const text = statisticsText(original);
    expect(text.indexOf('"editingGuide"')).toBeLessThan(text.indexOf('"data"'));
    expect(Object.keys(JSON.parse(text).data)).toEqual(['stats:exports:free', 'stats:power:free', 'free:exports']);
    expect(text).toContain('"dist": [0, 1, 1, 0, 0, 0]');
    expect(parseSave(text)).toEqual({ ok: true, file: original, rounds: 6 });
    const edited = text.replace('"won": 2', '"won": 3').replace('[0, 1, 1, 0, 0, 0]', '[0, 1, 1, 1, 0, 0]');
    const result = parseSave(edited);
    expect(result.ok && result.file.data).toEqual({ ...data, 'stats:exports:free': { ...free, won: 3, dist: [0, 1, 1, 1, 0, 0] } });
  });

  it('accepts a saved free-play round', () => {
    const free = { ...round, mode: 'free', puzzle: 0, ended: false, won: false };
    expect(parseSave(file({ 'free:exports': free })).ok).toBe(true);
    expect(parseSave(file({ 'free:power': round })).ok).toBe(false);
  });

  it('refuses malformed files and entries', () => {
    expect(parseSave('not json').ok).toBe(false);
    expect(parseSave(JSON.stringify({ app: 'other', format: 1, data: {} })).ok).toBe(false);
    expect(parseSave(file({}, { format: 2 })).ok).toBe(false);
    expect(parseSave(file({ 'stats:exports:daily': { ...stats, won: 9 } })).ok).toBe(false);
    expect(parseSave(file({ 'stats:exports:daily': { ...stats, dist: [1, 2] } })).ok).toBe(false);
    expect(parseSave(file({ 'stats:chess:daily': stats })).ok).toBe(false);
    expect(parseSave(file({ 'daily:power': round })).ok).toBe(false);
    expect(parseSave(file({ 'pref:game': { x: 1 } })).ok).toBe(false);
    expect(parseSave(file({ other: 1 })).ok).toBe(false);
  });
});

describe('last guess', () => {
  const daily: Round = { game: 'exports', mode: 'daily', puzzle: 1, answer: 'DEU', guesses: ['A', 'B', 'C', 'D', 'E'], ended: false, won: false };

  it('counts a sixth-guess win and ends a Daily on a sixth miss', () => {
    expect(guessCountry(daily, 'A')).toBe(daily);
    expect(outcomeText(guessCountry(daily, 'DEU'))).toBe('Solved in 6');
    const lost = guessCountry(daily, 'F');
    expect(outcomeText(lost)).toBe('Not solved in 6 guesses');
    expect(guessCountry(lost, 'DEU')).toBe(lost);
  });

  it('waits for reveal or skip', () => {
    const r = guessCountry({ ...daily, mode: 'free', puzzle: 0 }, 'F');
    expect(guessCountry(r, 'DEU')).toBe(r);
    expect(outOfGuesses(r)).toBe(true);
    expect(outcomeText(r)).toBe('No guesses left');
    expect(outOfGuesses({ ...r, ended: true })).toBe(false);
    expect(outcomeText({ ...r, ended: true })).toBe('Not solved in 6 guesses');
    expect(outOfGuesses({ ...r, guesses: r.guesses.slice(0, 5) })).toBe(false);
  });
});

describe('softHyphens', () => {
  it('breaks longer words only at likely syllable breaks, three letters or more on each side', () => {
    const SHY = '\u00AD';
    const show = (w: string) => softHyphens(w).replace(/\u00AD/g, '-');
    expect(softHyphens('Diamonds')).toBe(`Dia${SHY}monds`);
    expect(show('plastics')).toBe('plas-tics');
    expect(show('Broadcasting')).toBe('Broad-cas-ting');
    expect(show('Computer')).toBe('Com-pu-ter');
    expect(show('chemicals')).toBe('che-mi-cals');
    expect(show('Nickel')).toBe('Nickel');
    expect(softHyphens('Tea and soft drinks').replace(/\u00AD/g, '')).toBe('Tea and soft drinks');
    expect(softHyphens('Tea')).toBe('Tea');
    expect(softHyphens("Men's suits")).toBe("Men's suits");
  });
});

describe('ten-year change in electricity share', () => {
  it('uses percentage points and the year of the observation', () => {
    expect(pointChange(11.619, 2024)).toBe('Up 11.6 percentage points since 2014');
    expect(pointChange(-1, 2023)).toBe('Down 1.0 percentage point since 2013');
    expect(pointChange(-0.034, 2024)).toBe('Down less than 0.1 percentage point since 2014');
    expect(pointChange(0, 2024)).toBe('Unchanged since 2014');
    expect(pointChange(undefined, 2024)).toBe('No comparison for 2014');
  });
});

describe('tight', () => {
  it('joins a figure to its unit with a narrow no-break space, and nothing else', () => {
    expect(tight('$15 bn')).toBe('$15\u202Fbn');
    expect(tight('8.8 TWh')).toBe('8.8\u202FTWh');
    expect(tight('No data')).toBe('No data');
  });
});

describe('electricity catch-all sources', () => {
  it('names oil in the label and says what both catch-alls include (Ember methodology, footnotes 4 and 5)', () => {
    expect(POW.other_fossil.label).toBe('Oil & other fossil');
    expect(POW.other_renewables.label).toBe('Geothermal & other');
    for (const w of ['oil products', 'manufactured gases', 'waste']) expect(POWER_GROUP_NOTES.other_fossil).toContain(w);
    expect(POWER_GROUP_NOTES.other_renewables).toContain('geothermal, tidal and wave');
  });
});
