import {
  AbsoluteFill,
  Audio,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_HEAVY } from './fonts';
import { SAFE } from './format';
import type { Beat, Caption, ShortTimeline } from './script/timeline';

export type DraftProps = { timeline: ShortTimeline };

// Placeholder drawing of a timeline (until the real screens arrive in 11.4): each screen as a labelled card,
// overlays listed, captions word by word with the emphasised words in yellow.
const COLOURS = ['#1d3557', '#2a9d8f', '#6d597a', '#264653', '#7f5539', '#3a5a40'];

const ScreenCard = ({ beat, index }: { beat: Beat; index: number }) => (
  <AbsoluteFill
    style={{
      background: COLOURS[index % COLOURS.length],
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <div
      style={{
        fontFamily: FONT_HEAVY,
        fontWeight: 800,
        fontSize: 64,
        color: '#fff',
        opacity: 0.85,
        textAlign: 'center',
        padding: 80,
      }}
    >
      {beat.shot ?? beat.kind}
      <div style={{ fontWeight: 600, fontSize: 36, marginTop: 20 }}>
        {String(beat.args['src'] ?? beat.args['place'] ?? beat.args['value'] ?? '')}
      </div>
    </div>
    {beat.label && (
      <div
        style={{
          position: 'absolute',
          top: SAFE.top,
          left: SAFE.left,
          right: SAFE.left,
          textAlign: 'center',
          fontFamily: FONT_HEAVY,
          fontWeight: 800,
          fontSize: 82,
          lineHeight: 1.1,
          color: '#fff',
          whiteSpace: 'pre-line',
          textShadow: '0 6px 0 #000',
        }}
      >
        {beat.label}
      </div>
    )}
  </AbsoluteFill>
);

const OverlayTag = ({ beat }: { beat: Beat }) => (
  <AbsoluteFill style={{ alignItems: 'center', paddingTop: 760 }}>
    <div
      style={{
        fontFamily: FONT_HEAVY,
        fontWeight: 600,
        fontSize: 40,
        color: '#111',
        background: '#ffd60a',
        padding: '8px 20px',
        borderRadius: 8,
      }}
    >
      + {beat.kind} {String(beat.args['src'] ?? beat.args['at'] ?? beat.args['text'] ?? '')}
    </div>
  </AbsoluteFill>
);

const CaptionLine = ({ caption }: { caption: Caption }) => {
  const frame = useCurrentFrame() + caption.from;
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
          fontFamily: FONT_HEAVY,
          fontWeight: 800,
          fontSize: 58,
          lineHeight: 1.25,
          textAlign: 'center',
          color: '#fff',
          textShadow: '0 4px 0 #000',
        }}
      >
        {caption.words.map((w, k) => (
          <span
            key={k}
            style={{ opacity: frame >= w.from ? 1 : 0.25, color: w.emph ? '#ffd60a' : '#fff' }}
          >
            {w.text}{' '}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// The take, piece by piece (render.mjs serves it from public/local/voice/)
export const Voice = ({ timeline }: DraftProps) => {
  const { fps } = useVideoConfig();
  const v = timeline.voiceover;
  if (!v) return null;
  return (
    <>
      {v.segments.map((s, k) => (
        <Sequence
          key={k}
          from={s.at}
          durationInFrames={Math.max(1, Math.round((s.to - s.from) * fps))}
        >
          <Audio
            src={staticFile(v.src)}
            trimBefore={Math.round(s.from * fps)}
            trimAfter={Math.round(s.to * fps)}
          />
        </Sequence>
      ))}
    </>
  );
};

export const Draft = ({ timeline }: DraftProps) => (
  <AbsoluteFill style={{ background: '#000' }}>
    <Voice timeline={timeline} />
    {timeline.screens.map((s, k) => (
      <Sequence key={`s${k}`} from={s.from} durationInFrames={s.to - s.from}>
        <ScreenCard beat={s} index={k} />
      </Sequence>
    ))}
    {timeline.overlays.map((o, k) => (
      <Sequence key={`o${k}`} from={o.from} durationInFrames={o.to - o.from}>
        <OverlayTag beat={o} />
      </Sequence>
    ))}
    {timeline.captions.map((c, k) => (
      <Sequence key={`c${k}`} from={c.from} durationInFrames={Math.max(1, c.to - c.from)}>
        <CaptionLine caption={c} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
