// Drag to place (Studio only, with grid on): handles on the overlays showing at the current frame. Drag a
// cut-out, label, date stamp or zoom point to move it; a cut-out's corner to resize it and its top knob to tilt
// it; a circle's edge to change its radius; an arrow's tip and tail; a box and its corner. Letting go writes the
// new numbers into the script (through the `studio` command's local helper) and reloads the preview.
import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useCurrentFrame } from 'remotion';
import { HEIGHT, WIDTH } from './format';
import type { Beat, ShortTimeline } from './script/timeline';
import { num as fmt, point } from './edit/rewrite';

const EDITABLE = new Set(['cutout', 'circle', 'arrow', 'label', 'date', 'zoom', 'box']);
const n = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
const pt = (v: unknown, d: [number, number]): [number, number] =>
  Array.isArray(v) && v.length === 2 ? [Number(v[0]), Number(v[1])] : d;

type Drag = { beat: Beat; handle: string; set: Record<string, string>; x: number; y: number };

// What each handle sets, from where the pointer is (fractions of the frame)
function settingsFor(beat: Beat, handle: string, x: number, y: number): Record<string, string> {
  const a = beat.args;
  const [cx, cy] = pt(a['at'], [0.5, 0.5]);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  switch (handle) {
    case 'size':
      return { size: fmt(clamp(Math.abs(x - cx) * 2, 0.05, 1.5)) };
    case 'tilt':
      return { tilt: fmt(clamp((Math.atan2(x - cx, cy - y) * 180) / Math.PI, -45, 45)) };
    case 'r':
      return { r: fmt(clamp(Math.hypot(x - cx, ((y - cy) * HEIGHT) / WIDTH), 0.01, 0.5)) };
    case 'from':
      return { from: point(x, y) };
    case 'rect': {
      const r = (a['rect'] as number[] | undefined) ?? [0.3, 0.3, 0.4, 0.2];
      return { rect: `${point(x - r[2]! / 2, y - r[3]! / 2)},${fmt(r[2]!)},${fmt(r[3]!)}` };
    }
    case 'corner': {
      const r = (a['rect'] as number[] | undefined) ?? [0.3, 0.3, 0.4, 0.2];
      return {
        rect: `${point(r[0]!, r[1]!)},${fmt(clamp(x - r[0]!, 0.02, 1))},${fmt(clamp(y - r[1]!, 0.02, 1))}`,
      };
    }
    default:
      return { at: point(x, y) };
  }
}

// Where each handle of a beat sits, in frame pixels
function handlesOf(beat: Beat): { id: string; x: number; y: number; title: string }[] {
  const a = beat.args;
  const [x, y] = pt(
    a['at'],
    beat.kind === 'label' ? [0.5, 0.3] : beat.kind === 'date' ? [0.72, 0.26] : [0.5, 0.5],
  );
  const X = x * WIDTH;
  const Y = y * HEIGHT;
  const name = `${beat.kind} (line ${beat.line})`;
  switch (beat.kind) {
    case 'cutout': {
      const half = (n(a['size'], 0.45) * WIDTH) / 2;
      const tilt = (n(a['tilt'], 0) * Math.PI) / 180;
      return [
        { id: 'at', x: X, y: Y, title: `Move ${name}` },
        { id: 'size', x: X + half, y: Y + half * 0.6, title: `Resize ${name}` },
        {
          id: 'tilt',
          x: X + Math.sin(tilt) * (half + 60),
          y: Y - Math.cos(tilt) * (half + 60),
          title: `Tilt ${name}`,
        },
      ];
    }
    case 'circle':
      return [
        { id: 'at', x: X, y: Y, title: `Move ${name}` },
        { id: 'r', x: X + n(a['r'], 0.12) * WIDTH, y: Y, title: `Radius of ${name}` },
      ];
    case 'arrow': {
      const [fx, fy] = pt(a['from'], [Math.min(0.85, x + 0.25), Math.min(0.85, y + 0.12)]);
      return [
        { id: 'at', x: X, y: Y, title: `Tip of ${name}` },
        { id: 'from', x: fx * WIDTH, y: fy * HEIGHT, title: `Tail of ${name}` },
      ];
    }
    case 'box': {
      const r = (a['rect'] as number[] | undefined) ?? [0.3, 0.3, 0.4, 0.2];
      return [
        {
          id: 'rect',
          x: (r[0]! + r[2]! / 2) * WIDTH,
          y: (r[1]! + r[3]! / 2) * HEIGHT,
          title: `Move ${name}`,
        },
        {
          id: 'corner',
          x: (r[0]! + r[2]!) * WIDTH,
          y: (r[1]! + r[3]!) * HEIGHT,
          title: `Resize ${name}`,
        },
      ];
    }
    default:
      return [{ id: 'at', x: X, y: Y, title: `Move ${name}` }];
  }
}

export function Editor({ timeline, editUrl }: { timeline: ShortTimeline; editUrl: string }) {
  const frame = useCurrentFrame();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const active = timeline.overlays.filter(
    (o) => EDITABLE.has(o.kind) && frame >= o.from && frame < o.to,
  );

  const toFrame = (e: ReactPointerEvent<SVGElement>): [number, number] => {
    const svg =
      (e.currentTarget as SVGElement).ownerSVGElement ?? (e.currentTarget as SVGSVGElement);
    const r = svg.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    ];
  };

  const save = async (d: Drag) => {
    setMessage('saving…');
    try {
      const res = await fetch(`${editUrl}/edit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ line: d.beat.line, col: d.beat.col, set: d.set }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) throw new Error(body.error ?? `the helper answered ${res.status}`);
      window.location.reload();
    } catch (e) {
      setMessage(`not saved: ${(e as Error).message}`);
    }
  };

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    >
      {active.flatMap((beat) =>
        handlesOf(beat).map((h) => {
          const mine = drag && drag.beat === beat && drag.handle === h.id;
          const x = mine ? drag.x * WIDTH : h.x;
          const y = mine ? drag.y * HEIGHT : h.y;
          return (
            <g key={`${beat.line}:${beat.col}:${h.id}`}>
              <circle
                cx={x}
                cy={y}
                r={h.id === 'at' || h.id === 'rect' ? 26 : 20}
                fill={
                  h.id === 'at' || h.id === 'rect'
                    ? 'rgba(255,214,10,0.85)'
                    : 'rgba(255,255,255,0.9)'
                }
                stroke="#111"
                strokeWidth={4}
                style={{ pointerEvents: 'all', cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
                  const [fx, fy] = toFrame(e);
                  setDrag({
                    beat,
                    handle: h.id,
                    set: settingsFor(beat, h.id, fx, fy),
                    x: fx,
                    y: fy,
                  });
                }}
                onPointerMove={(e) => {
                  if (!mine) return;
                  const [fx, fy] = toFrame(e);
                  setDrag({ ...drag, set: settingsFor(beat, h.id, fx, fy), x: fx, y: fy });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  if (!mine) return;
                  const d = drag;
                  setDrag(null);
                  void save(d);
                }}
              >
                <title>{h.title}</title>
              </circle>
              {mine && (
                <text
                  x={x + 34}
                  y={y - 30}
                  fontSize={34}
                  fontFamily="monospace"
                  fontWeight={700}
                  fill="#fff"
                  stroke="#000"
                  strokeWidth={6}
                  paintOrder="stroke"
                >
                  {Object.entries(drag.set)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(' ')}
                </text>
              )}
            </g>
          );
        }),
      )}
      {message && (
        <text
          x={20}
          y={HEIGHT - 70}
          fontSize={30}
          fontFamily="sans-serif"
          fontWeight={600}
          fill="#fff"
          stroke="#000"
          strokeWidth={6}
          paintOrder="stroke"
        >
          {message}
        </text>
      )}
    </svg>
  );
}
