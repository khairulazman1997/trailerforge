// Every style pack merged over the base kit, by name (src/styles/names.ts lists the names).
import { BASE } from './base';
import type { StyleKit, StylePack } from './contract';
import type { StyleName } from './names';
import { plain } from './plain';
import { scrapbook } from './scrapbook';

export function defineStyle(pack: StylePack): StyleKit {
  return {
    ...BASE,
    ...pack,
    theme: pack.theme,
    screens: { ...BASE.screens, ...pack.screens },
    overlays: { ...BASE.overlays, ...pack.overlays },
  };
}

export const STYLES: Record<StyleName, StyleKit> = {
  scrapbook: defineStyle(scrapbook),
  plain: defineStyle(plain),
};

export const kitFor = (name: string): StyleKit => STYLES[name as StyleName] ?? STYLES.scrapbook;
