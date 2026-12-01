import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_HEAVY } from './fonts';

export type HelloProps = { title: string };

// Smoke-test composition: proves fonts, springs and the 9:16 frame render the same everywhere.
export const Hello = ({ title }: HelloProps) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 12 } });
  const fade = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: '#c8102e', alignItems: 'center', justifyContent: 'center' }}>
      <div
        style={{
          fontFamily: FONT_HEAVY,
          fontWeight: 800,
          fontSize: 150,
          color: '#fff',
          opacity: fade,
          transform: `scale(${0.6 + 0.4 * pop})`,
        }}
      >
        {title}
      </div>
    </AbsoluteFill>
  );
};
