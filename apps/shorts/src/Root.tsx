import { Composition, staticFile } from 'remotion';
import { ShortVideo, type ShortProps } from './ShortVideo';
import { Hello, type HelloProps } from './Hello';
import { STYLE_FRAME_COUNT, StyleFrames } from './style/StyleFrames';
import { STYLE_V2_COUNT, StyleFramesV2 } from './style/StyleFramesV2';
import { STYLE_V3_COUNT, StyleFramesV3 } from './style/StyleFramesV3';
import { FPS, HEIGHT, WIDTH } from './format';
import { parseScript } from './script/parse';
import { buildTimeline } from './script/timeline';

// "Short" draws the timeline passed as props (scripts/render.ts); "Studio" loads the one `studio <file>` staged
const sample = buildTimeline(
  parseScript('[colour #1d3557 | Sample] Run *short studio* with a script to see yours.'),
);

export const Root = () => (
  <>
    <Composition
      id="Hello"
      component={Hello}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={FPS * 3}
      defaultProps={{ title: 'Majulah' } satisfies HelloProps}
    />
    <Composition
      id="StyleFrames"
      component={StyleFrames}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={STYLE_FRAME_COUNT}
    />
    <Composition
      id="StyleFramesV3"
      component={StyleFramesV3}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={STYLE_V3_COUNT}
    />
    <Composition
      id="StyleFramesV2"
      component={StyleFramesV2}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={STYLE_V2_COUNT}
    />
    <Composition
      id="Short"
      component={ShortVideo}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={sample.durationInFrames}
      defaultProps={{ timeline: sample, grid: false } satisfies ShortProps}
      calculateMetadata={({ props }) => ({ durationInFrames: props.timeline.durationInFrames })}
    />
    <Composition
      id="Studio"
      component={ShortVideo}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={sample.durationInFrames}
      defaultProps={{ timeline: sample, grid: true } satisfies ShortProps}
      calculateMetadata={async ({ props }) => {
        const res = await fetch(staticFile('local/studio/timeline.json')).catch(() => null);
        const timeline =
          res && res.ok ? ((await res.json()) as ShortProps['timeline']) : props.timeline;
        return { durationInFrames: timeline.durationInFrames, props: { ...props, timeline } };
      }}
    />
  </>
);
