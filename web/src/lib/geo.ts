// Great-circle distance and rhumb-line bearing. Mirrors pipeline/geo.py; the shared test cases are in
// tests/test_geo.py and src/lib/geo.test.ts.

export const EARTH_RADIUS_KM = 6371.0088;
export const COMPASS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const COMPASS_WORDS: Record<string, string> = {
  N: 'north',
  NNE: 'north-north-east',
  NE: 'north-east',
  ENE: 'east-north-east',
  E: 'east',
  ESE: 'east-south-east',
  SE: 'south-east',
  SSE: 'south-south-east',
  S: 'south',
  SSW: 'south-south-west',
  SW: 'south-west',
  WSW: 'west-south-west',
  W: 'west',
  WNW: 'west-north-west',
  NW: 'north-west',
  NNW: 'north-north-west',
};

const rad = (d: number) => (d * Math.PI) / 180;

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = rad(lat1);
  const p2 = rad(lat2);
  const dp = p2 - p1;
  const dl = rad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

// A constant compass heading keeps a more southerly answer below the guess.
// The initial heading of a great circle can point north instead on long trips.
const mercatorY = (lat: number) => Math.asinh(Math.tan(rad(lat)));

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const delta = lon2 - lon1;
  const east = rad(Math.abs(delta) > 180 ? delta - Math.sign(delta) * 360 : delta);
  const north = mercatorY(lat2) - mercatorY(lat1);
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

export function compass(bearing: number): string {
  return COMPASS_16[Math.floor((((bearing % 360) + 360) % 360) / 22.5 + 0.5) % 16];
}

export function compassWords(code: string): string {
  return COMPASS_WORDS[code] ?? code;
}
