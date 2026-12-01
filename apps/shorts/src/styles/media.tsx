// Pictures and footage named in the script, as staged for the renderer (scripts/stage.ts copies each file to
// public/local/media/ and lists it here). A file that could not be found draws as a labelled placeholder, so a
// draft renders before every asset exists.
import { createContext, useContext, type CSSProperties } from 'react';
import {
  AbsoluteFill,
  Freeze,
  Img,
  OffthreadVideo,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_SANS } from '../fonts';

import type { MediaInfo, MediaMap } from './media-ref';
export { mediaName, type MediaInfo, type MediaMap } from './media-ref';

export const MediaContext = createContext<MediaMap>({});
export const useMedia = (name: string | undefined): MediaInfo | undefined => {
  const map = useContext(MediaContext);
  return name ? map[name] : undefined;
};

export function Placeholder({ name, style }: { name: string; style?: CSSProperties }) {
  return (
    <AbsoluteFill
      style={{
        background: 'repeating-linear-gradient(45deg, #3a3a3a 0 40px, #333 40px 80px)',
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
    >
      <div
        style={{
          fontFamily: FONT_SANS,
          fontWeight: 700,
          fontSize: 40,
          color: '#ddd',
          textAlign: 'center',
          padding: 40,
        }}
      >
        missing
        <br />
        {name}
      </div>
    </AbsoluteFill>
  );
}

export type PlayOptions = {
  // Seconds into the source to start, playback speed, frames the beat lasts (to stretch a short take)
  start?: number;
  speed?: number;
  duration?: number;
  freezes?: [number, number][];
};

// A picture or a take filling its box (object-fit), the take slowed to fit the beat (not below half speed) and
// held on its last frame beyond that, frozen during [freeze] overlays
export function MediaFill({
  name,
  fit = 'cover',
  position = '50% 50%',
  play = {},
  style,
}: {
  name: string;
  fit?: 'cover' | 'contain';
  position?: string;
  play?: PlayOptions;
  style?: CSSProperties;
}) {
  const m = useMedia(name);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!m) return <Placeholder name={name} />;
  const css: CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: fit,
    objectPosition: position,
    ...style,
  };
  if (m.kind === 'image') return <Img src={staticFile(m.src)} style={css} />;
  const start = play.start ?? 0;
  let rate = play.speed ?? 1;
  if (m.duration && play.duration) {
    const available = Math.max(0.1, m.duration - start);
    const needed = play.duration / fps;
    if (available / rate < needed) rate = Math.max(0.5, available / needed);
  }
  const video = (
    <OffthreadVideo
      src={staticFile(m.src)}
      trimBefore={Math.round(start * fps)}
      playbackRate={rate}
      muted
      style={css}
    />
  );
  const freeze = play.freezes?.find(([a, b]) => frame >= a && frame < b);
  if (freeze) return <Freeze frame={freeze[0]}>{video}</Freeze>;
  // Past the end of the take: hold its last frame
  if (m.duration && (frame / fps) * rate > m.duration - start - 1 / fps)
    return <Freeze frame={Math.floor(((m.duration - start) * fps) / rate) - 1}>{video}</Freeze>;
  return video;
}
