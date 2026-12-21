// Shapes of public/data/*.json, written by scripts/build-data.mjs.

export type GameId = 'exports' | 'power';
export type Challenge = GameId | 'compare';

export interface Comparison {
  id: string;
  period: string;
  question: string;
  options: { iso3: string; display: string }[];
  answer: string;
  explanation: string;
  sources: [measure: string, credit: string][];
  notes: string[];
  products?: [code: string, label: string][];
}

export type Mode = 'daily' | 'free';
export type Pool = 'daily' | 'free' | null;
export type Flag = null | 'other_year' | 'fill_in' | 'mostly_estimated';

export interface Country {
  id: string;
  a2: string | null;
  name: string;
  al: string[];
  lat: number | null;
  lon: number | null;
  pin: string | null;
  /** Answer pool per game: 'daily' (an answer in the daily and in free play) or null (guessable, never the answer
   *  in that game). Older datasets also had 'free' (free play only). */
  pools: Record<GameId, Pool>;
  cont: string | null;
  sub: string | null;
  cap: string | null;
}

/** [hs4, category, value, [[hs6, value], ...]] */
export type GoodsItem = [string, string, number, [string, number][]];

export interface GoodsBlock {
  t: number;
  y: number;
  f: Flag;
  src: string;
  items: GoodsItem[];
  rest: Record<string, number>;
  /** What each category's remainder is made of: [16-group key, value], largest first. */
  rp: Record<string, [string, number][]>;
  groups: Record<string, number>;
  /** Set when the figures are a relabelled BACI code (Taiwan is BACI 490, "Other Asia, nes"). */
  proxy?: string;
  /** Share (0 to 1) of ships, boats (HS chapter 89) and aircraft (heading 8802), set from a fifth on: many
   *  countries record these when ownership passes abroad, so they can be registered in the country, not built there. */
  vs?: number;
  /** Share of aircraft parts (8807) from a fifth on, separate from whole aircraft. */
  aps?: number;
}

export interface ExportsClue {
  g?: GoodsBlock;
}

/** ILO modelled employment: shares (0-1) of 14 activity groups. */
export interface Jobs {
  y: number;
  n: number | null;
  f: Flag;
  s: Record<string, number>;
}

/** [value, year, rank (1 = highest)] */
export type Ranked = [number, number, number] | null;

export type GeoKey = 'pv' | 'water' | 'dens';

export interface Geo extends Record<GeoKey, Ranked> {
  /** Only present when land area and population have different years. */
  areaYear?: number;
}

export interface GeoMeta {
  n: number;
  mean: number;
  sd: number;
  lo: number;
  hi: number;
  log: boolean;
}

export interface PowerClue {
  t: number;
  y: number;
  f: Flag;
  src: [string, number][];
  /** Later years the source reports only in part, left out by the pipeline: `y` is the latest complete year. */
  sk?: number[];
}

export type ValueYear = [number, number] | null;

export interface Hints {
  pop: ValueYear;
  gdp: ValueYear;
  pc: ValueYear;
  /** Source of these figures when it is not the World Bank: 'dgbas' for Taiwan. */
  s?: string;
}

export interface SourceMeta {
  name: string;
  url: string;
  licence: string;
  credit: string;
}

export interface GameData {
  compare: Comparison[];
  year: number;
  builtAt: string;
  countries: Country[];
  exports: Record<string, ExportsClue>;
  power: Record<string, PowerClue>;
  hints: Record<string, Hints>;
  jobs: Record<string, Jobs>;
  geo: Record<string, Geo>;
  geoMeta: Partial<Record<GeoKey, GeoMeta>>;
  labels: {
    hs4: Record<string, string>;
    hs4o: Record<string, string>;
    hs2: Record<string, string>;
    hs6: Record<string, string>;
    pow: Record<string, string>;
    emp: Record<string, string>;
    g16: Record<string, string>;
  };
  sources: Record<string, SourceMeta>;
}

export type EstimatedInputs = 'electricity' | 'total' | 'both';

export interface EnergyBlock {
  electricity?: {
    year: number;
    flag: Flag;
    total_generation_twh?: number;
    demand_twh?: number;
    demand_per_capita_mwh?: number;
    net_imports_twh?: number;
    co2_intensity_g_per_kwh?: number;
    capacity_gw?: Record<string, number>;
  };
  electrification?: {
    year: number;
    flag: Flag;
    pct: number;
    change_pp?: number;
    estimated: boolean;
    base_estimated?: boolean;
    estimated_inputs?: EstimatedInputs;
    base_estimated_inputs?: EstimatedInputs;
    area?: string;
  };
  primary_energy?: {
    year: number;
    flag: Flag;
    total_twh: number;
    per_capita_mwh?: number;
    mix_twh: Record<string, number>;
  };
  /** EIA production against consumption, same year as primary_energy. pct: production as % of use. */
  self_sufficiency?: {
    year: number;
    flag: Flag;
    production_twh: number;
    consumption_twh: number;
    pct: number | null;
    fuels: Record<string, { production_twh: number; consumption_twh: number; pct: number | null }>;
  };
  /** Global Carbon Budget fossil CO2 (territorial, fossil fuels and cement). */
  co2?: {
    year: number;
    flag: Flag;
    total_mt: number;
    per_capita_t?: number;
    share_world_pct?: number;
    base_year?: number;
    change_since_base_pct?: number;
    cumulative_from?: number;
    cumulative_mt?: number;
    cumulative_share_world_pct?: number;
    by_fuel_mt?: Record<string, number>;
  };
}

export interface ProfileExtra {
  px?: [string, number][];
  pxn?: number;
  pxt?: number;
  pi?: [string, number][];
  pin?: number;
  pit?: number;
  gm?: { t: number; y: number };
  /** Top goods imports: [hs4, category, value] */
  im?: [string, string, number][];
  /** Population by age band, thousands */
  pyr?: { src?: 'wpp2024' | 'worldbank'; y: number; t: number; m: number[]; f: number[] };
  /** field: [value, year, flag] */
  ind: Record<string, [number, number, Flag]>;
  en?: EnergyBlock;
  /** [year, total TWh, {source: share}] */
  hist?: [number, number, Record<string, number>][];
}

export interface ProfileData {
  names: Record<string, string>;
  bands: string[] | null;
  c: Record<string, ProfileExtra>;
}

export interface WorldShape {
  d: string;
  bb: [number, number, number, number];
  lp: [number, number];
  n: string;
  lr: number;
  g: boolean;
}

export interface WorldData {
  w: number;
  h: number;
  c: Record<string, WorldShape>;
}

export interface Round {
  game: GameId;
  mode: Mode;
  /** Daily puzzle number, or 0 in free play. */
  puzzle: number;
  answer: string;
  guesses: string[];
  ended: boolean;
  won: boolean;
}
