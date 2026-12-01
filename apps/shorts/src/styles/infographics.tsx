// Base infographic parts: [facts] profile, [timeline] of dated events, [date] stamp. Items come in one by one,
// each on its share of the words said during the screen, so they land as the voice reaches them.
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { FONT_SANS } from '../fonts';
import { HEIGHT, SAFE, WIDTH } from '../format';
import type { TimedWord } from '../script/timeline';
import { list, pt, str, Title } from './base';
import { useColour, useFont, type OverlayProps, type ScreenProps } from './contract';
import { MediaFill } from './media';

// "Label: value" entries; an entry without a colon is all value
export function entries(v: unknown): { label: string; value: string }[] {
  return list(v).map((e) => {
    const i = e.indexOf(':');
    return i > 0
      ? { label: e.slice(0, i).trim(), value: e.slice(i + 1).trim() }
      : { label: '', value: e.trim() };
  });
}

// The frame each of `n` items comes in: spread over the words said (first at once), or over the first 60%
export function revealFrames(words: TimedWord[], n: number, duration: number): number[] {
  if (n <= 0) return [];
  if (words.length >= n)
    return Array.from({ length: n }, (_, k) => words[Math.floor((k * words.length) / n)]!.from);
  return Array.from({ length: n }, (_, k) => Math.round((k * duration * 0.6) / n));
}

// 0 → 1 as an item comes in at `from`
export function useItemIn(from: number, frames = 10): number {
  const frame = useCurrentFrame();
  return interpolate(frame - from, [0, frames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.back(1.4)),
  });
}

// "1923: Temple built" → year and what happened
export function events(v: unknown): { when: string; what: string }[] {
  return entries(v).map((e) => ({ when: e.label || e.value, what: e.label ? e.value : '' }));
}

function FactRow({
  label,
  value,
  from,
  y,
  width,
}: {
  label: string;
  value: string;
  from: number;
  y: number;
  width: number;
}) {
  const e = useItemIn(from);
  const font = useFont('text', FONT_SANS);
  const accent = useColour('accent', '#e4002b');
  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE.left + 10,
        top: y,
        width,
        opacity: Math.min(1, e * 1.5),
        transform: `translateX(${(1 - e) * -40}px)`,
        fontFamily: font,
        color: '#fff',
      }}
    >
      {label && (
        <div
          style={{
            fontWeight: 600,
            fontSize: 32,
            color: accent,
            textTransform: 'uppercase',
            letterSpacing: 2,
          }}
        >
          {label}
        </div>
      )}
      <div
        style={{
          fontWeight: 800,
          fontSize: 52,
          lineHeight: 1.15,
          textShadow: '0 2px 8px rgba(0,0,0,0.5)',
        }}
      >
        {value}
      </div>
    </div>
  );
}

export const Facts = ({ beat, words, duration }: ScreenProps) => {
  const items = entries(beat.args['items']);
  const at = revealFrames(words, items.length, duration);
  const photo = str(beat.args['photo']);
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      {photo && (
        <AbsoluteFill style={{ filter: 'brightness(0.35) blur(6px)', transform: 'scale(1.08)' }}>
          <MediaFill name={photo} />
        </AbsoluteFill>
      )}
      {beat.label && <Title text={beat.label} />}
      {items.map((it, k) => (
        <FactRow
          key={k}
          {...it}
          from={at[k]!}
          y={480 + k * 170}
          width={WIDTH - SAFE.left - SAFE.right}
        />
      ))}
    </AbsoluteFill>
  );
};

function Event({
  when,
  what,
  from,
  y,
  active,
}: {
  when: string;
  what: string;
  from: number;
  y: number;
  active: boolean;
}) {
  const e = useItemIn(from);
  const font = useFont('text', FONT_SANS);
  const accent = useColour('accent', '#e4002b');
  return (
    <div
      style={{
        position: 'absolute',
        left: 150,
        top: y,
        opacity: e > 0 ? (active ? 1 : 0.6) : 0,
        transform: `translateY(${(1 - e) * 30}px)`,
        fontFamily: font,
        color: '#fff',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: -64,
          top: 22,
          width: 32,
          height: 32,
          borderRadius: 16,
          background: active ? accent : '#fff',
          transform: `scale(${e})`,
        }}
      />
      <div
        style={{
          fontWeight: 800,
          fontSize: active ? 70 : 56,
          color: active ? accent : '#fff',
          lineHeight: 1.05,
        }}
      >
        {when}
      </div>
      {what && (
        <div
          style={{
            fontWeight: 600,
            fontSize: 40,
            maxWidth: WIDTH - 150 - SAFE.right,
            lineHeight: 1.2,
          }}
        >
          {what}
        </div>
      )}
    </div>
  );
}

export const Timeline = ({ beat, words, duration }: ScreenProps) => {
  const frame = useCurrentFrame();
  const items = events(beat.args['items']);
  const at = revealFrames(words, items.length, duration);
  const step = Math.min(220, 760 / Math.max(1, items.length - 1));
  const shown = at.filter((f) => f <= frame).length;
  const grow = interpolate(frame, [0, Math.max(1, at.at(-1) ?? 0) + 10], [0, 1], {
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      {beat.label && <Title text={beat.label} />}
      <div
        style={{
          position: 'absolute',
          left: 101,
          top: 470,
          width: 6,
          height: (items.length - 1) * step * grow + 40,
          background: 'rgba(255,255,255,0.5)',
          borderRadius: 3,
        }}
      />
      {items.map((it, k) => (
        <Event key={k} {...it} from={at[k]!} y={450 + k * step} active={k === shown - 1} />
      ))}
    </AbsoluteFill>
  );
};

export const DateStamp = ({ beat }: OverlayProps) => {
  const [x, y] = pt(beat.args['at'], [0.5, 0.22]);
  const e = useItemIn(0, 8);
  const font = useFont('text', FONT_SANS);
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        transform: 'translate(-50%, -50%)',
        opacity: Math.min(1, e * 1.5),
        fontFamily: font,
        fontWeight: 800,
        fontSize: 64,
        letterSpacing: 6,
        color: '#fff',
        textShadow: '0 2px 10px rgba(0,0,0,0.6)',
        whiteSpace: 'nowrap',
      }}
    >
      {str(beat.args['text'])}
    </div>
  );
};
