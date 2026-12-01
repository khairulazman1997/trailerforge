import { Composition } from 'remotion';
import { Hello, type HelloProps } from './Hello';
import { FPS, HEIGHT, WIDTH } from './format';

export const Root = () => (
  <Composition
    id="Hello"
    component={Hello}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={FPS * 3}
    defaultProps={{ title: 'Majulah' } satisfies HelloProps}
  />
);
