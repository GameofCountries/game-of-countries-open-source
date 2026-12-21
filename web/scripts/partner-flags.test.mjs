import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8').replace(/:\s*NaN\b/g, ': null'));

it('has a flag for every top-ten buyer and supplier in the 2024 edition', () => {
  const dir = '../../data/out/2024';
  const countries = read(`${dir}/countries.json`);
  const codes = new Map(countries.map((c) => [c.iso3, c.iso2]));
  const extras = read('../src/assets/partnerFlags.json');
  const sprite = read('../src/assets/flags.json');
  const missing = new Set();
  for (const { exports, imports } of Object.values(read(`${dir}/partners.json`))) {
    for (const list of [exports, imports]) {
      for (const [id] of list?.slice(0, 10) ?? []) {
        const code = codes.get(id) ?? extras[id];
        if (sprite.i[code?.toLowerCase()] == null) missing.add(id);
      }
    }
  }
  expect([...missing]).toEqual([]);
});
