import { describe, expect, it } from 'vitest';
import { inkMask, otsu, similarity, type Gray } from './glyphs';
import { measurePalette } from './palette';

// A picture of blocks: `paint(x, y)` gives the grey level
const gray = (w: number, h: number, paint: (x: number, y: number) => number): Gray => {
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = paint(x, y);
  return { width: w, height: h, data };
};
const bars = (w: number, h: number, n: number, ink = 20, paper = 235) =>
  gray(w, h, (x, y) =>
    y > h * 0.2 && y < h * 0.8 && Math.floor((x / w) * n * 2) % 2 === 0 ? ink : paper,
  );

describe('palette', () => {
  it('finds the colours and their shares, the same every time, and suggests roles', () => {
    const px: number[] = [];
    const put = (c: number[], times: number) => {
      for (let i = 0; i < times; i++) px.push(...c);
    };
    put([246, 239, 225], 7000); // cream paper
    put([31, 107, 53], 1800); // green
    put([212, 42, 32], 800); // red
    put([32, 48, 31], 400); // dark text
    const p = measurePalette(Uint8Array.from(px));
    expect(p).toEqual(measurePalette(Uint8Array.from(px)));
    expect(p.swatches.map((s) => s.hex)).toEqual(['#f6efe1', '#1f6b35', '#d42a20', '#20301f']);
    expect(p.swatches[0]!.share).toBeCloseTo(0.7, 2);
    // Accents ranked by saturation and area: the bigger green first
    expect(p.roles).toEqual({
      background: '#f6efe1',
      text: '#20301f',
      accent: '#1f6b35',
      accent2: '#d42a20',
    });
  });
});

describe('lettering', () => {
  it('thresholds between ink and paper, either way round', () => {
    expect(otsu(bars(100, 40, 5))).toBeGreaterThanOrEqual(20);
    expect(otsu(bars(100, 40, 5))).toBeLessThan(235);
    const darkOnLight = inkMask(bars(100, 40, 5));
    const lightOnDark = inkMask(bars(100, 40, 5, 235, 20));
    expect(Array.from(darkOnLight.ink)).toEqual(Array.from(lightOnDark.ink));
  });
  it('scores the same shape at another size high and a different shape lower', () => {
    const ref = bars(200, 60, 6);
    expect(similarity(ref, bars(400, 120, 6))).toBeGreaterThan(0.95);
    expect(similarity(ref, bars(200, 60, 3))).toBeLessThan(similarity(ref, bars(300, 90, 6)));
    expect(similarity(ref, bars(400, 60, 6))).toBeLessThan(similarity(ref, bars(400, 120, 6)));
  });
});
