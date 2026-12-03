import { describe, expect, it } from 'vitest';
import type { TimedWord } from '../script/timeline';
import { cutScale } from '../styles/base';
import { HOLD, JUMP_SCALE, jumpsFor } from './jumps';

const words = (n: number, every: number): TimedWord[] =>
  Array.from({ length: n }, (_, k) => ({
    text: `w${k}`,
    emph: false,
    from: 5 + k * every,
    to: 5 + k * every + every - 2,
  }));

describe('jump zooms', () => {
  it('leave short holds alone', () => {
    expect(jumpsFor(HOLD - 1, words(10, 10))).toEqual([]);
  });
  it('break a long hold on word starts, alternating in and out, never near the ends', () => {
    const j = jumpsFor(267, words(25, 10));
    expect(j.map((x) => x.scale)).toEqual([JUMP_SCALE, 1, JUMP_SCALE]);
    for (const x of j) {
      expect((x.at - 5) % 10).toBe(0);
      expect(x.at).toBeGreaterThanOrEqual(45);
      expect(267 - x.at).toBeGreaterThanOrEqual(45);
    }
  });
  it('fall back to even spacing without words', () => {
    expect(jumpsFor(240, []).map((x) => x.at)).toEqual([80, 160]);
  });
});

describe('cut energy', () => {
  it('starts zoomed in a touch and settles; a jump lands at its scale', () => {
    expect(cutScale(0, { settle: true })).toBeCloseTo(1.06);
    expect(cutScale(20, { settle: true })).toBe(1);
    expect(cutScale(0, {})).toBe(1);
    const cam = { settle: true, jumps: [{ at: 100, scale: 1.12 }] };
    expect(cutScale(100, cam)).toBeGreaterThan(1.12);
    expect(cutScale(130, cam)).toBeCloseTo(1.12);
  });
});
