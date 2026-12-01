import { describe, expect, it } from 'vitest';
import { parseScript } from '../script/parse';
import { buildTimeline, HEAD } from '../script/timeline';
import { alignWords, PAD_IN, PAD_OUT, timeFromHeard, type HeardWord } from './align';
import { groupSpans, heardFromPauses, spansFromSilencedetect } from './pauses';

// Words said one after another from `t`, 0.3 s each, with `gap` after the last
function say(words: string, t: number): { heard: HeardWord[]; end: number } {
  const heard = words
    .split(' ')
    .map((w, k) => ({ word: w, start: t + k * 0.3, end: t + k * 0.3 + 0.25, p: 0.9 }));
  return { heard, end: heard.at(-1)!.end };
}

const script = parseScript(
  [
    '@voiceover vo.wav',
    '@gap 0.35',
    '[colour #000000] Kusu Island is a turtle.',
    'Badang threw a rock.',
    '[end for=3]',
  ].join('\n'),
);

describe('alignWords', () => {
  it('matches despite punctuation, case and small misspellings', () => {
    expect(alignWords(['Kusu', 'Island,', 'Tembakul.'], ['kusu', 'island', 'tembakool'])).toEqual([
      0, 1, 2,
    ]);
  });
  it('skips ums and ad-libs', () => {
    expect(alignWords(['a', 'giant', 'turtle'], ['a', 'um', 'giant', 'like', 'turtle'])).toEqual([
      0, 2, 4,
    ]);
  });
  it('uses the last take of a repeated stretch', () => {
    expect(
      alignWords(
        ['the', 'giant', 'turtle', 'saved'],
        ['the', 'giant', 'the', 'giant', 'turtle', 'saved'],
      ),
    ).toEqual([2, 3, 4, 5]);
  });
  it('lets a misheard word borrow the time of what was heard in its place', () => {
    const m = alignWords(['Badang', 'threw', 'it'], ['the', 'dung', 'threw', 'it']);
    expect(m.slice(1)).toEqual([2, 3]);
    expect(m[0]).toBeLessThan(-1);
  });
});

describe('timeFromHeard', () => {
  it('keeps short pauses as recorded in one piece of the take', () => {
    const a = say('Kusu Island is a turtle.', 1.0);
    const b = say('Badang threw a rock.', a.end + 0.3);
    const v = timeFromHeard(script, [...a.heard, ...b.heard]);
    expect(v.segments).toHaveLength(1);
    expect(v.segments[0]).toEqual({ at: HEAD, from: 1.0 - PAD_IN, to: b.end + PAD_OUT });
    // Word times move with the piece: the first word starts PAD_IN after the piece starts
    expect(v.timing[0]!.words[0]!.start).toBeCloseTo(HEAD + PAD_IN);
    expect(v.timing[1]!.start - v.timing[0]!.end).toBeCloseTo(0.3);
    expect(v.doubtful).toEqual([]);
  });

  it('cuts long pauses and retakes down to the gap', () => {
    const a = say('Kusu Island is a turtle.', 2.0);
    const fluff = say('Badang threw a', a.end + 1.5);
    const b = say('Badang threw a rock.', fluff.end + 2.0);
    const v = timeFromHeard(script, [...a.heard, ...fluff.heard, ...b.heard]);
    expect(v.segments).toHaveLength(2);
    expect(v.segments[1]!.from).toBeCloseTo(b.heard[0]!.start - PAD_IN);
    // On the video's clock the second line starts @gap after the first ends
    expect(v.timing[1]!.start - v.timing[0]!.end).toBeCloseTo(0.35);
    expect(v.report[1]).toMatchObject({ matched: 1, missing: [], extra: [] });
  });

  it('reports what it could not hear and keeps going', () => {
    const a = say('Kusu Island is a turtle.', 1.0);
    const b = say('Badminton threw rocks', a.end + 0.3);
    const v = timeFromHeard(script, [...a.heard, ...b.heard]);
    expect(v.report[1]!.missing.length + (v.report[1]!.matched < 1 ? 0 : 1)).toBeGreaterThan(0);
    expect(v.timing[1]!.words).toHaveLength(4);
    for (const w of v.timing[1]!.words) expect(w.end).toBeGreaterThanOrEqual(w.start);
  });

  it('flags a line that was not said at all and estimates it', () => {
    const a = say('Kusu Island is a turtle.', 1.0);
    const v = timeFromHeard(script, a.heard);
    // Line numbers are the script file's: the Badang line is line 4
    expect(v.doubtful).toEqual([4]);
    expect(v.timing[1]!.start).toBeGreaterThan(v.timing[0]!.end);
  });

  it('gives a silent beat its length and feeds the timeline', () => {
    const a = say('Kusu Island is a turtle.', 1.0);
    const b = say('Badang threw a rock.', a.end + 0.3);
    const v = timeFromHeard(script, [...a.heard, ...b.heard]);
    expect(v.timing[2]!.end - v.timing[2]!.start).toBe(3);
    const tl = buildTimeline(script, v.timing, { voice: v.segments });
    expect(tl.voiceover).toEqual({
      src: 'vo.wav',
      segments: [{ at: 9, from: 0.92, to: b.end + PAD_OUT }],
    });
    expect(tl.screens.at(-1)).toMatchObject({ kind: 'end', to: tl.durationInFrames });
  });
});

describe('pauses', () => {
  it('reads silencedetect output', () => {
    const err =
      'silence_start: 0\nsilence_end: 0.5\nsilence_start: 2.1\nsilence_end: 2.6\nsilence_start: 4.0\nsilence_end: 4.2\nsilence_start: 4.25\n';
    expect(spansFromSilencedetect(err, 5)).toEqual([
      [0.5, 2.1],
      [2.6, 4.0],
    ]);
  });
  it('merges a breath inside a line, cutting at the longer pause', () => {
    const runs = groupSpans(
      [
        [0.3, 1.2],
        [1.35, 2.1],
        [2.9, 4.0],
      ],
      [6, 4],
    );
    expect(runs).toEqual([
      [0.3, 2.1],
      [2.9, 4.0],
    ]);
  });
  it('says what to do when the take has fewer pauses than lines', () => {
    expect(() => groupSpans([[0, 3]], [3, 3])).toThrow(/pause a little longer/);
  });
  it('times the script through the same layout', () => {
    const heard = heardFromPauses(script, [
      [1.0, 2.4],
      [2.8, 4.0],
    ]);
    const v = timeFromHeard(script, heard);
    expect(v.segments).toHaveLength(1);
    expect(v.report.every((r) => r.matched === 1)).toBe(true);
  });
});
