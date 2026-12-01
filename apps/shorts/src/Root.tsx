import { Composition } from 'remotion';
import { Draft, type DraftProps } from './Draft';
import { Hello, type HelloProps } from './Hello';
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
