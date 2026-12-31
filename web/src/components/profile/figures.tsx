import { useState } from 'react';
import { money, pct, the, tight, yr } from '../../lib/format';
import type { Country, GameData, Hints, ProfileData } from '../../lib/types';
import { Cmp, SourceNotes, rankOf } from '../common';

interface Rank {
  rk: number;
  n: number;
  med?: string;
  avg: string;
  sd: string;
}
export interface Stat {
  k: string;
  v: string;
  cmp: Rank | null;
}
export interface KvRow {
  k: string;
  v: React.ReactNode | null;
  y: number | null;
  note: string;
  /** A combined figure can draw on more than one year. */
  years?: string;
  detail?: string;
  cmp?: Rank | null;
}
export interface Section {
  tab: string;
  node: React.ReactNode;
}

/** Ten calendar years including the edition year. */
const recentFrom = (year: number) => year - 9;
/** Who published a country's GDP and population: the World Bank, or a fill-in where it has none (Taiwan). */
export const hintSource = (h?: Hints) => (h?.s === 'dgbas' ? 'DGBAS' : 'World Bank');
/** A sign before a figure, except when it rounds to zero ("0%", not "−0%" or "+0%"). */
const withSign = (v: number, mag: string) => (/^0(\.0+)?%$/.test(mag) ? mag : (v >= 0 ? '+' : '−') + mag);
export const signed = (v: number) => withSign(v, Math.round(Math.abs(v)) + '%');
/** A signed share that keeps one decimal below 1% ("+0.4%", not "+<1%"). */
export const signedSmall = (v: number) => withSign(v, Math.abs(v) < 1 ? Math.abs(v).toFixed(1) + '%' : pct(Math.abs(v)));
export const signed1 = (v: number) => withSign(v, Math.abs(v).toFixed(1) + '%');

export const growthNote = 'How much the economy grew or shrank from the previous year, adjusted for inflation.';
export const urbanNote = 'The share of people living in urban areas. Each country defines urban areas differently.';

/** Common country comparisons for the trade and electricity profiles. */
export function profileFigures(data: GameData, profile: ProfileData | null, country: Country) {
  const nameWithArticle = the(country.name);
  const details = profile?.c[country.id];
  const hints = data.hints[country.id];
  const ind = details?.ind ?? {};
  const indicator = (k: string): [number | null, number | null] => (ind[k] ? [ind[k][0], ind[k][1]] : [null, null]);
  const allIds = data.countries.map((x) => x.id);
  const rank = (get: (id: string) => number | null | undefined, fmt: (v: number) => string): Rank | null => {
    const r = rankOf(get(country.id), allIds.map(get));
    return r ? { rk: r.rk, n: r.n, med: fmt(r.median), avg: fmt(r.mean), sd: fmt(r.sd).replace(/^[+−]/, '') } : null;
  };
  const indicatorFor = (id: string, k: string) => profile?.c[id]?.ind?.[k]?.[0];
  const formatIndicator = (k: string, format: (v: number) => string) => {
    const [value] = indicator(k);
    return value == null ? null : format(value);
  };
  return { data, profile, country, nameWithArticle, details, hints, indicator, rank, indicatorFor, formatIndicator };
}

export type ProfileFigures = ReturnType<typeof profileFigures>;

/** The balance as a share of GDP, with the dollar total and its own rank on a second line.
 *  The total appears only when both figures cover the same year. */
export function currentAccountRow({ indicator, formatIndicator, rank, indicatorFor }: ProfileFigures): KvRow {
  const [usd, usdYear] = indicator('current_account_usd');
  const year = indicator('current_account_pct_gdp')[1];
  const place = usdYear === year ? rank((id) => indicatorFor(id, 'current_account_usd'), money) : null;
  return {
    k: 'Current account balance',
    v: formatIndicator('current_account_pct_gdp', (v) => signedSmall(v) + ' of GDP'),
    y: year,
    // Non-breaking spaces keep the amount and its rank whole, so a narrow screen wraps between them.
    detail: usd != null && place ? `${withSign(usd, money(Math.abs(usd))).replace(' ', '\u00a0')} (#${place.rk}\u00a0of\u00a0${place.n})` : undefined,
    note: `What the country earns from the rest of the world minus what it pays, as a share of GDP. It covers trade, income from investments and work, and transfers such as remittances and aid. A positive balance means a surplus. A negative balance means a deficit.${place ? ' The dollar total is the same balance in current US dollars. Its own rank runs from the largest surplus to the largest deficit.' : ''}`,
    cmp: rank((id) => indicatorFor(id, 'current_account_pct_gdp'), signedSmall),
  };
}

interface TableProps {
  rows: KvRow[];
  year: number;
}

/** Context and Economy share the same source and date rules. Keep the dates tied to the displayed rows. */
export function Indicators({ rows, year, hints, notes }: TableProps & { hints?: Hints; notes?: React.ReactNode }) {
  const first = recentFrom(year);
  const groups = new Map<number, string[]>();
  let missing = false;
  let older = false;
  for (const r of rows) {
    if (r.v == null || r.y == null) missing = true;
    else if (r.y < first) older = true;
    else if (!r.years) {
      const labels = groups.get(r.y) ?? [];
      labels.push(r.k);
      groups.set(r.y, labels);
    }
  }
  return (
    <>
      <Kv rows={rows} year={year} />
      <SourceNotes source={
        <>
          {hints?.s && <p><strong>GDP and GDP per person</strong> · {hintSource(hints)}.</p>}
          <p>{hints?.s && <strong>Other figures · </strong>}World Bank, World Development Indicators.</p>
          <p>For each measure, we use the latest figure available from {first} to {year}.</p>
          {[...groups].sort(([a], [b]) => b - a).map(([date, labels]) => (
            <div className="indicator-years" key={date}>
              <strong>{date}</strong>
              <div>{labels.map((label) => <div key={label}>{label}</div>)}</div>
            </div>
          ))}
          {rows.map((r) => r.years && r.y != null && r.y >= first && (
            <p key={r.k}><strong>{r.k}</strong> · {r.years}</p>
          ))}
        </>
      }>
        {(notes || older || missing) && (
          <>
            {notes}
            {older && <p>“No recent data” means the latest figure is from before {first}. Its year appears in the row.</p>}
            {missing && <p>“No data” means this dataset has no figure for the country.</p>}
          </>
        )}
      </SourceNotes>
    </>
  );
}

export function Kv({ rows, year }: TableProps) {
  return (
    <div className="kv">
      {rows.map((r) => (
        <KvItem key={r.k} r={r} first={recentFrom(year)} />
      ))}
    </div>
  );
}

/** One row: name with its "i" toggle, value, rank. The opened note is its own full-width line under the row,
 *  so the name and value keep their places. */
function KvItem({ r, first }: { r: KvRow; first: number }) {
  const [open, setOpen] = useState(false);
  const ok = r.v != null && r.y != null && r.y >= first;
  return (
    <div className={ok && r.detail ? 'kv-row kv-with-detail' : 'kv-row'}>
      <details className="kvd" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>
          {/* The last word and the "i" mark stay together when the name wraps. */}
          {r.k.includes(' ') ? r.k.slice(0, r.k.lastIndexOf(' ') + 1) : ''}
          <span className="nowrap">
            {r.k.slice(r.k.lastIndexOf(' ') + 1)}
            <span className="ib" aria-hidden="true">
              i
            </span>
          </span>
        </summary>
      </details>
      <span className="num kv-v" style={{ color: ok ? 'var(--goc-ink)' : 'var(--goc-muted)' }}>
        {ok ? (typeof r.v === 'string' ? tight(r.v) : r.v) : r.v == null ? 'No data' : 'No recent data'}
      </span>
      {ok && r.detail && <div className="kv-detail">{r.detail}</div>}
      {open && (
        <div className="kv-note">
          {r.v != null && r.y != null && <><strong>{r.years ?? r.y}</strong> · </>}
          {r.note}
        </div>
      )}
      <span />
      <span className="r">
        {ok && r.cmp ? (
          <Cmp {...r.cmp} />
        ) : (
          <span className="num tiny" style={{ color: ok ? 'var(--goc-muted)' : 'var(--goc-warning)' }}>
            {r.v != null && r.y != null ? (ok ? yr(r.y) : r.y) : ''}
          </span>
        )}
      </span>
    </div>
  );
}

/** A top-10 list of goods as bars, laid out like the partner lists: product-group swatch, name and US$,
 *  a bar scaled to the largest item, and the share of the total. */
export function ItemBars({ rows, total, verb, fmt = money, lead }: { rows: { name: string; v: number; bg: string }[]; total: number; verb: string; fmt?: (v: number) => string; lead?: string }) {
  const money = fmt;
  const mx = Math.max(...rows.map((r) => r.v), 1);
  return (
    <>
      <div className="src pc-sub">{lead ?? `Share of ${money(total)} in goods ${verb}.`}</div>
      <div className="pbars">
        {rows.map((r, i) => (
          <div key={i} className="pbar" title={`${r.name}: ${money(r.v)}, ${pct((r.v / total) * 100)} of total`}>
            <span className="sw10 item-sw" style={{ background: r.bg }} />
            <div className="pbar-mid">
              <div className="pbar-top">
                <span className="ellip">{r.name}</span>
                <span className="num muted nowrap">{money(r.v)}</span>
              </div>
              <div className="ptrack">
                <div style={{ width: `${((r.v / mx) * 100).toFixed(1)}%` }} />
              </div>
            </div>
            <span className="num strong r">{pct((r.v / total) * 100)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
