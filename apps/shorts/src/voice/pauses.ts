// Timing without a speech model: the pauses in the take mark where lines start and end (the method of the
// earlier vision TikTok build). Read one line, pause, read the next. Spoken stretches are grouped into one run
// per line; a breath inside a line is merged by preferring cuts at the longer pauses. Gives "heard" words
// (the script's own, spread by letters over each run) so the result goes through the same layout as Whisper's.
import type { Script } from '../script/parse';
import type { HeardWord } from './align';

export type Span = [number, number];

// Splits `segs` into runs, one per line, each as long as its word count suggests at the take's own pace
export function groupSpans(segs: Span[], words: number[]): Span[] {
  const n = words.length;
  const m = segs.length;
  if (m < n)
    throw new Error(
      `the take has ${m} spoken parts but the script has ${n} spoken lines: pause a little longer between lines`,
    );
  if (m === n) return segs.map((s) => [s[0], s[1]]);
  const rate = segs.reduce((a, [s, e]) => a + e - s, 0) / words.reduce((a, b) => a + b, 0);
  const gaps = segs
    .slice(1)
    .map((s, j) => s[0] - segs[j]![1])
    .sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)] ?? 0.3;
  const runCost = (i: number, a: number, b: number) =>
    Math.log((segs[b]![1] - segs[a]![0]) / (words[i]! * rate)) ** 2;
  const cutCost = (j: number) => (0.4 * median) / Math.max(segs[j + 1]![0] - segs[j]![1], 0.01);
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Infinity));
  const back = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  best[0]![0] = 0;
  for (let i = 1; i <= n; i++)
    for (let b = i; b <= m - (n - i); b++)
      for (let a = i - 1; a < b; a++) {
        const prev = best[i - 1]![a]!;
        if (prev === Infinity) continue;
        const c = prev + runCost(i - 1, a, b - 1) + (a > 0 ? cutCost(a - 1) : 0);
        if (c < best[i]![b]!) {
          best[i]![b] = c;
          back[i]![b] = a;
        }
      }
  const out: Span[] = [];
  let b = m;
  for (let i = n; i > 0; i--) {
    const a = back[i]![b]!;
    out.push([segs[a]![0], segs[b - 1]![1]]);
    b = a;
  }
  return out.reverse();
}

// Spoken stretches from FFmpeg silencedetect output (stderr) and the take's length; clicks under 0.12 s dropped
export function spansFromSilencedetect(stderr: string, duration: number): Span[] {
  const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) =>
    Math.max(0, Number(m[1])),
  );
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const out: Span[] = [];
  let t = 0;
  starts.forEach((s, k) => {
    if (s > t) out.push([t, s]);
    t = ends[k] ?? duration;
  });
  if (t < duration) out.push([t, duration]);
  return out.filter(([s, e]) => e - s >= 0.12);
}

export function heardFromPauses(script: Script, segs: Span[]): HeardWord[] {
  const spoken = script.lines.filter((l) => l.words.length > 0);
  const runs = groupSpans(
    segs,
    spoken.map((l) => l.words.length),
  );
  const out: HeardWord[] = [];
  spoken.forEach((l, i) => {
    const [s, e] = runs[i]!;
    const w = l.words.map((x) => x.text.replace(/[^\p{L}\p{N}]/gu, '').length + 2);
    const sum = w.reduce((a, b) => a + b, 0);
    let t = s;
    l.words.forEach((x, k) => {
      const d = ((e - s) * w[k]!) / sum;
      out.push({ word: x.text, start: t, end: t + d });
      t += d;
    });
  });
  return out;
}
