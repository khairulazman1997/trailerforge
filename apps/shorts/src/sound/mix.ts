// What the music and sound effects do over the video's clock (all in frames). Pure: ShortVideo plays what this
// says, tests check it without rendering.
import type { ShortTimeline } from '../script/timeline';

export const db = (x: number) => 10 ** (x / 20);

// Seconds the music fades in at the start and out at the end
export const FADE_IN = 0.5;
export const FADE_OUT = 1.5;
// Frames the music takes to duck before a word, and to come back up after
const ATTACK = 8;
const RELEASE = 18;
// The drop's swell: starts this many frames before it, holds, and lets go over the next second
const SWELL_BEFORE = 6;
const SWELL_HOLD = 24;
// A drop later than this in the music (seconds) delays the music's start past the first frame
export const LATE_START = 2;

export type MusicPlan = {
  // First video frame the music plays at, and how far into the file (frames) it starts there
  startFrame: number;
  trimFrames: number;
};

// Puts the music's drop on the video's drop (the `^` line): music that is "early" enough starts later in the
// video; one with its drop too soon is trimmed from its start
export function musicPlan(
  tl: Pick<ShortTimeline, 'fps' | 'dropFrame' | 'music'>,
): MusicPlan | null {
  if (!tl.music) return null;
  const drop = tl.music.drop;
  if (drop === undefined || tl.dropFrame === undefined) return { startFrame: 0, trimFrames: 0 };
  const offset = tl.dropFrame - Math.round(drop * tl.fps);
  return offset >= 0
    ? { startFrame: offset, trimFrames: 0 }
    : { startFrame: 0, trimFrames: -offset };
}

// Frames where someone is talking, merged, from the captions' word times
export function speechRanges(tl: Pick<ShortTimeline, 'captions'>): [number, number][] {
  const r = tl.captions
    .flatMap((c) => c.words.map((w) => [w.from, w.to] as [number, number]))
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of r) {
    const last = out.at(-1);
    // Words closer than a breath count as one stretch
    if (last && a - last[1] <= 10) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

const ramp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => ramp(x) * ramp(x) * (3 - 2 * ramp(x));

// 1 while talking, easing to 0 before the first word and after the last, 0 far from speech
export function speechAmount(ranges: [number, number][], frame: number): number {
  let best = 0;
  for (const [a, b] of ranges) {
    if (frame >= a && frame <= b) return 1;
    const d = frame < a ? a - frame : frame - b;
    const len = frame < a ? ATTACK : RELEASE;
    best = Math.max(best, smooth(1 - d / len));
  }
  return best;
}

// The music's gain in dB at a video frame: `under` while talking, `up` in the gaps, a swell on the drop, faded at
// both ends
export function musicGainDb(
  tl: Pick<ShortTimeline, 'fps' | 'durationInFrames' | 'dropFrame' | 'captions' | 'music'>,
  frame: number,
  ranges = speechRanges(tl),
): number {
  if (!tl.music) return -Infinity;
  const { under, up } = tl.music;
  let talk = speechAmount(ranges, frame);
  if (tl.dropFrame !== undefined) {
    const d = frame - tl.dropFrame;
    const swell =
      d < -SWELL_BEFORE
        ? 0
        : d < 0
          ? smooth((d + SWELL_BEFORE) / SWELL_BEFORE)
          : d < SWELL_HOLD
            ? 1
            : smooth(1 - (d - SWELL_HOLD) / tl.fps);
    talk *= 1 - swell;
  }
  let g = up + (under - up) * talk;
  const t = frame / tl.fps;
  const total = tl.durationInFrames / tl.fps;
  const fade = Math.min(smooth(t / FADE_IN), smooth((total - t) / FADE_OUT));
  // Fades go to silence (-60 dB is below anything audible next to speech)
  g += (1 - fade) * -60;
  return g;
}

// Remotion's `volume` is linear
export const musicVolume = (
  tl: Parameters<typeof musicGainDb>[0],
  frame: number,
  ranges?: [number, number][],
) => db(musicGainDb(tl, frame, ranges));

export type Placement = { name: string; at: number; gain: number };
// Where a sound effect starts: its loudest moment lands on the word (`lead` is how early it has to start)
export function sfxStart(at: number, leadFrames: number): number {
  return Math.max(0, at - leadFrames);
}
