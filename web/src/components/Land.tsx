import type { GameData, Geo, GeoKey, GeoMeta } from '../lib/types';
import { Cmp, Notes } from './common';

/** The three land and resource measures: label, unit, number format, gauge colours, what it is. */
export const LAND: { k: GeoKey; name: string; unit: string; fmt: (v: number) => string; lo: string; hi: string; desc: string; src: string }[] = [
  {
    k: 'pv',
    name: 'Sun for solar panels',
    unit: 'kWh a day per kW of panels',
    fmt: (v) => v.toFixed(2),
    lo: 'var(--goc-surface-2, #FEF3C7)',
    hi: 'var(--goc-p-solar, #D97706)',
    desc: 'Estimated daily output for each kilowatt of installed solar panels.',
    src: 'World Bank ESMAP and Solargis',
  },
  {
    k: 'water',
    name: 'Fresh water per person',
    unit: 'm³ a year',
    fmt: (v) => (v >= 10000 ? Math.round(v / 1000) + 'k' : Math.round(v).toLocaleString('en-US')),
    lo: 'var(--goc-surface-2, #DBEAFE)',
    hi: 'var(--goc-p-hydro, #1D4ED8)',
    desc: 'Renewable fresh water from precipitation within the country, divided by population.',
    src: 'FAO AQUASTAT via the World Bank',
  },
  {
    k: 'dens',
    name: 'Population density',
    unit: 'people per km²',
    fmt: (v) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1)),
    lo: 'var(--goc-surface-2, #EDE9FE)',
    hi: 'var(--goc-ink, #6D28D9)',
    desc: 'People per square kilometre of land, excluding inland water.',
    src: 'World Bank population and land area. For Taiwan we use DGBAS population and FAOSTAT land area',
  },
];

function Gauge({ m, v, meta }: { m: (typeof LAND)[number]; v: Geo[GeoKey]; meta: GeoMeta | undefined }) {
  if (!v || !meta)
    return (
      <div className="gauge">
        <div className="gauge-head">
          <span className="strong small13">{m.name}</span>
        </div>
        <div className="gauge-pend" />
        <div className="small muted">No data for this country.</div>
      </div>
    );
  const f = (x: number) => (meta.log ? Math.log10(Math.max(x, 1e-6)) : x);
  const pos = Math.max(0, Math.min(100, ((f(v[0]) - f(meta.lo)) / (f(meta.hi) - f(meta.lo))) * 100));
  // Log scales end at the 5th and 95th percentiles, so their ends are not the lowest and highest countries.
  const ends = meta.log ? ['5% of countries below', '5% of countries above'] : ['Lowest', 'Highest'];
  return (
    <div className="gauge">
      <div className="gauge-head">
        <span className="strong small13">{m.name}</span>
        <span className="num strong">
          {m.fmt(v[0])} <span className="yr">{m.unit}</span>
        </span>
      </div>
      <div className="gauge-track" style={{ background: `linear-gradient(90deg, ${m.lo}, ${m.hi})` }}>
        <div className="gauge-mark" style={{ left: `${pos.toFixed(1)}%` }} />
      </div>
      {/* One line under the bar: the two ends, with the rank between them. */}
      <div className="gauge-ends">
        <span>
          {ends[0]} {m.fmt(meta.lo)}
        </span>
        <Cmp rk={v[2]} n={meta.n} avg={m.fmt(meta.mean)} sd={m.fmt(meta.sd)} />
        <span className="r">
          {ends[1]} {m.fmt(meta.hi)}
        </span>
      </div>
    </div>
  );
}

/** Tip for the Power mix game: three scales with position among countries and the average.
 *  `bare`: inside the Tips box, whose tab is its title, so no frame and no heading. */
export function LandPanel({ data, id, narrow, bare }: { data: GameData; id: string; narrow: boolean; bare?: boolean }) {
  const g = data.geo[id];
  return (
    <section className={bare ? 'panel tip-body' : 'card panel'} aria-label="Land and resources">
      {!bare && <h2 className="serif h2">Land and resources</h2>}
      {g ? (
        <div className="gauges" style={{ gridTemplateColumns: narrow ? 'minmax(0,1fr)' : `repeat(${LAND.length}, minmax(0,1fr))` }}>
          {LAND.map((m) => (
            <Gauge key={m.k} m={m} v={g[m.k]} meta={data.geoMeta[m.k]} />
          ))}
        </div>
      ) : (
        <div className="empty">No data for this country.</div>
      )}
      <Notes
        items={[
          {
            label: 'Source',
            body: LAND.map(({ k, name, src }) => {
              const year = g?.[k]?.[1];
              const date = k === 'dens' && g?.areaYear ? `population ${year}, land area ${g.areaYear}` : year;
              return <p key={k}><strong>{name}</strong> · {date ?? 'No data'}<br />{src}.</p>;
            }),
          },
          {
            label: 'Data notes',
            warn: true,
            body: (
              <>
                {LAND.map(({ k, name, desc }) => <p key={k}><strong>{name}</strong> · {desc}</p>)}
                <p>The water and density bars use a logarithmic scale to fit a wide range of values. The ends mark the 5th and 95th percentiles. Values beyond those points appear at the ends.</p>
              </>
            ),
          },
        ]}
      />
    </section>
  );
}
