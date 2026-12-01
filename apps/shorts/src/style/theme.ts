// The house style: every colour, font and size the shorts use, in one place, so a restyle is one edit.
import { FONT_DISPLAY, FONT_HEAVY } from '../fonts';

export const theme = {
  font: { text: FONT_HEAVY, display: FONT_DISPLAY },
  colour: {
    // Singapore red, used for callouts (circles, arrows, boxes) and the map's highlight
    red: '#e4002b',
    // Highlighter and emphasised words
    yellow: '#ffd60a',
    white: '#ffffff',
    ink: '#111111',
    paper: '#fbf8f1',
    // Map
    sea: '#a8cfe6',
    land: '#f3ede2',
    landEdge: '#c9bfae',
  },
  // Captions: up to `chunk` words at a time, the one being said marked
  caption: { size: 76, stroke: 16, chunk: 3 },
  hook: { size: 104, stroke: 18 },
  // Cut-outs: white border share of the image width, and the drop shadow
  cutout: { border: 0.035, shadow: '0 24px 48px rgba(0,0,0,0.55)' },
  callout: { width: 14 },
} as const;
