// The answer highlighted among its neighbours, framed on its main territory.
import type { WorldData } from '../lib/types';
import { useWidth } from './common';

/** Short forms for long names on this small map; the full name stays in the map's label for screen readers. */
const SHORT: Record<string, string> = {
  'Democratic Republic of the Congo': 'DR Congo',
  'Central African Republic': 'Central African Rep.',
  'Bosnia and Herzegovina': 'Bosnia & Herzegovina',
  'United Arab Emirates': 'UAE',
  'Saint Vincent and the Grenadines': 'St Vincent & Grenadines',
  'Sao Tome and Principe': 'São Tomé & Príncipe',
  'Antigua and Barbuda': 'Antigua & Barbuda',
  'Trinidad and Tobago': 'Trinidad & Tobago',
  'Saint Kitts and Nevis': 'St Kitts & Nevis',
  'Dominican Republic': 'Dominican Rep.',
  'Equatorial Guinea': 'Eq. Guinea',
  'British Virgin Islands': 'British Virgin Is.',
  'US Virgin Islands': 'US Virgin Is.',
  'Northern Mariana Islands': 'N. Mariana Is.',
  'Saint Pierre and Miquelon': 'St Pierre & Miquelon',
  'Heard and McDonald Islands': 'Heard & McDonald Is.',
  'British Indian Ocean Territory': 'British Indian Ocean Terr.',
  'Indian Ocean Territories': 'Indian Ocean Terr.',
  'Ashmore and Cartier Islands': 'Ashmore & Cartier Is.',
};
export const shortName = (n: string) => SHORT[n] ?? n;

/** Tried in turn when a name would touch one already placed: offsets in label widths (x) and heights (y). */
const NUDGES: [number, number][] = [
  [0, -1], [0, 1], [0.5, 0], [-0.5, 0], [0.5, -1], [-0.5, -1], [0.5, 1], [-0.5, 1],
  [0, -2], [0, 2], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -3], [0, 3],
];

let ctx: CanvasRenderingContext2D | null | undefined;
/** Width in px of a name in the label font (measured once the web font is in; an estimate before). */
function textWidth(n: string, px: number, weight: number): number {
  if (ctx === undefined) ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  if (!ctx) return n.length * px * 0.6;
  ctx.font = `${weight} ${px}px 'Pathway Extreme Variable', 'Arial Narrow', sans-serif`;
  return ctx.measureText(n).width;
}

export function NeighbourMap({ world, id, name, narrow }: { world: WorldData; id: string; name: string; narrow: boolean }) {
  const [ref, boxW] = useWidth<HTMLDivElement>();
  const me = world.c[id];
  if (!me) return null;
  // Phones: a wider, shorter strip (about 140 px high), so the result's figures and "What the data say" come
  // sooner.
  const AR = narrow ? 2.6 : 1.6;
  // A country across the 180° line (Fiji, New Zealand's outer islands) has a box spanning the whole map:
  // frame only the part on the same side as its label point instead.
  let bb = me.bb;
  if (bb[2] - bb[0] > world.w / 2) {
    const xs: number[] = [];
    const ys: number[] = [];
    const nums = me.d.match(/-?\d+(?:\.\d+)?/g) ?? [];
    const east = me.lp[0] > world.w / 2;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = +nums[i];
      if (x > world.w / 2 === east) {
        xs.push(x);
        ys.push(+nums[i + 1]);
      }
    }
    if (xs.length) bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const bw = bb[2] - bb[0];
  const bh = bb[3] - bb[1];
  // Small countries get more context around them.
  const sp0 = Math.max(bw, bh * AR, 36);
  const span = sp0 * (sp0 < 30 ? 3 : sp0 < 60 ? 2.3 : sp0 < 120 ? 1.75 : 1.35);
  const vw = Math.min(span, world.w);
  const vh = vw / AR;
  const cx = (bb[0] + bb[2]) / 2;
  const cy = (bb[1] + bb[3]) / 2;
  const vx = cx - vw / 2;
  const vy = cy - vh / 2;

  const paths: { id: string; d: string; fill: string; me: boolean }[] = [];
  const labs: { x: number; y: number; n: string; pr: number }[] = [];
  for (const [k, m] of Object.entries(world.c)) {
    const b = m.bb;
    const isMe = k === id;
    const outside = b[2] < vx || b[0] > vx + vw || b[3] < vy || b[1] > vy + vh;
    if (!isMe && outside && b[2] - b[0] < 500) continue;
    paths.push({ id: k, d: m.d, fill: isMe ? 'var(--goc-ink)' : m.g ? 'var(--goc-map-land)' : 'var(--goc-map-land2)', me: isMe });
    if (isMe) continue;
    const lx = ((m.lp[0] - vx) / vw) * 100;
    const ly = ((m.lp[1] - vy) / vh) * 100;
    const mg = 2;
    const touch = b[0] <= bb[2] + mg && b[2] >= bb[0] - mg && b[1] <= bb[3] + mg && b[3] >= bb[1] - mg;
    // Very small states are labelled only when they are the answer.
    const wee = Math.max(b[2] - b[0], b[3] - b[1]) < vw / 50;
    if (!wee && lx > 8 && lx < 92 && ly > 6 && ly < 94) labs.push({ x: lx, y: ly, n: m.n, pr: (touch ? 0 : 10) + m.lr });
  }
  paths.sort((a, b) => Number(a.me) - Number(b.me));
  labs.sort((a, b) => a.pr - b.pr);
  // Label boxes in % of the frame, from its measured size and the names' measured widths. The answer is placed
  // first. A neighbour that would touch a placed name is moved a little (up or down, then sideways) to the
  // nearest free spot so labels do not overlap.
  // Use short forms for long names so every neighbour stays labelled.
  const W = boxW || (narrow ? 340 : 300);
  const pxw = W / 100;
  const pxh = W / AR / 100;
  const box = (n: string, px: number, weight: number) => ({ w: (textWidth(n, px, weight) + 6) / pxw, h: (px * 1.5 + 2) / pxh });
  const meName = shortName(name);
  const kept: { x: number; y: number; w: number; h: number; n: string; me?: boolean }[] = [];
  const place = (x0: number, y0: number, n: string, px: number, weight: number, me?: boolean) => {
    const { w, h } = box(n, px, weight);
    const fit = (x: number, y: number) => ({ x: Math.min(Math.max(x, w / 2 + 0.5), 99.5 - w / 2), y: Math.min(Math.max(y, h / 2 + 0.5), 99.5 - h / 2) });
    const hit = (x: number, y: number) =>
      kept.reduce((a, k) => a + Math.max(0, (k.w + w) / 2 - Math.abs(k.x - x)) * Math.max(0, (k.h + h) / 2 - Math.abs(k.y - y)), 0);
    let best = fit(x0, y0);
    let bestHit = hit(best.x, best.y);
    for (const [dx, dy] of NUDGES) {
      if (bestHit === 0) break;
      const c = fit(x0 + dx * w, y0 + dy * h);
      const v = hit(c.x, c.y);
      if (v < bestHit) [best, bestHit] = [c, v];
    }
    kept.push({ ...best, w, h, n, me });
  };
  place(((me.lp[0] - vx) / vw) * 100, ((me.lp[1] - vy) / vh) * 100, meName, 12, 700, true);
  for (const l of labs.slice(0, narrow ? 7 : 10)) place(l.x, l.y, shortName(l.n), 11, 500);
  // Small islands (Maldives, Kiribati) barely show as shapes: ring them.
  const tiny = Math.max(bw, bh) < vw / 8;
  const ringR = Math.max(vw / 60, Math.max(bw, bh) / 2 + vw / 80);

  return (
    <div ref={ref} className="nmap" role="img" aria-label={`Map of ${name} and its neighbours`} style={{ width: narrow ? '100%' : 300, aspectRatio: String(AR) }}>
      <svg viewBox={`${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`} preserveAspectRatio="xMidYMid meet">
        {paths.map((p) => (
          <path key={p.id} d={p.d} style={{ fill: p.fill, stroke: 'var(--goc-map-edge)' }} fillRule="evenodd" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        ))}
        {tiny && <circle cx={cx} cy={cy} r={ringR} fill="none" style={{ stroke: 'var(--goc-ink)' }} strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      </svg>
      {kept.map((k) => (
        <span
          key={k.n}
          // Placed by its left edge, so the box drawn is the box the placement checked (inside the frame).
          className={'nlab' + (k.me ? ' nlab-me' : '')}
          style={{ left: `${(k.x - k.w / 2 + 3 / pxw).toFixed(2)}%`, top: `${k.y.toFixed(2)}%`, fontSize: k.me ? 12 : 11, fontWeight: k.me ? 700 : 500, color: k.me ? 'var(--goc-ink)' : 'var(--goc-ink-2)' }}
        >
          {k.n}
        </span>
      ))}
    </div>
  );
}
