// Style frames: four stills of the finished look, one per kind of screen, to agree on the style before every
// component is built. Frame 0 footage callout, 1 cut-out collage, 2 screenshot highlight, 3 map + stat.
// The art comes from public/local/ (copied from the game, never committed).
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { WIDTH } from '../format';
import { MapView } from './MapView';
import {
  Caption,
  Cutout,
  Finish,
  Highlight,
  Hook,
  MarkerArrow,
  MarkerCircle,
  Paper,
  Sticker,
} from './parts';
import { theme } from './theme';

const words = (s: string) =>
  s.split(' ').map((t) => ({ text: t.replace(/\*/g, ''), emph: t.startsWith('*') }));

// Game Theory: a frozen game frame, punched in, a marker circle, an arrow and a sticker
const FootageCallout = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <AbsoluteFill style={{ transform: 'scale(1.2)', transformOrigin: '50% 100%' }}>
      <Img
        src={staticFile('local/city.png')}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: '45% 50%',
          filter: 'saturate(0.8) contrast(1.05)',
        }}
      />
    </AbsoluteFill>
    <MarkerCircle x={0.47} y={0.6} r={0.38} seed={2} />
    <MarkerArrow fx={0.86} fy={0.3} x={0.74} y={0.42} />
    <Sticker text="HDB flat" x={0.76} y={0.27} tilt={4} />
    <Hook text={'Why is this *in*\n*every* city?'} variant="stroke" />
    <Caption
      words={words('About *8* *in* *10* Singaporeans live in one')}
      active={1}
      variant="fill"
    />
    <Finish seed={1} />
  </AbsoluteFill>
);

// Evidence board: printed cards taped over a blurred background, linked by red string
const CutoutCollage = () => (
  <AbsoluteFill style={{ background: '#1b1b1b' }}>
    <Img
      src={staticFile('local/kusu-bg.png')}
      style={{
        position: 'absolute',
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        filter: 'blur(22px) brightness(0.55) saturate(1.2)',
        transform: 'scale(1.15)',
      }}
    />
    <svg width={WIDTH} height={1920} style={{ position: 'absolute', inset: 0 }}>
      <path
        d="M330 640 Q560 980 760 1080"
        fill="none"
        stroke={theme.colour.red}
        strokeWidth={6}
        style={{ filter: 'drop-shadow(0 6px 4px rgba(0,0,0,0.5))' }}
      />
    </svg>
    <Cutout src={staticFile('local/badang.png')} x={0.3} y={0.43} width={0.44} tilt={-7} tape />
    <Cutout src={staticFile('local/kusu-card.png')} x={0.69} y={0.6} width={0.44} tilt={6} tape />
    <Sticker text="Badang" x={0.27} y={0.62} tilt={-8} tone="white" />
    <Sticker text="The Kusu turtle" x={0.7} y={0.79} tilt={4} tone="white" />
    <Hook text={"Singapore's\n*forgotten* legends"} variant="boxed" />
    <Caption words={words('We put them in a game')} active={4} variant="box" />
    <Finish seed={2} />
  </AbsoluteFill>
);

// A document pulled up as proof: a sheet of paper over the dimmed game, a line highlighted
const ScreenshotHighlight = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <Img
      src={staticFile('local/city.png')}
      style={{
        position: 'absolute',
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        filter: 'blur(14px) brightness(0.4)',
        transform: 'scale(1.1)',
      }}
    />
    <Paper x={0.52} y={0.42} width={0.98} tilt={-2.5}>
      <div
        style={{
          fontFamily: theme.font.text,
          fontWeight: 800,
          fontSize: 26,
          letterSpacing: 4,
          color: theme.colour.red,
          marginBottom: 18,
        }}
      >
        SAMPLE ARTICLE
      </div>
      <div style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.12, marginBottom: 26 }}>
        The legend of Kusu Island
      </div>
      <div style={{ fontSize: 46, lineHeight: 1.5, color: '#333' }}>
        Two fishermen, one Malay and one Chinese, were shipwrecked in the strait. A giant turtle
        turned itself into an island to save them.{' '}
        <Highlight>In Hokkien, &ldquo;Kusu&rdquo; means turtle island,</Highlight> and pilgrims
        still visit its temple every year.
      </div>
    </Paper>
    <Sticker text="Turtle island" x={0.7} y={0.22} tilt={5} />
    <Caption words={words('In Hokkien, Kusu means *turtle* *island*')} active={4} variant="fill" />
    <Finish seed={3} />
  </AbsoluteFill>
);

// Map-channel look: flat map, Singapore in red, a pin on Kusu, a stat card
const MapStat = () => (
  <AbsoluteFill>
    <MapView
      bounds={[103.6, 1.14, 104.06, 1.48]}
      centre={0.56}
      highlight="Singapore"
      labels={[
        { name: 'Malaysia', lon: 103.86, lat: 1.47 },
        { name: 'Singapore', lon: 103.81, lat: 1.355 },
        { name: 'Indonesia', lon: 103.92, lat: 1.12 },
      ]}
      islands={[{ name: 'Kusu', lon: 103.86, lat: 1.2256, r: 10 }]}
      pins={[{ name: 'Kusu', lon: 103.86, lat: 1.2256 }]}
    />
    <Sticker text="Kusu Island" x={0.77} y={0.585} tilt={-3} tone="ink" />
    <div
      style={{
        position: 'absolute',
        left: 70,
        top: 500,
        transform: 'rotate(-2deg)',
        background: theme.colour.white,
        borderRadius: 22,
        padding: '16px 36px 22px',
        boxShadow: '0 16px 32px rgba(0,0,0,0.25)',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontFamily: theme.font.display,
          fontSize: 110,
          lineHeight: 1,
          color: theme.colour.red,
        }}
      >
        0.085 km²
      </div>
      <div
        style={{
          fontFamily: theme.font.text,
          fontWeight: 800,
          fontSize: 28,
          letterSpacing: 4,
          color: '#444',
          marginTop: 6,
        }}
      >
        THE WHOLE ISLAND
      </div>
    </div>
    <Hook text={'This island\nwas a *turtle*'} variant="boxed" />
    <Caption words={words('Smaller than *12* football fields')} active={2} variant="box" />
    <Finish seed={4} />
  </AbsoluteFill>
);

const FRAMES = [FootageCallout, CutoutCollage, ScreenshotHighlight, MapStat];

export const StyleFrames = () => {
  const Frame = FRAMES[useCurrentFrame() % FRAMES.length]!;
  return <Frame />;
};
export const STYLE_FRAME_COUNT = FRAMES.length;
