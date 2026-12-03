// Draws a short from its timeline: each screen, overlay and caption with the style pack in force where it starts
// (theme tokens tweaked by the script's @colour / @font), the [zoom] punch-ins handed to the screen's <Zoomable>,
// the voiceover piece by piece, and in the Studio an optional grid for picking positions.
import { useMemo, type ReactNode } from 'react';
import {
  AbsoluteFill,
  Audio,
  getRemotionEnvironment,
  Sequence,
  staticFile,
  useVideoConfig,
} from 'remotion';
import { Editor } from './Editor';
import { Picker } from './Picker';
import type { Beat, ShortTimeline } from './script/timeline';
import { db, musicPlan, musicVolume, sfxStart, speechRanges } from './sound/mix';
import { jumpsFor } from './edit/jumps';
import { CameraContext, ThemeContext, type StyleKit } from './styles/contract';
import { MediaContext, type MediaMap } from './styles/media';
import { kitFor } from './styles/registry';

// `editUrl`: the `studio` command's drag-to-place helper (only in the Studio)
export type ShortProps = {
  timeline: ShortTimeline & { media?: MediaMap; editUrl?: string };
  grid?: boolean;
};

function Themed({
  kit,
  timeline,
  children,
}: {
  kit: StyleKit;
  timeline: ShortTimeline;
  children: ReactNode;
}) {
  const theme = {
    colours: { ...kit.theme.colours, ...timeline.colours },
    fonts: { ...kit.theme.fonts, ...timeline.fonts },
  };
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

// The take, piece by piece (render.mjs serves it from public/local/voice/)
export const Voice = ({ timeline }: { timeline: ShortTimeline }) => {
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

// A source line, small, top right under TikTok's status bar (clear of its buttons)
function Credit({ text }: { text: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 150,
        right: 40,
        maxWidth: 600,
        textAlign: 'right',
        fontFamily: 'Poppins, Montserrat, sans-serif',
        fontWeight: 600,
        fontSize: 22,
        color: 'rgba(255,255,255,0.85)',
        textShadow: '0 1px 3px rgba(0,0,0,0.8)',
      }}
    >
      {text}
    </div>
  );
}

// The music track, placed so its drop lands on the `^` line, ducked under speech
const Music = ({ timeline }: { timeline: ShortTimeline }) => {
  const plan = musicPlan(timeline);
  const ranges = useMemo(() => speechRanges(timeline), [timeline]);
  if (!plan || !timeline.music) return null;
  const { startFrame, trimFrames } = plan;
  return (
    <Sequence
      from={startFrame}
      durationInFrames={Math.max(1, timeline.durationInFrames - startFrame)}
      name="music"
    >
      <Audio
        src={staticFile(timeline.music.src)}
        trimBefore={trimFrames}
        volume={(f) => musicVolume(timeline, f + startFrame, ranges)}
      />
    </Sequence>
  );
};

// Sound effects: each starts early enough for its loudest moment to land on its word
const Effects = ({ timeline }: { timeline: ShortTimeline }) => (
  <>
    {timeline.sounds.map((x, k) => {
      const info = timeline.sfx?.[x.name];
      if (!info) return null;
      const from = sfxStart(x.at, info.lead);
      return (
        <Sequence key={k} from={from} name={`sfx ${x.name}`}>
          <Audio src={staticFile(info.src)} volume={db(info.db + x.gain)} />
        </Sequence>
      );
    })}
  </>
);

// Where a screen's picture is centred: its focus=, its footage zoom=, else a little above the middle
const focusOf = (b: Beat): [number, number] => {
  for (const k of ['focus', 'zoom']) {
    const v = b.args[k];
    if (Array.isArray(v) && v.length === 2) return [Number(v[0]), Number(v[1])];
  }
  return [0.5, 0.45];
};

export const ShortVideo = ({ timeline, grid }: ShortProps) => {
  const words = timeline.captions.flatMap((c) => c.words);
  return (
    <MediaContext.Provider value={timeline.media ?? {}}>
      <AbsoluteFill style={{ background: '#000' }}>
        {timeline.screens.map((s, k) => {
          const kit = kitFor(s.style);
          const Screen = kit.screens[s.kind as keyof StyleKit['screens']];
          const inside = (o: Beat) => o.from >= s.from && o.from < s.to;
          const rel = (o: Beat): Beat => ({ ...o, from: o.from - s.from, to: o.to - s.from });
          const zooms = timeline.overlays.filter((o) => o.kind === 'zoom' && inside(o)).map(rel);
          const freezes = timeline.overlays
            .filter((o) => o.kind === 'freeze' && inside(o))
            .map((o) => [o.from - s.from, o.to - s.from] as [number, number]);
          const said = words
            .filter((w) => w.from >= s.from && w.from < s.to)
            .map((w) => ({ ...w, from: w.from - s.from, to: w.to - s.from }));
          return (
            <Sequence
              key={`s${k}`}
              from={s.from}
              durationInFrames={s.to - s.from}
              name={`${s.shot ?? s.kind} (line ${s.line})`}
            >
              <Themed kit={kit} timeline={timeline}>
                <CameraContext.Provider
                  value={{
                    zooms,
                    frames: kit.zoomFrames,
                    settle: true,
                    // Photos and footage held long get jump zooms, centred on their focus
                    jumps:
                      s.kind === 'image' || s.kind === 'footage'
                        ? jumpsFor(s.to - s.from, said)
                        : [],
                    origin: focusOf(s),
                  }}
                >
                  <Screen beat={rel(s)} duration={s.to - s.from} words={said} freezes={freezes} />
                </CameraContext.Provider>
                {typeof s.args['credit'] === 'string' && <Credit text={s.args['credit']} />}
              </Themed>
            </Sequence>
          );
        })}
        {timeline.overlays.map((o, k) => {
          const kit = kitFor(o.style);
          const Overlay = kit.overlays[o.kind as keyof StyleKit['overlays']];
          if (o.kind === 'zoom' || o.kind === 'freeze') return null;
          return (
            <Sequence
              key={`o${k}`}
              from={o.from}
              durationInFrames={o.to - o.from}
              name={`${o.kind} (line ${o.line})`}
            >
              <Themed kit={kit} timeline={timeline}>
                <Overlay beat={{ ...o, from: 0, to: o.to - o.from }} duration={o.to - o.from} />
              </Themed>
            </Sequence>
          );
        })}
        {timeline.captions.map((c, k) => {
          const kit = kitFor(c.style);
          return (
            <Sequence
              key={`c${k}`}
              from={c.from}
              durationInFrames={Math.max(1, c.to - c.from)}
              name={`caption (line ${c.line})`}
            >
              <Themed kit={kit} timeline={timeline}>
                <kit.Caption caption={c} />
              </Themed>
            </Sequence>
          );
        })}
        <Voice timeline={timeline} />
        <Music timeline={timeline} />
        <Effects timeline={timeline} />
        {grid && getRemotionEnvironment().isStudio && <Picker />}
        {grid && getRemotionEnvironment().isStudio && timeline.editUrl && (
          <Editor timeline={timeline} editUrl={timeline.editUrl} />
        )}
      </AbsoluteFill>
    </MediaContext.Provider>
  );
};
