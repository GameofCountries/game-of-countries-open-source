import { SOURCE_URL } from '../lib/config';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import flagSprite from '../assets/flags.png';
import FLAGS from '../assets/flags.json';

export function TradleLink() {
  return <a href="https://games.oec.world/en/tradle/" target="_blank" rel="noreferrer">Tradle<span className="sr"> (new tab)</span></a>;
}

export function SourceCodeLink() {
  return <a href={SOURCE_URL} target="_blank" rel="noreferrer">Source code on GitHub<span className="sr"> (new tab)</span></a>;
}

// Flags: flag-icons 4x3 (MIT), rendered into one sprite by scripts/build-flag-sprite.mjs.

export function Flag({ a2, big, label }: { a2: string | null | undefined; big?: boolean; label?: string }) {
  const cls = 'flag' + (big ? ' big' : '');
  const i = a2 ? FLAGS.i[a2.toLowerCase() as keyof typeof FLAGS.i] : undefined;
  if (i == null) return <span className={cls} aria-hidden="true" />;
  const w = big ? 48 : 24;
  const h = big ? 36 : 18;
  return (
    <span
      className={cls}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        backgroundImage: `url(${flagSprite})`,
        backgroundSize: `${FLAGS.cols * w}px ${FLAGS.rows * h}px`,
        backgroundPosition: `-${(i % FLAGS.cols) * w}px -${Math.floor(i / FLAGS.cols) * h}px`,
      }}
    />
  );
}

export function WarnIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3l9.5 17h-19z" />
      <path d="M12 10v4M12 17v.5" />
    </svg>
  );
}

export function InfoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.5" />
    </svg>
  );
}

export function Arrow({ deg, size = 20 }: { deg: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ transform: `rotate(${deg}deg)` }}>
      <path d="M12 3l6 9h-4v9h-4v-9H6z" style={{ fill: 'var(--goc-link)' }} />
    </svg>
  );
}

/** A wrong guess: a square-cut cross in the wrong colour. */
export function MissMark({ size = 14 }: { size?: number }) {
  return (
    <svg className="miss-mark" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
    </svg>
  );
}

/** Width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function useNarrow(px = 760): boolean {
  const q = `(max-width: ${px}px)`;
  const [n, setN] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setN(m.matches);
    m.addEventListener('change', on);
    on();
    return () => m.removeEventListener('change', on);
  }, [q]);
  return n;
}

/** The drawn "i" mark of every note toggle: a small square frame with an italic i. */
export function InfoMark() {
  return (
    <span className="ib" aria-hidden="true">
      i
    </span>
  );
}

/** A drawn caret for toggles that open downwards; it turns over when open. */
export function Caret({ open }: { open: boolean }) {
  return (
    <svg className={'caret' + (open ? ' up' : '')} width="9" height="9" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

let noteSeq = 0;
export interface NoteItem {
  label: string;
  /** A caveat: the label takes the caution colour. */
  warn?: boolean;
  body: React.ReactNode;
}

/** One line of note toggles ("i Source · i Data notes"). Each opens its note as a footnote block under the
 *  whole line, so the line itself never moves sideways. */
export function Notes({ items, className }: { items: NoteItem[]; className?: string }) {
  const [open, setOpen] = useState<boolean[]>(() => items.map(() => false));
  const [base] = useState(() => `note-${++noteSeq}`);
  const shown = items.map((_, i) => open[i] ?? false);
  return (
    <div className={'notes' + (className ? ' ' + className : '')}>
      <div className="notes-row">
        {items.map((it, i) => (
          <button
            key={it.label}
            type="button"
            className={'note-tap' + (it.warn ? ' is-warn' : '') + (shown[i] ? ' open' : '')}
            aria-expanded={shown[i]}
            aria-controls={`${base}-${i}`}
            onClick={() => setOpen((o) => items.map((_, j) => (j === i ? !(o[j] ?? false) : (o[j] ?? false))))}
          >
            <InfoMark />
            {it.label}
          </button>
        ))}
      </div>
      {items.map((it, i) =>
        shown[i] ? (
          <div key={it.label} id={`${base}-${i}`} className={'note-body' + (it.warn ? ' is-warn' : '')}>
            {it.body}
          </div>
        ) : null,
      )}
    </div>
  );
}

/** Keep citations and dates separate from explanations of the chart. */
export function SourceNotes({ source, children }: { source: React.ReactNode; children?: React.ReactNode }) {
  const items: NoteItem[] = [{ label: 'Source', body: source }];
  if (children) items.push({ label: 'Data notes', warn: true, body: children });
  return <Notes items={items} />;
}

/** A single note toggle, for places with one note only. */
export function Fold({ label, warn, children }: { label: string; warn?: boolean; children: React.ReactNode }) {
  return <Notes items={[{ label, warn, body: children }]} />;
}

/** Position among countries (1 = highest), behind a quiet toggle; the median, mean and standard deviation open
 *  as one line under it. */
export function Cmp({ rk, n, med, avg, sd }: { rk: number; n: number; med?: string; avg: string; sd: string }) {
  const label = `Position ${rk} of ${n} countries (1 is the highest).${med ? ` Median ${med}.` : ''} Average ${avg}, standard deviation ${sd}.`;
  const [open, setOpen] = useState(false);
  return (
    <span className={'num cmp' + (open ? ' open' : '')} title={label}>
      <button type="button" className="cmp-tap" aria-expanded={open} aria-label={`${label} ${open ? 'Hide' : 'Show'} details.`} onClick={() => setOpen(!open)}>
        #{rk} of {n}
        <Caret open={open} />
      </button>
      {open && (
        <span className="cmp-clean">
          {med && (
            <span>
              Median <b>{med}</b>
            </span>
          )}
          <span>
            Mean <b>{avg}</b>
          </span>
          <span>
            SD <b>{sd}</b>
          </span>
        </span>
      )}
    </span>
  );
}

/** A drawn plus that becomes a minus when its panel is open. */
export function PlusMinus({ open }: { open: boolean }) {
  return (
    <svg className="pm" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d={open ? 'M1 7h12' : 'M1 7h12M7 1v12'} stroke="currentColor" strokeWidth="2" strokeLinecap="square" fill="none" />
    </svg>
  );
}

/** The middle value (the mean of the two middle values for an even count). */
export function medianOf(values: (number | null | undefined)[]): number | null {
  const all = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  if (!all.length) return null;
  const m = all.length >> 1;
  return all.length % 2 ? all[m] : (all[m - 1] + all[m]) / 2;
}

/** Rank (1 = highest), median, mean and standard deviation of v among values. */
export function rankOf(v: number | null | undefined, values: (number | null | undefined)[]) {
  const all = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  if (v == null || !all.length) return null;
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  const sd = Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / all.length);
  return { rk: 1 + all.filter((x) => x > v).length, n: all.length, median: medianOf(all) as number, mean, sd };
}

/** Drawn pictograms for the modes, the challenges and streaks: square-cut, 2 px strokes in the current colour,
 *  so they print like the rest of the page on every device (they replace colour emoji). */
export type IconName = 'daily' | 'free' | 'exports' | 'power' | 'compare' | 'flame';
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'miter' as const, strokeLinecap: 'square' as const };
  return (
    <svg className={'icon icon-' + name} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {name === 'daily' && (
        // A globe: circle, equator, one meridian ellipse.
        <g {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
        </g>
      )}
      {name === 'free' && (
        // A die showing five.
        <g>
          <rect x="3.5" y="3.5" width="17" height="17" {...p} />
          {[
            [8, 8],
            [16, 8],
            [12, 12],
            [8, 16],
            [16, 16],
          ].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x - 1.5} y={y - 1.5} width="3" height="3" fill="currentColor" />
          ))}
        </g>
      )}
      {name === 'exports' && (
        // A shipping crate: box, lid line and a cross brace.
        <g {...p}>
          <rect x="3" y="6" width="18" height="14" />
          <path d="M3 10h18M7 10l10 10M17 10L7 20" />
        </g>
      )}
      {name === 'compare' && <path d="M3 20V9h6v11zM15 20V4h6v16z" {...p} />}
      {name === 'power' && <path d="M13 2L5 14h6l-1 8 8-12h-6z" {...p} />}
      {name === 'flame' && <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z" fill="currentColor" stroke="none" />}
    </svg>
  );
}

/** Scroll behaviour that respects the reduced-motion setting (JS smooth scrolling ignores the CSS rule). */
export function scrollBehavior(): ScrollBehavior {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/** A drawn close mark, so every close control looks the same. */
export function CloseMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}
