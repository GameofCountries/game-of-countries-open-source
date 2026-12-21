import { describe, expect, it } from 'vitest';
import { score20 } from './score';

describe('personal score out of 20', () => {
  it('awards two points per unused guess and zero for an unsolved round', () => {
    const scores = [1, 2, 3, 4, 5, 6, 0].map((k) => score20([{ k, n: 1 }], 1)?.average);
    expect(scores).toEqual(['20.0', '18.0', '16.0', '14.0', '12.0', '10.0', '0.0']);
  });

  it('averages all finished rounds and explains only the non-empty chart rows', () => {
    const rows = [1, 2, 3, 1, 1, 0].map((n, i) => ({ k: i + 1, n }));
    const score = score20([...rows, { k: 0, n: 1 }], 9);
    expect(score).toMatchObject({ rounds: 9, points: 130, average: '14.4' });
    expect(score?.terms.map(({ count, points }) => [count, points])).toEqual([
      [1, 20], [2, 18], [3, 16], [1, 14], [1, 12], [1, 0],
    ]);
  });

  it('rounds a half tenth up even when the average has no exact binary representation', () => {
    expect(score20([{ k: 1, n: 20 }, { k: 2, n: 9 }, { k: 3, n: 11 }], 40)?.average).toBe('18.5');
  });

  it('omits a score for empty or inconsistent statistics', () => {
    expect(score20([{ k: 0, n: 0 }], 0)).toBeNull();
    expect(score20([{ k: 3, n: 2 }], 3)).toBeNull();
    expect(score20([{ k: 1, n: 2 }, { k: 0, n: -1 }], 1)).toBeNull();
  });
});
