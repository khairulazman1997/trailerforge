// Studio helper: a grid over the frame in tenths, the position under the pointer as x,y (fractions, as tags
// take them), and a click copies it, eg. "0.42,0.61" for [circle 0.42,0.61]. Only in the Studio with grid on.
import { useState } from 'react';
import { AbsoluteFill } from 'remotion';
import { HEIGHT, WIDTH } from './format';

export function Picker() {
  const [at, setAt] = useState<[number, number] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const pos = (e: React.MouseEvent<HTMLDivElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = (v: number) => Math.round(v * 100) / 100;
    return [f((e.clientX - r.left) / r.width), f((e.clientY - r.top) / r.height)];
  };
  const text = at ? `${at[0]},${at[1]}` : '';
  return (
    <AbsoluteFill
      style={{ cursor: 'crosshair' }}
      onMouseMove={(e) => setAt(pos(e))}
      onMouseLeave={() => setAt(null)}
      onClick={(e) => {
        const [x, y] = pos(e);
        const t = `${x},${y}`;
        void navigator.clipboard?.writeText(t);
        setCopied(t);
      }}
    >
      <svg
        width={WIDTH}
        height={HEIGHT}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {Array.from({ length: 9 }, (_, k) => (k + 1) / 10).map((f) => (
          <g key={f} stroke="rgba(255,255,255,0.35)" strokeWidth={f === 0.5 ? 3 : 1.5}>
            <line x1={f * WIDTH} y1={0} x2={f * WIDTH} y2={HEIGHT} />
            <line x1={0} y1={f * HEIGHT} x2={WIDTH} y2={f * HEIGHT} />
            <text x={f * WIDTH + 6} y={30} fill="#fff" stroke="none" fontSize={24}>
              {f}
            </text>
            <text x={6} y={f * HEIGHT - 6} fill="#fff" stroke="none" fontSize={24}>
              {f}
            </text>
          </g>
        ))}
      </svg>
      {at && (
        <div
          style={{
            position: 'absolute',
            left: at[0] * WIDTH + 16,
            top: at[1] * HEIGHT + 16,
            background: '#000c',
            color: '#fff',
            font: '700 34px monospace',
            padding: '6px 12px',
            borderRadius: 8,
            pointerEvents: 'none',
          }}
        >
          {text}
        </div>
      )}
      {copied && (
        <div
          style={{
            position: 'absolute',
            left: 20,
            bottom: 20,
            background: '#1f6b35',
            color: '#fff',
            font: '600 30px sans-serif',
            padding: '8px 14px',
            borderRadius: 8,
            pointerEvents: 'none',
          }}
        >
          copied {copied}
        </div>
      )}
    </AbsoluteFill>
  );
}
