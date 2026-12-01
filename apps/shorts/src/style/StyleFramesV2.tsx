// Style frames v2: quieter and built on real material (footage, real photos, a real web page).
// One idea per screen, plain captions, a callout only where it matters, no stickers or grain.
// Frames: 0 opening title over footage, 1 real photo, 2 real article with a highlighted line,
// 3 footage with one rough circle, 4 real photo with the game's card picture-in-picture.
import type { ReactNode } from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { WIDTH } from '../format';
import { MarkerCircle } from './parts';
import { theme } from './theme';

const shadow = '0 2px 3px rgba(0,0,0,0.55), 0 0 18px rgba(0,0,0,0.35)';

// Plain sentence-case caption, two lines at most, like TikTok's own text
function Plain({
  children,
  y = 1180,
  size = 60,
}: {
  children: ReactNode;
  y?: number;
  size?: number;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        top: y,
        left: 90,
        right: 150,
        textAlign: 'center',
        fontFamily: theme.font.text,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.22,
        color: '#fff',
        WebkitTextStroke: '5px rgba(0,0,0,0.85)',
        paintOrder: 'stroke fill',
        textShadow: shadow,
      }}
    >
      {children}
    </div>
  );
}

// Small source line, out of the way of TikTok's buttons
function Credit({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 150,
        right: 40,
        fontFamily: theme.font.text,
        fontWeight: 600,
        fontSize: 22,
        color: 'rgba(255,255,255,0.75)',
        textShadow: shadow,
      }}
    >
      {children}
    </div>
  );
}

// An image filling the frame, pushed in a little (the slow move of a real edit, mid-move)
function Full({
  src,
  at = '50% 50%',
  scale = 1.08,
  filter,
}: {
  src: string;
  at?: string;
  scale?: number;
  filter?: string;
}) {
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: at }}>
      <Img
        src={staticFile(src)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: at,
          ...(filter ? { filter } : {}),
        }}
      />
    </AbsoluteFill>
  );
}

const Opening = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <Full src="local/city.png" at="45% 60%" scale={1.25} />
    <AbsoluteFill style={{ background: 'linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0) 35%)' }} />
    <Plain y={250} size={84}>
      Singapore has an island that used to be a turtle
    </Plain>
  </AbsoluteFill>
);

const Photo = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <Full src="local/aerial.jpg" at="40% 55%" scale={1.12} />
    <Credit>Photo: Bob Tan, CC BY-SA 4.0</Credit>
    <Plain>Kusu Island, just south of the city</Plain>
  </AbsoluteFill>
);

// The real Wikipedia page as a phone shows it, cut below the paragraph, with the line in highlighter.
// Line boxes measured on the page (fractions of the 430x932 screenshot).
const LINE = [
  [0.5414, 0.4435, 0.3792, 0.0215],
  [0.0372, 0.4718, 0.606, 0.0215],
] as const;
const PAGE_CUT = 0.56;

const Article = () => {
  const w = WIDTH - 80;
  const h = (w * 932) / 430;
  const TOP = 200;
  const lineY = TOP + (LINE[0][1] + LINE[0][3]) * h;
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      <Full src="local/aerial.jpg" scale={1.2} filter="blur(30px) brightness(0.45)" />
      {/* Pushed in on the line, as if the editor zoomed while reading it; the line ends up at y=760 */}
      <AbsoluteFill
        style={{
          transformOrigin: `${WIDTH / 2}px ${lineY}px`,
          transform: `translateY(${930 - lineY}px) scale(1.12)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 40,
            top: TOP,
            width: w,
            height: h * PAGE_CUT,
            overflow: 'hidden',
            borderRadius: 18,
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
          }}
        >
          <Img
            src={staticFile('local/wiki-kusu.png')}
            style={{ width: w, height: h, display: 'block' }}
          />
          {LINE.map(([x, y, lw, lh], k) => (
            <div
              key={k}
              style={{
                position: 'absolute',
                left: x * w - 4,
                top: y * h + lh * h * 0.08,
                width: lw * w + 8,
                height: lh * h * 0.95,
                background: '#ffe14d',
                mixBlendMode: 'multiply',
                borderRadius: '3px 6px 4px 7px',
                transform: `rotate(${k ? -0.4 : 0.3}deg)`,
              }}
            />
          ))}
        </div>
      </AbsoluteFill>
      <Plain y={1240}>Kusu literally means turtle island</Plain>
    </AbsoluteFill>
  );
};

const Callout = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <Full src="local/city.png" at="45% 60%" scale={1.25} />
    <MarkerCircle x={0.47} y={0.5} r={0.4} seed={5} width={9} turns={1.04} />
    <Plain>Eight in ten Singaporeans live in one of these</Plain>
  </AbsoluteFill>
);

const PictureInPicture = () => (
  <AbsoluteFill style={{ background: '#000' }}>
    <Full src="local/tortoise.jpg" at="55% 55%" scale={1.1} />
    <Credit>Photo: Thaejas, CC BY 3.0</Credit>
    <div
      style={{
        position: 'absolute',
        right: 56,
        top: 330,
        width: WIDTH * 0.3,
        borderRadius: 14,
        overflow: 'hidden',
        boxShadow: '0 16px 40px rgba(0,0,0,0.55)',
        transform: 'rotate(2deg)',
      }}
    >
      <Img src={staticFile('local/kusu-card.png')} style={{ width: '100%', display: 'block' }} />
    </div>
    <Plain>In Majulah, the turtle joins your Cabinet</Plain>
  </AbsoluteFill>
);

const FRAMES = [Opening, Photo, Article, Callout, PictureInPicture];

export const StyleFramesV2 = () => {
  const Frame = FRAMES[useCurrentFrame() % FRAMES.length]!;
  return <Frame />;
};
export const STYLE_V2_COUNT = FRAMES.length;
