// Where a long hold gets its jump zooms: a picture or footage on screen longer than HOLD frames is broken every
// ~2.5 s, each break on the start of a word near its ideal place, alternating in and back out. Pure.
import type { TimedWord } from '../script/timeline';

export const HOLD = 105; // 3.5 s at 30 fps
const EVERY = 75; // ~2.5 s
const MIN_GAP = 45; // 1.5 s between jumps and from the ends
export const JUMP_SCALE = 1.12;

export function jumpsFor(duration: number, words: TimedWord[]): { at: number; scale: number }[] {
  if (duration < HOLD) return [];
  const n = Math.round(duration / EVERY);
  const out: { at: number; scale: number }[] = [];
  let last = 0;
  for (let k = 1; k < n; k++) {
    const ideal = (k * duration) / n;
    const candidates = words
      .map((w) => w.from)
      .filter((f) => f - last >= MIN_GAP && duration - f >= MIN_GAP);
    const at = candidates.length
      ? candidates.reduce((a, b) => (Math.abs(b - ideal) < Math.abs(a - ideal) ? b : a))
      : Math.round(ideal);
    if (at - last < MIN_GAP || duration - at < MIN_GAP) continue;
    out.push({ at, scale: out.length % 2 === 0 ? JUMP_SCALE : 1 });
    last = at;
  }
  return out;
}
