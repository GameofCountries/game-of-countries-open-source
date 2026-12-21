// Country-name labels on the pick-a-country map: which names to show at the current view, and where.
import type { WorldShape } from './types';

export interface MapLabel {
  id: string;
  /** Centre and size in projected units, shared by the text and its tap area. */
  x: number;
  y: number;
  w: number;
  h: number;
  n: string;
  /** 2: the selected country, 1: a guessed country, 0: any other. */
  strong: 0 | 1 | 2;
}

export const DETAIL_ZOOM = 6;
/** Natural Earth LABELRANK allowed at a zoom level; lower ranks are the better-known countries. */
export const lrMaxAt = (z: number) => (z >= DETAIL_ZOOM ? 99 : z >= 3 ? 5 : z >= 2 ? 4 : 2);

// A chain of islands can span many pixels while its individual islands are still tiny.
export function needsDot(s: WorldShape, upx: number, z: number) {
  const [left, top, right, bottom] = s.bb;
  const w = right - left;
  const h = bottom - top;
  return Math.max(w, h) < 10 * upx || (z >= DETAIL_ZOOM && Math.min(w, h) < 8 * upx);
}

/** Map names: 11 px at least, the site's legibility floor, on phones too. */
export const labelFontPx = (strong: number, _narrow: boolean) => (strong ? 12 : 11);

/*
 * When a name collides with one already placed, it may move by just over one line up or down and by half its width
 * sideways, as long as its centre stays within one line of the country's box. Small countries squeezed
 * between larger neighbours (Armenia, Liechtenstein, Lebanon) then still get a name once zoomed in.
 */
const OFFSETS: [number, number][] = [
  [0, 0],
  [0, -1],
  [0, 1],
  [-0.5, 0],
  [0.5, 0],
  [-0.5, -1],
  [0.5, -1],
  [-0.5, 1],
  [0.5, 1],
];
// Countries too small to see (drawn as a dot) may also move two lines away from the dot, since a crowded
// island group (Barbados beside Saint Vincent and the Grenadines) leaves no room closer in.
const DOT_OFFSETS: [number, number][] = [...OFFSETS, [0, -2], [0, 2], [-0.5, -2], [0.5, -2], [-0.5, 2], [0.5, 2]];
// Leave the marker visible at close zoom unless the name fits only on top of it.
const DETAIL_OFFSETS: [number, number][] = [
  [0, -1], [0, 1], [-0.25, -1], [0.25, -1], [-0.25, 1], [0.25, 1],
  ...DOT_OFFSETS.slice(3), [0, 0],
];

const area = (s: WorldShape) => (s.bb[2] - s.bb[0]) * (s.bb[3] - s.bb[1]);

export function placeLabels({
  shapes,
  view,
  z,
  boxW,
  narrow,
  picked,
  guessed,
}: {
  shapes: [string, WorldShape][];
  /** Visible part of the map, in projected units: x, y, width, height. */
  view: [number, number, number, number];
  z: number;
  /** Map box width in screen pixels (the box has the view's aspect ratio). */
  boxW: number;
  narrow: boolean;
  picked: string | null;
  guessed: string[];
}): MapLabel[] {
  const [vx, vy, vw, vh] = view;
  const upx = vw / boxW; // projected units per screen pixel
  const lrMax = lrMaxAt(z);
  const cands: { id: string; s: WorldShape; strong: 0 | 1 | 2; a: number }[] = [];
  for (const [id, s] of shapes) {
    const strong = picked === id ? 2 : guessed.includes(id) ? 1 : 0;
    if (!(strong || (s.g && s.lr <= lrMax))) continue;
    const [x, y] = s.lp;
    if (x < vx + 6 * upx || x > vx + vw - 6 * upx || y < vy + 4 * upx || y > vy + vh - 4 * upx) continue;
    cands.push({ id, s, strong, a: area(s) });
  }
  // Selected first, then guessed, then larger countries before smaller ones.
  cands.sort((a, b) => b.strong - a.strong || b.a - a.a || (a.id < b.id ? -1 : 1));

  const kept: MapLabel[] = [];
  for (const c of cands) {
    const fs = labelFontPx(c.strong, narrow);
    const w = c.s.n.length * fs * 0.56 * upx;
    const h = fs * 1.35 * upx;
    const inset = Math.min(vw / 2, w / 2 + 4 * upx);
    const [bx0, by0, bx1, by1] = c.s.bb;
    const dot = needsDot(c.s, upx, z);
    const gap = dot && z >= DETAIL_ZOOM ? 4 * upx : 0;
    const tries = dot && z >= DETAIL_ZOOM ? DETAIL_OFFSETS : dot ? DOT_OFFSETS : OFFSETS;
    const reach = (dot ? 2.2 : 1) * h;
    for (const [dx, dy] of tries) {
      const x = Math.max(vx + inset, Math.min(vx + vw - inset, c.s.lp[0] + dx * w));
      const y = Math.max(vy + h / 2, Math.min(vy + vh - h / 2, c.s.lp[1] + dy * 1.1 * h));
      if ((dx || dy) && (x < bx0 - reach || x > bx1 + reach || y < by0 - reach || y > by1 + reach)) continue;
      if (!c.strong && kept.some((k) => Math.abs(k.x - x) < (k.w + w) / 2 + gap && Math.abs(k.y - y) < (k.h + h) / 2)) continue;
      kept.push({ id: c.id, x, y, w, h, n: c.s.n, strong: c.strong });
      break;
    }
  }
  return kept;
}
