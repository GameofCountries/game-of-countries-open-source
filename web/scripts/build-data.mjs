// Builds the app's data files from the reviewed snapshot in ../data/out/<year>/.
//
//   public/data/game.json     everything a round needs: countries, clues, hints, labels
//   public/data/profile.json  round-end profile extras: partners, indicators, energy, history
//   public/data/world.json    map geometry (copied from the pipeline)
//
// Usage: node scripts/build-data.mjs [--year 2024]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shortHs6All, loadHs6Overrides } from './hs6-short.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const yearArg = process.argv.indexOf('--year');
const YEAR = yearArg > 0 ? process.argv[yearArg + 1] : '2024';
const SRC = path.resolve(web, '..', 'data', 'out', YEAR);
const OUT = path.join(web, 'public', 'data');

// Warn when the listed items alone reach 20% of total goods exports.
// Count aircraft parts separately because registration only applies to whole craft.
const EXPORT_NOTE_FROM = 0.2;

// The 16 pipeline colour groups shown as the 8 categories used in the chart.
const GROUP8 = {
  machinery_electronics: 'mach',
  vehicles: 'veh',
  chemicals: 'chem',
  plastics_rubber: 'chem',
  metals: 'metal',
  precious: 'metal',
  stone_glass: 'metal',
  textiles_clothing: 'text',
  animal_products: 'food',
  plant_products: 'food',
  food_drink: 'food',
  fuels: 'fuel',
  minerals_ores: 'fuel',
  wood_paper: 'other',
  instruments: 'other',
  other: 'other',
};

const read = (name, optional = false) => {
  const p = path.join(SRC, name);
  if (!fs.existsSync(p)) {
    if (optional) {
      console.warn(`  (missing ${name}, skipped)`);
      return null;
    }
    throw new Error(`Missing ${p}. Restore the reviewed data snapshot from this release.`);
  }
  // Older pipeline builds wrote NaN for missing values, which is not valid JSON.
  return JSON.parse(fs.readFileSync(p, 'utf8').replace(/:\s*NaN\b/g, ': null'));
};

const r3 = (v) => Math.round(v * 1000) / 1000;
const iv = (blk) => (blk && blk.value != null ? [blk.value, blk.year] : null);

/** Share of goods exports that is ships and boats (HS chapter 89) and aircraft (heading 8802; parts are not
 *  counted), from the listed top items. `top` is [{ hs4, value }]. */
export function vesselShare(top, total) {
  if (!(total > 0)) return 0;
  return top.filter((t) => /^(8802|89)/.test(t.hs4)).reduce((a, t) => a + t.value, 0) / total;
}

// Compare before rounding. Parts get a separate origin note, never the registration explanation.
export function exportFlags(top, total) {
  const flags = {};
  if (!(total > 0)) return flags;
  const vessels = vesselShare(top, total);
  const parts = (top.find((t) => t.hs4 === '8807')?.value ?? 0) / total;
  if (vessels >= EXPORT_NOTE_FROM) flags.vs = r3(vessels);
  if (parts >= EXPORT_NOTE_FROM) flags.aps = r3(parts);
  return flags;
}

// The tile detail shows a breakdown only when two or more entries reach 1%.
export function visibleParts(parts, total) {
  const shown = parts.filter(([, value]) => value / total >= 0.01);
  return shown.length > 1 ? shown : [];
}

function main() {
  console.log(`Building app data from ${path.relative(web, SRC)}`);
  const countries = read('countries.json');
  const exportsAll = read('exports.json');
  const importsAll = read('imports.json');
  const employment = read('employment.json', true) || {};
  const geography = read('geography.json', true) || {};
  const pyramids = read('pyramids.json', true) || {};
  const power = read('powermix.json');
  const indicators = read('indicators.json');
  const labels = read('labels.json');
  const meta = read('meta.json');
  if (meta.reference_year !== Number(YEAR) || meta.power_year !== Number(YEAR)) {
    throw new Error('Trade, power and the selected edition must use the same reference year.');
  }
  const partners = read('partners.json', true) || { _names: {} };
  const energy = read('energy.json', true) || {};
  const history = read('powermix_history.json', true) || {};

  const ids = new Set(countries.map((c) => c.iso3));
  // Each challenge has its own set of eligible answers.
  if (!countries.some((c) => c.pools)) throw new Error('countries.json has no per-game "pools". Restore the reviewed data snapshot from this release.');
  const game = {
    year: Number(YEAR),
    builtAt: meta.built_at,
    countries: [],
    exports: {},
    power: {},
    hints: {},
    jobs: {},
    geo: {},
    geoMeta: {},
    labels: {},
    sources: meta.sources,
  };
  const profile = { names: partners._names || {}, bands: null, c: {} };
  const shownHs4 = new Set();
  const shownHs6 = new Set();

  for (const c of countries) {
    game.countries.push({
      id: c.iso3,
      a2: c.iso2,
      name: c.name,
      al: c.aliases,
      lat: c.pin?.lat ?? null,
      lon: c.pin?.lon ?? null,
      pin: c.pin?.kind ?? null,
      pools: c.pools,
      cont: c.continent,
      sub: c.subregion,
      cap: c.capital,
    });

    const ex = exportsAll[c.iso3] || {};
    const g = ex.goods;
    if (g) {
      const e = {};
      if (g) {
        const g8 = {};
        for (const [k, v] of Object.entries(g.groups)) {
          const key = GROUP8[k] || 'other';
          g8[key] = (g8[key] || 0) + v;
        }
        const items = g.top.map((t) => {
          shownHs4.add(t.hs4);
          // The detail box lists products of 1% or more of the item; smaller ones are left out of the file.
          const kids = (t.children || []).filter((ch) => ch.value / t.value >= 0.01);
          const value = Math.round(t.value);
          const parts = visibleParts(kids.map((ch) => [ch.hs6, Math.round(ch.value)]), value);
          for (const [code] of parts) shownHs6.add(code);
          return [t.hs4, GROUP8[t.group] || 'other', value, parts];
        });
        // Remainder of each category after the listed items: drawn as one "Other ..." tile.
        const rest = { ...g8 };
        for (const it of items) rest[it[1]] -= it[2];
        for (const k of Object.keys(rest)) if (rest[k] < Math.max(1, g.total * 1e-6)) delete rest[k];
        // What each category's remainder is made of: the pipeline's 16 groups, less the listed items.
        const rem16 = { ...g.groups };
        for (const t of g.top) rem16[t.group] = (rem16[t.group] || 0) - t.value;
        const rp = {};
        for (const [k16, v] of Object.entries(rem16)) {
          if (v < Math.max(1, g.total * 1e-6)) continue;
          const k8 = GROUP8[k16] || 'other';
          (rp[k8] = rp[k8] || []).push([k16, v]);
        }
        for (const k of Object.keys(rp)) {
          const parts = visibleParts(rp[k], rest[k]);
          if (parts.length) rp[k] = parts.sort((a, b) => b[1] - a[1]);
          else delete rp[k];
        }
        e.g = { t: g.total, y: g.year, f: g.flag, src: g.src, items, rest, rp, groups: g8, ...exportFlags(g.top, g.total) };
        // Goods figures from a relabelled BACI code (Taiwan is BACI's "Other Asia, nes").
        if (g.proxy) e.g.proxy = g.proxy;
      }
      game.exports[c.iso3] = e;
    }

    const pm = power[c.iso3];
    if (pm) {
      game.power[c.iso3] = {
        t: pm.total,
        y: pm.year,
        f: pm.flag,
        src: Object.entries(pm.sources)
          .map(([k, v]) => [k, r3(v.twh)])
          .sort((a, b) => b[1] - a[1]),
      };
      // Later years the pipeline left out as partly reported (ember.incomplete_years): the site says so.
      if (pm.skipped_years?.length) game.power[c.iso3].sk = pm.skipped_years;
    }

    const em = employment[c.iso3];
    if (em?.shares) game.jobs[c.iso3] = { y: em.year, n: em.total ?? null, f: em.flag, s: em.shares };

    const ind = indicators[c.iso3] || {};
    const geo = geography[c.iso3] || {};
    const gv = (b) => (b && typeof b.value === 'number' ? [r3(b.value), b.year] : null);
    // Population density: the pipeline's figure, else population over land area.
    const landKm2 = geo.land_area?.value ?? (geo.land_cover?.land_area_kha ? geo.land_cover.land_area_kha * 10 : null);
    const pop = ind.population;
    const dens = geo.population_density ? gv(geo.population_density) : pop?.value && landKm2 ? [r3(pop.value / landKm2), pop.year] : null;
    const gg = { pv: gv(geo.pv_potential), water: gv(geo.freshwater), dens };
    if (Object.values(gg).some(Boolean)) {
      game.geo[c.iso3] = gg;
      // Density is dated by population, but the land area can come from an earlier year.
      const areaYear = geo.population_density?.land_area_year ?? geo.land_area?.year;
      if (dens && areaYear && areaYear !== dens[1]) gg.areaYear = areaYear;
    }
    game.hints[c.iso3] = { pop: iv(ind.population), gdp: iv(ind.gdp_usd), pc: iv(ind.gdp_per_capita_usd) };
    // A source other than the World Bank (for example, DGBAS for Taiwan) is named with the figures.
    const hintSrc = [ind.population, ind.gdp_usd, ind.gdp_per_capita_usd].find((b) => b && b.src && b.src !== 'worldbank')?.src;
    if (hintSrc) game.hints[c.iso3].s = hintSrc;

    // Profile extras.
    const pr = {};
    const pp = partners[c.iso3];
    const gm = importsAll[c.iso3]?.goods;
    if (pp?.exports?.length) {
      pr.px = pp.exports.slice(0, 10);
      pr.pxn = pp.exports.length;
      pr.pxt = pp.exports.reduce((a, t) => a + t[1], 0);
    }
    if (pp?.imports?.length) {
      pr.pi = pp.imports.slice(0, 10);
      pr.pin = pp.imports.length;
      pr.pit = pp.imports.reduce((a, t) => a + t[1], 0);
    }
    if (gm) {
      pr.gm = { t: gm.total, y: gm.year };
      pr.im = (gm.top || []).slice(0, 10).map((t) => {
        shownHs4.add(t.hs4);
        return [t.hs4, GROUP8[t.group] || 'other', t.value];
      });
    }
    const py = pyramids[c.iso3];
    if (py?.male && py?.female) {
      profile.bands = profile.bands || py.bands;
      pr.pyr = { src: py.src, y: py.year, t: py.total, m: py.male.map((v) => Math.round(v / 100) / 10), f: py.female.map((v) => Math.round(v / 100) / 10) };
    }
    pr.ind = Object.fromEntries(
      Object.entries(ind)
        .filter(([k]) => k !== 'renewable_final_energy_pct')
        .map(([k, v]) => [k, [typeof v.value === 'number' ? r3(v.value) : v.value, v.year, v.flag]]),
    );
    const en = energy[c.iso3];
    if (en) pr.en = en;
    const h = history[c.iso3];
    if (h) pr.hist = h.years;
    profile.c[c.iso3] = pr;
  }

  // Land and resources: rank (1 = highest) among countries with a value, mean, and scale ends.
  const ranges = geography._ranges || {};
  for (const k of ['pv', 'water', 'dens']) {
    const vals = Object.values(game.geo).map((g) => g[k]?.[0]).filter((v) => typeof v === 'number');
    if (!vals.length) continue;
    const sorted = [...vals].sort((a, b) => a - b);
    const q = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))))];
    const rg = { pv: ranges.pv_potential, water: ranges.freshwater, dens: ranges.population_density }[k] || {};
    const log = k === 'water' || k === 'dens';
    game.geoMeta[k] = {
      n: vals.length,
      mean: r3(vals.reduce((a, b) => a + b, 0) / vals.length),
      sd: r3(Math.sqrt(vals.reduce((a, b) => a + (b - vals.reduce((x, y) => x + y, 0) / vals.length) ** 2, 0) / vals.length)),
      lo: r3(k === 'pv' ? (rg.min ?? sorted[0]) : (rg.p5 ?? q(5))),
      hi: r3(k === 'pv' ? (rg.max ?? sorted[sorted.length - 1]) : (rg.p95 ?? q(95))),
      log,
    };
    for (const g of Object.values(game.geo)) if (g[k]) g[k].push(1 + vals.filter((v) => v > g[k][0]).length);
  }

  // Hand-written short names (data/reference/hs6_short_names.csv) win over the automatic rule.
  const hs6Overrides = loadHs6Overrides(path.resolve(web, '..', 'data', 'reference', 'hs6_short_names.csv'));
  const withOverrides = (auto, shown) => {
    const missing = [...shown].filter((c) => !hs6Overrides[c]);
    if (missing.length) console.warn(`  note: ${missing.length} shown HS6 codes have no hand-written short name (automatic rule used)`);
    return { ...auto, ...Object.fromEntries(Object.entries(hs6Overrides).filter(([c]) => c in auto)) };
  };

  // Labels: only what the app can show.
  const pick = (obj, keys) => Object.fromEntries([...keys].filter((k) => obj?.[k] != null).map((k) => [k, obj[k]]));
  const chapters = new Set([...shownHs4].map((h) => h.slice(0, 2)));
  game.labels = {
    hs4: pick(labels.hs4, shownHs4),
    hs4o: pick(labels.hs4_official || {}, shownHs4),
    hs2: pick(labels.hs2 || {}, chapters),
    // HS6 official text is long and legalistic: the detail view shows a short name (scripts/hs6-short.mjs).
    hs6: withOverrides(shortHs6All(pick(labels.hs6, shownHs6), labels.hs4), shownHs6),
    pow: labels.power_sources,
    emp: labels.employment || {},
    g16: labels.goods_groups,
  };

  game.compare = read('compare.json');
  if (!Array.isArray(game.compare) || !game.compare.length) throw new Error('Missing Compare questions');
  const seen = new Set();
  for (const { id, options, answer, sources } of game.compare) {
    if (!id || seen.has(id) || options.length !== 2 || options[0].iso3 === options[1].iso3 ||
        !options.every((o) => ids.has(o.iso3) && o.display) || !options.some((o) => o.iso3 === answer) || !sources.length) {
      throw new Error('Invalid Compare question: ' + id);
    }
    seen.add(id);
  }

  fs.mkdirSync(OUT, { recursive: true });
  fs.copyFileSync(path.resolve(web, '../LICENSE'), path.join(OUT, 'LICENSE.txt'));
  fs.copyFileSync(path.resolve(web, '../docs/DATA-NOTICE.md'), path.join(OUT, 'DATA-NOTICE.txt'));
  const write = (name, obj) => {
    const p = path.join(OUT, name);
    fs.writeFileSync(p, JSON.stringify(obj));
    console.log(`  ${name}: ${(fs.statSync(p).size / 1024).toFixed(0)} KB`);
  };
  write('game.json', game);
  write('profile.json', profile);
  const world = read('world.json', true);
  if (world) write('world.json', world);

}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
