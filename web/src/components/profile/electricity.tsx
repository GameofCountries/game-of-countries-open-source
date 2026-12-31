import { POW, POWER_SOURCES, PRIMARY } from '../../lib/config';
import { cap, listAnd, money, pct, pointChange, poss, twh, usd, yri, yrp } from '../../lib/format';
import { powerShares } from '../../lib/model';
import type { EnergyBlock, EstimatedInputs } from '../../lib/types';
import { SourceNotes } from '../common';
import { PowerGroupNotes } from '../PowerClue';
import { Kv, Indicators, ItemBars, signed, signed1, hintSource, growthNote, currentAccountRow, urbanNote, type ProfileFigures, type Section, type Stat } from './figures';

/** Shares of a world total, which are often well under 1%. */
const pctW = (v: number) => (v >= 10 ? Math.round(v) + '%' : v >= 1 ? v.toFixed(1) + '%' : v >= 0.1 ? v.toFixed(2) + '%' : '<0.1%');
// A value that rounds to 0.0 reads "<0.1 t", not zero.
const tonnes = (v: number) => (v >= 10 ? String(Math.round(v)) : v > 0 && v < 0.05 ? '<0.1' : v.toFixed(1)) + ' t';
/** Global Carbon Budget fuel columns, coloured like the matching EIA fuels. */
const CO2_FUELS: [string, string, string][] = [
  ['coal', 'Coal', PRIMARY[2][2]],
  ['oil', 'Oil', PRIMARY[0][2]],
  ['gas', 'Gas', PRIMARY[1][2]],
  ['cement', 'Cement', 'var(--goc-muted, #9CA3AF)'],
  ['flaring', 'Gas flaring', 'var(--goc-surface-2, #D1D5DB)'],
  ['other', 'Other', 'var(--goc-surface-2, #D1D5DB)'],
];
const SELF_ROWS: [string, string, string][] = [
  ['petroleum_and_other_liquids', 'Oil', PRIMARY[0][2]],
  ['natural_gas', 'Gas', PRIMARY[1][2]],
  ['coal', 'Coal', PRIMARY[2][2]],
];
type SelfSuff = NonNullable<EnergyBlock['self_sufficiency']>;

/** Production as a share of use, as bars against a 100% line (the axis stops at 200%; the figure does not). */
function SelfBars({ ss }: { ss: SelfSuff }) {
  const rows = [
    { k: 'all', label: 'All energy', bg: '', ...ss },
    ...SELF_ROWS.filter(([k]) => ss.fuels[k]).map(([k, label, bg]) => ({ k, label, bg, ...ss.fuels[k] })),
  ];
  const MAX = 200;
  // Above 200% a share is hard to read: show it as a multiple ("27.7×").
  const ratio = (p: number | null | undefined) => (p == null ? 'uses none' : p > 200 ? `${(p / 100).toFixed(p >= 1000 ? 0 : 1)}×` : pct(p));
  return (
    <div className="pbars ss-bars">
      {rows.map((r) => (
        <div key={r.k} className={'pbar ss-row' + (r.k === 'all' ? ' ss-all' : '')} title={`${r.label}: produces ${twh(r.production_twh)} TWh, uses ${twh(r.consumption_twh)} TWh`}>
          <span className="sw10 item-sw" style={r.bg ? { background: r.bg } : undefined} />
          <div className="pbar-mid">
            <div className="pbar-top">
              <span className="ss-name">{r.label}</span>
              <span className="num strong ss-pct">{ratio(r.pct)}</span>
            </div>
            <div className="ptrack ss-track">
              <div style={{ width: `${Math.min(r.pct ?? MAX, MAX) / 2}%`, ...(r.bg ? { background: r.bg } : {}) }} />
              <span className="ss-100" aria-hidden="true" />
            </div>
            <div className="num muted ss-sub">
              makes {twh(r.production_twh)} · uses {twh(r.consumption_twh)} TWh
            </div>
          </div>
        </div>
      ))}
      <div className="src">The line marks 100%: as much produced as used. Bars stop at 200%.</div>
    </div>
  );
}

function Table({ h1, h2, rows }: { h1: string; h2: string; rows: { a: string; b: string; c: string; bg: string }[] }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{h1}</th>
            <th className="r">{h2}</th>
            <th className="r">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>
                <span className="sw8" style={{ background: r.bg }} />
                {r.a}
              </td>
              <td className="num r nowrap">{r.b}</td>
              <td className="num r">{r.c}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stack({ bars, legend, labW, barH }: { bars: { label: string; total: string; segs: { w: number; bg: string; tip: string }[] }[]; legend: { bg: string; name: string; v: string }[]; labW: number; barH: number }) {
  return (
    <>
      <div className="stack">
        {bars.map((b) => (
          <div key={b.label} className="stack-row" style={{ gridTemplateColumns: `${labW}px minmax(0,1fr) 72px` }}>
            <span className="num small muted-dark">{b.label}</span>
            <div className="stack-bar" style={{ height: barH }} role="img" aria-label={b.segs.map((s) => s.tip).join(', ')}>
              {b.segs.map((s, i) => (
                <div key={i} title={s.tip} style={{ width: `${s.w}%`, background: s.bg }} />
              ))}
            </div>
            <span className="num small muted r">{b.total}</span>
          </div>
        ))}
      </div>
      <div className="legend">
        {legend.map((l) => (
          <span key={l.name}>
            <span className="sw10" style={{ background: l.bg }} />
            {l.name}
            {l.v && <span className="num muted"> {l.v}</span>}
          </span>
        ))}
      </div>
    </>
  );
}

const estimateNames: Record<EstimatedInputs, string> = {
  electricity: 'electricity use',
  total: 'total final energy use',
  both: 'both electricity use and total final energy use',
};

function ElectrificationNotes({ value }: { value: NonNullable<EnergyBlock['electrification']> }) {
  const { year, change_pp, area, estimated_inputs, base_estimated_inputs } = value;
  const baseYear = year - 10;
  const sameEstimates = change_pp != null && estimated_inputs === base_estimated_inputs;
  return (
    <>
      <p>
        <strong>Electricity’s share of final energy</strong> · Final energy is what reaches users. We divide electricity use by total final energy use to get this share.
        {area && ` The share covers ${area}.`}
        {estimated_inputs && !sameEstimates && ` For ${year}, UNdata estimates ${estimateNames[estimated_inputs]}.`}
      </p>
      {change_pp != null && (
        <p>
          <strong>Change since {baseYear}</strong> · We compare electricity’s share of final energy in {baseYear} and {year}. A rise from 10% to 12% is a gain of 2 percentage points.
          {base_estimated_inputs && ` For ${sameEstimates ? `${baseYear} and ${year}` : baseYear}, UNdata estimates ${estimateNames[base_estimated_inputs]}.`}
        </p>
      )}
    </>
  );
}

export function electricityProfile(figures: ProfileFigures) {
  const { data, profile, country, nameWithArticle, details, hints, indicator, rank, indicatorFor, formatIndicator } = figures;
  const highlights: string[] = [];
  const sections: Section[] = [];
  const caveats: string[] = [];

  const power = data.power[country.id];
  const electricity = details?.en?.electricity;
  const primary = details?.en?.primary_energy;
  const electrification = details?.en?.electrification;
  const sharePct = (v: number) => v.toFixed(1) + '%';
  const datedShare = (share: string, year: number) => (
    <span className="nowrap">{share} <span className="small muted">({year})</span></span>
  );
  const shares = powerShares(power);
  const fossil = shares.filter((x) => x.fossil).reduce((a, x) => a + x.share, 0);
  const energyFor = (id: string) => profile?.c[id]?.en;
  const lowCarbon = (id: string) => {
    const p = data.power[id];
    if (!p) return null;
    return 100 - powerShares(p).filter((x) => x.fossil).reduce((a, x) => a + x.share, 0);
  };
  const kwh = (v: number) => `${Math.round(v * 1000).toLocaleString('en-US')} kWh`;
  const selfSufficiency = details?.en?.self_sufficiency;
  const co2 = details?.en?.co2;
  const stats: Stat[] = [
    { k: 'Electricity generated', v: `${twh(power.t)} TWh`, cmp: rank((id) => data.power[id]?.t, (v) => `${twh(v)} TWh`) },
    { k: 'Low-carbon electricity', v: pct(100 - fossil), cmp: rank(lowCarbon, pct) },
    { k: 'Electricity used per person', v: electricity?.demand_per_capita_mwh != null ? kwh(electricity.demand_per_capita_mwh) : '–', cmp: rank((id) => energyFor(id)?.electricity?.demand_per_capita_mwh, kwh) },
    { k: 'Energy per person', v: primary?.per_capita_mwh != null ? kwh(primary.per_capita_mwh) : '–', cmp: rank((id) => energyFor(id)?.primary_energy?.per_capita_mwh, kwh) },
    { k: 'Energy self-sufficiency', v: selfSufficiency?.pct != null ? pct(selfSufficiency.pct) : '–', cmp: rank((id) => energyFor(id)?.self_sufficiency?.pct, pct) },
    { k: 'CO₂ per person', v: co2?.per_capita_t != null ? tonnes(co2.per_capita_t) : '–', cmp: rank((id) => energyFor(id)?.co2?.per_capita_t, tonnes) },
  ];
  const statNote = (
    <>
      <p><strong>Electricity generated</strong> · Ember ({power.y}). All the electricity produced in the country.</p>
      <p><strong>Low-carbon electricity</strong> · Ember ({power.y}). The percentage of electricity the country generates from renewables and nuclear power.</p>
      {electricity?.demand_per_capita_mwh != null && <p><strong>Electricity used per person</strong> · Ember ({electricity.year}). Electricity use is what the country generates, plus imports and minus exports.</p>}
      {primary?.per_capita_mwh != null && <p><strong>Energy per person</strong> · US Energy Information Administration ({primary.year}). This covers all primary energy used in the country.</p>}
      {selfSufficiency?.pct != null && <p><strong>Energy self-sufficiency</strong> · US Energy Information Administration ({selfSufficiency.year}). How much energy the country produces as a percentage of what it uses.</p>}
      {co2?.per_capita_t != null && <p><strong>CO₂ per person</strong> · Global Carbon Budget ({co2.year}). This covers emissions from fossil fuels and cement production.</p>}
      {hints?.pop && (electricity?.demand_per_capita_mwh != null || primary?.per_capita_mwh != null || co2?.per_capita_t != null) && (
        <p>For each per-person figure, we divide the country’s total by its population ({hintSource(hints)}, {hints.pop[1]}).</p>
      )}
    </>
  );
  highlights.push(`${shares[0].label} generates ${pct(shares[0].share)} of ${poss(nameWithArticle)} electricity (${twh(shares[0].twh)} TWh${yri(power.y)}).`);
  const hasMix = primary && Object.keys(primary.mix_twh).length > 0;
  const emix = hasMix ? PRIMARY.map(([k, label, bg]) => ({ k, label, bg, v: ((primary.mix_twh[k] || 0) / primary.total_twh) * 100 })).filter((x) => x.v > 0.05) : [];
  if (emix.length) {
    const [top, second] = [...emix].sort((a, b) => b.v - a.v);
    // Two sources that print the same share are a tie: name both.
    if (second && pct(second.v) === pct(top.v))
      // A list of labels that themselves contain "and" takes a comma: "oil and other liquids, and renewables and other".
      highlights.push(`Across all energy use (transport, heating and industry as well as power), two sources tie as the largest, at ${pct(top.v)} each: ${top.label.toLowerCase()}${/ and /.test(top.label + second.label) ? ',' : ''} and ${second.label.toLowerCase()}.`);
    else highlights.push(`Across all energy use (transport, heating and industry as well as power), ${top.label.toLowerCase()} ${/^(Oil and other liquids|Renewables and other)$/.test(top.label) ? 'are' : 'is'} the largest source at ${pct(top.v)}.`);
  }
  const hist = details?.hist ?? [];
  if (hist.length >= 2) {
    const h0 = hist[0];
    const h1 = hist[hist.length - 1];
    let best: { k: string; d: number } | null = null;
    for (const k of new Set([...Object.keys(h0[2]), ...Object.keys(h1[2])])) {
      const d = (h1[2][k] || 0) - (h0[2][k] || 0);
      if (!best || Math.abs(d) > Math.abs(best.d)) best = { k, d };
    }
    if (best && POW[best.k])
      highlights.push(`Since ${h0[0]}, ${POW[best.k].label.toLowerCase()} ${best.d > 0 ? 'grew' : 'fell'} from ${pct((h0[2][best.k] || 0) * 100)} to ${pct((h1[2][best.k] || 0) * 100)} of electricity, while generation ${twh(h0[1]) === twh(h1[1]) ? `stayed at about ${twh(h1[1])}` : `went from ${twh(h0[1])} to ${twh(h1[1])}`} TWh.`);
  }
  const ni = electricity?.net_imports_twh;
  if (ni != null)
    highlights.push(
      Math.abs(ni) < 0.05
        ? `${cap(nameWithArticle)} neither imports nor exports electricity in net terms.`
        : ni > 0
          ? `It imported ${twh(ni)} TWh more electricity than it exported${electricity?.demand_twh ? ` (${pct((ni / electricity.demand_twh) * 100)} of demand)` : ''}.`
          : `It exported ${twh(-ni)} TWh more electricity than it imported.`,
    );
  if (selfSufficiency?.pct != null)
    highlights.push(
      selfSufficiency.pct >= 150
        ? `${cap(nameWithArticle)} produces ${(selfSufficiency.pct / 100).toFixed(1)} times the energy it uses, so it is a large net energy exporter${yrp(selfSufficiency.year)}.`
        : selfSufficiency.pct >= 95
          ? `${cap(nameWithArticle)} produces about as much energy as it uses (${pct(selfSufficiency.pct)})${yrp(selfSufficiency.year)}.`
          : selfSufficiency.pct < 1
            ? `${cap(nameWithArticle)} produces almost none of the energy it uses; the rest is imported${yrp(selfSufficiency.year)}.`
            : `${cap(nameWithArticle)} produces ${pct(selfSufficiency.pct)} of the energy it uses; the rest is imported${yrp(selfSufficiency.year)}.`,
    );
  if (co2?.share_world_pct != null)
    highlights.push(
      `Its fossil CO₂ emissions, ${twh(co2.total_mt)} million tonnes${yri(co2.year)}, are ${pctW(co2.share_world_pct)} of the world total` +
        (co2.cumulative_share_world_pct != null && co2.cumulative_from ? `; since ${co2.cumulative_from} it has emitted ${pctW(co2.cumulative_share_world_pct)} of the world’s fossil CO₂.` : '.'),
    );
  const capg = electricity?.capacity_gw ?? {};
  const capT = Object.values(capg).reduce((a, b) => a + b, 0);
  const capTop = Object.keys(capg).sort((a, b) => capg[b] - capg[a])[0];
  const gw = (v: number) => (v >= 10 ? `${Math.round(v).toLocaleString('en-US')} GW` : `${v.toFixed(1)} GW`);
  sections.push({
    tab: 'Electricity',
    node: (
      <>
        <ItemBars verb="" fmt={(v) => `${twh(v)} TWh`} total={shares.reduce((a, x) => a + x.twh, 0)} lead={`By source · share of ${twh(shares.reduce((a, x) => a + x.twh, 0))} TWh generated.`} rows={shares.map((x) => ({ name: x.label, v: x.twh, bg: x.bg }))} />
        <Kv
          year={data.year}
          rows={[
            { k: 'Electricity used', v: electricity?.demand_twh != null ? `${twh(electricity.demand_twh)} TWh` : null, y: electricity?.year ?? null, note: 'Electricity generated in the country plus imports, minus exports.', cmp: rank((id) => energyFor(id)?.electricity?.demand_twh, (v) => `${twh(v)} TWh`) },
            { k: 'Installed power capacity', v: capT ? gw(capT) : null, y: electricity?.year ?? null, note: 'The combined rated output of the country’s power plants.' + (capTop ? ` The largest share comes from ${(POW[capTop]?.label ?? capTop).toLowerCase()} (${Math.round((capg[capTop] / capT) * 100)}%).` : ''), cmp: rank((id) => { const g = energyFor(id)?.electricity?.capacity_gw; return g ? Object.values(g).reduce((a, b) => a + b, 0) : null; }, gw) },
            { k: 'CO₂ per kWh', v: electricity?.co2_intensity_g_per_kwh != null ? `${Math.round(electricity.co2_intensity_g_per_kwh)} g` : null, y: electricity?.year ?? null, note: 'Grams of CO₂ emitted for each kilowatt-hour generated.', cmp: rank((id) => energyFor(id)?.electricity?.co2_intensity_g_per_kwh, (v) => `${Math.round(v)} g`) },
            { k: 'People with electricity access', v: formatIndicator('electricity_access_pct', pct), y: indicator('electricity_access_pct')[1], note: 'Share of the population with access to electricity.', cmp: rank((id) => indicatorFor(id, 'electricity_access_pct'), pct) },
          ]}
        />
        <SourceNotes source={
          <>
            <p><strong>Electricity generated by source (bars)</strong> · Ember, Yearly Electricity Data ({power.y}).</p>
            {electricity && <p><strong>Electricity used{capT > 0 && ', installed capacity'} and CO₂ per kWh</strong> · Ember ({electricity.year}).</p>}
            <p><strong>Electricity access</strong> · World Bank, World Development Indicators ({indicator('electricity_access_pct')[1] ?? 'no data'}).</p>
          </>
        }>
          <p>Fossil fuels account for {pct(fossil)} of electricity generated in {power.y}.</p>
          <PowerGroupNotes keys={shares.map((s) => s.key)} />
        </SourceNotes>
      </>
    ),
  });
  const historySources = POWER_SOURCES.filter(([k]) => hist.some((r) => (r[2][k] || 0) > 0.005));
  sections.push({
    tab: 'Over time',
    node: hist.length ? (
      <>
        <div className="pc-sub">
          Share of electricity by source, {hist[0][0]} to {hist[hist.length - 1][0]}.
        </div>
        <Stack
          labW={34}
          barH={16}
          bars={hist.map(([y, tot, sh]) => ({
            label: String(y),
            total: `${twh(tot)} TWh`,
            segs: POWER_SOURCES.filter(([k]) => (sh[k] || 0) > 0).map(([k, label, bg]) => ({ w: (sh[k] || 0) * 100, bg, tip: `${y} ${label}: ${pct((sh[k] || 0) * 100)}` })),
          }))}
          legend={historySources.map(([, label, bg]) => ({ bg, name: label, v: '' }))}
        />
        <SourceNotes source={<p><strong>Electricity generated by source and total generation</strong> · Ember, Yearly Electricity Data ({hist.map(([year]) => year).join(', ')}).</p>}>
          <p>Each colour shows a source’s share of generation that year. The number on the right is the total electricity generated.</p>
          <PowerGroupNotes keys={historySources.map(([key]) => key)} />
        </SourceNotes>
      </>
    ) : (
      <>
        <div className="empty">No earlier years for this country.</div>
      </>
    ),
  });
  sections.push({
    tab: 'All energy',
    node: (
      <>
        {primary && !hasMix ? (
          <div className="empty">The total is available, but this edition has no breakdown by fuel.</div>
        ) : primary ? (
          <ItemBars verb="" fmt={(v) => `${twh(v)} TWh`} total={primary.total_twh} lead={`By source · share of ${twh(primary.total_twh)} TWh of primary energy.`} rows={[...emix].sort((a, b) => b.v - a.v).map((x) => ({ name: x.label, v: (x.v / 100) * primary.total_twh, bg: x.bg }))} />
        ) : (
          <div className="empty">No primary energy figures for this country.</div>
        )}
        <Kv
          year={data.year}
          rows={[
            ...(primary ? [
              { k: 'Primary energy used', v: `${twh(primary.total_twh)} TWh`, y: primary.year, note: 'Energy from all sources before conversion into electricity, heat or transport fuels.', cmp: rank((id) => energyFor(id)?.primary_energy?.total_twh, (v) => `${twh(v)} TWh`) },
            ] : []),
            {
              k: 'Electricity in final energy use (electrification)',
              v: electrification ? datedShare(sharePct(electrification.pct), electrification.year) : null,
              y: electrification?.year ?? null,
              detail: electrification && pointChange(electrification.change_pp, electrification.year),
              note: 'The percentage of final energy that homes, businesses and other users consume as electricity.',
              cmp: rank((id) => energyFor(id)?.electrification?.pct, sharePct),
            },
          ]}
        />
        <SourceNotes source={
          <>
            {primary && <p><strong>Primary energy used{hasMix && ' (total and bars by source)'}</strong> · US Energy Information Administration ({primary.year}).</p>}
            <p>
              <strong>Electricity’s share of final energy{electrification?.change_pp != null && ' and its 10-year change'}</strong> · UNdata, Energy Balances ({electrification?.change_pp != null && `${electrification.year - 10} and `}{electrification?.year ?? 'no data'}).
            </p>
          </>
        }>
          {(primary || electrification) && (
            <>
              {primary && <p><strong>Primary energy</strong> includes energy lost when fuels are converted into electricity or heat.</p>}
              {electrification && <ElectrificationNotes value={electrification} />}
            </>
          )}
        </SourceNotes>
      </>
    ),
  });
  sections.push({
    tab: 'Self-sufficiency',
    node: selfSufficiency ? (
      <>
        <div className="pc-sub">Energy produced at home, against energy used.</div>
        <SelfBars ss={selfSufficiency} />
        <SourceNotes source={<p><strong>Energy produced and used, overall and by fuel</strong> · US Energy Information Administration ({selfSufficiency.year}).</p>}>
          <p>Each bar shows how much energy the country produces as a percentage of what it uses. Above 100%, it produces a surplus that it can store or export.</p>
        </SourceNotes>
      </>
    ) : (
      <>
        <div className="empty">No production figures for this country.</div>
      </>
    ),
  });
  sections.push({
    tab: 'Carbon',
    node: co2 ? (
      <>
        <div className="pc-sub">Fossil CO₂ emitted inside the country.</div>
        <Kv
          year={data.year}
          rows={[
            { k: 'Fossil CO₂ emitted', v: `${twh(co2.total_mt)} Mt`, y: co2.year, note: 'CO₂ from fossil fuels and cement production, in millions of tonnes.', cmp: rank((id) => energyFor(id)?.co2?.total_mt, (v) => `${twh(v)} Mt`) },
            { k: 'Per person', v: co2.per_capita_t != null ? tonnes(co2.per_capita_t) : null, y: co2.year, note: 'Total emissions in tonnes divided by the population.', cmp: rank((id) => energyFor(id)?.co2?.per_capita_t, tonnes) },
            { k: 'Share of the world', v: co2.share_world_pct != null ? pctW(co2.share_world_pct) : null, y: co2.year, note: 'The country’s share of global fossil CO₂ emissions that year.', cmp: rank((id) => energyFor(id)?.co2?.share_world_pct, pctW) },
            { k: `Change since ${co2.base_year ?? 2005}`, v: co2.change_since_base_pct != null ? signed(co2.change_since_base_pct) : null, y: co2.year, note: `Percentage change in annual emissions since ${co2.base_year ?? 2005}.`, cmp: rank((id) => energyFor(id)?.co2?.change_since_base_pct, signed) },
            { k: `Emitted since ${co2.cumulative_from ?? 1850}`, v: co2.cumulative_mt != null ? (<>{`${twh(co2.cumulative_mt / 1000)} Gt`}{co2.cumulative_share_world_pct != null && <span className="kv-sub">{pctW(co2.cumulative_share_world_pct)} of world</span>}</>) : null, y: co2.year, note: 'Total fossil CO₂ emitted within today’s borders over this period, in billions of tonnes.', cmp: rank((id) => energyFor(id)?.co2?.cumulative_mt, (v) => `${twh(v / 1000)} Gt`) },
          ]}
        />
        {co2.by_fuel_mt && (
          <Table
            h1="From"
            h2="Mt"
            rows={CO2_FUELS.filter(([k]) => (co2.by_fuel_mt![k] || 0) > 0)
              .map(([k, label, bg]) => ({ k, label, bg, v: co2.by_fuel_mt![k] }))
              .sort((a, b) => b.v - a.v)
              .map((x) => ({ a: x.label, b: twh(x.v), c: pct((x.v / co2.total_mt) * 100), bg: x.bg }))}
          />
        )}
        <SourceNotes source={
          <>
            <p><strong>CO₂ emissions{co2.by_fuel_mt && ' and breakdown by source'} ({co2.year})</strong> · {data.sources.gcb.name.replace('CO2', 'CO₂')} (Andrew and Peters), CC BY 4.0.</p>
            {co2.per_capita_t != null && hints?.pop && <p><strong>Population for CO₂ per person</strong> · {hintSource(hints)} ({hints.pop[1]}).</p>}
          </>
        }>
          <p>The emissions totals cover fossil fuels and cement production within the country. They exclude land use and emissions from making imported goods abroad.</p>
        </SourceNotes>
      </>
    ) : (
      <>
        <div className="empty">No CO₂ figures for this country.</div>
      </>
    ),
  });
  const rents = ['oil_rents_pct_gdp', 'gas_rents_pct_gdp', 'coal_rents_pct_gdp'];
  const fossilRents = (id: string) => {
    const v = rents.map((k) => profile?.c[id]?.ind?.[k]);
    return v.every((x) => !x) ? null : v.reduce((a, x) => a + (x?.[0] ?? 0), 0);
  };
  const rentYears = rents.map((k) => indicator(k)[1]);
  const frY = Math.max(...rentYears.map((y) => y ?? 0)) || null;
  const mixedRents = frY && rentYears.some((y) => y !== frY)
    ? rentYears.map((y, i) => `${['Oil', 'Gas', 'Coal'][i]} ${y ?? 'unavailable'}`).join(', ')
    : undefined;
  const [manufacturing, manufacturingYear] = indicator('manufacturing_va_pct_gdp');
  const fr = fossilRents(country.id);
  sections.push({
    tab: 'Economy',
    node: (
      <Indicators
        year={data.year}
        hints={hints}
        rows={[
          { k: 'GDP', v: hints?.gdp ? money(hints.gdp[0]) : null, y: hints?.gdp?.[1] ?? null, note: 'The value of goods and services produced in the country, in current US dollars.', cmp: rank((id) => data.hints[id]?.gdp?.[0], money) },
          { k: 'GDP per person', v: hints?.pc ? usd(hints.pc[0]) : null, y: hints?.pc?.[1] ?? null, note: 'GDP divided by population, in current US dollars.', cmp: rank((id) => data.hints[id]?.pc?.[0], usd) },
          { k: 'Real GDP growth', v: formatIndicator('gdp_growth_pct', signed1), y: indicator('gdp_growth_pct')[1], note: growthNote, cmp: rank((id) => indicatorFor(id, 'gdp_growth_pct'), signed1) },
          currentAccountRow(figures),
          { k: 'Industry', v: formatIndicator('industry_va_pct_gdp', (v) => pct(v) + ' of GDP'), y: indicator('industry_va_pct_gdp')[1], note: `The share of GDP added by mining, manufacturing, construction and utilities.${manufacturing != null ? ` Manufacturing alone accounted for ${pct(manufacturing)} of GDP in ${manufacturingYear}.` : ''}`, cmp: rank((id) => indicatorFor(id, 'industry_va_pct_gdp'), pct) },
          { k: 'Oil, gas and coal rents', v: fr != null ? pct(fr) + ' of GDP' : null, y: frY, years: mixedRents, note: 'The value of oil, gas and coal after extraction costs, as a share of GDP. We add the available World Bank figures for these fuels.', cmp: rank(fossilRents, pct) },
          { k: 'Urban population', v: formatIndicator('urban_pct', pct), y: indicator('urban_pct')[1], note: urbanNote, cmp: rank((id) => indicatorFor(id, 'urban_pct'), pct) },
        ]}
      />
    ),
  });
  if (profile && !co2) caveats.push(`The Global Carbon Budget data used here have no figures for ${nameWithArticle}, so its CO₂ figures are missing.`);
  if (power.f === 'other_year')
    caveats.push(
      power.sk?.length
        ? `We use ${power.y}, the latest complete year for ${nameWithArticle}. Ember’s figures for ${listAnd(power.sk.map(String))} leave out a main source.`
        : `The latest electricity mix available for ${nameWithArticle} is from ${power.y}.`,
    );

  return { stats, statNote, highlights, sections, caveats };
}
