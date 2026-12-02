// Measures a look's colours from reference pictures: k-means on their pixels (deterministic), similar colours
// merged, each with its share, lightness and saturation, and roles suggested for a style's tokens. Pure.
export type Swatch = { hex: string; share: number; light: number; sat: number; hue: number };
export type Palette = { swatches: Swatch[]; roles: Record<string, string> };

const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

function hsl(r: number, g: number, b: number): { light: number; sat: number; hue: number } {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const light = (max + min) / 2;
  const d = max - min;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * light - 1));
  const hue =
    d === 0
      ? 0
      : max === R
        ? (((G - B) / d + 6) % 6) * 60
        : max === G
          ? ((B - R) / d + 2) * 60
          : ((R - G) / d + 4) * 60;
  return { light, sat, hue };
}

// Seeded generator so the same pictures always give the same palette
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const d2 = (p: number[], q: number[]) =>
  (p[0]! - q[0]!) ** 2 + (p[1]! - q[1]!) ** 2 + (p[2]! - q[2]!) ** 2;

// `pixels`: RGB bytes. k-means++ seeding, 12 rounds, then clusters closer than `merge` (RGB distance) joined
export function measurePalette(pixels: Uint8Array, k = 10, merge = 28): Palette {
  const n = Math.floor(pixels.length / 3);
  const pts: number[][] = [];
  // Every 2nd pixel is plenty
  for (let i = 0; i < n; i += 2) pts.push([pixels[i * 3]!, pixels[i * 3 + 1]!, pixels[i * 3 + 2]!]);
  if (!pts.length) return { swatches: [], roles: {} };
  const rand = rng(20261202);
  const centres: number[][] = [pts[Math.floor(rand() * pts.length)]!.slice()];
  while (centres.length < k) {
    const dist = pts.map((p) => Math.min(...centres.map((c) => d2(p, c))));
    const total = dist.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let r = rand() * total;
    let idx = 0;
    while ((r -= dist[idx]!) > 0 && idx < pts.length - 1) idx++;
    centres.push(pts[idx]!.slice());
  }
  const assign = new Int32Array(pts.length);
  for (let round = 0; round < 12; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    pts.forEach((p, i) => {
      let best = 0;
      let bd = Infinity;
      centres.forEach((c, j) => {
        const d = d2(p, c);
        if (d < bd) [bd, best] = [d, j];
      });
      assign[i] = best;
      const s = sums[best]!;
      s[0]! += p[0]!;
      s[1]! += p[1]!;
      s[2]! += p[2]!;
      s[3]!++;
    });
    sums.forEach((s, j) => {
      if (s[3]) centres[j] = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!];
    });
  }
  const counts = centres.map((_, j) => assign.filter((a) => a === j).length);
  // Merge near-identical clusters (weighted)
  let groups = centres.map((c, j) => ({ c, n: counts[j]! })).filter((g) => g.n > 0);
  for (let changed = true; changed;) {
    changed = false;
    outer: for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++)
        if (d2(groups[i]!.c, groups[j]!.c) < merge * merge) {
          const a = groups[i]!;
          const b = groups[j]!;
          const t = a.n + b.n;
          groups[i] = { c: a.c.map((v, x) => (v * a.n + b.c[x]! * b.n) / t), n: t };
          groups = groups.filter((_, x) => x !== j);
          changed = true;
          break outer;
        }
  }
  const total = groups.reduce((a, g) => a + g.n, 0);
  const swatches = groups
    .map((g) => ({
      hex: hex(g.c[0]!, g.c[1]!, g.c[2]!),
      share: Math.round((g.n / total) * 1000) / 1000,
      ...round2(hsl(g.c[0]!, g.c[1]!, g.c[2]!)),
    }))
    .sort((a, b) => b.share - a.share);
  return { swatches, roles: suggestRoles(swatches) };
}

const round2 = (o: { light: number; sat: number; hue: number }) => ({
  light: Math.round(o.light * 100) / 100,
  sat: Math.round(o.sat * 100) / 100,
  hue: Math.round(o.hue),
});

// Background: the biggest area. Text: the colour farthest from it in lightness (with some area). Accents: the
// most saturated colours with a real share, of different hues
export function suggestRoles(sw: Swatch[]): Record<string, string> {
  if (!sw.length) return {};
  const bg = sw[0]!;
  const visible = sw.filter((s) => s.share >= 0.015);
  const text =
    [...visible].sort((a, b) => Math.abs(b.light - bg.light) - Math.abs(a.light - bg.light))[0] ??
    bg;
  const vivid = sw
    .filter(
      (s) =>
        s.share >= 0.008 &&
        s !== bg &&
        s !== text &&
        s.sat > 0.35 &&
        s.light > 0.15 &&
        s.light < 0.85,
    )
    .sort((a, b) => b.sat * Math.sqrt(b.share) - a.sat * Math.sqrt(a.share));
  const roles: Record<string, string> = { background: bg.hex, text: text.hex };
  // Each accent a different hue (photos in a reference tend to add many shades of one colour)
  const picked: Swatch[] = [];
  const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  for (const s of vivid)
    if (picked.length < 3 && picked.every((p) => hueGap(p.hue, s.hue) > 30)) picked.push(s);
  picked.forEach((s, k) => (roles[k ? `accent${k + 1}` : 'accent'] = s.hex));
  return roles;
}
