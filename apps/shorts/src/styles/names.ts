// The style packs there are (each is a folder in src/styles/), kept apart from the React code so the script
// parser can check names. Add a name here when adding a pack.
export const STYLE_NAMES = ['scrapbook', 'plain'] as const;
export type StyleName = (typeof STYLE_NAMES)[number];
export const DEFAULT_STYLE: StyleName = 'scrapbook';
export const isStyleName = (s: string): s is StyleName =>
  (STYLE_NAMES as readonly string[]).includes(s);

// Font families bundled with the kit (src/fonts.ts); @font may pick only these
export const FONT_FAMILIES = ['Montserrat', 'Anton', 'Poppins', 'DM Serif Display'] as const;
