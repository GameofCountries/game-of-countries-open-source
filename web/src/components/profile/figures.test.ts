import { expect, test } from 'vitest';
import type { Country, GameData, ProfileData } from '../../lib/types';
import { currentAccountRow, profileFigures } from './figures';

type Values = Record<string, [number, number]>;

/** Synthetic countries A, B and C. */
function row(id: string, values: Record<string, Values>) {
  const countries = Object.keys(values).map((x) => ({ id: x, name: x }) as Country);
  const data = { countries, hints: {}, year: 2024 } as unknown as GameData;
  const profile = { c: Object.fromEntries(Object.entries(values).map(([k, ind]) => [k, { ind }])) } as unknown as ProfileData;
  return currentAccountRow(profileFigures(data, profile, countries.find((c) => c.id === id)!));
}

const values: Record<string, Values> = {
  A: { current_account_pct_gdp: [2, 2024], current_account_usd: [4e11, 2024] },
  B: { current_account_pct_gdp: [-4, 2024], current_account_usd: [-1.2e12, 2024] },
  C: { current_account_pct_gdp: [20, 2023], current_account_usd: [3e8, 2024] },
  D: {},
};

test('the current account total has its own sign and rank', () => {
  expect(row('A', values)).toMatchObject({ v: '+2.0% of GDP', detail: '+$400\u00a0bn (#1\u00a0of\u00a03)', cmp: { rk: 2, n: 3 } });
  expect(row('B', values)).toMatchObject({ v: '−4.0% of GDP', detail: '−$1.20\u00a0tn (#3\u00a0of\u00a03)' });
});

test('the total stays hidden when its year differs from the share, or without data', () => {
  const mixed = row('C', values);
  expect(mixed).toMatchObject({ v: '+20% of GDP', y: 2023, detail: undefined });
  expect(mixed.note).not.toContain('US dollars');
  const none = row('D', values);
  expect([none.v, none.detail]).toEqual([null, undefined]);
  expect(none.note).not.toContain('US dollars');
});
