// Turns a parsed script plus word timings into the timeline the video is drawn from (all times in frames).
//
// Word timings come from the voiceover once it is recorded (11.3); until then `draftTiming` estimates them from
// the word count at the script's pace (@wps words a second, @gap seconds between lines), so a draft can be watched.
import { TAGS, type ArgValue, type Kind } from './tags';
import type { Script, ScriptLine, Tag } from './parse';
import { FPS, HEIGHT, WIDTH } from '../format';
import { LATE_START } from '../sound/mix';

// Seconds a caption (and a screen change) comes in before its word, so the eye is there when the word is heard
export const LEAD = 0.1;
// Silence before the first word and after the last
export const HEAD = 0.3;
export const TAIL = 0.7;
// Length of a line of tags only, unless it says for=
export const SILENT_BEAT = 1;

export type WordTime = { start: number; end: number };
// One entry per script line: the line's words (empty for a line of tags only)
export type LineTiming = { start: number; end: number; words: WordTime[] };

export type TimedWord = { text: string; emph: boolean; from: number; to: number };
// `style` on captions and beats: the look in force where they start (@style, then [style] switches)
export type Caption = { line: number; from: number; to: number; words: TimedWord[]; style: string };
export type Beat = {
  kind: Kind;
  args: Readonly<Record<string, ArgValue>>;
  label?: string;
  shot?: string;
  line: number;
  // Column of the tag's `[` on its line (drag-to-place edits the tag found there)
  col: number;
  from: number;
  to: number;
  style: string;
};
export type Sound = { name: string; gain: number; at: number; line: number };

export type ShortTimeline = {
  title: string;
  style: string;
  // Per-video tweaks of the style's colour and font tokens
  colours: Record<string, string>;
  fonts: Record<string, string>;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  // The voiceover: the script's @voiceover file, and once timed from the take, which pieces of it play when
  // (`at` in frames on the video's clock, `from`/`to` in seconds of the file). Without pieces, it plays from 0.
  voiceover?: { src: string; segments: { at: number; from: number; to: number }[] };
  music?: { src: string; drop?: number; under: number; up: number };
  // Where each sound effect named in `sounds` comes from, filled in by scripts/stage.ts: a served file, how many
  // frames before the word it must start for its loudest moment to land on it, and its level (dB)
  sfx?: Record<string, { src: string; lead: number; db: number }>;
  dropFrame?: number;
  captions: Caption[];
  screens: Beat[];
  overlays: Beat[];
  sounds: Sound[];
  warnings: string[];
};

const tagSeconds = (tag: Tag, key: string): number | undefined => {
  const v = tag.args[key];
  return typeof v === 'number' ? v : undefined;
};

// Estimates word times from the script's pace; each word gets time in proportion to its letters
export function draftTiming(script: Script): LineTiming[] {
  const { wps, gap } = script.settings;
  const out: LineTiming[] = [];
  let t = HEAD;
  for (const line of script.lines) {
    if (line.words.length === 0) {
      const d = Math.max(0, ...line.tags.map((x) => tagSeconds(x.tag, 'for') ?? 0)) || SILENT_BEAT;
      out.push({ start: t, end: t + d, words: [] });
      t += d;
      continue;
    }
    const total = line.words.length / wps;
    const weights = line.words.map((w) => w.text.replace(/[^\p{L}\p{N}]/gu, '').length + 2);
    const sum = weights.reduce((a, b) => a + b, 0);
    const words: WordTime[] = [];
    let w0 = t;
    for (const wt of weights) {
      const d = (total * wt) / sum;
      words.push({ start: w0, end: w0 + d });
      w0 += d;
    }
    out.push({ start: t, end: w0, words });
    t = w0 + gap;
  }
  return out;
}

export function buildTimeline(
  script: Script,
  timing: LineTiming[] = draftTiming(script),
  opts: { voice?: { at: number; from: number; to: number }[] } = {},
): ShortTimeline {
  if (timing.length !== script.lines.length)
    throw new Error(`timing has ${timing.length} lines, the script ${script.lines.length}`);
  const fps = FPS;
  const f = (s: number) => Math.max(0, Math.round(s * fps));
  const warnings: string[] = [];
  const last = timing[timing.length - 1];
  const lastLine = script.lines[script.lines.length - 1];
  const end = last ? last.end + (lastLine && lastLine.words.length ? TAIL : 0) : 0;
  const durationInFrames = Math.max(1, f(end));

  // The time a tag lands: just before its word, at the end of the line when after the last word
  const anchor = (line: ScriptLine, lt: LineTiming, at: number): number => {
    if (line.words.length === 0) return lt.start;
    const w = lt.words[at];
    return w ? Math.max(0, w.start - LEAD) : lt.end;
  };

  const captions: Caption[] = [];
  const screens: (Beat & { order: number })[] = [];
  const overlays: (Beat & { fixed: boolean })[] = [];
  const sounds: Sound[] = [];
  let dropFrame: number | undefined;
  let order = 0;
  const switches: { at: number; style: string }[] = [];

  script.lines.forEach((line, i) => {
    const lt = timing[i]!;
    const next = timing[i + 1];
    // A line's overlays and caption stay until the next line comes in
    const lineEnd = next ? Math.max(lt.end, next.start - LEAD) : end;
    if (line.drop) dropFrame = f(anchor(line, lt, 0));
    if (line.words.length) {
      captions.push({
        line: line.line,
        from: f(Math.max(0, lt.start - LEAD)),
        to: f(lineEnd),
        words: line.words.map((w, k) => ({
          text: w.text,
          emph: w.emph,
          from: f(lt.words[k]!.start),
          to: f(lt.words[k]!.end),
        })),
        style: '',
      });
    }
    for (const { tag, at } of line.tags) {
      const t0 = i === 0 && at === 0 && TAGS[tag.kind].role === 'screen' ? 0 : anchor(line, lt, at);
      const base = {
        kind: tag.kind,
        args: tag.args,
        line: tag.line,
        col: tag.col,
        style: '',
        ...(tag.label ? { label: tag.label } : {}),
        ...(tag.shot ? { shot: tag.shot } : {}),
      };
      const sfx = tag.args['sfx'];
      if (typeof sfx === 'string') sounds.push({ name: sfx, gain: 0, at: f(t0), line: tag.line });
      // A date stamp thumps down on its own (say sfx=none to silence it)
      else if (tag.kind === 'date')
        sounds.push({ name: 'stamp', gain: 0, at: f(t0), line: tag.line });
      const role = TAGS[tag.kind].role;
      if (role === 'switch') {
        switches.push({ at: f(t0), style: String(tag.args['name']) });
      } else if (role === 'sound') {
        const gain = tag.args['gain'];
        sounds.push({
          name: String(tag.args['name']),
          gain: typeof gain === 'number' ? gain : 0,
          at: f(t0),
          line: tag.line,
        });
      } else if (role === 'screen') {
        screens.push({ ...base, from: f(t0), to: durationInFrames, order: order++ });
      } else {
        const d = tagSeconds(tag, 'for');
        overlays.push({
          ...base,
          from: f(t0),
          to: f(d !== undefined ? t0 + d : lineEnd),
          fixed: d !== undefined,
        });
      }
    }
  });

  // Each screen lasts until the next one; two on the same frame: the later one wins
  screens.sort((a, b) => a.from - b.from || a.order - b.order);
  const kept: Beat[] = [];
  screens.forEach((s, k) => {
    const nxt = screens[k + 1];
    if (nxt && nxt.from === s.from) {
      warnings.push(
        `line ${s.line}: [${s.shot ?? s.kind}] is never seen, [${nxt.shot ?? nxt.kind}] replaces it on the same word`,
      );
      return;
    }
    const { order: _o, ...beat } = s;
    void _o;
    kept.push({ ...beat, to: nxt ? nxt.from : durationInFrames });
  });
  // An overlay ends when its screen does
  const clipped: Beat[] = [];
  for (const { fixed, ...o } of overlays) {
    const scr = kept.find((s) => s.from <= o.from && o.from < s.to);
    const to = Math.min(o.to, scr ? scr.to : durationInFrames);
    if (to <= o.from) {
      warnings.push(`line ${o.line}: [${o.kind}] has no time on screen`);
      continue;
    }
    if (fixed && to < o.to)
      warnings.push(`line ${o.line}: [${o.kind}] is cut short by the next screen`);
    clipped.push({ ...o, to });
  }
  if (
    script.settings.music &&
    script.settings.musicOptions.drop !== undefined &&
    dropFrame === undefined
  )
    warnings.push('@music has a drop= but no line starts with ^: the drop will not be placed');
  if (
    script.settings.music &&
    dropFrame !== undefined &&
    script.settings.musicOptions.drop !== undefined
  ) {
    const start = dropFrame / fps - script.settings.musicOptions.drop;
    if (start > LATE_START)
      warnings.push(
        `the music would only start at ${start.toFixed(1)} s (its drop is ${script.settings.musicOptions.drop} s into the file): move the ^ earlier, or trim the music's intro`,
      );
  }
  for (const s of kept)
    if (s.to - s.from < Math.round(0.4 * fps))
      warnings.push(`line ${s.line}: [${s.shot ?? s.kind}] is on screen for under 0.4 s`);

  const s = script.settings;
  // The look in force at a frame: @style, then each [style] switch from its word on
  switches.sort((a, b) => a.at - b.at);
  const styleAt = (frame: number) => switches.filter((w) => w.at <= frame).at(-1)?.style ?? s.style;
  for (const x of [...captions, ...kept, ...clipped]) x.style = styleAt(x.from);
  return {
    title: s.title,
    style: s.style,
    colours: s.colours,
    fonts: s.fonts,
    fps,
    width: WIDTH,
    height: HEIGHT,
    durationInFrames,
    ...(s.voiceover
      ? {
          voiceover: {
            src: s.voiceover,
            segments: (opts.voice ?? [{ at: 0, from: 0, to: end }]).map((v) => ({
              at: f(v.at),
              from: v.from,
              to: v.to,
            })),
          },
        }
      : {}),
    ...(s.music
      ? {
          music: {
            src: s.music,
            ...(s.musicOptions.drop !== undefined ? { drop: s.musicOptions.drop } : {}),
            under: s.musicOptions.under,
            up: s.musicOptions.up,
          },
        }
      : {}),
    ...(dropFrame !== undefined ? { dropFrame } : {}),
    captions,
    screens: kept,
    overlays: clipped,
    sounds: sounds.filter((x) => x.name !== 'none').sort((a, b) => a.at - b.at),
    warnings,
  };
}
