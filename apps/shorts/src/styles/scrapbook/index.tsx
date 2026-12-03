// Scrapbook: the editorial look of Singapore heritage and wildlife infographics (the user's Ah Meng and Mandai
// references, style frames v3). Footage and photos full-bleed under a serif title; facts, stats, pages and
// screenshots on cream paper with red ribbons, printed photos and hand-drawn doodles; asides in drawn ovals.
import type { ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { HEIGHT, SAFE, WIDTH } from '../../format';
import { MapCanvas, type PinDraw } from '../../maps/MapCanvas';
import { MarkerCircle } from '../../style/parts';
import { Bubble, LoopArrow, PaperGrain, Print, Ribbon, Sparkle } from '../../style/scrapbook';
import {
  BarsChart,
  BASE,
  EndCard,
  list,
  num,
  mapArgs,
  Zoomable,
  PlainCaption,
  pt,
  rect,
  ScreenshotCard,
  str,
  useCount,
  useEnter,
  useMontageIndex,
} from '../base';
import {
  useColour,
  useFont,
  type OverlayProps,
  type ScreenProps,
  type StylePack,
} from '../contract';
import { MediaFill, mediaName, useMedia } from '../media';
import { DateStamp, Facts, Timeline } from './infographics';
import { staticFile } from 'remotion';

const SERIF = "'DM Serif Display', Georgia, serif";
const SANS = "'Poppins', 'Montserrat', sans-serif";
// Ink doodles over pictures get a pale halo, so a pen line reads on footage as well as on paper
const HALO =
  'drop-shadow(0 0 2px rgba(255,253,245,0.95)) drop-shadow(0 0 6px rgba(255,253,245,0.6))';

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

function Paper({ children }: { children?: ReactNode }) {
  const ink = useInk();
  return (
    <AbsoluteFill style={{ background: ink.paper }}>
      <PaperGrain />
      {children}
    </AbsoluteFill>
  );
}

// Serif title over a picture, top left, on a soft shade
function PhotoTitle({ text }: { text: string }) {
  const ink = useInk();
  const e = useEnter(3, 'fade', 8);
  return (
    <>
      <AbsoluteFill style={{ background: 'linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0) 40%)' }} />
      <div
        style={{
          position: 'absolute',
          left: SAFE.left + 10,
          right: SAFE.right,
          top: SAFE.top - 30,
          fontFamily: ink.title,
          fontSize: 132,
          lineHeight: 0.98,
          color: '#fff',
          whiteSpace: 'pre-line',
          opacity: e,
          transform: `translateY(${(1 - e) * 20}px)`,
          textShadow: '0 4px 20px rgba(0,0,0,0.35)',
        }}
      >
        {text}
      </div>
    </>
  );
}

// The ribbon name tag of a paper page
function PageRibbon({ text }: { text: string }) {
  const ink = useInk();
  const e = useEnter(0);
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform: `translateX(${(1 - e) * -500}px)`,
      }}
    >
      <Ribbon
        text={text.replace('\n', ' ')}
        x={40}
        y={SAFE.top - 20}
        size={68}
        colour={ink.accent}
      />
    </div>
  );
}

const noLabel = (b: ScreenProps['beat']) => {
  const { label: _l, ...rest } = b;
  void _l;
  return rest;
};

const Footage = (p: ScreenProps) => (
  <AbsoluteFill>
    <BASE.screens.footage {...p} beat={noLabel(p.beat)} />
    {p.beat.label && <PhotoTitle text={p.beat.label} />}
  </AbsoluteFill>
);

// A dropped print: falls in with a little turn and settles
function DroppedPrint({
  name,
  x,
  y,
  width,
  tilt,
  delay = 0,
}: {
  name: string;
  x: number;
  y: number;
  width: number;
  tilt: number;
  delay?: number;
}) {
  const m = useMedia(name);
  const e = useEnter(delay);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        // A print that opens a screen is already half there on the cut, so the page never flashes empty
        opacity: Math.min(1, (delay === 0 ? 0.5 : 0) + e * 2),
        transform: `translateY(${(1 - e) * -60}px) rotate(${(1 - e) * tilt}deg)`,
      }}
    >
      {m ? (
        <Print
          src={staticFile(m.src)}
          x={x - width / 2}
          y={y - (width * m.height) / m.width / 2}
          width={width}
          tilt={tilt}
        />
      ) : (
        <div
          style={{
            position: 'absolute',
            left: x - width / 2,
            top: y - width * 0.35,
            width,
            height: width * 0.7,
            transform: `rotate(${tilt}deg)`,
            background: '#fff',
            padding: 12,
          }}
        >
          <MediaFill name={name} />
        </div>
      )}
    </div>
  );
}

const Image = (p: ScreenProps) => {
  if (p.beat.args['fit'] !== 'contain')
    return (
      <AbsoluteFill>
        <BASE.screens.image {...p} beat={noLabel(p.beat)} />
        {p.beat.label && <PhotoTitle text={p.beat.label} />}
      </AbsoluteFill>
    );
  return (
    <Paper>
      {p.beat.label && <PageRibbon text={p.beat.label} />}
      <DroppedPrint
        name={str(p.beat.args['src'])}
        x={WIDTH / 2}
        y={HEIGHT * 0.47}
        width={WIDTH * 0.78}
        tilt={-3}
      />
      <Sparkle x={140} y={560} rotate={-30} />
      <Sparkle x={880} y={1180} rotate={150} />
    </Paper>
  );
};

const Screenshot = (p: ScreenProps) => {
  const ink = useInk();
  return (
    <Paper>
      <ScreenshotCard
        {...p}
        card={{
          border: '14px solid #fff',
          borderRadius: 2,
          boxShadow: '0 16px 36px rgba(0,0,0,0.28)',
        }}
        markColour={ink.highlight}
      />
      {p.beat.label && <PageRibbon text={p.beat.label} />}
    </Paper>
  );
};

const Split = ({ beat }: ScreenProps) => {
  const v = beat.args['dir'] !== 'h';
  const a = mediaName(str(beat.args['a']));
  const b = mediaName(str(beat.args['b']));
  return (
    <Paper>
      {beat.label && <PageRibbon text={beat.label} />}
      {v ? (
        <>
          <DroppedPrint
            name={a}
            x={WIDTH * 0.46}
            y={HEIGHT * 0.36}
            width={WIDTH * 0.72}
            tilt={-3}
          />
          <DroppedPrint
            name={b}
            x={WIDTH * 0.55}
            y={HEIGHT * 0.63}
            width={WIDTH * 0.72}
            tilt={3}
            delay={8}
          />
        </>
      ) : (
        <>
          <DroppedPrint
            name={a}
            x={WIDTH * 0.28}
            y={HEIGHT * 0.45}
            width={WIDTH * 0.46}
            tilt={-4}
          />
          <DroppedPrint
            name={b}
            x={WIDTH * 0.72}
            y={HEIGHT * 0.5}
            width={WIDTH * 0.46}
            tilt={4}
            delay={8}
          />
        </>
      )}
    </Paper>
  );
};

// Prints pile up, one per word
const PILE = [
  [0.4, 0.4, -6],
  [0.62, 0.5, 5],
  [0.42, 0.6, 3],
  [0.6, 0.36, -2],
  [0.5, 0.52, -5],
  [0.38, 0.47, 6],
] as const;
const Montage = ({ beat, words }: ScreenProps) => {
  const items = list(beat.args['items']);
  const k = useMontageIndex(words, items.length);
  const frame = useCurrentFrame();
  return (
    <Paper>
      {beat.label && <PageRibbon text={beat.label} />}
      {items.slice(0, k + 1).map((name, i) => {
        const [x, y, t] = PILE[i % PILE.length]!;
        const startedAt = words[i]?.from ?? 0;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: frame >= startedAt || i === 0 ? 1 : 0,
            }}
          >
            <DroppedPrint name={name} x={x * WIDTH} y={y * HEIGHT} width={WIDTH * 0.62} tilt={t} />
          </div>
        );
      })}
    </Paper>
  );
};

// A pin pushed into the map with a red ribbon name tag
const RibbonPin: PinDraw = ({ place, x, y, t, ly }) => {
  const e = interpolate(t, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.back(1.8)),
  });
  if (e <= 0) return null;
  const w = place.label.length * 27 + 60;
  return (
    <g transform={`translate(${x},${y})`}>
      <g transform={`translate(0, ${(1 - e) * -40})`} opacity={Math.min(1, e * 2)}>
        <line
          x1={0}
          y1={0}
          x2={0}
          y2={-58}
          stroke="#20301f"
          strokeWidth={5}
          strokeLinecap="round"
        />
        <circle cy={-66} r={15} fill="#d42a20" stroke="#20301f" strokeWidth={3} />
        <g transform={`translate(${-w / 2}, ${ly}) rotate(-3)`}>
          <polygon points={`-18,0 0,24 -18,48 ${w},48 ${w},0`} fill="#d42a20" />
          <text
            x={w / 2 - 6}
            y={35}
            textAnchor="middle"
            fontFamily="Poppins, sans-serif"
            fontWeight={800}
            fontSize={34}
            fill="#fff"
          >
            {place.label}
          </text>
        </g>
      </g>
      <ellipse cx={0} cy={2} rx={10 * e} ry={4 * e} fill="rgba(0,0,0,0.25)" />
    </g>
  );
};

// Faint hand-drawn waves over the sea
const Waves = () => (
  <g stroke="#ffffff" strokeOpacity={0.35} strokeWidth={3} fill="none" strokeLinecap="round">
    {Array.from({ length: 34 }, (_, k) => {
      const x = (k * 263) % WIDTH;
      const y = 80 + ((k * 397) % (HEIGHT - 160));
      return <path key={k} d={`M${x},${y} q14,-10 28,0 t28,0`} />;
    })}
  </g>
);

const MapScreen = ({ beat, duration }: ScreenProps) => {
  const ink = useInk();
  return (
    <AbsoluteFill>
      <Zoomable>
        <MapCanvas
          {...mapArgs(beat)}
          duration={duration}
          drawPin={RibbonPin}
          palette={{
            sea: '#cfe3de',
            land: ink.paper,
            coast: '#a8957a',
            fill: ink.green,
            fillCoast: '#16512a',
            route: ink.accent,
            label: '#7a6a52',
            font: ink.sans,
            seaPattern: <Waves />,
          }}
        />
      </Zoomable>
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        <PaperGrain opacity={0.08} />
      </AbsoluteFill>
      {beat.label && <PageRibbon text={beat.label} />}
    </AbsoluteFill>
  );
};

const Stat = ({ beat }: ScreenProps) => {
  const ink = useInk();
  const value = useCount(beat);
  const unit = str(beat.args['unit']);
  const e = useEnter(4);
  return (
    <Paper>
      {beat.label && <PageRibbon text={beat.label} />}
      <div
        style={{
          position: 'absolute',
          left: SAFE.left,
          right: SAFE.right,
          top: 640,
          textAlign: 'center',
          fontFamily: ink.sans,
          color: ink.text,
          transform: `scale(${0.85 + 0.15 * e})`,
        }}
      >
        <div style={{ fontWeight: 800, fontSize: 200, lineHeight: 1, color: ink.accent }}>
          {value}
        </div>
        {unit && <div style={{ fontWeight: 700, fontSize: 70, marginTop: 10 }}>{unit}</div>}
      </div>
      <Sparkle x={150} y={600} rotate={-25} />
      <Sparkle x={840} y={1000} rotate={160} />
    </Paper>
  );
};

const Bars = ({ beat }: ScreenProps) => {
  const ink = useInk();
  return (
    <Paper>
      {beat.label && <PageRibbon text={beat.label} />}
      <BarsChart beat={beat} bar={ink.green} text={ink.text} font={ink.sans} />
    </Paper>
  );
};

const End = ({ beat }: ScreenProps) => {
  const ink = useInk();
  const lines = (beat.label ?? '').split('\n');
  return (
    <Paper>
      <EndCard
        beat={beat}
        title={
          str(beat.args['title']) && (
            <div style={{ fontFamily: ink.title, fontSize: 150, color: ink.green, lineHeight: 1 }}>
              {str(beat.args['title'])}
            </div>
          )
        }
      >
        {beat.label && (
          <div style={{ position: 'relative', width: 760, height: 260, marginTop: 70 }}>
            <Bubble x={0} y={0} width={760} height={260} colour={ink.callout} text={ink.text}>
              <span style={{ fontWeight: 700, fontSize: 44 }}>
                {lines.map((l, k) => (
                  <span key={k}>
                    {l}
                    {k < lines.length - 1 && <br />}
                  </span>
                ))}
              </span>
            </Bubble>
          </div>
        )}
      </EndCard>
    </Paper>
  );
};

// Overlays

const Cutout = ({ beat }: OverlayProps) => {
  const [x, y] = pt(beat.args['at'], [0.5, 0.5]);
  return (
    <DroppedPrint
      name={str(beat.args['src'])}
      x={x * WIDTH}
      y={y * HEIGHT}
      width={num(beat.args['size'], 0.42) * WIDTH}
      tilt={num(beat.args['tilt'], -4)}
    />
  );
};

const Circle = ({ beat }: OverlayProps) => {
  const ink = useInk();
  const [x, y] = pt(beat.args['at'], [0.5, 0.5]);
  const frame = useCurrentFrame();
  return (
    <MarkerCircle
      x={x}
      y={y}
      r={num(beat.args['r'], 0.12)}
      progress={interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' })}
      width={7}
      turns={1.15}
      colour={ink.accent}
      seed={3}
    />
  );
};

const Arrow = ({ beat }: OverlayProps) => {
  const ink = useInk();
  const [x, y] = pt(beat.args['at'], [0.5, 0.5]);
  const [fx, fy] = pt(beat.args['from'], [Math.min(0.85, x + 0.25), Math.min(0.85, y + 0.12)]);
  const e = useEnter(0, 'fade', 6);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: e, filter: HALO }}>
      <LoopArrow
        x1={fx * WIDTH}
        y1={fy * HEIGHT}
        x2={x * WIDTH}
        y2={y * HEIGHT}
        colour={ink.callout}
      />
    </div>
  );
};

const Box = ({ beat }: OverlayProps) => {
  const ink = useInk();
  const r = rect(beat.args['rect']) ?? [0.3, 0.3, 0.4, 0.2];
  const e = useEnter(0, 'fade', 6);
  const [x, y, w, h] = [r[0] * WIDTH, r[1] * HEIGHT, r[2] * WIDTH, r[3] * HEIGHT];
  // Drawn twice, a little off, like a pen going round
  const path = (d: number) =>
    `M${x - d},${y + d} L${x + w + d},${y - d} L${x + w - d},${y + h + d} L${x + d},${y + h - d} Z`;
  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      style={{ position: 'absolute', inset: 0, opacity: e, filter: HALO }}
    >
      <path d={path(3)} fill="none" stroke={ink.callout} strokeWidth={5} strokeLinejoin="round" />
      <path
        d={path(-4)}
        fill="none"
        stroke={ink.callout}
        strokeWidth={2.5}
        strokeOpacity={0.7}
        strokeLinejoin="round"
      />
    </svg>
  );
};

// An aside in a hand-drawn oval, popping in
const Label = ({ beat }: OverlayProps) => {
  const ink = useInk();
  const [x, y] = pt(beat.args['at'], [0.5, 0.3]);
  const text = str(beat.args['text']);
  const w = Math.min(860, Math.max(480, text.length * 25));
  const h = text.length > 34 ? 270 : 200;
  const e = useEnter(0);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        transform: `scale(${0.7 + 0.3 * e})`,
        transformOrigin: `${x * WIDTH}px ${y * HEIGHT}px`,
        opacity: Math.min(1, e * 2),
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: x * WIDTH - w / 2 - 20,
          top: y * HEIGHT - h / 2 - 20,
          width: w + 40,
          height: h + 40,
          borderRadius: '50%',
          background: 'rgba(246,239,225,0.92)',
        }}
      />
      <Bubble
        x={x * WIDTH - w / 2}
        y={y * HEIGHT - h / 2}
        width={w}
        height={h}
        colour={ink.callout}
        text={ink.text}
        fontSize={42}
      >
        {text}
      </Bubble>
    </div>
  );
};

const Caption: typeof PlainCaption = (p) => {
  const ink = useInk();
  return (
    <PlainCaption
      {...p}
      style={{
        fontFamily: ink.sans,
        fontWeight: 700,
        fontSize: 60,
        WebkitTextStroke: `5px ${ink.text}`,
      }}
    />
  );
};

export const scrapbook: StylePack = {
  name: 'scrapbook',
  theme: {
    colours: {
      paper: '#f6efe1',
      green: '#1f6b35',
      accent: '#d42a20',
      highlight: '#f6cf45',
      text: '#20301f',
      callout: '#20301f',
    },
    fonts: { title: 'DM Serif Display', text: 'Poppins' },
  },
  screens: {
    footage: Footage,
    image: Image,
    screenshot: Screenshot,
    split: Split,
    montage: Montage,
    map: MapScreen,
    stat: Stat,
    bars: Bars,
    end: End,
    facts: Facts,
    timeline: Timeline,
  },
  overlays: {
    cutout: Cutout,
    circle: Circle,
    arrow: Arrow,
    box: Box,
    label: Label,
    date: DateStamp,
  },
  Caption,
  zoomFrames: 8,
};
