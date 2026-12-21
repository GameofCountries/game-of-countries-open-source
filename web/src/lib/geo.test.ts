import { describe, expect, it } from 'vitest';
import { bearingDeg, compass, distanceKm, EARTH_RADIUS_KM } from './geo';

// Same cases as tests/test_geo.py (pipeline reference implementation).
const CASES: [number, number, number, number, number, number][] = [
  [0, 0, 0, 90, 10007.557, 90.0],
  [0, 0, 90, 0, 10007.557, 0.0],
  [0, 0, 0, -90, 10007.557, 270.0],
  [0, 0, -45, 0, 5003.779, 180.0],
  [47.0868, 19.4479, 23.92, -102.2894, 10201.582, 256.664], // Hungary to Mexico
  [60, -60, 60, 60, 5706.288, 90.0], // same latitude
];

describe('geo', () => {
  it.each(CASES)('distance and bearing %d,%d -> %d,%d', (a, b, c, d, km, brg) => {
    expect(Math.abs(distanceKm(a, b, c, d) - km)).toBeLessThan(0.1);
    expect(Math.abs(bearingDeg(a, b, c, d) - brg)).toBeLessThan(0.1);
  });
  it('is symmetric and zero on the same point', () => {
    expect(distanceKm(48.85, 2.35, 40.42, -3.7)).toBeCloseTo(distanceKm(40.42, -3.7, 48.85, 2.35), 9);
    expect(distanceKm(48.85, 2.35, 48.85, 2.35)).toBe(0);
  });
  it('Paris to Madrid', () => {
    const d = distanceKm(48.8566, 2.3522, 40.4168, -3.7038);
    expect(d).toBeGreaterThan(1000);
    expect(d).toBeLessThan(1100);
    expect(['SW', 'SSW']).toContain(compass(bearingDeg(48.8566, 2.3522, 40.4168, -3.7038)));
  });
  it('takes the short way across the antimeridian', () => {
    expect(distanceKm(0, 179, 0, -179)).toBeCloseTo((2 * Math.PI * EARTH_RADIUS_KM * 2) / 360, 1);
    expect(bearingDeg(0, 179, 0, -179)).toBeCloseTo(90, 2);
  });
  it('compass points', () => {
    expect(compass(0)).toBe('N');
    expect(compass(359)).toBe('N');
    expect(compass(11.3)).toBe('NNE');
    expect(compass(225)).toBe('SW');
  });
});
