// The editorial scrapbook look (style v3, after Singapore heritage and wildlife infographics): cream paper,
// torn green paper, red ribbon name tags, printed photos, hand-drawn doodles, label/value facts.
// Everything is drawn with deterministic jitter so it looks made by hand and renders the same every time.
import type { CSSProperties, ReactNode } from 'react';
import { Img } from 'remotion';
import { FONT_SANS, FONT_SERIF } from '../fonts';
import { WIDTH } from '../format';

export const ink = {
  cream: '#f6efe1',
  green: '#1f6b35',
  greenDark: '#16512a',
  red: '#d42a20',
  yellow: '#f6cf45',
  text: '#20301f',
  white: '#ffffff',
};
export const fonts = { serif: FONT_SERIF, sans: FONT_SANS };

// Seeded noise in -1..1
const jit = (k: number, seed: number) => {
  const x = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

// A torn paper edge: the sheet fills below (or above) a ragged line at y, with the paper's white core showing
export function TornPaper({
  y,
  colour = ink.green,
  seed = 1,
  height = 2400,
  flip = false,
}: {
  y: number;
  colour?: string;
  seed?: number;
  height?: number;
  flip?: boolean;
}) {
  const steps = 54;
  const edge = (amp: number, s: number) =>
    Array.from({ length: steps + 1 }, (_, k) => {
      const x = (k / steps) * WIDTH;
      const dy = jit(k, s) * amp + Math.sin(k * 0.35 + s) * amp * 0.8;
      return `${x.toFixed(1)},${(y + dy).toFixed(1)}`;
    });
  const far = flip ? y - height : y + height;
  const shape = (pts: string[]) => `M0,${far} L${pts.join(' L')} L${WIDTH},${far} Z`;
  return (
    <svg
      width={WIDTH}
      height={Math.abs(far) + 40}
      style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}
    >
      <path
        d={shape(
          edge(9, seed + 7).map((p) =>
            p.replace(/,(-?[\d.]+)$/, (_m, v) => `,${Number(v) + (flip ? 10 : -10)}`),
          ),
        )}
        fill="#fffdf7"
        style={{ filter: 'drop-shadow(0 -3px 6px rgba(0,0,0,0.18))' }}
      />
      <path d={shape(edge(11, seed))} fill={colour} />
    </svg>
  );
}

// Faint paper fibres over a flat colour
export function PaperGrain({ opacity = 0.07 }: { opacity?: number }) {
  return (
    <svg
      width="100%"
      height="100%"
      style={{ position: 'absolute', inset: 0, opacity, mixBlendMode: 'multiply' }}
    >
      <filter id="fibre">
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.6" numOctaves="3" seed={4} />
        <feColorMatrix values="0 0 0 0 0.4  0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 1 0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#fibre)" />
    </svg>
  );
}

// A small five-petal flower, the mark beside a name
export function Flower({
  size = 44,
  colour = ink.white,
  centre = ink.red,
}: {
  size?: number;
  colour?: string;
  centre?: string;
}) {
  const r = size / 4;
  return (
    <svg width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}>
      {[0, 1, 2, 3, 4].map((k) => {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle key={k} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r={r * 0.95} fill={colour} />
        );
      })}
      <circle r={r * 0.55} fill={centre} />
    </svg>
  );
}

// A red ribbon name tag with a notched tail
export function Ribbon({
  text,
  x,
  y,
  size = 64,
  tilt = -2,
  flower = true,
  colour = ink.red,
}: {
  colour?: string;
  text: string;
  x: number;
  y: number;
  size?: number;
  tilt?: number;
  flower?: boolean;
}) {
  const pad = size * 0.4;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `rotate(${tilt}deg)`,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          width: size * 0.5,
          height: size * 1.5,
          background: colour,
          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 45% 50%)',
          filter: 'brightness(0.85)',
        }}
      />
      <div
        style={{
          background: colour,
          color: ink.white,
          fontFamily: fonts.sans,
          fontWeight: 800,
          fontSize: size,
          whiteSpace: 'nowrap',
          lineHeight: 1,
          padding: `${size * 0.25}px ${pad}px`,
          boxShadow: '0 6px 0 rgba(0,0,0,0.12)',
        }}
      >
        {text}
      </div>
      {flower && (
        <div style={{ marginLeft: -size * 0.25, marginTop: -size * 1.1 }}>
          <Flower size={size * 0.75} />
        </div>
      )}
    </div>
  );
}

// A small label over a bold value ("Species / Sumatran orangutan")
export function Fact({
  label,
  value,
  x,
  y,
  width,
  tone = 'paper',
  icon,
}: {
  label: string;
  value: ReactNode;
  x: number;
  y: number;
  width?: number;
  tone?: 'paper' | 'photo';
  icon?: 'pin';
}) {
  const onPhoto = tone === 'photo';
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        ...(width ? { width } : {}),
        fontFamily: fonts.sans,
      }}
    >
      <div
        style={{
          fontWeight: onPhoto ? 700 : 500,
          fontSize: onPhoto ? 40 : 30,
          color: onPhoto ? ink.white : ink.green,
          textShadow: onPhoto ? '0 2px 8px rgba(0,0,0,0.5)' : 'none',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontWeight: onPhoto ? 800 : 700,
          fontSize: onPhoto ? 58 : 40,
          lineHeight: 1.12,
          color: onPhoto ? ink.yellow : ink.text,
          textTransform: onPhoto ? 'uppercase' : 'none',
          textShadow: onPhoto ? '0 2px 10px rgba(0,0,0,0.45)' : 'none',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {icon === 'pin' && <Pin size={48} />}
        {value}
      </div>
    </div>
  );
}

export function Pin({ size = 36 }: { size?: number }) {
  return (
    <svg width={size * 0.75} height={size} viewBox="0 0 24 32">
      <path
        d="M12 31 C7 22 2 17 2 11 A10 10 0 1 1 22 11 C22 17 17 22 12 31 Z"
        fill={ink.yellow}
        stroke="#b98d10"
        strokeWidth={1.5}
      />
      <circle cx={12} cy={11} r={4} fill="#fff7d6" />
    </svg>
  );
}

// A printed photo: white border, soft shadow, tilt, an optional red corner pennant
export function Print({
  src,
  x,
  y,
  width,
  tilt = 0,
  aspect,
  pennant = false,
  style,
}: {
  src: string;
  x: number;
  y: number;
  width: number;
  tilt?: number;
  aspect?: number;
  pennant?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        transform: `rotate(${tilt}deg)`,
        background: ink.white,
        padding: 12,
        boxShadow: '0 14px 30px rgba(0,0,0,0.28)',
        ...style,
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
      {pennant && (
        <div
          style={{
            position: 'absolute',
            right: -14,
            top: 18,
            width: 70,
            height: 46,
            background: ink.red,
            clipPath: 'polygon(0 0, 100% 50%, 0 100%)',
            transform: 'rotate(-20deg)',
          }}
        />
      )}
    </div>
  );
}

const line = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

// Three little strokes, like a doodled sparkle
export function Sparkle({
  x,
  y,
  size = 50,
  colour = ink.text,
  rotate = 0,
}: {
  x: number;
  y: number;
  size?: number;
  colour?: string;
  rotate?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-25 -25 50 50"
      style={{ position: 'absolute', left: x, top: y, transform: `rotate(${rotate}deg)` }}
    >
      <path
        d="M0 -20 L0 -6 M-17 -9 L-6 -2 M17 -9 L6 -2"
        stroke={colour}
        strokeWidth={4}
        {...line}
      />
    </svg>
  );
}

// A hand-drawn arrow with a loop, from (x1, y1) to (x2, y2)
export function LoopArrow({
  x1,
  y1,
  x2,
  y2,
  colour = ink.text,
  loop = 1,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colour?: string;
  loop?: 1 | -1;
}) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const r = 34;
  const d = `M${x1},${y1} C${x1 + 40 * loop},${y1 + 60} ${mx - r * loop},${my + r} ${mx},${my} C${mx + r * loop},${my - r} ${mx - r * 0.2 * loop},${my - r * 1.6} ${mx - r * 0.6 * loop},${my - r * 0.6} C${mx - r * loop},${my + r * 0.6} ${x2 - 60 * loop},${y2 + 10} ${x2},${y2}`;
  const ang = Math.atan2(y2 - (y2 + 10), x2 - (x2 - 60 * loop));
  const h = 22;
  const head = (a: number) => `${x2 - h * Math.cos(ang + a)},${y2 - h * Math.sin(ang + a)}`;
  return (
    <svg
      width={WIDTH}
      height={1920}
      style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
    >
      <path d={d} stroke={colour} strokeWidth={4.5} {...line} />
      <polyline
        points={`${head(0.5)} ${x2},${y2} ${head(-0.5)}`}
        stroke={colour}
        strokeWidth={4.5}
        {...line}
      />
    </svg>
  );
}

// An aside in a hand-drawn oval (drawn twice, slightly off, like a pen going round)
export function Bubble({
  x,
  y,
  width,
  height,
  children,
  colour = ink.text,
  text = ink.text,
  seed = 1,
  fontSize = 31,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  children: ReactNode;
  colour?: string;
  text?: string;
  seed?: number;
  fontSize?: number;
}) {
  const ring = (s: number, grow: number) => {
    const n = 40;
    return Array.from({ length: n + 3 }, (_, k) => {
      const a = (k / n) * Math.PI * 2 - 2.2;
      const rx = width / 2 + grow + jit(k, s) * 3;
      const ry = height / 2 + grow * 0.6 + jit(k + 9, s) * 3;
      return `${(width / 2 + rx * Math.cos(a)).toFixed(1)},${(height / 2 + ry * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
  };
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
      >
        <polyline points={ring(seed, 0)} stroke={colour} strokeWidth={3.5} {...line} />
        <polyline
          points={ring(seed + 3, 6)}
          stroke={colour}
          strokeWidth={2}
          strokeOpacity={0.7}
          {...line}
        />
      </svg>
      <div
        style={{
          position: 'relative',
          textAlign: 'center',
          padding: '0 64px',
          fontFamily: fonts.sans,
          fontWeight: 500,
          fontSize,
          lineHeight: 1.3,
          color: text,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function Serif({
  children,
  x,
  y,
  size = 150,
  colour = ink.white,
  style,
}: {
  children: ReactNode;
  x: number;
  y: number;
  size?: number;
  colour?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        fontFamily: fonts.serif,
        fontSize: size,
        lineHeight: 0.98,
        color: colour,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
