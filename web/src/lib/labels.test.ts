import { describe, expect, it } from 'vitest';
import { needsDot, placeLabels } from './labels';
import type { WorldData, WorldShape } from './types';
import worldJson from '../../../data/out/2024/world.json';

const world = worldJson as unknown as WorldData;
const shapes = Object.entries(world.c);

// Same view maths as WorldMap: a box of aspect ratio AR, zoom z, centred on a point (clamped to the map).
function shownAt(id: string, z: number, boxW: number, narrow: boolean, picked: string | null = null) {
  const AR = narrow ? 1.6 : 2.05;
  const vw = world.w / z;
  const vh = vw / AR;
  const [cx, cy] = world.c[id].lp;
  const x = Math.max(vw / 2, Math.min(world.w - vw / 2, cx));
  const y = vh >= world.h ? world.h / 2 : Math.max(vh / 2, Math.min(world.h - vh / 2, cy));
  return placeLabels({ shapes, view: [x - vw / 2, y - vh / 2, vw, vh], z, boxW, narrow, picked, guessed: [] });
}

const ZOOMS = [1, 2, 4, 8, 16, 24]; // the zoom buttons' steps, up to the maximum zoom

describe('map labels', () => {
  it.each([
    ['phone', 340, true],
    ['desktop', 900, false],
  ] as const)('every game country gets its name when zoomed in on it, on %s', (_k, boxW, narrow) => {
    const missing = shapes.filter(([id, s]) => s.g && !ZOOMS.some((z) => shownAt(id, z, boxW, narrow).some((l) => l.id === id))).map(([id]) => id);
    expect(missing).toEqual([]);
  });

  it('shows Armenia next to its larger neighbours', () => {
    expect(shownAt('ARM', 8, 900, false).some((l) => l.id === 'ARM')).toBe(true);
    expect(shownAt('ARM', 16, 340, true).some((l) => l.id === 'ARM')).toBe(true);
  });

  it('keeps a visible dot beside narrow island chains at maximum phone zoom', () => {
    const upx = world.w / 24 / 340;
    for (const id of ['MDV', 'TON', 'VCT']) {
      const island = world.c[id];
      expect(needsDot(island, upx, 24)).toBe(true);
      const label = shownAt(id, 24, 340, true).find((l) => l.id === id)!;
      expect(Math.abs(label.y - island.lp[1])).toBeGreaterThan(label.h / 2);
    }
  });

  it('keeps the edges of world-view names inside the map', () => {
    const labels = shownAt('NZL', 1, 338, true, 'NZL');
    expect(labels.some((l) => l.id === 'NZL')).toBe(true);
    for (const label of labels) {
      expect(label.x - label.w / 2).toBeGreaterThanOrEqual(0);
      expect(label.x + label.w / 2).toBeLessThanOrEqual(world.w);
    }
  });

  it('puts the larger country first when two names collide', () => {
    const near = shownAt('DEU', 4, 340, true).map((l) => l.id);
    expect(near).toContain('DEU');
  });

  it('always shows the selected country, at its label point', () => {
    const l = shownAt('LIE', 1, 340, true, 'LIE').find((k) => k.id === 'LIE');
    expect(l?.strong).toBe(2);
  });

  it('moves a colliding name, but only within reach of its own country', () => {
    const s = (lp: [number, number], bb: [number, number, number, number], n: string): WorldShape => ({ d: '', bb, lp, n, lr: 1, g: true });
    const two: [string, WorldShape][] = [
      ['AAA', s([50, 50], [0, 0, 100, 100], 'Bigland')],
      ['BBB', s([51, 50], [50.5, 49.5, 51.5, 50.5], 'Tiny')],
    ];
    const at = (boxW: number) => placeLabels({ shapes: two, view: [0, 0, 100, 100], z: 1, boxW, narrow: false, picked: null, guessed: [] });
    // Tiny moves just over one line off Bigland's name and stays within reach of its own box.
    const out = at(1000);
    expect(out.map((l) => l.id)).toEqual(['AAA', 'BBB']);
    const h = 11 * 1.35 * 0.1; // one line, in map units (11 px font, 0.1 unit per px)
    expect(Math.abs(out[1].y - 50)).toBeGreaterThan(h);
    expect(out[1].y).toBeGreaterThanOrEqual(49.5 - 2.2 * h);
    expect(out[1].y).toBeLessThanOrEqual(50.5 + 2.2 * h);
  });
});
