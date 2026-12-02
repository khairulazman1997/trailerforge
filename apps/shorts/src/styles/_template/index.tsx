// __NAME__: a style pack made from reference pictures (/new-style). Say what the look is and where it came from.
//
// A pack sets theme tokens and overrides only the kit parts that must look different; everything else comes
// from the base kit (src/styles/base.tsx), which already reads these tokens:
//   colours: accent (stats, bars, map fill), highlight (screenshot marker), callout (circles, boxes, arrows)
//   fonts:   title (screen titles), text (captions, labels) — bundled families only (src/styles/names.ts)
// Parts a pack can replace (see src/styles/contract.tsx, and the scrapbook pack for full examples):
//   screens:  footage image screenshot split montage map stat bars colour end facts timeline
//   overlays: cutout zoom circle arrow box label freeze date
//   Caption, zoomFrames
// Check with: frames examples/every-tag.short --style __NAME__ (every tag must look right).
import { BASE } from '../base';
import type { StylePack } from '../contract';

export const __ID__: StylePack = {
  name: '__NAME__',
  theme: {
    colours: { accent: '#e4002b', highlight: '#ffe14d', callout: '#e4002b' },
    fonts: { title: 'Montserrat', text: 'Montserrat' },
  },
  screens: { ...BASE.screens },
};
