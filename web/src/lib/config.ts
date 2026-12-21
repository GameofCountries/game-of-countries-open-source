export const SOURCE_URL = 'https://github.com/GameofCountries/game-of-countries-open-source';
export const epoch: string = import.meta.env.VITE_GAME_EPOCH || '';
export const hosted = Boolean(epoch);

export const MAX_GUESSES = 6;

/** The 8 goods categories: [key, label, fill, text colour]. */
export const GOODS_CATS: [string, string, string, string][] = [
  ['mach', 'Machinery & electronics', 'var(--goc-g-mach)', 'var(--goc-g-mach-ink)'],
  ['veh', 'Vehicles & transport', 'var(--goc-g-veh)', 'var(--goc-g-veh-ink)'],
  ['chem', 'Chemicals, pharma & plastics', 'var(--goc-g-chem)', 'var(--goc-g-chem-ink)'],
  ['metal', 'Metals, stone & gems', 'var(--goc-g-metal)', 'var(--goc-g-metal-ink)'],
  ['text', 'Textiles & clothing', 'var(--goc-g-text)', 'var(--goc-g-text-ink)'],
  ['food', 'Food & farm', 'var(--goc-g-food)', 'var(--goc-g-food-ink)'],
  ['fuel', 'Fuels & ores', 'var(--goc-g-fuel)', 'var(--goc-g-fuel-ink)'],
  ['other', 'Other manufactures', 'var(--goc-g-other)', 'var(--goc-g-other-ink)'],
];
export const CAT = Object.fromEntries(GOODS_CATS.map((g) => [g[0], { label: g[1], bg: g[2], fg: g[3] }]));

/** Ember sources: [key, label, colour, fossil]. Fossil first, then nuclear, then renewables. The site's display
 *  names live here, not in `labels.json` (`labels.pow` keeps Ember's own names and is not shown). */
export const POWER_SOURCES: [string, string, string, boolean][] = [
  ['coal', 'Coal', 'var(--goc-p-coal)', true],
  ['gas', 'Gas', 'var(--goc-p-gas)', true],
  ['other_fossil', 'Oil & other fossil', 'var(--goc-p-other_fossil)', true],
  ['nuclear', 'Nuclear', 'var(--goc-p-nuclear)', false],
  ['other_renewables', 'Geothermal & other', 'var(--goc-p-other_renewables)', false],
  ['hydro', 'Hydro', 'var(--goc-p-hydro)', false],
  ['solar', 'Solar', 'var(--goc-p-solar)', false],
  ['wind', 'Wind', 'var(--goc-p-wind)', false],
  ['bioenergy', 'Bioenergy', 'var(--goc-p-bioenergy)', false],
];
/** What Ember's two catch-all sources cover: Ember Electricity Data Methodology v1.6, "Fuel Types", footnotes 4
 *  and 5 (read 17 December 2026). Only explain groups shown in the chart. */
export const POWER_GROUP_NOTES = {
  other_fossil: '“Oil & other fossil” includes oil, oil products, manufactured gases and waste. Ember calls this group “Other fossil”.',
  other_renewables: '“Geothermal & other” includes geothermal, tidal and wave power. Ember calls this group “Other renewables”.',
};
export const POW = Object.fromEntries(POWER_SOURCES.map((p) => [p[0], { label: p[1], bg: p[2], fossil: p[3] }]));

/** EIA primary energy products. */
export const PRIMARY: [string, string, string][] = [
  ['petroleum_and_other_liquids', 'Oil and other liquids', '#6b4f3a'],
  ['natural_gas', 'Gas', '#8a919c'],
  ['coal', 'Coal', '#2b2f36'],
  ['nuclear', 'Nuclear', '#6a4ce2'],
  ['renewables_and_other', 'Renewables and other', '#00b894'],
];

/** ILO activity groups (pipeline keys): [key, label, band, what it covers]. */
export const JOB_GROUPS: [string, string, string, string][] = [
  ['agriculture', 'Farming, forestry & fishing', 'Primary', 'Crops, livestock, forestry and fishing.'],
  ['mining', 'Mining & quarrying', 'Industry', 'Mines, quarries, oil and gas extraction.'],
  ['manufacturing', 'Manufacturing', 'Industry', 'Factories and workshops making goods.'],
  ['utilities', 'Electricity, gas & water', 'Industry', 'Power, gas and water supply, and waste.'],
  ['construction', 'Construction', 'Industry', 'Building houses, offices, roads and other works.'],
  ['trade', 'Trade & repair', 'Services', 'Shops, wholesalers and vehicle repair.'],
  ['transport_communication', 'Transport & communication', 'Services', 'Transport, storage, post and telecoms.'],
  ['accommodation_food', 'Hotels & restaurants', 'Services', 'Hotels, restaurants and cafés.'],
  ['finance', 'Finance & insurance', 'Services', 'Banks and insurance.'],
  ['real_estate_business', 'Property & business services', 'Services', 'Property, professional, scientific and office services.'],
  ['public_admin', 'Public administration', 'Services', 'Government, defence and social security.'],
  ['education', 'Education', 'Services', 'Schools, universities and training.'],
  ['health_social', 'Health & social work', 'Services', 'Hospitals, clinics, care homes and social work.'],
  ['other_services', 'Other services', 'Services', 'Arts, personal services, work in private households and the rest.'],
];
export const JOB_BANDS: [string, string][] = [
  ['Primary', 'var(--goc-j-primary)'],
  ['Industry', 'var(--goc-j-industry)'],
  ['Services', 'var(--goc-j-services)'],
];

export const GAME_NAMES: Record<string, string> = { exports: 'Exports', power: 'Electricity mix', compare: 'Compare' };
/** Which drawn icon (components/common.tsx, Icon) stands for each challenge. */
export const GAME_ICONS = { exports: 'exports', power: 'power', compare: 'compare' } as const;
