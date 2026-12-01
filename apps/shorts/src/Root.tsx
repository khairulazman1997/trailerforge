import { Composition } from 'remotion';
import { Draft, type DraftProps } from './Draft';
import { Hello, type HelloProps } from './Hello';
import { STYLE_FRAME_COUNT, StyleFrames } from './style/StyleFrames';
import { STYLE_V2_COUNT, StyleFramesV2 } from './style/StyleFramesV2';
import { STYLE_V3_COUNT, StyleFramesV3 } from './style/StyleFramesV3';
import { FPS, HEIGHT, WIDTH } from './format';
import { parseScript } from './script/parse';
import { buildTimeline } from './script/timeline';

// The Studio shows a built-in sample until a timeline is passed as props (render.mjs --script does that)
const sample = buildTimeline(
  parseScript('[colour #1d3557 | Sample] Pass a script with *--script* to see yours.'),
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
      component={Draft}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={sample.durationInFrames}
      defaultProps={{ timeline: sample } satisfies DraftProps}
      calculateMetadata={({ props }) => ({ durationInFrames: props.timeline.durationInFrames })}
    />
  </>
);
