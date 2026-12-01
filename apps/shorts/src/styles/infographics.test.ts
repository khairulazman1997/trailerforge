import { describe, expect, it } from 'vitest';
import { parseScript } from '../script/parse';
import type { TimedWord } from '../script/timeline';
import { parseBars } from './base';
import { entries, events, revealFrames } from './infographics';

const words = (n: number): TimedWord[] =>
  Array.from({ length: n }, (_, k) => ({
    text: `w${k}`,
    emph: false,
    from: k * 10,
    to: k * 10 + 8,
  }));

describe('infographics', () => {
  it('reads facts as label/value entries split by semicolons, keeping commas in values', () => {
    const s = parseScript(
      '[facts "Area: 0.085 km²; Find it: south, near Sentosa; Peak Island" | Kusu] hi',
    );
    expect(s.errors).toEqual([]);
    expect(entries(s.lines[0]!.tags[0]!.tag.args['items'])).toEqual([
      { label: 'Area', value: '0.085 km²' },
      { label: 'Find it', value: 'south, near Sentosa' },
      { label: '', value: 'Peak Island' },
    ]);
  });

  it('reads timeline events and bars in either list form', () => {
    expect(events(['1923: Temple built', '2022'])).toEqual([
      { when: '1923', what: 'Temple built' },
      { when: '2022', what: '' },
    ]);
    const s = parseScript(
      '[bars "Singapore: 735; Kusu: 0.085"] a\n[bars "Singapore 735,Kusu 0.085"] b',
    );
    const bars = s.lines.map((l) => parseBars(l.tags[0]!.tag.args['items'] as string[]));
    expect(bars[0]).toEqual(bars[1]);
    expect(bars[0]).toEqual([
      { name: 'Singapore', value: 735 },
      { name: 'Kusu', value: 0.085 },
    ]);
  });

  it('brings items in on their share of the words said, else over the first 60%', () => {
    expect(revealFrames(words(9), 3, 100)).toEqual([0, 30, 60]);
    expect(revealFrames(words(1), 3, 100)).toEqual([0, 20, 40]);
    expect(revealFrames([], 0, 100)).toEqual([]);
  });
});
