import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import { CAT, JOB_BANDS, JOB_GROUPS } from '../lib/config';
import { lc, money, pct, shortDesc, softHyphens, tight, yr, yrc } from '../lib/format';
import { exportItemNote, exportWarning, productNote } from '../lib/exportNotes';
import { catTotals } from '../lib/model';
import { squarify } from '../lib/squarify';
import type { ExportsClue as Clue, GameData, Jobs } from '../lib/types';
import { CloseMark, SourceNotes, scrollBehavior, useWidth } from './common';

interface Tile {
  id: string;
  name: string;
  value: number;
  bg: string;
  fg: string;
  hatch?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Line height in px of the wrapped short label (`.tw`: 11 px text on phones, 12.5 px wider, line-height 1.05). */
const twLine = (narrow: boolean) => (narrow ? 11.55 : 13.125);
/** Space kept free under an opened detail box, for the phone's docked "Make a guess" bar. */
const DOCK_CLEAR = 90;


interface Detail {
  kind: 'g';
  bg: string;
  title: string;
  val: string;
  lines: string[];
  subs: string[];
  note: string;
  /** The customs (HS) wording, folded under the plain lines. */
  official?: { code: string; text: string | null; chapter: string | null };
}

function TreemapTiles({
  box,
  tiles,
  total,
  width,
  height,
  narrow,
  selected,
  ring,
  onPick,
  what,
}: {
  box: RefObject<HTMLElement | null>;
  tiles: Tile[];
  total: number;
  width: number;
  height: number;
  narrow: boolean;
  selected: string | null;
  ring: string;
  onPick: (id: string) => void;
  what: string;
}) {
  const labOK = (t: Tile) => (narrow ? t.w > 58 && t.h > 40 : t.w > 72 && t.h > 58);
  // Phone: a short label only where about six characters fit; shorter fragments ("Gra…") were noise.
  const labSOK = (t: Tile) => (narrow ? t.w > 56 && t.h > 16 : t.w > 58 && t.h > 22);
  // Smaller tiles, every width: the name wraps (hyphens only at syllable breaks) over as many lines as the tile
  // holds, and the last line ends in "…" when it does not all fit. Tiles under 30 px wide stay blank.
  const wrapLines = (t: Tile) => (t.w >= 30 ? Math.floor((t.h - 4) / twLine(narrow)) : 0);
  // After layout, with the real font: a word wider than its tile is never cut mid-word; that name keeps to one
  // line ending in "…". A value and share that do not both fit drop the share, so a figure is never cut
  // inside the number.
  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    const fit = () => {
      // Reset, measure, then write. Interleaving these forces layout per tile.
      const names = [...root.querySelectorAll<HTMLElement>('.tw')];
      const values = [...root.querySelectorAll<HTMLElement>('.tv')];
      for (const el of names) el.classList.remove('tw-cut');
      for (const el of values) el.classList.remove('tv-short');
      const overflows = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 0.5;
      const cut = names.filter(overflows);
      const short = values.filter(overflows);
      for (const el of cut) el.classList.add('tw-cut');
      for (const el of short) el.classList.add('tv-short');
    };
    fit();
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
    };
  }, [box, tiles, width, height, narrow]);
  // One tab stop for the whole chart; arrow keys move between tiles (roving tabindex).
  const [cur, setCur] = useState(0);
  const at = Math.min(cur, Math.max(0, tiles.length - 1));
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const k = e.key;
    const n = k === 'ArrowRight' || k === 'ArrowDown' ? i + 1 : k === 'ArrowLeft' || k === 'ArrowUp' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? tiles.length - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(tiles.length - 1, n));
    setCur(j);
    const sib = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button.tile')[j];
    sib?.focus();
  };
  return (
    <>
      {tiles.map((t, i) => {
        const on = selected === t.id;
        const share = pct((t.value / total) * 100);
        const tip = `${t.name}: ${money(t.value)}, ${share} of ${what}`;
        return (
          <button
            key={t.id}
            className={t.hatch ? 'tile hatch' : 'tile'}
            title={tip}
            aria-label={tip}
            aria-pressed={on}
            tabIndex={i === at ? 0 : -1}
            onKeyDown={(e) => onKey(e, i)}
            onFocus={() => setCur(i)}
            onClick={() => onPick(t.id)}
            style={{
              left: `${(t.x / width) * 100}%`,
              top: `${(t.y / height) * 100}%`,
              width: `${(t.w / width) * 100}%`,
              height: `${(t.h / height) * 100}%`,
              ...(t.hatch ? { '--c': t.bg, '--ch': t.bg.replace(/\)$/, '-hatch)') } : { background: t.bg }),
              color: t.fg,
              outline: on ? `3px solid ${ring}` : undefined,
            } as CSSProperties}
          >
            {labOK(t) ? (
              <>
                <span className="clamp tl">{t.name}</span>
                <span className="num tv">
                  {tight(money(t.value))}
                  <span className="tv-share">{' · ' + share}</span>
                </span>
              </>
            ) : wrapLines(t) >= 1 ? (
              <span className="tw" style={{ WebkitLineClamp: wrapLines(t) }}>
                {softHyphens(t.name)}
              </span>
            ) : labSOK(t) ? (
              <span className="ts">{t.name}</span>
            ) : null}
          </button>
        );
      })}
    </>
  );
}

function DetailBox({ det, onClose, wide, headRef }: { det: Detail; onClose: () => void; wide?: boolean; headRef?: RefObject<HTMLElement | null> }) {
  // A newly opened detail scrolls the page down only as far as it needs to show the detail (clear of the
  // phone's docked bar), and never past the point where the panel's heading ("Goods exports", total) sits
  // just under the sticky top bar. It never scrolls up.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = ref.current?.getBoundingClientRect();
    const h = headRef?.current?.getBoundingClientRect();
    if (!d || !h) return;
    const bar = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0;
    const need = d.bottom - (window.innerHeight - DOCK_CLEAR);
    const dy = Math.min(need, h.top - bar);
    if (dy > 0) window.scrollBy({ top: dy, behavior: scrollBehavior() });
  }, [det.title, headRef]);
  return (
    <div ref={ref} className={'detail' + (wide ? ' wide' : '')} aria-live="polite" style={{ boxShadow: `inset 0 0 0 2px ${det.bg}` }}>
      <div className="detail-head">
        <span className="sw14" style={{ background: det.bg }} />
        <div className="detail-title">
          <strong className="serif">{det.title}</strong>
          <span className="num muted">{det.val}</span>
        </div>
        <button className="close" onClick={onClose} aria-label="Close details">
          <CloseMark />
        </button>
      </div>
      {det.lines.map((l, i) => (
        <div key={i} className="detail-line">
          {l}
        </div>
      ))}
      {det.subs.length > 0 && (
        <div className="chips">
          {det.subs.map((s, i) => (
            <span key={i} className="chip">
              {s}
            </span>
          ))}
        </div>
      )}
      {det.note && <div className="small warn-text">{det.note}</div>}
      {det.official && (
        <details key={det.title} className="kvd det-official">
          <summary>Official customs heading</summary>
          <div>
            {det.official.text && (
              <p>
                <span className="num">HS {det.official.code}</span>: {det.official.text}.
              </p>
            )}
            {det.official.chapter && <p>Part of chapter {det.official.code.slice(0, 2)}: {lc(det.official.chapter)}.</p>}
          </div>
        </details>
      )}
    </div>
  );
}

/** "All other vehicles & transport"; "Other manufactures" becomes "All other manufactures". */
const allOther = (label: string) => 'All other ' + lc(label.replace(/^Other /, ''));

function count(n: number): string {
  return n >= 1e6 ? `${n / 1e6 >= 100 ? Math.round(n / 1e6) : (n / 1e6).toFixed(1)} million` : `${Math.round(n / 1e3)} thousand`;
}

/** "Where people work": share of jobs in the three broad sectors; tap one for its activity groups. */
/** Where people work. `bare`: inside the Tips box, whose tab is its title, so no frame and no heading. */
/** Sectors at least this share of jobs carry their name in the bar. */
const LABEL_MIN = 14;

export function JobsPanel({ jobs, bare }: { jobs: Jobs | undefined; bare?: boolean }) {
  const [sel, setSel] = useState<string | null>(null);
  const box = bare ? 'panel tip-body' : 'card panel';
  if (!jobs)
    return (
      <section className={box} aria-label="Where people work">
        {!bare && (
          <div className="panel-head">
            <h2 className="serif h2">Where people work</h2>
          </div>
        )}
        <div className="empty">No data for this country.</div>
      </section>
    );
  const sh = jobs.s;
  const tot = JOB_GROUPS.reduce((a, g) => a + (sh[g[0]] || 0), 0) || 1;
  const band: Record<string, number> = {};
  JOB_GROUPS.forEach((g) => (band[g[2]] = (band[g[2]] || 0) + (sh[g[0]] || 0)));
  const bands = JOB_BANDS.filter(([b]) => band[b] > 0);
  const selBand = sel ? bands.find(([b]) => b === sel) : null;
  const rows = sel
    ? JOB_GROUPS.filter((g) => g[2] === sel && (sh[g[0]] || 0) > 0).sort((a, b) => (sh[b[0]] || 0) - (sh[a[0]] || 0))
    : [];
  const rmx = rows.length ? (sh[rows[0][0]] || 0) / tot : 1;
  return (
    <section className={box} aria-label="Where people work">
      {bare ? (
        <div className="tip-lead">
          {jobs.n ? (
            <>
              <span className="num">{count(jobs.n)}</span> people in work{yrc(jobs.y)}
            </>
          ) : (
            yr(jobs.y)
          )}
        </div>
      ) : (
        <div className="panel-head">
          <h2 className="serif h2">Where people work</h2>
          {jobs.n ? (
            <span className="num total">
              {count(jobs.n)} <span className="yr">people in work{yrc(jobs.y)}</span>
            </span>
          ) : (
            <span className="yr">{yr(jobs.y)}</span>
          )}
        </div>
      )}
      <div role="group" aria-label="Share of jobs in each broad sector" className="jobs-bar">
        {bands.map(([b, bg]) => {
          const p = (band[b] / tot) * 100;
          const on = sel === b;
          return (
            <button
              key={b}
              className="tile jb"
              aria-pressed={on}
              aria-label={`${b}: ${pct(p)} of all jobs`}
              title={`${b}: ${pct(p)} of all jobs`}
              onClick={() => setSel(on ? null : b)}
              style={{ flex: `${Math.max(p, 1.5)} 1 0`, background: bg, outline: on ? '3px solid var(--goc-ink, currentColor)' : undefined }}
            >
              <span className="jb-n">{p >= LABEL_MIN ? b : ''}</span>
              <span className="num jb-p">{p >= LABEL_MIN ? pct(p) : ''}</span>
            </button>
          );
        })}
      </div>
      {/* One set of labels: wide sectors carry their name and share in the bar; the legend names only the
          sectors too narrow for a label, so nothing is said twice. */}
      {bands.some(([b]) => (band[b] / tot) * 100 < LABEL_MIN) && (
      <div className="legend jb-legend" aria-hidden="true">
        {bands.filter(([b]) => (band[b] / tot) * 100 < LABEL_MIN).map(([b, bg]) => (
          <span key={b}>
            <span className="sw10" style={{ background: bg }} />
            {b} <span className="num muted">{pct((band[b] / tot) * 100)}</span>
          </span>
        ))}
      </div>
      )}
      {selBand && (
        <div className="detail" aria-live="polite" style={{ boxShadow: `inset 0 0 0 2px ${selBand[1]}` }}>
          <div className="detail-head">
            <span className="sw14" style={{ background: selBand[1] }} />
            <strong className="serif">
              {sel} <span className="num muted jb-of">{pct((band[sel!] / tot) * 100)} of all jobs</span>
            </strong>
            <button className="close" onClick={() => setSel(null)} aria-label="Close details">
              <CloseMark />
            </button>
          </div>
          <div className="jobs-rows">
            {rows.map((g) => {
              const p = ((sh[g[0]] || 0) / tot) * 100;
              return (
                <div key={g[0]} className="jobs-row" title={g[3]}>
                  <span>{g[1]}</span>
                  <div className="jr-track">
                    <div style={{ width: `${((p / 100 / rmx) * 100).toFixed(1)}%`, background: selBand[1] }} />
                  </div>
                  <span className="num strong">{pct(p)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <SourceNotes source={<p>International Labour Organization (ILO), modelled estimates of employment by economic activity ({jobs.y}).</p>}>
        <p>Each percentage shows the share of workers in that sector. Estimates are less reliable where labour surveys are scarce.</p>
      </SourceNotes>
    </section>
  );
}

export function ExportsClue({
  data,
  clue,
  narrow,
}: {
  data: GameData;
  clue: Clue;
  narrow: boolean;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [gRef, gW] = useWidth<HTMLDivElement>();
  const L = data.labels;
  const g = clue.g;
  const warning = g && exportWarning(g);
  const tmH = narrow ? 340 : 380;

  const gTiles = useMemo<Tile[]>(() => {
    if (!g || !gW) return [];
    const cats = catTotals(g);
    const rects = squarify(
      cats.map((c) => c.v),
      0,
      0,
      gW,
      tmH,
    );
    const out: Tile[] = [];
    cats.forEach((c, ci) => {
      const r = rects[ci];
      const its: { id: string; name: string; value: number; hatch?: boolean }[] = g.items
        .filter((it) => it[1] === c.key)
        .map((it) => ({ id: it[0], name: shortDesc(L.hs4[it[0]] ?? `HS ${it[0]}`, 70), value: it[2] }));
      if (g.rest[c.key]) its.push({ id: 'rest:' + c.key, name: allOther(c.label), value: g.rest[c.key], hatch: true });
      its.sort((a, b) => b.value - a.value);
      const rr = squarify(
        its.map((x) => x.value),
        r.x,
        r.y,
        r.w,
        r.h,
      );
      its.forEach((it, k) => out.push({ ...it, bg: c.bg, fg: c.fg, ...rr[k] }));
    });
    return out;
  }, [g, gW, L, tmH]);

  const det = useMemo<Detail | null>(() => {
    if (!sel || !g) return null;
    if (sel.startsWith('rest:')) {
      const key = sel.slice(5);
      const c = CAT[key];
      const v = g.rest[key];
      const listed = g.items.filter((it) => it[1] === key).length;
      const parts = (g.rp[key] || []).filter(([, pv]) => pv / v >= 0.01);
      return {
        kind: 'g',
        bg: c.bg,
        title: allOther(c.label),
        val: `${money(v)} · ${pct((v / g.t) * 100)} of goods exports`,
        lines: [
          listed
            ? `Many smaller ${lc(c.label)} products, added together. The ${listed} largest have their own boxes.`
            : `All ${lc(c.label)} products, added together. None is among the ${g.items.length} largest export items.`,
          ...(parts.length > 1 ? ['Made up of:'] : []),
        ],
        subs: parts.length > 1 ? parts.map(([k16, pv]) => `${L.g16[k16] ?? k16}: ${money(pv)}`) : [],
        note: '',
      };
    }
    const it = g.items.find((x) => x[0] === sel);
    if (!it) return null;
    const c = CAT[it[1]];
    const official = L.hs4o[it[0]];
    const chapter = L.hs2[it[0].slice(0, 2)];
    const lines: string[] = [];
    // Plain words first; the customs wording of the heading and its chapter is folded below.
    lines.push(`Category: ${lc(c.label)}, worth ${money(g.groups[it[1]])} (${pct((g.groups[it[1]] / g.t) * 100)} of goods exports).`);
    const kids = it[3].filter(([, v]) => v / it[2] >= 0.01);
    if (kids.length > 1) lines.push('Main products inside it:');
    return {
      kind: 'g',
      bg: c.bg,
      title: shortDesc(L.hs4[it[0]] ?? `HS ${it[0]}`, 90),
      val: `${money(it[2])} · ${pct((it[2] / g.t) * 100)} of goods exports`,
      lines,
      subs: kids.length > 1 ? kids.map(([code, v]) => `${shortDesc(L.hs6[code] ?? code, 70)}: ${money(v)}`) : [],
      note: exportItemNote(it[0]),
      official: official || chapter ? { code: it[0], text: official ?? null, chapter: chapter ?? null } : undefined,
    };
  }, [sel, g, L]);

  const close = () => setSel(null);
  const cats = g ? catTotals(g) : [];
  const headRef = useRef<HTMLDivElement>(null);

  return (
    <>
      <div className="panels">
        <section className="card panel" aria-label="Goods exports">
          <div ref={headRef} className="panel-head">
            <h2 className="serif h2">Goods exports</h2>
            {g && (
              <span className="num total">
                {tight(money(g.t))} <span className="yr">{yr(g.y)}</span>
              </span>
            )}
          </div>
          {g ? (
            <>
              {warning && <div className="small13 warn-text">{warning}</div>}
              <div ref={gRef} className="treemap" style={{ height: tmH }}>
                <TreemapTiles box={gRef} tiles={gTiles} total={g.t} width={gW || 1} height={tmH} narrow={narrow} selected={sel} ring="var(--goc-ink)" onPick={(id) => setSel(sel === id ? null : id)} what="goods exports" />
              </div>
              {det && <DetailBox det={det} onClose={close} headRef={headRef} />}
              <div className="legend">
                {cats.map((c) => (
                  <span key={c.key}>
                    <span className="sw10" style={{ background: c.bg }} />
                    {c.label} <span className="num muted">{pct((c.v / g.t) * 100)}</span>
                  </span>
                ))}
                {/* Explain striped tiles next to the colour key. */}
                {gTiles.some((t) => t.hatch) && (
                  <span className="legend-hatch">
                    <span className="sw10 sw-hatch" />
                    all other items of a category
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="empty">No data for this country.</div>
          )}
          {g && (
            <SourceNotes source={<p>CEPII BACI, goods exports ({g.y}).</p>}>
              <p>Each percentage shows a share of total goods exports. Services such as tourism are excluded.</p>
              <p>{productNote}</p>
              {!warning && g.items.some(([code]) => code === '8802' || code.startsWith('89')) && (
                <p>A ship or aircraft sold abroad can count as an export where it was registered, even if it was built elsewhere.</p>
              )}
            </SourceNotes>
          )}
        </section>
      </div>
    </>
  );
}
