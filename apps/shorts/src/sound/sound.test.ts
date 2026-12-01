import { describe, expect, it } from 'vitest';
import { parseScript } from '../script/parse';
import { buildTimeline } from '../script/timeline';
import { db, musicGainDb, musicPlan, sfxStart, speechAmount, speechRanges } from './mix';
import { GENERATED, SPECS, synth, wavOf } from './synth';

const script = `@music theme.mp3 drop=4 under=-24 up=-8
[colour #000000] one two three four five six seven eight
^[colour #111111] nine ten eleven twelve
[end for=5]`;

describe('@music', () => {
  it('reads the file, drop and levels', () => {
    const s = parseScript(script);
    expect(s.errors).toEqual([]);
    expect(s.settings.music).toBe('theme.mp3');
    expect(s.settings.musicOptions).toEqual({ drop: 4, under: -24, up: -8 });
    expect(parseScript('@music a.mp3\n[colour #000000] x').settings.musicOptions).toEqual({
      under: -22,
      up: -10,
    });
  });
  it('refuses bad options and a missing value', () => {
    const s = parseScript('@music a.mp3 drop=soon under=3 up=-30\n@music\n[colour #000000] x');
    expect(s.errors.map((e) => e.message)).toEqual([
      'drop must be a number, not "soon"',
      expect.stringMatching(/^@music takes drop= /),
      '@music under= must be lower than up=',
      '@music needs a value',
    ]);
  });
});

describe('music plan', () => {
  const tl = (drop: number | undefined, dropFrame: number | undefined) => ({
    fps: 30,
    ...(dropFrame !== undefined ? { dropFrame } : {}),
    music: { src: 'm', ...(drop !== undefined ? { drop } : {}), under: -22, up: -10 },
  });
  it('starts later when the drop is early in the file, trims when it is too soon in the video', () => {
    expect(musicPlan(tl(4, 300))).toEqual({ startFrame: 180, trimFrames: 0 });
    expect(musicPlan(tl(12, 300))).toEqual({ startFrame: 0, trimFrames: 60 });
    expect(musicPlan(tl(undefined, 300))).toEqual({ startFrame: 0, trimFrames: 0 });
    expect(musicPlan({ fps: 30 })).toBeNull();
  });
  it('warns when the music would start late, or the drop has no ^ line', () => {
    const late = buildTimeline(
      parseScript(
        '@music m.mp3 drop=1\n[colour #000000] a b c d e f g h i j k l m n o p q r s t\n^[colour #111111] u v',
      ),
    );
    expect(late.warnings.join()).toMatch(/the music would only start at \d+\.\d s/);
    expect(
      buildTimeline(parseScript('@music m.mp3 drop=4\n[colour #000000] a')).warnings,
    ).toContain('@music has a drop= but no line starts with ^: the drop will not be placed');
  });
});

describe('ducking', () => {
  const tl = buildTimeline(parseScript(script));
  const ranges = speechRanges(tl);
  const gain = (f: number) => musicGainDb(tl, f, ranges);
  it('is under during speech and up in a long pause, with smooth ramps', () => {
    const w = tl.captions[0]!.words;
    const mid = Math.round((w[2]!.from + w[2]!.to) / 2);
    expect(gain(mid)).toBeCloseTo(-24, 1);
    // Ramps: at the first word the music is already down, before it on its way down
    expect(speechAmount(ranges, ranges[0]![0] - 4)).toBeGreaterThan(0);
    expect(speechAmount(ranges, ranges[0]![0] - 4)).toBeLessThan(1);
    expect(speechAmount(ranges, ranges[0]![0] - 30)).toBe(0);
    // In the silent end card (after all speech) the music is up
    const end = tl.screens.at(-1)!;
    expect(gain(end.from + 40)).toBeCloseTo(-8, 0);
  });
  it('swells on the drop and fades at both ends', () => {
    expect(gain(tl.dropFrame! + 5)).toBeCloseTo(-8, 1);
    expect(gain(0)).toBeLessThan(-50);
    expect(gain(tl.durationInFrames - 1)).toBeLessThan(-30);
  });
  it('is silent with no music', () => {
    expect(musicGainDb({ fps: 30, durationInFrames: 100, captions: [] }, 10)).toBe(-Infinity);
  });
});

describe('sound effects', () => {
  it('puts a date stamp sound on its own unless sfx= says otherwise', () => {
    const tl = buildTimeline(
      parseScript(
        '[colour #000000] [date "1923"] a\n[date "1975" sfx=none] b\n[date "2022" sfx=ding] c',
      ),
    );
    expect(tl.sounds.map((s) => s.name)).toEqual(['stamp', 'ding']);
  });
  it('lands the loudest moment on the word', () => {
    expect(sfxStart(100, 20)).toBe(80);
    expect(sfxStart(5, 20)).toBe(0);
    expect(Math.round(SPECS.whoosh.peak * SPECS.whoosh.seconds * 30)).toBe(14);
  });
  it('generates every sound the same each time, at peak 0.5, without clicks', () => {
    for (const name of GENERATED) {
      const a = synth(name);
      expect(a.length).toBe(Math.round(SPECS[name].seconds * 48000));
      expect(a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThanOrEqual(0.5001);
      expect(Math.abs(a[0]!)).toBeLessThan(0.05);
      expect(Math.abs(a.at(-1)!)).toBeLessThan(0.01);
      expect(Buffer.from(wavOf(name)).equals(Buffer.from(wavOf(name)))).toBe(true);
    }
  });
  it('has sensible levels', () => {
    expect(db(-6)).toBeCloseTo(0.501, 2);
    for (const name of GENERATED) expect(SPECS[name].db).toBeLessThanOrEqual(0);
  });
});
