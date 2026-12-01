// Times a script from a voiceover take: lines up the script's words with the words heard in the take,
// then lays the lines out on the video's clock with the dead air between them cut down.
//
// The script is the truth for what is said (captions are the script, word for word); the take only says
// when. Heard words that are not in the script (ums, ad-libs, a fluffed line said again) are skipped; script
// words Whisper got wrong or missed take their time from their neighbours. When a line is said twice, the
// last take is used. Pure and browser-safe.
import type { Script } from '../script/parse';
import { HEAD, type LineTiming } from '../script/timeline';

export type HeardWord = { word: string; start: number; end: number; p?: number };

// A piece of the take placed on the video's clock: source seconds [from, to) play from `at` seconds
export type VoiceSegment = { at: number; from: number; to: number };

export type LineReport = {
  line: number;
  // Share of the line's words found in the take (1 = all)
  matched: number;
  missing: string[];
  // Heard inside the line's span but not in the script (an ad-lib, or a misreading)
  extra: string[];
};

export type VoiceTiming = {
  timing: LineTiming[];
  segments: VoiceSegment[];
  report: LineReport[];
  // Lines worth listening to again: little of them was heard
  doubtful: number[];
};

// Silence kept before a line's first word and after its last, so no word is clipped
export const PAD_IN = 0.08;
export const PAD_OUT = 0.15;
// A pause shorter than this between lines plays as recorded; longer ones are cut down to the script's @gap
const MIN_CUT = 0.05;

export function normalise(w: string): string {
  return w
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - prev[b.length]! / Math.max(a.length, b.length);
}

const MATCH = 0.7;
const SKIP_SCRIPT = -1;
const SKIP_HEARD = -0.4;
const SUBSTITUTE = -1.2;

// For each script word, the index of the heard word it was said as, or -1. Global alignment (Needleman-
// Wunsch); traced back from the end preferring matches, so a repeated stretch aligns to its last take.
export function alignWords(script: string[], heard: string[]): number[] {
  const n = script.length;
  const m = heard.length;
  const S = script.map(normalise);
  const H = heard.map(normalise);
  const score = new Float64Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = 1; i <= n; i++) score[at(i, 0)] = i * SKIP_SCRIPT;
  for (let j = 1; j <= m; j++) score[at(0, j)] = j * SKIP_HEARD;
  const pair = (i: number, j: number) => {
    const s = similarity(S[i]!, H[j]!);
    return s >= MATCH ? 2 * s : SUBSTITUTE;
  };
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      score[at(i, j)] = Math.max(
        score[at(i - 1, j - 1)]! + pair(i - 1, j - 1),
        score[at(i - 1, j)]! + SKIP_SCRIPT,
        score[at(i, j - 1)]! + SKIP_HEARD,
      );
  const out = new Array<number>(n).fill(-1);
  let i = n;
  let j = m;
  const eq = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  while (i > 0 && j > 0) {
    const here = score[at(i, j)]!;
    const p = pair(i - 1, j - 1);
    if (p > 0 && eq(here, score[at(i - 1, j - 1)]! + p)) {
      out[i - 1] = j - 1;
      i--;
      j--;
    } else if (eq(here, score[at(i, j - 1)]! + SKIP_HEARD)) j--;
    else if (eq(here, score[at(i - 1, j)]! + SKIP_SCRIPT)) i--;
    else {
      // A substitution: the word was said, just not recognised; it borrows the heard word's time
      out[i - 1] = -2 - (j - 1);
      i--;
      j--;
    }
  }
  return out;
}

const letters = (w: string) => normalise(w).length + 2;

// Fills times for script words not found in the take, spreading them by letters between known neighbours
function fill(
  words: string[],
  known: ({ start: number; end: number } | null)[],
  lo: number,
  hi: number,
) {
  const out = known.slice();
  let k = 0;
  while (k < out.length) {
    if (out[k]) {
      k++;
      continue;
    }
    let e = k;
    while (e < out.length && !out[e]) e++;
    const from = k > 0 ? out[k - 1]!.end : lo;
    const to = e < out.length ? out[e]!.start : hi;
    const w = words.slice(k, e).map(letters);
    const sum = w.reduce((a, b) => a + b, 0);
    let t = from;
    for (let x = k; x < e; x++) {
      const d = Math.max(0, to - from) * (w[x - k]! / sum);
      out[x] = { start: t, end: t + d };
      t += d;
    }
    k = e;
  }
  return out as { start: number; end: number }[];
}

export function timeFromHeard(script: Script, heard: HeardWord[]): VoiceTiming {
  // Flatten the script's spoken words, remembering their lines
  const flat: { line: number; text: string }[] = [];
  script.lines.forEach((l, i) => l.words.forEach((w) => flat.push({ line: i, text: w.text })));
  const map = alignWords(
    flat.map((f) => f.text),
    heard.map((h) => h.word),
  );
  const heardAt = (k: number) => {
    const v = map[k]!;
    return v >= 0 ? heard[v]! : v <= -2 ? heard[-2 - v]! : null;
  };

  // Source times per line (in the take)
  const report: LineReport[] = [];
  const src: ({ start: number; end: number; words: { start: number; end: number }[] } | null)[] =
    [];
  let k = 0;
  script.lines.forEach((line) => {
    const n = line.words.length;
    if (n === 0) {
      src.push(null);
      return;
    }
    const idx = Array.from({ length: n }, (_, x) => k + x);
    k += n;
    const known = idx.map((x) => {
      const h = heardAt(x);
      return h ? { start: h.start, end: h.end } : null;
    });
    const exact = idx.filter((x) => map[x]! >= 0).length;
    const firstHeard = idx
      .map((x) => map[x]!)
      .filter((v) => v !== -1)
      .map((v) => (v >= 0 ? v : -2 - v));
    const extra: string[] = [];
    if (firstHeard.length) {
      const set = new Set(firstHeard);
      for (let h = Math.min(...firstHeard); h <= Math.max(...firstHeard); h++)
        if (!set.has(h)) extra.push(heard[h]!.word);
    }
    report.push({
      line: line.line,
      matched: Math.round((exact / n) * 100) / 100,
      missing: idx.filter((x) => map[x] === -1).map((x) => flat[x]!.text),
      extra,
    });
    if (!known.some(Boolean)) {
      src.push(null);
      return;
    }
    const lo = known.find(Boolean)!.start;
    const hi = [...known].reverse().find(Boolean)!.end;
    const words = fill(
      line.words.map((w) => w.text),
      known,
      lo,
      hi,
    );
    src.push({ start: words[0]!.start, end: words[n - 1]!.end, words });
  });

  return layOut(script, src, report);
}

// Places each line's piece of the take on the video's clock. Pauses up to @gap play as recorded (merged into
// one piece), longer ones are cut to @gap; lines of tags only add their silence; unheard lines are estimated.
function layOut(
  script: Script,
  src: ({ start: number; end: number; words: { start: number; end: number }[] } | null)[],
  report: LineReport[],
): VoiceTiming {
  const { gap, wps } = script.settings;
  const timing: LineTiming[] = [];
  const segments: VoiceSegment[] = [];
  let t = HEAD;
  let open: VoiceSegment | null = null;
  let prevEnd: number | null = null;
  script.lines.forEach((line, i) => {
    const s = src[i];
    if (!s) {
      open = null;
      prevEnd = null;
      if (line.words.length === 0) {
        const d =
          Math.max(
            0,
            ...line.tags.map((x) =>
              typeof x.tag.args['for'] === 'number' ? (x.tag.args['for'] as number) : 0,
            ),
          ) || 1;
        timing.push({ start: t, end: t + d, words: [] });
        t += d;
      } else {
        // Not heard at all: give it the draft pace so the rest still lines up
        const d = line.words.length / wps;
        const words = line.words.map((_, x) => ({
          start: t + (d * x) / line.words.length,
          end: t + (d * (x + 1)) / line.words.length,
        }));
        timing.push({ start: t, end: t + d, words });
        t += d + gap;
      }
      return;
    }
    const from = Math.max(0, s.start - PAD_IN);
    const pause = prevEnd === null ? Infinity : s.start - prevEnd;
    let shift: number;
    if (open && pause <= gap + MIN_CUT && pause > -0.5) {
      // Keep the take running: the next line follows at its recorded distance
      shift = open.at - open.from;
      open.to = s.end + PAD_OUT;
    } else {
      if (prevEnd !== null) t += Math.max(0, gap - PAD_IN - PAD_OUT);
      shift = t - from;
      open = { at: t, from, to: s.end + PAD_OUT };
      segments.push(open);
    }
    const words = s.words.map((w) => ({ start: w.start + shift, end: w.end + shift }));
    timing.push({ start: words[0]!.start, end: words[words.length - 1]!.end, words });
    t = open.at + (open.to - open.from);
    prevEnd = s.end;
  });
  const doubtful = report.filter((r) => r.matched < 0.6).map((r) => r.line);
  return { timing, segments, report, doubtful };
}
