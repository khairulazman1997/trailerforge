// Building blocks of the video-essay look: titles, captions, cut-outs, hand-drawn callouts, paper cards.
// Positions are fractions of the 1080x1920 frame, as in the script's tags.
import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Img } from 'remotion';
import { HEIGHT, SAFE, WIDTH } from '../format';
import { theme } from './theme';

const C = theme.colour;

// "*word*" → the word in the accent colour; "\n" breaks the line
export function Marked({ text, accent = C.yellow }: { text: string; accent?: string }) {
  return (
    <>
      {text.split(/(\*[^*]+\*)/).map((part, k) =>
        part.startsWith('*') ? (
          <span key={k} style={{ color: accent }}>
            {part.slice(1, -1)}
          </span>
        ) : (
          <span key={k}>{part}</span>
        ),
      )}
    </>
  );
}

const stroked = (size: number, stroke: number): CSSProperties => ({
  WebkitTextStroke: `${stroke}px ${C.ink}`,
  paintOrder: 'stroke fill',
  textShadow: `0 ${size * 0.06}px 0 ${C.ink}`,
});

// Big text at the top. stroke: white with a heavy black outline (TikTok-native); boxed: each line on its own
// black bar (the map-channel look)
export function Hook({
  text,
  variant = 'stroke',
  accent,
}: {
  text: string;
  variant?: 'stroke' | 'boxed';
  accent?: string;
}) {
  const size = theme.hook.size;
  const lines = text.split('\n');
  return (
    <AbsoluteFill
      style={{
        top: SAFE.top - 40,
        left: SAFE.left,
        right: SAFE.left,
        bottom: 'auto',
        alignItems: 'center',
      }}
    >
      {lines.map((line, k) => (
        <div
          key={k}
          style={{
            fontFamily: theme.font.display,
            fontSize: size,
            lineHeight: 1.05,
            textTransform: 'uppercase',
            color: C.white,
            textAlign: 'center',
            letterSpacing: 1,
            ...(variant === 'stroke'
              ? stroked(size, theme.hook.stroke)
              : {
                  background: C.ink,
                  padding: '6px 26px 12px',
                  marginTop: k ? 10 : 0,
                  transform: `rotate(${k % 2 ? 1 : -1.2}deg)`,
                }),
          }}
        >
          <Marked text={line} {...(accent ? { accent } : {})} />
        </div>
      ))}
    </AbsoluteFill>
  );
}

// Caption at the bottom, the word being said marked. fill: that word turns yellow; box: it sits on a red box
// Shown in chunks of a few words (the one being said and its neighbours), never a wall of text
export function Caption({
  words,
  active,
  variant = 'fill',
}: {
  words: { text: string; emph?: boolean }[];
  active: number;
  variant?: 'fill' | 'box';
}) {
  const size = theme.caption.size;
  const n = theme.caption.chunk;
  const start = Math.floor(active / n) * n;
  const shown = words.slice(start, start + n);
  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: SAFE.bottom,
        paddingLeft: SAFE.left,
        paddingRight: SAFE.right - 40,
      }}
    >
      <div
        style={{
          fontFamily: theme.font.text,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.3,
          textAlign: 'center',
          color: C.white,
          textTransform: 'uppercase',
        }}
      >
        {shown.map((w, i) => {
          const k = start + i;
          const on = k === active;
          const style: CSSProperties =
            variant === 'box' && on
              ? {
                  background: C.red,
                  borderRadius: 12,
                  padding: '0 14px',
                  margin: '0 -4px',
                  boxDecorationBreak: 'clone',
                }
              : {
                  ...stroked(size, theme.caption.stroke),
                  ...(on || w.emph ? { color: C.yellow } : {}),
                };
          return (
            <span
              key={k}
              style={{
                display: 'inline-block',
                marginRight: '0.28em',
                ...style,
                ...(on ? { transform: 'scale(1.08)' } : {}),
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

// An image as a printed photo: white border, drop shadow, tilt, optional tape on top
export function Cutout({
  src,
  x,
  y,
  width,
  tilt = 0,
  tape = false,
  aspect,
}: {
  src: string;
  x: number;
  y: number;
  width: number;
  tilt?: number;
  tape?: boolean;
  aspect?: number;
}) {
  const w = width * WIDTH;
  const border = w * theme.cutout.border;
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        width: w,
        transform: `translate(-50%, -50%) rotate(${tilt}deg)`,
        background: C.white,
        padding: border,
        boxShadow: theme.cutout.shadow,
      }}
    >
      <Img
        src={src}
        style={{
          display: 'block',
          width: '100%',
          ...(aspect ? { aspectRatio: aspect, objectFit: 'cover' } : {}),
        }}
      />
      {tape && (
        <div
          style={{
            position: 'absolute',
            top: -border * 1.2,
            left: '50%',
            width: w * 0.36,
            height: border * 2.6,
            transform: `translateX(-50%) rotate(${-tilt * 0.6 - 3}deg)`,
            background: 'rgba(240, 230, 200, 0.78)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
          }}
        />
      )}
    </div>
  );
}

// A deterministic wobble so hand-drawn marks look drawn, not computed, and render the same every time
const wobble = (k: number, seed: number) =>
  Math.sin(k * 2.3 + seed) * 0.5 + Math.sin(k * 5.1 + seed * 1.7) * 0.5;

// A red marker circle around (x, y), radius r (share of the width); progress 0..1 draws it on
export function MarkerCircle({
  x,
  y,
  r,
  progress = 1,
  seed = 1,
  width = theme.callout.width,
  turns = 1.12,
  colour = C.red,
}: {
  colour?: string;
  x: number;
  y: number;
  r: number;
  progress?: number;
  seed?: number;
  // Stroke width in pixels, and how far round it goes (1 = just closes, more overshoots)
  width?: number;
  turns?: number;
}) {
  const cx = x * WIDTH;
  const cy = y * HEIGHT;
  const R = r * WIDTH;
  const n = 64;
  const pts: string[] = [];
  for (let k = 0; k <= n; k++) {
    const a = -Math.PI * 0.6 + (k / n) * Math.PI * 2 * turns;
    const rr = R * (1 + 0.05 * wobble(k / 6, seed) + 0.06 * (k / n));
    pts.push(
      `${(cx + rr * Math.cos(a) * 1.08).toFixed(1)},${(cy + rr * Math.sin(a) * 0.92).toFixed(1)}`,
    );
  }
  const len = 2 * Math.PI * R * turns * 1.05;
  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
    >
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={colour}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - progress)}
        style={{ filter: 'drop-shadow(0 4px 4px rgba(0,0,0,0.35))' }}
      />
    </svg>
  );
}

// A red arrow from (fx, fy) to (x, y), slightly curved, with a drawn head
export function MarkerArrow({ x, y, fx, fy }: { x: number; y: number; fx: number; fy: number }) {
  const [x1, y1, x2, y2] = [fx * WIDTH, fy * HEIGHT, x * WIDTH, y * HEIGHT];
  const mx = (x1 + x2) / 2 + (y2 - y1) * 0.18;
  const my = (y1 + y2) / 2 - (x2 - x1) * 0.18;
  const ang = Math.atan2(y2 - my, x2 - mx);
  const h = 54;
  const head = (d: number) => `${x2 - h * Math.cos(ang + d)},${y2 - h * Math.sin(ang + d)}`;
  const common = {
    fill: 'none',
    stroke: C.red,
    strokeWidth: theme.callout.width,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'visible',
        filter: 'drop-shadow(0 4px 4px rgba(0,0,0,0.35))',
      }}
    >
      <path d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`} {...common} />
      <polyline points={`${head(0.45)} ${x2},${y2} ${head(-0.45)}`} {...common} />
    </svg>
  );
}

// A small label, like a sticker slapped on the frame
export function Sticker({
  text,
  x,
  y,
  tilt = -3,
  tone = 'red',
}: {
  text: string;
  x: number;
  y: number;
  tilt?: number;
  tone?: 'red' | 'white' | 'ink';
}) {
  const bg = tone === 'red' ? C.red : tone === 'white' ? C.white : C.ink;
  const fg = tone === 'white' ? C.ink : C.white;
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        transform: `translate(-50%, -50%) rotate(${tilt}deg)`,
        background: bg,
        color: fg,
        fontFamily: theme.font.text,
        fontWeight: 900,
        fontSize: 46,
        textTransform: 'uppercase',
        padding: '10px 24px',
        borderRadius: 10,
        whiteSpace: 'nowrap',
        boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
      }}
    >
      {text}
    </div>
  );
}

// Film grain and a soft vignette over everything, so flat graphics and footage sit together
export function Finish({ seed = 0 }: { seed?: number }) {
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)',
        }}
      />
      <svg
        width={WIDTH}
        height={HEIGHT}
        style={{ position: 'absolute', inset: 0, opacity: 0.09, mixBlendMode: 'overlay' }}
      >
        <filter id={`grain${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grain${seed})`} />
      </svg>
    </AbsoluteFill>
  );
}

// A sheet of paper (an article, a document), tilted and lit like a print-out on a desk
export function Paper({
  x,
  y,
  width,
  tilt = -2,
  children,
}: {
  x: number;
  y: number;
  width: number;
  tilt?: number;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x * WIDTH,
        top: y * HEIGHT,
        width: width * WIDTH,
        transform: `translate(-50%, -50%) rotate(${tilt}deg)`,
        background: C.paper,
        boxShadow: '0 30px 60px rgba(0,0,0,0.55)',
        padding: '56px 56px 64px',
        fontFamily: 'Georgia, "Times New Roman", serif',
        color: '#222',
      }}
    >
      {children}
    </div>
  );
}

// A highlighter stroke behind text; progress 0..1 sweeps it left to right
export function Highlight({ children, progress = 1 }: { children: ReactNode; progress?: number }) {
  return (
    <span
      style={{
        backgroundImage: `linear-gradient(transparent 12%, ${C.yellow}d9 12%, ${C.yellow}d9 88%, transparent 88%)`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${progress * 100}% 100%`,
        boxDecorationBreak: 'clone',
        padding: '0 4px',
      }}
    >
      {children}
    </span>
  );
}
