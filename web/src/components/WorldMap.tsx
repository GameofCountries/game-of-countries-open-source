// Pick-a-country map: drag to pan, pinch or wheel to zoom, tap or click to select.
// While a pointer is down the SVG viewBox is changed directly (no React render per move); the final
// view is saved to state on release.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Country, WorldData } from '../lib/types';
import { DETAIL_ZOOM, labelFontPx, needsDot, placeLabels } from '../lib/labels';
import { useWidth } from './common';

interface View {
  z: number;
  cx: number;
  cy: number;
}

const ZMAX = 24;

// Opening the games menu should not redraw every country.
export const WorldMap = memo(function WorldMap({
  world,
  byId,
  picked,
  guessed,
  narrow,
  onPick,
}: {
  world: WorldData;
  byId: Record<string, Country>;
  picked: string | null;
  guessed: string[];
  narrow: boolean;
  onPick: (id: string) => void;
}) {
  const WW = world.w;
  const WH = world.h;
  const AR = narrow ? 1.6 : 2.05;
  const [view, setView] = useState<View>({ z: 1, cx: WW / 2, cy: WH / 2 });
  const [boxRef, boxW] = useWidth<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const labelsRef = useRef<HTMLDivElement | null>(null);
  const G = useRef<{
    pts: Record<number, { x: number; y: number }>;
    start: (View & { x: number; y: number; dist: number; mx: number; my: number }) | null;
    cur: (View & { s: string }) | null;
    moved: boolean;
    dragged: boolean;
    rect: DOMRect | null;
  }>({ pts: {}, start: null, cur: null, moved: false, dragged: false, rect: null });

  const clampZ = (z: number) => Math.max(1, Math.min(ZMAX, z));
  const clampC = (cx: number, cy: number, z: number): [number, number] => {
    const w = WW / z;
    const h = w / AR;
    const x = Math.max(w / 2, Math.min(WW - w / 2, cx));
    const y = h >= WH ? WH / 2 : Math.max(h / 2, Math.min(WH - h / 2, cy));
    return [x, y];
  };
  const vbOf = (z: number, cx: number, cy: number) => {
    const [x, y] = clampC(cx, cy, z);
    const w = WW / z;
    const h = w / AR;
    return { z, cx: x, cy: y, s: `${(x - w / 2).toFixed(2)} ${(y - h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}` };
  };
  const cur = vbOf(view.z, view.cx, view.cy);
  const vw = WW / cur.z;
  const vh = vw / AR;
  const vx = cur.cx - vw / 2;
  const vy = cur.cy - vh / 2;
  const unitPerPx = boxW ? vw / boxW : vw / 600;

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = G.current;
    g.rect = e.currentTarget.getBoundingClientRect();
    g.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    const ids = Object.keys(g.pts).map(Number);
    const p0 = g.pts[ids[0]];
    const p1 = g.pts[ids[1]];
    const base = g.cur ?? cur;
    g.moved = false;
    g.start = {
      z: base.z,
      cx: base.cx,
      cy: base.cy,
      x: p0.x,
      y: p0.y,
      dist: p1 ? Math.hypot(p1.x - p0.x, p1.y - p0.y) : 0,
      mx: p1 ? (p0.x + p1.x) / 2 : p0.x,
      my: p1 ? (p0.y + p1.y) / 2 : p0.y,
    };
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = G.current;
    if (!g.pts[e.pointerId] || !g.start || !g.rect) return;
    g.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    const ids = Object.keys(g.pts).map(Number);
    const p0 = g.pts[ids[0]];
    const p1 = g.pts[ids[1]];
    const st = g.start;
    const r = g.rect;
    const u = WW / st.z / r.width;
    let nz = st.z;
    let ncx: number;
    let ncy: number;
    if (p1 && st.dist) {
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const mx = (p0.x + p1.x) / 2;
      const my = (p0.y + p1.y) / 2;
      nz = clampZ((st.z * dist) / st.dist);
      const u2 = WW / nz / r.width;
      const ax = st.cx + (st.mx - r.left - r.width / 2) * u;
      const ay = st.cy + (st.my - r.top - r.height / 2) * u;
      ncx = ax - (mx - r.left - r.width / 2) * u2;
      ncy = ay - (my - r.top - r.height / 2) * u2;
    } else {
      const dx = e.clientX - st.x;
      const dy = e.clientY - st.y;
      if (!g.moved && Math.hypot(dx, dy) < 5) return;
      ncx = st.cx - dx * u;
      ncy = st.cy - dy * u;
    }
    if (!g.moved) {
      g.moved = true;
      g.dragged = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (labelsRef.current) labelsRef.current.style.opacity = '0';
    }
    g.cur = vbOf(nz, ncx, ncy);
    svgRef.current?.setAttribute('viewBox', g.cur.s);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = G.current;
    delete g.pts[e.pointerId];
    const left = Object.keys(g.pts).map(Number);
    if (left.length) {
      const p = g.pts[left[0]];
      if (g.cur) g.start = { z: g.cur.z, cx: g.cur.cx, cy: g.cur.cy, x: p.x, y: p.y, dist: 0, mx: p.x, my: p.y };
      return;
    }
    const c = g.cur;
    g.start = null;
    g.cur = null;
    if (g.moved && c) {
      if (labelsRef.current) labelsRef.current.style.opacity = '1';
      setView({ z: c.z, cx: c.cx, cy: c.cy });
    }
    g.moved = false;
    setTimeout(() => (g.dragged = false), 0);
  };
  // Wheel zoom: a native listener that is not passive, so a zoom does not also scroll the page.
  // React's onWheel is passive and cannot cancel the scroll. At the zoom limits the page scrolls as usual.
  const onWheel = (e: WheelEvent) => {
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nz = clampZ(cur.z * (e.deltaY < 0 ? 1.25 : 0.8));
    if (nz === cur.z) return;
    e.preventDefault();
    const u = vw / r.width;
    const ax = vx + (e.clientX - r.left) * u;
    const ay = vy + (e.clientY - r.top) * u;
    const u2 = WW / nz / r.width;
    const k = vbOf(nz, ax - (e.clientX - r.left) * u2 + WW / nz / 2, ay - (e.clientY - r.top) * u2 + WW / nz / AR / 2);
    setView({ z: k.z, cx: k.cx, cy: k.cy });
  };
  const wheelRef = useRef(onWheel);
  wheelRef.current = onWheel;
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => wheelRef.current(e);
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, [boxRef]);
  const zoomTo = (z: number, at?: [number, number]) => {
    const [x, y] = clampC(at ? at[0] : cur.cx, at ? at[1] : cur.cy, clampZ(z));
    setView({ z: clampZ(z), cx: x, cy: y });
  };

  const choose = (id: string) => {
    if (G.current.dragged) return;
    const m = world.c[id];
    if (!m?.g || !byId[id]) return;
    onPick(id);
    if (narrow && cur.z < 3) zoomTo(4, m.lp);
  };

  const shapes = useMemo(() => Object.entries(world.c), [world]);
  // Very small countries get a tappable dot, sized in screen pixels.
  const dots = shapes.filter(([, m]) => m.g && needsDot(m, unitPerPx, cur.z));
  // Phone, world view: the dots are drawn but do not take taps, so a tap on Nigeria picks Nigeria and not a
  // small state's dot on top of it. From 2x zoom they can be tapped; typing works at any zoom.
  const dotsTap = !narrow || cur.z >= 2;

  const kept = placeLabels({ shapes, view: [vx, vy, vw, vh], z: cur.z, boxW: boxW || 600, narrow, picked, guessed });

  const pickedName = picked ? byId[picked]?.name : null;
  return (
    <section className="card map-card" aria-label="World map">
      <div className="map-head">
        <h2 className="serif h2 grow">Pick a country on the map</h2>
        <button className="zb" onClick={() => zoomTo(cur.z * 2, picked ? world.c[picked]?.lp : undefined)} aria-label="Zoom in">
          +
        </button>
        <button className="zb" onClick={() => zoomTo(cur.z / 2)} aria-label="Zoom out">
          −
        </button>
        <button className="zb zb-text" onClick={() => setView({ z: 1, cx: WW / 2, cy: WH / 2 })}>
          World
        </button>
      </div>
      <div
        ref={boxRef}
        className="map-box"
        style={{ aspectRatio: String(AR) }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <svg ref={svgRef} viewBox={cur.s} preserveAspectRatio="xMidYMid meet">
          {/* Zoomed names can sit over water. Put their targets behind the actual land and dots. */}
          {cur.z >= DETAIL_ZOOM && kept.map((l) => (
            <rect
              key={'name' + l.id}
              x={l.x - l.w / 2}
              y={l.y - l.h / 2}
              width={l.w}
              height={l.h}
              fill="transparent"
              cursor="pointer"
              onClick={() => choose(l.id)}
            />
          ))}
          {shapes.map(([id, m]) => {
            const isPick = picked === id;
            const isG = guessed.includes(id);
            const fill = isPick ? 'var(--goc-link)' : isG ? 'var(--goc-map-guessed, #F59E0B)' : m.g ? 'var(--goc-map-land)' : 'var(--goc-map-land2)';
            return (
              <path
                key={id}
                d={m.d}
                style={{ fill, stroke: 'var(--goc-map-edge)' }}
                fillRule="evenodd"
                strokeWidth={0.7}
                vectorEffect="non-scaling-stroke"
                className={m.g && !isPick && !isG ? 'mp' : undefined}
                onClick={() => choose(id)}
              />
            );
          })}
          {dots.map(([id, m]) => {
            const isPick = picked === id;
            const isG = guessed.includes(id);
            return (
              <circle
                key={'dot' + id}
                cx={m.lp[0]}
                cy={m.lp[1]}
                r={5 * unitPerPx}
                fillOpacity={isPick || isG ? 1 : 0.55}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                className="mp-dot"
                style={{ fill: isPick ? 'var(--goc-link)' : isG ? 'var(--goc-map-guessed, #F59E0B)' : 'var(--goc-muted)', stroke: 'var(--goc-map-edge)', pointerEvents: dotsTap ? undefined : 'none' }}
                onClick={() => choose(id)}
              />
            );
          })}
        </svg>
        <div ref={labelsRef} className="map-labels">
          {kept.map((l) => (
            <span
              key={l.id}
              style={{
                left: `${((l.x - vx) / vw) * 100}%`,
                top: `${((l.y - vy) / vh) * 100}%`,
                fontSize: labelFontPx(l.strong, narrow),
                fontWeight: l.strong ? 700 : 500,
                color: l.strong === 2 ? 'var(--goc-ink)' : l.strong === 1 ? 'var(--goc-warning)' : 'var(--goc-ink-2)',
              }}
            >
              {l.n}
            </span>
          ))}
        </div>
      </div>
      {/* What the two map colours mean. */}
      <div className="map-key small muted" aria-hidden="true">
        <span>
          <span className="map-key-sw" style={{ background: 'var(--goc-map-guessed, #F59E0B)' }} /> Already guessed
        </span>
        <span>
          <span className="map-key-sw" style={{ background: 'var(--goc-link)' }} /> Selected
        </span>
      </div>
      {pickedName && <div className="small muted">Selected: {pickedName}</div>}
    </section>
  );
});
