import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { exportFlags, vesselShare, visibleParts } from './build-data.mjs';

it('ships the same breakdown shown in the tile, including the 1% boundary', () => {
  const parts = [['A', 98], ['B', 1], ['C', 0.9]];
  expect(visibleParts(parts, 100)).toEqual(parts.slice(0, 2));
  expect(visibleParts(parts, 101)).toEqual([]);
  expect(visibleParts(parts, undefined)).toEqual([]);
});

describe('ships and aircraft share', () => {
  it('counts ships, boats and aircraft, not aircraft parts or other goods', () => {
    const top = [
      { hs4: '8903', value: 50 }, // yachts and boats
      { hs4: '8901', value: 20 }, // passenger and cargo ships
      { hs4: '8802', value: 10 }, // aircraft
      { hs4: '8807', value: 15 }, // aircraft parts
      { hs4: '0303', value: 5 }, // frozen fish
    ];
    expect(vesselShare(top, 100)).toBeCloseTo(0.8);
    expect(vesselShare([], 100)).toBe(0);
    expect(vesselShare(top, 0)).toBe(0);
  });

  it('applies the fifth to the combined share before rounding, keeping parts separate', () => {
    const top = [{ hs4: '8904', value: 1000 }, { hs4: '8802', value: 1000 }, { hs4: '8807', value: 2000 }];
    expect(exportFlags(top, 10000)).toEqual({ vs: 0.2, aps: 0.2 });
    expect(exportFlags(top, 10001)).toEqual({});
    expect(exportFlags(top, 0)).toEqual({});
  });

  it('covers the 2024 clues including Saint Kitts and Nevis, aircraft alone and ships alone', () => {
    const exports = JSON.parse(fs.readFileSync(new URL('../../data/out/2024/exports.json', import.meta.url), 'utf8'));
    const flagged = {};
    for (const [id, { goods }] of Object.entries(exports)) {
      if (!goods) continue;
      const flags = exportFlags(goods.top, goods.total);
      if (Object.keys(flags).length) flagged[id] = flags;
    }
    expect(flagged).toEqual({
      ATG: { vs: 0.648 }, BTN: { vs: 0.211 }, CAF: { aps: 0.417 }, COM: { vs: 0.258 },
      KNA: { vs: 0.387 }, LBR: { vs: 0.201 }, MDV: { vs: 0.284 }, MHL: { vs: 0.788 },
      PLW: { vs: 0.864 }, TUV: { vs: 0.241 }, VCT: { vs: 0.39 }, VUT: { vs: 0.391 },
    });
  });
});
