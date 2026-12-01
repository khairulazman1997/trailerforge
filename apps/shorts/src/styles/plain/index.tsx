// Plain: quiet and built on real material (style frames v2). Footage and real photos full-bleed with slow moves,
// real pages with a highlighter, one thin red circle where it matters, sentence-case captions. Mostly the base kit
// with its own tokens: the base parts are already plain.
import { AbsoluteFill } from 'remotion';
import { BASE, ScreenshotCard, str, Title } from '../base';
import { useColour, type ScreenProps, type StylePack } from '../contract';
import { MediaFill } from '../media';

// The page over a blurred, darkened copy of itself
const Screenshot = (p: ScreenProps) => {
  const highlight = useColour('highlight', '#ffe14d');
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      <AbsoluteFill style={{ filter: 'blur(30px) brightness(0.4)', transform: 'scale(1.2)' }}>
        <MediaFill name={str(p.beat.args['src'])} />
      </AbsoluteFill>
      <ScreenshotCard {...p} markColour={highlight} />
      {p.beat.label && <Title text={p.beat.label} />}
    </AbsoluteFill>
  );
};

export const plain: StylePack = {
  name: 'plain',
  theme: {
    colours: { accent: '#e4002b', highlight: '#ffe14d', callout: '#e4002b' },
    fonts: { title: 'Montserrat', text: 'Montserrat' },
  },
  screens: { ...BASE.screens, screenshot: Screenshot },
};
