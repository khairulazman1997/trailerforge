import { describe, expect, it } from 'vitest';
import { parseScript } from '../script/parse';
import { buildTimeline } from '../script/timeline';
import { point, setTagArgs } from './rewrite';

const src = [
  '@title Test',
  '[image a.png | Title] Hello [cutout b.png at=0.3,0.4 tilt=-5] there [circle 0.5,0.5] world.',
  '[label "Hi there" at=0.2,0.2] more',
].join('\n');

const col = (line: number, kind: string) => {
  const tl = buildTimeline(parseScript(src));
  return [...tl.screens, ...tl.overlays].find((b) => b.line === line && b.kind === kind)!.col;
};

describe('setTagArgs', () => {
  it('replaces a named setting in place and keeps the rest of the line', () => {
    const out = setTagArgs(src, 2, col(2, 'cutout'), { at: point(0.61, 0.2) }) as string;
    expect(out.split('\n')[1]).toBe(
      '[image a.png | Title] Hello [cutout b.png at=0.61,0.2 tilt=-5] there [circle 0.5,0.5] world.',
    );
    expect(parseScript(out).errors).toEqual([]);
  });

  it('replaces a positional value and adds new settings', () => {
    const out = setTagArgs(src, 2, col(2, 'circle'), { at: '0.25,0.75', r: '0.2' }) as string;
    expect(out.split('\n')[1]).toContain('[circle 0.25,0.75 r=0.2]');
  });

  it('adds settings before a label and leaves quoted text alone', () => {
    expect(
      (setTagArgs(src, 2, col(2, 'image'), { focus: '0.4,0.6' }) as string).split('\n')[1],
    ).toMatch(/^\[image a\.png focus=0\.4,0\.6 \| Title\]/);
    expect((setTagArgs(src, 3, 1, { at: '0.5,0.6' }) as string).split('\n')[2]).toBe(
      '[label "Hi there" at=0.5,0.6] more',
    );
  });

  it('keeps Windows line endings', () => {
    const out = setTagArgs(src.replace(/\n/g, '\r\n'), 3, 1, { at: '0.1,0.1' }) as string;
    expect(out.split('\r\n')).toHaveLength(3);
  });

  it('refuses unknown settings, malformed values and a stale position', () => {
    expect(setTagArgs(src, 2, col(2, 'cutout'), { src: 'evil.png' })).toEqual({
      error: 'src cannot be set by dragging',
    });
    expect(setTagArgs(src, 2, col(2, 'cutout'), { at: '0.1; rm' })).toEqual({
      error: 'at=0.1; rm is not a point',
    });
    expect(setTagArgs(src, 2, 3, { at: '0.1,0.1' })).toEqual({
      error: 'line 2 has no tag at column 3 (was the script edited?)',
    });
    expect(setTagArgs(src, 9, 1, { at: '0.1,0.1' })).toEqual({ error: 'there is no line 9' });
  });

  it('formats numbers the way scripts write them', () => {
    expect(point(0.123456, 0.5)).toBe('0.123,0.5');
  });
});
