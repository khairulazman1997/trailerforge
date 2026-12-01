import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseScript, tokenize } from './parse';
import { buildTimeline, draftTiming } from './timeline';

const example = readFileSync(new URL('../../examples/kusu.short', import.meta.url), 'utf8');

describe('tokenize', () => {
  it('keeps quoted spaces, splits key=value and takes the label after |', () => {
    const t = tokenize('label "Kusu Island" at=0.6,0.4 note="a = b" | Big / title', 0);
    expect(t.tokens.map((x) => [x.key, x.text])).toEqual([
      [undefined, 'label'],
      [undefined, 'Kusu Island'],
      ['at', '0.6,0.4'],
      ['note', 'a = b'],
    ]);
    expect(t.label).toBe('Big\ntitle');
  });
  it('reports an unclosed quote', () => {
    expect(tokenize('label "oops', 0).error).toMatch(/quote/);
  });
});

describe('parseScript', () => {
  it('parses the example without errors', () => {
    const s = parseScript(example);
    expect(s.errors).toEqual([]);
    expect(s.settings).toMatchObject({
      title: 'Kusu Island',
      voiceover: 'vo/kusu.wav',
      music: 'title-theme.mp3',
    });
    expect(s.sources['cards']).toContain('Sprites/Cards');
    expect(s.lines).toHaveLength(8);
    expect(s.lines[4]!.drop).toBe(true);
  });

  it('places inline tags on the word that follows them', () => {
    const s = parseScript(example);
    const line = s.lines[3]!;
    expect(line.words.map((w) => w.text)).toEqual(['one', 'Malay,', 'one', 'Chinese.']);
    expect(line.tags.map((t) => [t.tag.kind, t.at])).toEqual([
      ['cutout', 1],
      ['cutout', 3],
    ]);
    expect(line.tags[0]!.tag.args).toMatchObject({
      src: 'cards/malay-sailor.png',
      at: [0.3, 0.45],
      tilt: -6,
    });
  });

  it('marks *emphasis*, also across words', () => {
    const s = parseScript('[colour #000000] a *big turtle* here *and*');
    expect(s.lines[0]!.words.map((w) => (w.emph ? w.text.toUpperCase() : w.text))).toEqual([
      'a',
      'BIG',
      'TURTLE',
      'here',
      'AND',
    ]);
  });

  it('expands @shot names with their label and extra settings', () => {
    const s = parseScript(
      '@shot sky = footage TF-1 start=0.3 | Old\n[sky start=2] hello\n[sky | New] there',
    );
    expect(s.errors).toEqual([]);
    expect(s.lines[0]!.tags[0]!.tag).toMatchObject({
      kind: 'footage',
      shot: 'sky',
      label: 'Old',
      args: { src: 'TF-1', start: 2 },
    });
    expect(s.lines[1]!.tags[0]!.tag).toMatchObject({ label: 'New', args: { start: 0.3 } });
  });

  it('reads the old vision_script format given @shot names', () => {
    const s = parseScript(
      '@shot skyline = footage prologue-night-skyline\n[skyline | Kitsune / fox] Every gamer knows.\nand more',
    );
    expect(s.errors).toEqual([]);
    expect(s.lines[0]!.tags[0]!.tag.label).toBe('Kitsune\nfox');
  });

  it('reports problems with their line and column, and keeps going', () => {
    const s = parseScript(
      [
        '[footage] no source',
        '[zoom 2,2] off frame',
        '[stat ten] not a number',
        '[image a.png move=spin] bad choice',
        '[wobble] unknown',
        '[circle 0.5,0.5 | label] label on an overlay',
        '[image a.png 3] extra value',
        '^one ^two',
        '[image a.png',
        '@nope 1',
      ].join('\n'),
    );
    const msgs = s.errors.map((e) => `${e.line}:${e.message}`);
    expect(msgs).toEqual([
      '1:footage needs src',
      '2:at is off the frame: use fractions from 0 to 1',
      '3:value must be a number, not "ten"',
      '4:move must be one of in, out, left, right, up, down, none, not "spin"',
      expect.stringMatching(/^5:"wobble" is not a tag kind/),
      '6:only screen tags take a | label, not circle',
      '7:image takes 1 plain value: "3" needs a name (name=value)',
      '9:a [ is not closed',
      expect.stringMatching(/^10:unknown setting @nope/),
      '1:the first line must start with a screen tag (footage, image, map…)',
    ]);
    expect(s.errors[1]).toMatchObject({ line: 2, col: 7 });
  });

  it('allows only one drop', () => {
    const s = parseScript('^[colour #000000] one\n^two');
    expect(s.errors.map((e) => e.message)).toEqual(['the drop is already on line 1']);
  });
});

describe('timeline', () => {
  const script = parseScript(example);
  const tl = buildTimeline(script);

  it('starts the first screen at frame 0 and chains screens without gaps', () => {
    expect(tl.screens[0]!.from).toBe(0);
    for (let k = 1; k < tl.screens.length; k++)
      expect(tl.screens[k]!.from).toBe(tl.screens[k - 1]!.to);
    expect(tl.screens.at(-1)!.to).toBe(tl.durationInFrames);
    expect(tl.screens.map((s) => s.shot ?? s.kind)).toEqual([
      'skyline',
      'map',
      'screenshot',
      'kusu-pan',
      'stat',
      'footage',
      'end',
    ]);
  });

  it('lands inline tags just before their word', () => {
    const t = draftTiming(script);
    const malay = t[3]!.words[1]!.start;
    const cut = tl.overlays.find((o) => o.kind === 'cutout')!;
    expect(cut.from).toBe(Math.round((malay - 0.1) * tl.fps));
    // Overlays last until the next line comes in
    expect(cut.to).toBe(Math.round((t[4]!.start - 0.1) * tl.fps));
  });

  it('puts the drop, sounds and the silent end beat in place', () => {
    const t = draftTiming(script);
    expect(tl.dropFrame).toBe(Math.round((t[4]!.start - 0.1) * tl.fps));
    expect(tl.sounds.map((s) => s.name)).toEqual(['whoosh', 'pop']);
    expect(t[7]!.end - t[7]!.start).toBe(4);
    expect(tl.durationInFrames).toBe(Math.round(t[7]!.end * tl.fps));
    expect(tl.warnings).toEqual([]);
  });

  it('times captions word by word', () => {
    const c = tl.captions[0]!;
    expect(c.words.find((w) => w.emph)?.text).toBe('turtle.');
    for (let k = 1; k < c.words.length; k++)
      expect(c.words[k]!.from).toBeGreaterThanOrEqual(c.words[k - 1]!.from);
    expect(tl.captions).toHaveLength(7);
  });

  it('warns about a screen nobody sees', () => {
    const t = buildTimeline(parseScript('[colour #000000] [colour #ffffff] hi'));
    expect(t.warnings).toEqual([
      'line 1: [colour] is never seen, [colour] replaces it on the same word',
    ]);
    expect(t.screens).toHaveLength(1);
  });

  it('uses given word timings (the voiceover)', () => {
    const s = parseScript('[colour #000000] one two\n[colour #ffffff] three');
    const t = buildTimeline(
      s,
      [
        {
          start: 1,
          end: 2,
          words: [
            { start: 1, end: 1.5 },
            { start: 1.5, end: 2 },
          ],
        },
        { start: 3, end: 3.5, words: [{ start: 3, end: 3.5 }] },
      ],
      { voice: [{ at: 0.3, from: 0.7, to: 3.6 }] },
    );
    expect(t.screens.map((x) => [x.from, x.to])).toEqual([
      [0, 87],
      [87, 126],
    ]);
  });
});
