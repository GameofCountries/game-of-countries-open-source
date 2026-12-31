import partnerFlags from '../../assets/partnerFlags.json';
import { CAT, JOB_GROUPS } from '../../lib/config';
import { cap, lc, money, pct, people, poss, shortDesc, the, usd, yrc, yrp } from '../../lib/format';
import { exportGdpNote, exportWarning, productNote } from '../../lib/exportNotes';
import { catTotals } from '../../lib/model';
import type { Country } from '../../lib/types';
import { Flag, Fold, SourceNotes } from '../common';
import { Indicators, ItemBars, signed1, signedSmall, hintSource, growthNote, currentAccountRow, urbanNote, type ProfileFigures, type Section, type Stat, type KvRow } from './figures';

/** UN WPP population by age band and sex, as shares of the total. */
function Pyramid({ bands, pyr, narrow }: { bands: string[]; pyr: { y: number; t: number; m: number[]; f: number[] }; narrow: boolean }) {
  const tp = pyr.m.reduce((a, b) => a + b, 0) + pyr.f.reduce((a, b) => a + b, 0) || 1;
  const sh = (v: number) => (v / tp) * 100;
  const mx = Math.max(...pyr.m.map(sh), ...pyr.f.map(sh));
  const step = mx > 6 ? 2 : mx > 3 ? 1 : 0.5;
  const top = Math.ceil(mx / step) * step;
  const nT = Math.round(top / step);
  const ticks = Array.from({ length: nT + 1 }, (_, k) => k * step);
  const lab = (t: number) => (t === 0 ? '0' : step < 1 ? t.toFixed(1) : t.toFixed(0)) + '%';
  const mT = pyr.m.reduce((a, b) => a + b, 0);
  const { median, u15, o65 } = pyramidFacts(bands, pyr);
  const gut = narrow ? 40 : 48;
  const rowH = narrow ? 13 : 15;
  const k = (v: number) => (v * 1000).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return (
    <>
      <div className="pyr-legend">
        <span>
          <span className="sw10" style={{ background: 'var(--goc-pyr-m)' }} />
          Male ({pct((mT / tp) * 100)})
        </span>
        <span>
          <span className="sw10" style={{ background: 'var(--goc-pyr-f)' }} />
          Female ({pct(100 - (mT / tp) * 100)})
        </span>
      </div>
      <div className="pyr" role="img" aria-label={`Population by age and sex, ${pyr.y}. Median age about ${median}; ${u15.toFixed(1)}% under 15; ${o65.toFixed(1)}% aged 65 or over.`}>
        {bands
          .map((b, i) => ({ b, m: pyr.m[i], f: pyr.f[i] }))
          .reverse()
          .map((r) => (
            <div key={r.b} className="pyr-row" title={`Age ${r.b}: male ${k(r.m)} (${sh(r.m).toFixed(1)}%), female ${k(r.f)} (${sh(r.f).toFixed(1)}%)`} style={{ gridTemplateColumns: `minmax(0,1fr) ${gut}px minmax(0,1fr)`, height: rowH }}>
              <div className="pyr-l" style={{ backgroundSize: `${100 / nT}% 100%` }}>
                <div style={{ height: rowH - 3, width: `${Math.max((sh(r.m) / top) * 100, 0.4)}%`, background: 'var(--goc-pyr-m)' }} />
              </div>
              <div className="pyr-lab">{r.b}</div>
              <div className="pyr-r" style={{ backgroundSize: `${100 / nT}% 100%` }}>
                <div style={{ height: rowH - 3, width: `${Math.max((sh(r.f) / top) * 100, 0.4)}%`, background: 'var(--goc-pyr-f)' }} />
              </div>
            </div>
          ))}
        <div className="pyr-ticks" style={{ gridTemplateColumns: `minmax(0,1fr) ${gut}px minmax(0,1fr)` }}>
          <div>
            {ticks.slice(1).map((t, i) => (
              <span key={t} className="num" style={{ left: `${100 - (t / top) * 100}%`, transform: `translateX(${i === nT - 1 ? 0 : -50}%)` }}>
                {lab(t)}
              </span>
            ))}
          </div>
          <div />
          <div>
            {ticks.map((t, i) => (
              <span key={t} className="num" style={{ left: `${(t / top) * 100}%`, transform: `translateX(${i === 0 ? 0 : i === nT ? -100 : -50}%)` }}>
                {lab(t)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="pyr-facts">
        <div className="stat">
          <div className="tiny muted">Under 15</div>
          <div className="num serif strong">{u15.toFixed(1)}%</div>
        </div>
        <div className="stat">
          <div className="tiny muted">65 and over</div>
          <div className="num serif strong">{o65.toFixed(1)}%</div>
        </div>
        <div className="stat">
          <div className="tiny muted">Median age (approx.)</div>
          <div className="num serif strong">{median}</div>
        </div>
      </div>
    </>
  );
}

function pyramidFacts(bands: string[], pyr: { m: number[]; f: number[] }) {
  const tp = pyr.m.reduce((a, b) => a + b, 0) + pyr.f.reduce((a, b) => a + b, 0) || 1;
  const sum = (a: number[], i: number, j?: number) => a.slice(i, j).reduce((x, y) => x + y, 0);
  let acc = 0;
  let median = 0;
  for (let i = 0; i < bands.length; i++) {
    const b = pyr.m[i] + pyr.f[i];
    if (acc + b >= tp / 2) {
      median = Math.round(i * 5 + ((tp / 2 - acc) / b) * 5);
      break;
    }
    acc += b;
  }
  return { median, u15: ((sum(pyr.m, 0, 3) + sum(pyr.f, 0, 3)) / tp) * 100, o65: ((sum(pyr.m, 13) + sum(pyr.f, 13)) / tp) * 100 };
}

function Partners({ list, total, count, names, byId, verb, year }: { list: [string, number][]; total: number; count: number; names: Record<string, string>; byId: Record<string, Country>; verb: string; year: number }) {
  const mx = list[0][1];
  const t10 = list.reduce((a, t) => a + t[1], 0);
  return (
    <>
      <div className="src pc-sub">
        Top {list.length} {verb === 'exports' ? 'buyers' : 'suppliers'} · share of {money(total)} in goods {verb}.
      </div>
      <div className="pbars">
        {list.map(([id, v]) => {
          const c = byId[id];
          const n = c?.name ?? names[id] ?? id;
          return (
            <div key={id} className="pbar" title={`${n}: ${money(v)}, ${pct((v / total) * 100)} of total`}>
              <Flag a2={c?.a2 ?? partnerFlags[id as keyof typeof partnerFlags]} />
              <div className="pbar-mid">
                <div className="pbar-top">
                  <span className="ellip">{n}</span>
                  <span className="num muted nowrap">{money(v)}</span>
                </div>
                <div className="ptrack">
                  <div style={{ width: `${((v / mx) * 100).toFixed(1)}%` }} />
                </div>
              </div>
              <span className="num strong r">{pct((v / total) * 100)}</span>
            </div>
          );
        })}
      </div>
      {count > list.length && (
        <div className="src">
          The other {count - list.length} partners: {pct(((total - t10) / total) * 100)}.
        </div>
      )}
      <Fold label="Source"><strong>Goods {verb} by trading partner</strong> · CEPII BACI ({year}) combines trade reports from exporting and importing countries.</Fold>
    </>
  );
}

export function exportsProfile(figures: ProfileFigures, byId: Record<string, Country>, narrow: boolean) {
  const { data, profile, country, nameWithArticle, details, hints, indicator, rank, indicatorFor, formatIndicator } = figures;
  const names = profile?.names ?? {};
  const bands = profile?.bands ?? null;
  const countryName = (id: string) => byId[id]?.name ?? names[id] ?? id;
  const ageSource = details?.pyr?.src === 'worldbank' ? 'World Bank' : 'UN World Population Prospects 2024';
  const peopleSection = (): Section => ({
    tab: 'People',
    node:
      details?.pyr && bands ? (
        <>
          <div className="pc-sub">Population by age and sex{yrc(details.pyr.y)}</div>
          <Pyramid bands={bands} pyr={details.pyr} narrow={narrow} />
          <SourceNotes source={<p><strong>Population by age and sex in {details.pyr.y}</strong> · {ageSource}</p>}>
            <p>Each bar shows the share of the total population in one age group, split by sex.</p>
            <p>We estimate the median age from five-year age groups. Half the population is younger than this age and half is older.</p>
            {hints?.pop && details.pyr.t !== hints.pop[0] && (
              <p>This chart uses a population estimate of {people(details.pyr.t)}. The total at the top of the profile uses a separate estimate from {hintSource(hints)} ({hints.pop[1]}), so the totals can differ.</p>
            )}
          </SourceNotes>
        </>
      ) : (
        <>
          <div className="empty">No age figures for this country.</div>
        </>
      ),
  });
  const highlights: string[] = [];
  const sections: Section[] = [];
  const caveats: string[] = [];

  const g = data.exports[country.id]?.g;
  const warning = g && exportWarning(g);
  const jobs = data.jobs[country.id];
  const stats: Stat[] = [
    { k: 'GDP', v: hints?.gdp ? money(hints.gdp[0]) : '–', cmp: rank((id) => data.hints[id]?.gdp?.[0], money) },
    { k: 'Population', v: hints?.pop ? people(hints.pop[0]) : '–', cmp: rank((id) => data.hints[id]?.pop?.[0], people) },
    { k: 'GDP per person', v: hints?.pc ? usd(hints.pc[0]) : '–', cmp: rank((id) => data.hints[id]?.pc?.[0], usd) },
    { k: 'Goods exports', v: g ? money(g.t) : '–', cmp: rank((id) => data.exports[id]?.g?.t, money) },
  ];
  const statNote = (
    <>
      {hints?.gdp && <p><strong>GDP</strong> · {hintSource(hints)} ({hints.gdp[1]}), in current US dollars.</p>}
      {hints?.pop && <p><strong>Population</strong> · {hintSource(hints)} ({hints.pop[1]}).</p>}
      {hints?.pc && <p><strong>GDP per person</strong> · {hintSource(hints)} ({hints.pc[1]}), in current US dollars.</p>}
      {g && <p><strong>Goods exports</strong> · CEPII BACI ({g.y}). This is the total shown in the clue.</p>}
    </>
  );
  if (g) {
    const cats = catTotals(g);
    const lead = g.items.find((it) => it[1] === cats[0].key);
    highlights.push(
      `${cats[0].label} make up ${pct((cats[0].v / g.t) * 100)} of ${poss(nameWithArticle)} goods exports` +
        (lead ? `, led by ${lc(shortDesc(data.labels.hs4[lead[0]] ?? 'HS ' + lead[0], 80))} (${money(lead[2])}).` : '.'),
    );
  }
  if (jobs) {
    const band: Record<string, number> = {};
    JOB_GROUPS.forEach(([k, , b]) => (band[b] = (band[b] || 0) + (jobs.s[k] || 0)));
    const tot = (band.Primary || 0) + (band.Industry || 0) + (band.Services || 0) || 1;
    const topK = JOB_GROUPS.slice().sort((a, b) => (jobs.s[b[0]] || 0) - (jobs.s[a[0]] || 0))[0];
    // When the largest group is a whole band (farming, forestry and fishing), the second sentence
    // would repeat the first; the ILO credit then goes on the first.
    const repeats = Math.abs((jobs.s[topK[0]] || 0) - (band[topK[2]] || 0)) < 1e-9;
    highlights.push(
      `${pct((band.Services / tot) * 100)} of workers are in services, ${pct((band.Industry / tot) * 100)} in industry and ${pct((band.Primary / tot) * 100)} in farming, forestry or fishing` +
        (repeats
          ? `, the largest single group (ILO estimate${yrc(jobs.y)}).`
          : `. The largest single group is ${lc(topK[1]).replace(/&/g, 'and')} (${pct(((jobs.s[topK[0]] || 0) / tot) * 100)}, ILO estimate${yrc(jobs.y)}).`),
    );
  }
  if (details?.px?.length && details.pxt) {
    const top3 = details.px.slice(0, 3).reduce((a, t) => a + t[1], 0);
    let line = `${cap(the(countryName(details.px[0][0])))} is the largest buyer of ${poss(nameWithArticle)} goods (${pct((details.px[0][1] / details.pxt) * 100)}), out of ${details.pxn} partners; the top 3 take ${pct((top3 / details.pxt) * 100)}.`;
    if (details.pi?.length && details.pit) line += ` The largest supplier is ${the(countryName(details.pi[0][0]))} (${pct((details.pi[0][1] / details.pit) * 100)} of goods imports).`;
    highlights.push(line);
  }
  if (details?.pyr && bands) {
    const f = pyramidFacts(bands, details.pyr);
    highlights.push(`Median age is about ${f.median}. ${f.u15.toFixed(0)}% of people are under 15 and ${f.o65.toFixed(0)}% are 65 or older${yrp(details.pyr.y)}.`);
  }

  if (g) {
    const items = [...g.items].sort((a, b) => b[2] - a[2]).slice(0, 10);
    sections.push({
      tab: 'Top exports',
      node: (
        <>
          {warning && <div className="small13 warn-text">{warning}</div>}
          <ItemBars verb="exports" total={g.t} lead={`Top ${items.length} goods · share of ${money(g.t)} in goods exports.`} rows={items.map((it) => ({ name: shortDesc(data.labels.hs4[it[0]] ?? 'HS ' + it[0], 90), v: it[2], bg: CAT[it[1]].bg }))} />
          <SourceNotes source={<p><strong>Goods exports by product</strong> · CEPII BACI ({g.y}).</p>}>
            <p>{productNote}</p>
            <p>These {items.length} groups account for {pct((items.reduce((a, it) => a + it[2], 0) / g.t) * 100)} of goods exports.</p>
            {Object.values(g.rest).some(Boolean) && <p>The striped boxes in the clue combine smaller items. We leave those boxes out of this ranking.</p>}
          </SourceNotes>
        </>
      ),
    });
  } else sections.push({ tab: 'Top exports', node: <div className="empty">No goods trade figures.</div> });
  if (details?.im?.length && details.gm) {
    const gm = details.gm;
    sections.push({
      tab: 'Top imports',
      node: (
        <>
          <ItemBars verb="imports" total={gm.t} lead={`Top ${details.im.length} goods · share of ${money(gm.t)} in goods imports.`} rows={details.im.map(([hs4, cat8, v]) => ({ name: shortDesc(data.labels.hs4[hs4] ?? 'HS ' + hs4, 90), v, bg: CAT[cat8]?.bg ?? 'var(--goc-muted, #9CA3AF)' }))} />
          <SourceNotes source={<p><strong>Goods imports by product</strong> · CEPII BACI ({gm.y}).</p>}>
            <p>{productNote}</p>
          </SourceNotes>
        </>
      ),
    });
  } else sections.push({ tab: 'Top imports', node: <div className="empty">No goods import figures.</div> });
  if (details?.px?.length)
    sections.push({ tab: 'Exports to', node: <Partners list={details.px} total={details.pxt!} count={details.pxn!} names={names} byId={byId} verb="exports" year={g?.y ?? data.year} /> });
  else sections.push({ tab: 'Exports to', node: <div className="empty">No partner figures.</div> });
  if (details?.pi?.length)
    sections.push({ tab: 'Imports from', node: <Partners list={details.pi} total={details.pit!} count={details.pin!} names={names} byId={byId} verb="imports" year={details.gm?.y ?? data.year} /> });
  else sections.push({ tab: 'Imports from', node: <div className="empty">No partner figures.</div> });
  sections.push(peopleSection());
  const fp = (k: string, label: string, note: string): KvRow => ({ k: label, v: formatIndicator(k, (v) => pct(v) + ' of GDP'), y: indicator(k)[1], note, cmp: rank((id) => indicatorFor(id, k), (v) => pct(v)) });
  sections.push({
    tab: 'Context',
    node: (
      <Indicators
        year={data.year}
        notes={(indicator('trade_pct_gdp')[0] != null || indicator('gs_balance_pct_gdp')[0] != null) &&
          <p>Trade and the trade balance include goods and services, such as tourism and finance. The clue shows only goods exports.</p>
        }
        rows={[
          { k: 'Trade (exports + imports)', v: formatIndicator('trade_pct_gdp', (v) => pct(v) + ' of GDP'), y: indicator('trade_pct_gdp')[1], note: 'Exports plus imports of goods and services as a share of GDP. This can exceed 100% because trade counts the full value of goods each time they cross a border.', cmp: rank((id) => indicatorFor(id, 'trade_pct_gdp'), pct) },
          { k: 'Balance of goods and services', v: formatIndicator('gs_balance_pct_gdp', (v) => signedSmall(v) + ' of GDP'), y: indicator('gs_balance_pct_gdp')[1], note: 'Exports minus imports of goods and services as a share of GDP. A positive balance means a surplus. A negative balance means a deficit.', cmp: rank((id) => indicatorFor(id, 'gs_balance_pct_gdp'), signedSmall) },
          currentAccountRow(figures),
          { k: 'Real GDP growth', v: formatIndicator('gdp_growth_pct', signed1), y: indicator('gdp_growth_pct')[1], note: growthNote, cmp: rank((id) => indicatorFor(id, 'gdp_growth_pct'), signed1) },
          fp('resource_rents_pct_gdp', 'Natural-resource rents', 'The value of oil, gas, coal, minerals and timber after extraction or harvesting costs, as a share of GDP.'),
          fp('remittances_pct_gdp', 'Remittances received', 'Money received from abroad through personal transfers and earnings from work overseas, as a share of GDP.'),
          { k: 'Urban population', v: formatIndicator('urban_pct', pct), y: indicator('urban_pct')[1], note: urbanNote, cmp: rank((id) => indicatorFor(id, 'urban_pct'), pct) },
          { k: 'Tertiary enrolment (gross)', v: formatIndicator('tertiary_enrolment_pct', (v) => Math.round(v) + '%'), y: indicator('tertiary_enrolment_pct')[1], note: 'Students of all ages in higher education divided by the population of typical college age. This can exceed 100%.', cmp: rank((id) => indicatorFor(id, 'tertiary_enrolment_pct'), (v) => Math.round(v) + '%') },
          { k: 'Human capital index', v: formatIndicator('human_capital_index', (v) => v.toFixed(2)), y: indicator('human_capital_index')[1], note: 'How much of their potential productivity a child born that year could reach given local health and schooling. A score of 1 represents full health and education.', cmp: rank((id) => indicatorFor(id, 'human_capital_index'), (v) => v.toFixed(2)) },
          { k: 'Life expectancy at birth', v: formatIndicator('life_expectancy_years', (v) => v.toFixed(1) + ' years'), y: indicator('life_expectancy_years')[1], note: 'How many years a newborn would live on average if death rates stayed at that year’s levels.', cmp: rank((id) => indicatorFor(id, 'life_expectancy_years'), (v) => v.toFixed(1)) },
        ]}
      />
    ),
  });
  if (g && hints?.gdp) caveats.push(exportGdpNote);
  if (warning) caveats.push(warning + (g?.vs ? ' A few changes of ownership can shift the totals from year to year.' : ''));
  if (g?.proxy) caveats.push(`The UN does not publish Taiwan’s trade separately. Following CEPII’s guidance, we use BACI code 490 (“Other Asia, not elsewhere specified”). Most of that trade is Taiwan’s.`);
  if (hints?.s) caveats.push(`The World Bank does not list ${nameWithArticle}. Its statistics agency (${hintSource(hints)}) supplies GDP and average population.`);

  return { stats, statNote, highlights, sections, caveats };
}
