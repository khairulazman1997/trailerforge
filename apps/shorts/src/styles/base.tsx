// The base kit: a plain, working version of every part. Style packs override what looks different; anything
// they leave out still renders. Also the shared helpers parts are built from (enter animation, word chunks).
import { useContext, type CSSProperties, type ReactNode } from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_SANS } from '../fonts';
import { HEIGHT, SAFE, WIDTH } from '../format';
import type { Point, Rect } from '../script/tags';
import type { TimedWord } from '../script/timeline';
import { MapCanvas, type PinDraw } from '../maps/MapCanvas';
import { findPlace, PLACES as MAP_PLACES, type Place as MapPlace } from '../maps/places';
import { MarkerArrow, MarkerCircle } from '../style/parts';
import {
  CameraContext,
  useColour,
  useFont,
  type Camera,
  type CaptionProps,
  type OverlayProps,
  type ScreenProps,
  type StyleKit,
} from './contract';
import { DateStamp, Facts, Timeline } from './infographics';
import { MediaFill, mediaName, Placeholder, useMedia } from './media';

// ---- helpers ----------------------------------------------------------------------------------------------

export const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
export const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
export const pt = (v: unknown, d: Point): Point =>
  Array.isArray(v) && v.length === 2 ? (v as unknown as Point) : d;
export const rect = (v: unknown): Rect | null =>
  Array.isArray(v) && v.length === 4 ? (v as unknown as Rect) : null;
export const list = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]).map(String) : []);

// 0 → 1 as an element comes in, `delay` frames after its beat starts
export function useEnter(delay = 0, kind: 'spring' | 'fade' = 'spring', frames = 8): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (kind === 'fade')
    return interpolate(frame - delay, [0, frames], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  return spring({ frame: frame - delay, fps, config: { damping: 14, stiffness: 170 } });
}

// 0 → 1 across the whole beat, eased, for slow camera moves
export function useProgress(duration: number): number {
  const frame = useCurrentFrame();
  return interpolate(frame, [0, Math.max(1, duration)], [0, 1], {
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });
}

// The part of a screen [zoom] punches into (pictures and pages, not titles): each zoom eases in over the style's
// frames, holds, and eases out as it ends
// A shot's cut energy: it starts a touch zoomed in and settles (a cut that feels placed, not dropped), and
// jump zooms break a long hold (each lands with the same small settle)
const SETTLE_FRAMES = 7;
const SETTLE_SCALE = 1.06;
export function cutScale(frame: number, camera: Pick<Camera, 'jumps' | 'settle'>): number {
  const out = (f: number) =>
    1 +
    (SETTLE_SCALE - 1) *
      (1 - Easing.out(Easing.cubic)(Math.min(1, Math.max(0, f / SETTLE_FRAMES))));
  let s = camera.settle ? out(frame) : 1;
  const jump = (camera.jumps ?? []).filter((j) => j.at <= frame).at(-1);
  if (jump) s = jump.scale * (1 + (out(frame - jump.at) - 1) * 0.5);
  return s;
}

// The part of a screen [zoom] punches into (pictures and pages, not titles): each zoom eases in over the style's
// frames, holds, and eases out as it ends; the cut energy (settle, jump zooms) applies on top
export function Zoomable({ children }: { children: ReactNode }) {
  const camera = useContext(CameraContext);
  const { zooms, frames } = camera;
  const frame = useCurrentFrame();
  const cut = cutScale(frame, camera);
  const [ox, oy] = camera.origin ?? [0.5, 0.45];
  const inner = (
    <AbsoluteFill
      style={
        cut !== 1
          ? { transform: `scale(${cut})`, transformOrigin: `${ox * 100}% ${oy * 100}%` }
          : {}
      }
    >
      {children}
    </AbsoluteFill>
  );
  const z = zooms.find((o) => frame >= o.from && frame < o.to + frames);
  if (!z) return inner;
  const [x, y] = pt(z.args['at'], [0.5, 0.5]);
  const by = num(z.args['by'], 1.6);
  const ease = {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  } as const;
  const k =
    frame < z.to
      ? interpolate(frame - z.from, [0, frames], [0, 1], ease)
      : interpolate(frame - z.to, [0, frames], [1, 0], ease);
  return (
    <AbsoluteFill
      style={{
        transform: `scale(${1 + (by - 1) * k})`,
        transformOrigin: `${x * 100}% ${y * 100}%`,
      }}
    >
      {inner}
    </AbsoluteFill>
  );
}

// The words of a caption shown together: a short phrase around the word being said (never a wall of text).
// Breaks after punctuation, else every `max` words.
export function chunkOf(
  words: TimedWord[],
  frame: number,
  max = 6,
): { shown: TimedWord[]; active: number } {
  // Even chunks of at most `max` words, each break moved to a nearby punctuation mark when there is one
  const n = words.length;
  const count = Math.ceil(n / max);
  const breaks: number[] = [];
  for (let c = 1; c < count; c++) {
    const target = Math.round((c * n) / count);
    const near = [target, target - 1, target + 1].find(
      (b) => b > (breaks.at(-1) ?? 0) && b < n && /[.,!?;:]$/.test(words[b - 1]!.text),
    );
    breaks.push(near ?? target);
  }
  const edges = [0, ...breaks, n];
  const active = Math.max(
    0,
    words.findLastIndex((w) => w.from <= frame),
  );
  for (let c = 0; c < edges.length - 1; c++)
    if (active < edges[c + 1]!)
      return { shown: words.slice(edges[c]!, edges[c + 1]!), active: active - edges[c]! };
  return { shown: words.slice(edges.at(-2) ?? 0), active: 0 };
}

// A slow move over a picture: in/out push, or a pan, as a CSS transform
export function moveTransform(move: string, p: number, by: number, focus: Point): CSSProperties {
  const origin = `${focus[0] * 100}% ${focus[1] * 100}%`;
  const d = (by - 1) * 50;
  switch (move) {
    case 'out':
      return { transform: `scale(${by - (by - 1) * p})`, transformOrigin: origin };
    case 'left':
      return { transform: `scale(${by}) translateX(${d - 2 * d * p}%)`, transformOrigin: origin };
    case 'right':
      return { transform: `scale(${by}) translateX(${-d + 2 * d * p}%)`, transformOrigin: origin };
    case 'up':
      return { transform: `scale(${by}) translateY(${d - 2 * d * p}%)`, transformOrigin: origin };
    case 'down':
      return { transform: `scale(${by}) translateY(${-d + 2 * d * p}%)`, transformOrigin: origin };
    case 'none':
      return {};
    default:
      return { transform: `scale(${1 + (by - 1) * p})`, transformOrigin: origin };
  }
}

// ---- base parts -------------------------------------------------------------------------------------------

export function Title({ text, style }: { text: string; style?: CSSProperties }) {
  const font = useFont('title', FONT_SANS);
  const e = useEnter(2, 'fade', 6);
  return (
    <div
      style={{
        position: 'absolute',
        top: SAFE.top,
        left: SAFE.left,
        right: SAFE.right,
        textAlign: 'center',
        fontFamily: font,
        fontWeight: 800,
        fontSize: 76,
        lineHeight: 1.12,
        color: '#fff',
        whiteSpace: 'pre-line',
        textShadow: '0 2px 4px rgba(0,0,0,0.6), 0 0 24px rgba(0,0,0,0.4)',
        opacity: e,
        ...style,
      }}
    >
      {text}
    </div>
  );
}

const Footage = ({ beat, duration, freezes }: ScreenProps) => {
  const a = beat.args;
  const p = useProgress(duration);
  const zoom = a['zoom'] !== undefined ? pt(a['zoom'], [0.5, 0.5]) : null;
  const panel = a['mode'] === 'panel';
  const cx = num(a['cx'], 0.5);
  const play = { start: num(a['start'], 0), speed: num(a['speed'], 1), duration, freezes };
  // Until the take is recorded, a still= picture stands in for it
  const take = str(a['src']);
  const name = useMedia(take) || !str(a['still']) ? take : str(a['still']);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {panel && (
        <AbsoluteFill style={{ filter: 'blur(40px) brightness(0.5)', transform: 'scale(1.2)' }}>
          <MediaFill name={name} play={play} />
        </AbsoluteFill>
      )}
      <Zoomable>
        <AbsoluteFill style={zoom ? moveTransform('in', p, num(a['by'], 1.4), zoom) : {}}>
          {panel ? (
            <AbsoluteFill style={{ justifyContent: 'center' }}>
              <div style={{ width: WIDTH, height: (WIDTH * 9) / 16 }}>
                <MediaFill name={name} fit="cover" play={play} />
              </div>
            </AbsoluteFill>
          ) : (
            <MediaFill name={name} position={`${cx * 100}% 50%`} play={play} />
          )}
        </AbsoluteFill>
      </Zoomable>
      {beat.label && <Title text={beat.label} />}
    </AbsoluteFill>
  );
};

const Image = ({ beat, duration }: ScreenProps) => {
  const a = beat.args;
  const p = useProgress(duration);
  const focus = pt(a['focus'], [0.5, 0.5]);
  const fit = str(a['fit'], 'cover') as 'cover' | 'contain';
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      <Zoomable>
        <AbsoluteFill style={moveTransform(str(a['move'], 'in'), p, num(a['by'], 1.12), focus)}>
          <MediaFill
            name={str(a['src'])}
            fit={fit}
            position={`${focus[0] * 100}% ${focus[1] * 100}%`}
          />
        </AbsoluteFill>
      </Zoomable>
      {beat.label && <Title text={beat.label} />}
    </AbsoluteFill>
  );
};

// The page on a card, the camera moving to the marked part, then the mark drawn (highlight, box or underline)
export function ScreenshotCard({
  beat,
  duration,
  card,
  markColour,
}: ScreenProps & { card?: CSSProperties; markColour?: string }) {
  const a = beat.args;
  const name = str(a['src']);
  const m = useMedia(name);
  const frame = useCurrentFrame();
  const mark = rect(a['mark']);
  const w = WIDTH - 120;
  const full = m ? (w * m.height) / m.width : w;
  // A tall page (a phone screenshot) shows a window around the mark, at most half the frame high, placed in the
  // upper part so the captions below never sit on its text
  const h = Math.min(full, HEIGHT * 0.5);
  const centre = mark ? (mark[1] + mark[3] / 2) * full : full / 2;
  const offset = Math.max(0, Math.min(full - h, centre - h / 2));
  const move = interpolate(frame, [0, Math.min(24, duration * 0.4)], [0, 1], {
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const sweep = interpolate(
    frame,
    [Math.min(24, duration * 0.4), Math.min(40, duration * 0.7)],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  // Zoom so the mark fills about 85% of the width, centred at 36% of the height
  const z = mark ? Math.min(2.4, Math.max(1, 0.85 / mark[2])) : 1;
  const top = Math.max(SAFE.top + 60, HEIGHT * 0.36 - h / 2);
  const mx = mark ? 60 + (mark[0] + mark[2] / 2) * w : WIDTH / 2;
  const my = mark ? top + (mark[1] + mark[3] / 2) * full - offset : HEIGHT / 2;
  const scale = 1 + (z - 1) * move;
  const tx = (WIDTH / 2 - mx) * move;
  const ty = (HEIGHT * 0.36 - my) * move;
  const kind = str(a['style'], 'highlight');
  const colour = markColour ?? '#ffe14d';
  return (
    <AbsoluteFill
      style={{
        transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
        transformOrigin: `${mx}px ${my}px`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 60,
          top,
          width: w,
          height: h,
          boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
          borderRadius: 12,
          overflow: 'hidden',
          ...card,
        }}
      >
        <div style={{ position: 'absolute', left: 0, top: -offset, width: w, height: full }}>
          {m ? (
            <Img
              src={staticFile(m.src)}
              style={{ width: '100%', height: '100%', display: 'block' }}
            />
          ) : (
            <Placeholder name={name} />
          )}
          {mark && (
            <div
              style={{
                position: 'absolute',
                left: `${mark[0] * 100}%`,
                top: `${mark[1] * 100}%`,
                width: `${mark[2] * 100 * (kind === 'highlight' ? sweep : 1)}%`,
                height: `${mark[3] * 100}%`,
                ...(kind === 'highlight'
                  ? { background: colour, mixBlendMode: 'multiply', borderRadius: 4 }
                  : kind === 'box'
                    ? {
                        border: `5px solid #e4002b`,
                        borderRadius: 6,
                        opacity: sweep,
                        margin: -6,
                        padding: 6,
                      }
                    : { borderBottom: `6px solid #e4002b`, width: `${mark[2] * 100 * sweep}%` }),
              }}
            />
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
}

const Screenshot = (p: ScreenProps) => (
  <AbsoluteFill style={{ background: '#1b1b1b' }}>
    <ScreenshotCard {...p} />
    {p.beat.label && <Title text={p.beat.label} />}
  </AbsoluteFill>
);

const Split = ({ beat, duration }: ScreenProps) => {
  const v = beat.args['dir'] !== 'h';
  // Each half shows its whole picture over a blurred fill of itself
  const half = (ref: string) => (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: 'blur(30px) brightness(0.55)', transform: 'scale(1.2)' }}>
        <MediaFill name={mediaName(ref)} play={{ duration }} />
      </AbsoluteFill>
      <MediaFill name={mediaName(ref)} fit="contain" play={{ duration }} />
    </AbsoluteFill>
  );
  return (
    <AbsoluteFill style={{ background: '#000', flexDirection: v ? 'column' : 'row', gap: 8 }}>
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        {half(str(beat.args['a']))}
      </div>
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        {half(str(beat.args['b']))}
      </div>
      {beat.label && <Title text={beat.label} />}
    </AbsoluteFill>
  );
};

// One picture per word said, from the beat's start
export function useMontageIndex(words: TimedWord[], count: number): number {
  const frame = useCurrentFrame();
  return Math.min(count - 1, Math.max(0, words.filter((w) => w.from <= frame).length - 1));
}

const Montage = ({ beat, words }: ScreenProps) => {
  const items = list(beat.args['items']);
  const k = useMontageIndex(words, items.length);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <MediaFill name={items[k]!} />
      {beat.label && <Title text={beat.label} />}
    </AbsoluteFill>
  );
};

// The places a [map] tag names (checked by the parser, so all known)
export function mapArgs(beat: ScreenProps['beat']) {
  const a = beat.args;
  const one = (k: string) => (typeof a[k] === 'string' ? findPlace(a[k]) : undefined);
  const many = (k: string) =>
    list(a[k])
      .map(findPlace)
      .filter((p): p is MapPlace => p !== undefined);
  const from = one('place') ?? findPlace('singapore')!;
  const to = one('to');
  const fill = many('fill');
  const pins = many('pins');
  const route = many('route');
  // Countries in view get their names written on the land
  const labels = MAP_PLACES.filter((p) => p.kind === 'country' && !pins.includes(p));
  return { from, ...(to ? { to } : {}), fill, pins, route, labels };
}

const PlainPin: PinDraw = ({ place, x, y, t, ly }) => {
  const e = interpolate(t, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.back(2)),
  });
  return (
    <g transform={`translate(${x},${y}) scale(${e})`} opacity={e > 0 ? 1 : 0}>
      <circle r={16} fill="#e4002b" stroke="#fff" strokeWidth={5} />
      <text
        x={0}
        y={ly < 0 ? -34 : 70}
        textAnchor="middle"
        fontFamily="Montserrat, sans-serif"
        fontWeight={800}
        fontSize={44}
        fill="#fff"
        stroke="rgba(0,0,0,0.7)"
        strokeWidth={8}
        paintOrder="stroke"
      >
        {place.label}
      </text>
    </g>
  );
};

const MapScreen = ({ beat, duration }: ScreenProps) => {
  const accent = useColour('accent', '#e4002b');
  const font = useFont('text', FONT_SANS);
  return (
    <AbsoluteFill>
      <Zoomable>
        <MapCanvas
          {...mapArgs(beat)}
          duration={duration}
          drawPin={PlainPin}
          palette={{
            sea: '#c9d9e3',
            land: '#eceae4',
            coast: '#b4b2ab',
            fill: accent,
            fillCoast: accent,
            route: accent,
            label: '#6d6a63',
            font,
          }}
        />
      </Zoomable>
      {beat.label && <Title text={beat.label} />}
    </AbsoluteFill>
  );
};

// A number counting up over 0.8 s
export function useCount(beat: ScreenProps['beat']): string {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const to = num(beat.args['value'], 0);
  const from = num(beat.args['from'], 0);
  const d = num(
    beat.args['decimals'],
    Number.isInteger(to) ? 0 : (String(to).split('.')[1]?.length ?? 0),
  );
  const v = interpolate(frame, [0, 0.8 * fps], [from, to], {
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return v.toLocaleString('en-SG', { minimumFractionDigits: d, maximumFractionDigits: d });
}

const Stat = ({ beat }: ScreenProps) => {
  const value = useCount(beat);
  const unit = str(beat.args['unit']);
  return (
    <AbsoluteFill
      style={{
        background: '#111',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: FONT_SANS,
        color: '#fff',
        textAlign: 'center',
      }}
    >
      <div style={{ fontWeight: 800, fontSize: 170 }}>
        {value}
        {unit && <span style={{ fontSize: 90 }}> {unit}</span>}
      </div>
      {beat.label && (
        <div style={{ fontWeight: 600, fontSize: 52, marginTop: 20, whiteSpace: 'pre-line' }}>
          {beat.label}
        </div>
      )}
    </AbsoluteFill>
  );
};

export function parseBars(items: string[]): { name: string; value: number }[] {
  return items.map((it) => {
    const m = /^(.*?):?\s+(-?[\d.,]+)$/.exec(it.trim());
    return m ? { name: m[1]!, value: Number(m[2]!.replace(/,/g, '')) } : { name: it, value: 0 };
  });
}

export function BarsChart({
  beat,
  bar,
  text,
  font,
}: {
  beat: ScreenProps['beat'];
  bar: string;
  text: string;
  font: string;
}) {
  const frame = useCurrentFrame();
  const bars = parseBars(list(beat.args['items']));
  const max = Math.max(...bars.map((b) => b.value), 1);
  const unit = str(beat.args['unit']);
  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE.left,
        right: SAFE.right,
        top: 620,
        fontFamily: font,
        color: text,
      }}
    >
      {bars.map((b, k) => {
        const g = interpolate(frame - k * 6, [0, 18], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.out(Easing.cubic),
        });
        return (
          <div key={k} style={{ marginBottom: 46 }}>
            <div style={{ fontWeight: 700, fontSize: 44, marginBottom: 10 }}>
              {b.name}{' '}
              <span style={{ fontWeight: 500, opacity: 0.8 }}>
                {(b.value * g).toLocaleString('en-SG', { maximumFractionDigits: 3 })} {unit}
              </span>
            </div>
            <div
              style={{
                height: 56,
                width: `${Math.max(1.5, (b.value / max) * 100 * g)}%`,
                background: bar,
                borderRadius: 10,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

const Bars = ({ beat }: ScreenProps) => (
  <AbsoluteFill style={{ background: '#111' }}>
    {beat.label && <Title text={beat.label} />}
    <BarsChart beat={beat} bar="#e4002b" text="#fff" font={FONT_SANS} />
  </AbsoluteFill>
);

const Colour = ({ beat }: ScreenProps) => (
  <AbsoluteFill style={{ background: str(beat.args['value'], '#000') }}>
    {beat.label && <Title text={beat.label} />}
  </AbsoluteFill>
);

export function EndCard({
  beat,
  title,
  children,
  style,
}: {
  beat: ScreenProps['beat'];
  title: ReactNode;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  const logo = useMedia(str(beat.args['logo']) || undefined);
  return (
    <AbsoluteFill
      style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', ...style }}
    >
      {logo && <Img src={staticFile(logo.src)} style={{ width: 520, marginBottom: 50 }} />}
      {title}
      {children}
    </AbsoluteFill>
  );
}

const End = ({ beat }: ScreenProps) => {
  const font = useFont('title', FONT_SANS);
  return (
    <EndCard
      beat={beat}
      style={{ background: '#000', color: '#fff', fontFamily: font }}
      title={<div style={{ fontWeight: 800, fontSize: 120 }}>{str(beat.args['title'])}</div>}
    >
      {beat.label && (
        <div style={{ fontWeight: 700, fontSize: 64, marginTop: 40, whiteSpace: 'pre-line' }}>
          {beat.label}
        </div>
      )}
    </EndCard>
  );
};

const at = (beat: OverlayProps['beat'], d: Point = [0.5, 0.5]) => pt(beat.args['at'], d);

const Cutout = ({ beat }: OverlayProps) => {
  const [x, y] = at(beat);
  const e = useEnter(0);
  const size = num(beat.args['size'], 0.45);
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        width: size * WIDTH,
        transform: `translate(-50%, -50%) rotate(${num(beat.args['tilt'], 0)}deg) scale(${0.8 + 0.2 * e})`,
        opacity: e,
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: '0 16px 40px rgba(0,0,0,0.55)',
      }}
    >
      <MediaFill name={str(beat.args['src'])} style={{ height: 'auto', display: 'block' }} />
    </div>
  );
};

const Circle = ({ beat }: OverlayProps) => {
  const [x, y] = at(beat);
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: 'clamp' });
  const colour = useColour('callout', '#e4002b');
  return (
    <div style={{ position: 'absolute', inset: 0, color: colour }}>
      <MarkerCircle
        x={x}
        y={y}
        r={num(beat.args['r'], 0.12)}
        progress={progress}
        width={10}
        turns={1.05}
      />
    </div>
  );
};

const Arrow = ({ beat }: OverlayProps) => {
  const [x, y] = at(beat);
  const [fx, fy] = pt(beat.args['from'], [Math.min(0.9, x + 0.25), Math.max(0.1, y - 0.15)]);
  const e = useEnter(0, 'fade', 5);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: e }}>
      <MarkerArrow x={x} y={y} fx={fx} fy={fy} />
    </div>
  );
};

const Box = ({ beat }: OverlayProps) => {
  const r = rect(beat.args['rect']) ?? [0.3, 0.3, 0.4, 0.2];
  const e = useEnter(0, 'fade', 5);
  const colour = useColour('callout', '#e4002b');
  return (
    <div
      style={{
        position: 'absolute',
        left: r[0] * WIDTH,
        top: r[1] * HEIGHT,
        width: r[2] * WIDTH,
        height: r[3] * HEIGHT,
        border: `9px solid ${colour}`,
        borderRadius: 10,
        opacity: e,
      }}
    />
  );
};

const Label = ({ beat }: OverlayProps) => {
  const [x, y] = at(beat, [0.5, 0.3]);
  const e = useEnter(0, 'fade', 6);
  const font = useFont('text', FONT_SANS);
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        transform: 'translate(-50%, -50%)',
        fontFamily: font,
        fontWeight: 700,
        fontSize: 46,
        color: '#fff',
        textShadow: '0 2px 6px rgba(0,0,0,0.7)',
        whiteSpace: 'nowrap',
        opacity: e,
      }}
    >
      {str(beat.args['text'])}
    </div>
  );
};

// Zoom and freeze change the screen (the renderer handles them), so they draw nothing themselves
const Nothing = () => null;

export function PlainCaption({
  caption,
  style,
  activeStyle,
}: CaptionProps & { style?: CSSProperties; activeStyle?: CSSProperties }) {
  const frame = useCurrentFrame() + caption.from;
  const font = useFont('text', FONT_SANS);
  const { shown, active } = chunkOf(caption.words, frame);
  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: SAFE.bottom,
        paddingLeft: SAFE.left,
        paddingRight: SAFE.right,
      }}
    >
      <div
        style={{
          textAlign: 'center',
          fontFamily: font,
          fontWeight: 800,
          fontSize: 62,
          lineHeight: 1.22,
          color: '#fff',
          WebkitTextStroke: '5px rgba(0,0,0,0.85)',
          paintOrder: 'stroke fill',
          textShadow: '0 2px 3px rgba(0,0,0,0.55), 0 0 18px rgba(0,0,0,0.35)',
          ...style,
        }}
      >
        {shown.map((w, k) => (
          <span key={k} style={k === active ? activeStyle : undefined}>
            {w.text}
            {k < shown.length - 1 ? ' ' : ''}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
}

export const BASE: StyleKit = {
  name: 'base',
  theme: { colours: {}, fonts: {} },
  screens: {
    footage: Footage,
    image: Image,
    screenshot: Screenshot,
    split: Split,
    montage: Montage,
    map: MapScreen,
    stat: Stat,
    bars: Bars,
    colour: Colour,
    end: End,
    facts: Facts,
    timeline: Timeline,
  },
  overlays: {
    cutout: Cutout,
    zoom: Nothing,
    circle: Circle,
    arrow: Arrow,
    box: Box,
    label: Label,
    freeze: Nothing,
    date: DateStamp,
  },
  Caption: PlainCaption,
  zoomFrames: 6,
};
