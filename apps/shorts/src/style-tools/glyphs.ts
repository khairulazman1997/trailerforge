// Compares lettering: a crop of the reference's text against the same words rendered in a candidate font. Both
// become ink masks (Otsu threshold; the smaller class is the ink, so light-on-dark works too), cropped to the ink
// and scaled to one grid; the score is how much ink overlaps (IoU) less a penalty when the proportions differ.
export type Gray = { width: number; height: number; data: Uint8Array };

export function otsu(g: Gray): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of g.data) hist[v]!++;
  const total = g.data.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) [best, threshold] = [between, t];
  }
  return threshold;
}

export type Mask = { width: number; height: number; ink: Uint8Array };

export function inkMask(g: Gray): Mask {
  const t = otsu(g);
  let dark = 0;
  for (const v of g.data) if (v <= t) dark++;
  const darkIsInk = dark <= g.data.length / 2;
  const ink = new Uint8Array(g.data.length);
  g.data.forEach((v, i) => (ink[i] = v <= t === darkIsInk ? 1 : 0));
  return { width: g.width, height: g.height, ink };
}

// The ink's bounding box, resampled (nearest) to `w` × `h`
export function normalise(m: Mask, w = 160, h = 48): { grid: Uint8Array; aspect: number } {
  let x0 = m.width;
  let y0 = m.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < m.height; y++)
    for (let x = 0; x < m.width; x++)
      if (m.ink[y * m.width + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const grid = new Uint8Array(w * h);
  if (x1 < 0) return { grid, aspect: 1 };
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      grid[y * w + x] =
        m.ink[(y0 + Math.floor((y * bh) / h)) * m.width + x0 + Math.floor((x * bw) / w)]!;
  return { grid, aspect: bw / bh };
}

export function similarity(a: Gray, b: Gray): number {
  const A = normalise(inkMask(a));
  const B = normalise(inkMask(b));
  let inter = 0;
  let union = 0;
  for (let i = 0; i < A.grid.length; i++) {
    inter += A.grid[i]! & B.grid[i]!;
    union += A.grid[i]! | B.grid[i]!;
  }
  const iou = union ? inter / union : 0;
  return Math.round((iou - 0.5 * Math.abs(Math.log(A.aspect / B.aspect))) * 1000) / 1000;
}
