import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findMedia, mediaRefs } from '../../scripts/stage';
import { parseScript } from '../script/parse';
import { buildTimeline, type TimedWord } from '../script/timeline';
import { chunkOf } from './base';
import { STYLE_NAMES } from './names';
import { STYLES } from './registry';
import { TAGS } from '../script/tags';

describe('styles', () => {
  it('every style draws every screen and overlay kind', () => {
    const screens = Object.entries(TAGS)
      .filter(([, t]) => t.role === 'screen')
      .map(([k]) => k);
    const overlays = Object.entries(TAGS)
      .filter(([, t]) => t.role === 'overlay')
      .map(([k]) => k);
    for (const name of STYLE_NAMES) {
      const kit = STYLES[name];
      expect(Object.keys(kit.screens).sort()).toEqual(screens.sort());
      expect(Object.keys(kit.overlays).sort()).toEqual(overlays.sort());
    }
  });

  it('switches style from the word of a [style] tag on', () => {
    const tl = buildTimeline(
      parseScript(
        '@style scrapbook\n[colour #000000] one\n[style plain] [colour #ffffff] two\nthree',
      ),
    );
    expect(tl.screens.map((s) => s.style)).toEqual(['scrapbook', 'plain']);
    expect(tl.captions.map((c) => c.style)).toEqual(['scrapbook', 'plain', 'plain']);
  });

  it('reads @colour and @font, and refuses fonts that are not bundled and unknown styles', () => {
    const s = parseScript(
      '@colour accent=#E4002B paper=#ffffff\n@font title="DM Serif Display"\n[colour #000000] hi',
    );
    expect(s.errors).toEqual([]);
    expect(s.settings.colours).toEqual({ accent: '#e4002b', paper: '#ffffff' });
    expect(s.settings.fonts).toEqual({ title: 'DM Serif Display' });
    const bad = parseScript(
      '@font title=Comic\n@style neon\n@colour accent=red\n[style neon] [colour #000000] hi',
    );
    expect(bad.errors.map((e) => e.message)).toEqual([
      expect.stringMatching(/^font "Comic" is not bundled/),
      expect.stringMatching(/^no style "neon"/),
      'accent must be a colour like #e4002b',
      expect.stringMatching(/^no style "neon"/),
    ]);
  });
});

describe('captions', () => {
  const words = (s: string): TimedWord[] =>
    s.split(' ').map((t, k) => ({ text: t, emph: false, from: k * 10, to: k * 10 + 9 }));
  it('shows even chunks of at most six words, breaking at punctuation nearby', () => {
    const w = words('A full photo with a slow push in.');
    expect(
      chunkOf(w, 0)
        .shown.map((x) => x.text)
        .join(' '),
    ).toBe('A full photo with');
    expect(
      chunkOf(w, 45)
        .shown.map((x) => x.text)
        .join(' '),
    ).toBe('a slow push in.');
    const p = words('The legend says, two sailors were shipwrecked here.');
    expect(
      chunkOf(p, 0)
        .shown.map((x) => x.text)
        .join(' '),
    ).toBe('The legend says,');
    expect(chunkOf(p, 35)).toMatchObject({ active: 0 });
  });
});

describe('media lookup', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'shorts-'));
  for (const f of [
    'footage/TF-AB123_take01.mov',
    'footage/TF-AB123_take02.mov',
    'footage/TF-AB123_take02.mp4',
    'art/cards/kusu.png',
    'images/aerial.jpg',
  ]) {
    mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    writeFileSync(path.join(dir, f), 'x');
  }
  const sources = { cards: 'art/cards' };
  it('finds the newest take of a code, preferring its mp4', () => {
    expect(findMedia('TF-AB123', dir, sources)).toBe(path.join(dir, 'footage/TF-AB123_take02.mp4'));
  });
  it('finds files through @source folders, images/ and without extensions', () => {
    expect(findMedia('cards/kusu.png', dir, sources)).toBe(path.join(dir, 'art/cards/kusu.png'));
    expect(findMedia('cards/kusu', dir, sources)).toBe(path.join(dir, 'art/cards/kusu.png'));
    expect(findMedia('aerial.jpg', dir, sources)).toBe(path.join(dir, 'images/aerial.jpg'));
    expect(findMedia('nope.png', dir, sources)).toBeNull();
  });
  it('lists the files a timeline names', () => {
    const tl = buildTimeline(
      parseScript(
        '[split image:a.png footage:TF-1] x\n[montage b.png,c.png] [cutout d.png] y\n[end logo=e.png] z',
      ),
    );
    expect(mediaRefs([...tl.screens, ...tl.overlays]).sort()).toEqual([
      'TF-1',
      'a.png',
      'b.png',
      'c.png',
      'd.png',
      'e.png',
    ]);
  });
});
