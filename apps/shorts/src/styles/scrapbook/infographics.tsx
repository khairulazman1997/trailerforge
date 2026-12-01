// Scrapbook infographics: the profile page of the Ah Meng reference (ribbon, label/value facts, printed photos,
// sparkles), a hand-drawn timeline on paper, and a red rubber date stamp.
import type { ReactNode } from 'react';
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { HEIGHT, SAFE, WIDTH } from '../../format';
import { PaperGrain, Print, Ribbon, Sparkle } from '../../style/scrapbook';
import { pt, str, useEnter } from '../base';
import { useColour, useFont, type OverlayProps, type ScreenProps } from '../contract';
import { entries, events, revealFrames, useItemIn } from '../infographics';
import { MediaFill, useMedia } from '../media';

const SERIF = "'DM Serif Display', Georgia, serif";
const SANS = "'Poppins', 'Montserrat', sans-serif";

function useInk() {
  return {
    paper: useColour('paper', '#f6efe1'),
    green: useColour('green', '#1f6b35'),
    accent: useColour('accent', '#d42a20'),
    highlight: useColour('highlight', '#f6cf45'),
    text: useColour('text', '#20301f'),
    callout: useColour('callout', '#20301f'),
    title: useFont('title', SERIF),
    sans: useFont('text', SANS),
  };
}

function Page({ label, children }: { label?: string | undefined; children: ReactNode }) {
  const ink = useInk();
  const e = useEnter(0);
  return (
    <AbsoluteFill style={{ background: ink.paper }}>
      <PaperGrain />
      {children}
      {label && (
        <div
          style={{ position: 'absolute', inset: 0, transform: `translateX(${(1 - e) * -500}px)` }}
        >
          <Ribbon
            text={label.replace('\n', ' ')}
            x={40}
            y={SAFE.top - 20}
            size={68}
            colour={ink.accent}
          />
        </div>
      )}
    </AbsoluteFill>
  );
}

function PagePrint({
  name,
  x,
  y,
  width,
  tilt,
  from,
}: {
  name: string;
  x: number;
  y: number;
  width: number;
  tilt: number;
  from: number;
}) {
  const m = useMedia(name);
  const e = useItemIn(from, 12);
  if (e <= 0) return null;
  const h = m ? (width * m.height) / m.width : width * 0.75;
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: Math.min(1, e * 2),
        transform: `translateY(${(1 - e) * -50}px)`,
      }}
    >
      {m ? (
        <Print
          src={staticFile(m.src)}
          x={x - width / 2}
          y={y - h / 2}
          width={width}
          tilt={tilt}
          pennant={tilt > 0}
        />
      ) : (
        <div
          style={{
            position: 'absolute',
            left: x - width / 2,
            top: y - h / 2,
            width,
            height: h,
            background: '#fff',
            padding: 12,
            transform: `rotate(${tilt}deg)`,
          }}
        >
          <MediaFill name={name} />
        </div>
      )}
    </div>
  );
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
  const ink = useInk();
  const e = useItemIn(from);
  return (
    <div
      style={{
        position: 'absolute',
        left: 90,
        top: y,
        width,
        opacity: Math.min(1, e * 1.5),
        transform: `translateY(${(1 - e) * 16}px)`,
        fontFamily: ink.sans,
      }}
    >
      {label && <div style={{ fontWeight: 500, fontSize: 34, color: ink.green }}>{label}</div>}
      <div style={{ fontWeight: 700, fontSize: 46, lineHeight: 1.18, color: ink.text }}>
        {value}
      </div>
    </div>
  );
}

export const Facts = ({ beat, words, duration }: ScreenProps) => {
  const items = entries(beat.args['items']);
  const photos = [str(beat.args['photo']), str(beat.args['photo2'])].filter(Boolean);
  // Photos come in with the first fact; facts take the left column when there are photos
  const at = revealFrames(words, items.length, duration);
  const width = photos.length ? 470 : WIDTH - 180;
  // Each row's height from its length (values wrap at about 18 characters a line in the narrow column)
  let y = 380;
  const ys = items.map((it) => {
    const here = y;
    const lines = Math.ceil(it.value.length / (photos.length ? 18 : 34));
    y += (it.label ? 50 : 0) + lines * 55 + 50;
    return here;
  });
  return (
    <Page label={beat.label}>
      {photos[0] && (
        <PagePrint
          name={photos[0]}
          x={WIDTH * 0.76}
          y={HEIGHT * 0.27}
          width={400}
          tilt={5}
          from={4}
        />
      )}
      {photos[1] && (
        <PagePrint
          name={photos[1]}
          x={WIDTH * 0.74}
          y={HEIGHT * 0.52}
          width={400}
          tilt={-4}
          from={12}
        />
      )}
      {photos.length > 0 && (
        <>
          <Sparkle x={560} y={300} rotate={-30} />
          <Sparkle x={980} y={760} rotate={40} />
        </>
      )}
      {items.map((it, k) => (
        <FactRow key={k} {...it} from={at[k]!} y={ys[k]!} width={width} />
      ))}
    </Page>
  );
};

export const Timeline = ({ beat, words, duration }: ScreenProps) => {
  const ink = useInk();
  const frame = useCurrentFrame();
  const items = events(beat.args['items']);
  const at = revealFrames(words, items.length, duration);
  const step = Math.min(230, 800 / Math.max(1, items.length - 1));
  const shown = at.filter((f) => f <= frame).length;
  const x = 150;
  const top = 450;
  const len = (items.length - 1) * step + 60;
  const grow = interpolate(frame, [0, Math.max(1, at.at(-1) ?? 0) + 12], [0, 1], {
    extrapolateRight: 'clamp',
  });
  // A pen line with a slight wobble
  const d = Array.from(
    { length: 21 },
    (_, k) => `${k ? 'L' : 'M'}${x + Math.sin(k * 1.7) * 3},${top + (k / 20) * len}`,
  ).join(' ');
  return (
    <Page label={beat.label}>
      <svg width={WIDTH} height={HEIGHT} style={{ position: 'absolute', inset: 0 }}>
        <path
          d={d}
          fill="none"
          stroke={ink.callout}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={len * 1.05}
          strokeDashoffset={len * 1.05 * (1 - grow)}
        />
      </svg>
      {items.map((it, k) => {
        const active = k === shown - 1;
        return (
          <Event key={k} {...it} from={at[k]!} y={top - 26 + k * step} x={x} active={active} />
        );
      })}
    </Page>
  );
};

function Event({
  when,
  what,
  from,
  y,
  x,
  active,
}: {
  when: string;
  what: string;
  from: number;
  y: number;
  x: number;
  active: boolean;
}) {
  const ink = useInk();
  const e = useItemIn(from);
  if (e <= 0) return null;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: Math.min(1, e * 1.5) }}>
      <div
        style={{
          position: 'absolute',
          left: x - 22,
          top: y + 18,
          width: 44,
          height: 44,
          borderRadius: 22,
          background: active ? ink.accent : ink.paper,
          border: `5px solid ${active ? ink.accent : ink.callout}`,
          transform: `scale(${e})`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x + 60,
          top: y,
          fontFamily: ink.sans,
          color: ink.text,
          maxWidth: WIDTH - x - 60 - SAFE.right,
        }}
      >
        <span
          style={{
            fontFamily: ink.title,
            fontSize: active ? 92 : 74,
            lineHeight: 1,
            color: active ? ink.accent : ink.green,
            backgroundImage: active
              ? `linear-gradient(transparent 55%, ${ink.highlight} 55%, ${ink.highlight} 92%, transparent 92%)`
              : 'none',
            padding: '0 6px',
          }}
        >
          {when}
        </span>
        {what && (
          <div style={{ fontWeight: 600, fontSize: 40, lineHeight: 1.22, marginTop: 4 }}>
            {what}
          </div>
        )}
      </div>
    </div>
  );
}

// A red rubber stamp: thumped down (a little too big, then settles), slightly patchy ink
export const DateStamp = ({ beat }: OverlayProps) => {
  const ink = useInk();
  const frame = useCurrentFrame();
  const [x, y] = pt(beat.args['at'], [0.72, 0.26]);
  const s = interpolate(frame, [0, 4, 7], [1.6, 0.94, 1], { extrapolateRight: 'clamp' });
  const o = interpolate(frame, [0, 3], [0, 0.88], { extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        transform: `translate(-50%, -50%) rotate(-9deg) scale(${s})`,
        opacity: o,
        border: `7px solid ${ink.accent}`,
        outline: `3px solid ${ink.accent}`,
        outlineOffset: 6,
        borderRadius: 10,
        padding: '10px 28px 6px',
        color: ink.accent,
        fontFamily: ink.sans,
        fontWeight: 800,
        fontSize: 72,
        letterSpacing: 4,
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        mixBlendMode: 'multiply',
        maskImage: 'radial-gradient(circle at 30% 40%, #000 55%, rgba(0,0,0,0.75) 75%, #000 100%)',
      }}
    >
      {str(beat.args['text'])}
    </div>
  );
};
