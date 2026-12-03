// The style contract: every style pack fills the same kit of parts, so any script renders in any style.
// A pack names its theme tokens and overrides only the parts that look different; the rest come from the base
// kit (src/styles/base.tsx). Parts get the beat with frames relative to its own start.
import { createContext, useContext, type FC } from 'react';
import type { TAGS } from '../script/tags';
import type { Beat, Caption, TimedWord } from '../script/timeline';

type RoleOf<R> = {
  [K in keyof typeof TAGS]: (typeof TAGS)[K]['role'] extends R ? K : never;
}[keyof typeof TAGS];
export type ScreenKind = RoleOf<'screen'>;
export type OverlayKind = RoleOf<'overlay'>;

export type ScreenProps = {
  beat: Beat;
  // Frames the screen lasts, and the words said during it (frames relative to the screen's start)
  duration: number;
  words: TimedWord[];
  // Footage freezes from [freeze] overlays, relative frames
  freezes: [number, number][];
};
export type OverlayProps = { beat: Beat; duration: number };
export type CaptionProps = { caption: Caption };

// Named colours and fonts; a pack defines its own names (accent, text, paper…) and @colour / @font tweak them
export type Theme = { colours: Record<string, string>; fonts: Record<string, string> };

export type StyleKit = {
  name: string;
  theme: Theme;
  screens: Record<ScreenKind, FC<ScreenProps>>;
  overlays: Record<OverlayKind, FC<OverlayProps>>;
  Caption: FC<CaptionProps>;
  // How a [zoom] punch-in moves: frames to reach it and to let go
  zoomFrames: number;
};

export type StylePack = Omit<Partial<StyleKit>, 'screens' | 'overlays' | 'theme'> & {
  name: string;
  theme: Theme;
  screens?: Partial<StyleKit['screens']>;
  overlays?: Partial<StyleKit['overlays']>;
};

// The [zoom] punch-ins of the current screen (relative frames) and the style's ease, for <Zoomable>
// `jumps`: jump zooms that break up a long hold (relative frame, scale, around `origin`); `settle`: the
// quick ease-out every shot starts with
export type Camera = {
  zooms: Beat[];
  frames: number;
  jumps?: { at: number; scale: number }[];
  origin?: [number, number];
  settle?: boolean;
};
export const CameraContext = createContext<Camera>({
  zooms: [],
  frames: 6,
});

export const ThemeContext = createContext<Theme>({ colours: {}, fonts: {} });
export const useTheme = () => useContext(ThemeContext);

// A colour or font token, with a fallback for packs that do not name it
export const useColour = (name: string, fallback: string) => useTheme().colours[name] ?? fallback;
export const useFont = (name: string, fallback: string) => {
  const f = useTheme().fonts[name];
  return f ? `'${f}', ${fallback}` : fallback;
};
