// Beat tags: what each `[kind ...]` in a script means and which arguments it takes.
//
// A tag is `[kind positional... key=value ... | label]`. Positions are fractions of the frame (0,0 top left,
// 1,1 bottom right), so "0.4,0.6" is a point and "0.1,0.2,0.5,0.3" a box (x, y, width, height). Durations are
// seconds, with or without an "s". A label after `|` is the big text at the top of the screen (" / " breaks a line).
//
// Screens replace what is on screen from their word on; overlays sit on top of the current screen until the end
// of their line (or `for=`); sounds play once at their word.

export type Role = 'screen' | 'overlay' | 'sound' | 'switch';

// `entries`: items separated by semicolons (so values may hold commas), eg. "Area: 0.085 km²; Also: Peak Island"
export type ArgType =
  'string' | 'number' | 'seconds' | 'point' | 'rect' | 'list' | 'entries' | 'colour';

export type ArgSpec = {
  type: ArgType;
  required?: boolean;
  // Allowed values for a string argument
  oneOf?: readonly string[];
  min?: number;
  max?: number;
};

export type TagSpec = {
  role: Role;
  // Positional arguments, in order (each must also be in `args`)
  positional: readonly string[];
  args: Readonly<Record<string, ArgSpec>>;
  // What the kind does, for `short.ts kinds` and the skill's reference
  doc: string;
};

const src: ArgSpec = { type: 'string', required: true };
const scale: ArgSpec = { type: 'number', min: 0.1, max: 8 };
const seconds: ArgSpec = { type: 'seconds', min: 0 };
const fraction: ArgSpec = { type: 'number', min: 0, max: 1 };
// Every tag may carry `for=` (how long it lasts), `sfx=` (a sound on its word) and `credit=` (a source line shown
// small in the corner while it is on screen, eg. credit="Photo: Bob Tan, CC BY-SA 4.0" or credit="Google Earth")
const common = {
  for: seconds,
  sfx: { type: 'string' },
  credit: { type: 'string' },
} satisfies Record<string, ArgSpec>;

export const TAGS = {
  // Screens
  footage: {
    role: 'screen',
    positional: ['src'],
    args: {
      ...common,
      src,
      start: seconds,
      speed: { type: 'number', min: 0.1, max: 4 },
      mode: { type: 'string', oneOf: ['full', 'panel'] },
      cx: fraction,
      zoom: { type: 'point' },
      by: scale,
      still: { type: 'string' },
    },
    doc: 'Game footage (a take code, a shot name or a file in footage/). mode=full crops to 9:16 around cx, panel shows it whole over its blurred self. zoom=x,y by=1.5 pushes in on a point. still=picture stands in until the take is recorded.',
  },
  image: {
    role: 'screen',
    positional: ['src'],
    args: {
      ...common,
      src,
      fit: { type: 'string', oneOf: ['cover', 'contain'] },
      move: { type: 'string', oneOf: ['in', 'out', 'left', 'right', 'up', 'down', 'none'] },
      focus: { type: 'point' },
      by: scale,
    },
    doc: 'A full-screen image (images/ or a @source folder) with a slow move: in, out, left, right, up, down or none, around focus=x,y.',
  },
  screenshot: {
    role: 'screen',
    positional: ['src'],
    args: {
      ...common,
      src,
      mark: { type: 'rect' },
      style: { type: 'string', oneOf: ['highlight', 'box', 'underline'] },
    },
    doc: 'A screenshot (article, wiki page, document) shown on a paper card, zooming to mark=x,y,w,h and sweeping a highlighter (or box, underline) over it.',
  },
  split: {
    role: 'screen',
    positional: ['a', 'b'],
    args: { ...common, a: src, b: src, dir: { type: 'string', oneOf: ['v', 'h'] } },
    doc: 'Two sources on one screen, eg. split footage:badang-hero image:badang-stone.jpg. dir=v stacks them (default), h side by side.',
  },
  montage: {
    role: 'screen',
    positional: ['items'],
    args: { ...common, items: { type: 'list', required: true } },
    doc: 'Quick-fire images, eg. montage a.jpg,b.jpg,c.jpg: one per word from here.',
  },
  map: {
    role: 'screen',
    positional: ['place'],
    args: {
      ...common,
      place: src,
      to: { type: 'string' },
      pins: { type: 'list' },
      route: { type: 'list' },
      fill: { type: 'list' },
    },
    doc: 'A map on place, flying to=place, with pins=a,b, a route=a,b,c drawn on and fill=countries or islands, eg. [map southeast-asia to=singapore fill=singapore]. Places are in src/maps/places.ts.',
  },
  facts: {
    role: 'screen',
    positional: ['items'],
    args: {
      ...common,
      items: { type: 'entries', required: true },
      photo: { type: 'string' },
      photo2: { type: 'string' },
    },
    doc: 'A profile page: label/value facts popping in one by one as they are said, eg. [facts "Area: 0.085 km²; Also known as: Pulau Tembakul; Find it: 5.6 km south of the city" photo=aerial.jpg | Kusu Island]. Up to two photos.',
  },
  timeline: {
    role: 'screen',
    positional: ['items'],
    args: { ...common, items: { type: 'entries', required: true } },
    doc: 'Dated events on a line, each lighting up in turn as it is said, eg. [timeline "1923: Temple built; 1975: Ferry service; 2022: Fire and rebuilding"].',
  },
  stat: {
    role: 'screen',
    positional: ['value'],
    args: {
      ...common,
      value: { type: 'number', required: true },
      from: { type: 'number' },
      unit: { type: 'string' },
      decimals: { type: 'number', min: 0, max: 4 },
    },
    doc: 'A big number counting up from=0 to value, with a unit; the label says what it is.',
  },
  bars: {
    role: 'screen',
    positional: ['items'],
    args: { ...common, items: { type: 'list', required: true }, unit: { type: 'string' } },
    doc: 'Comparison bars, eg. bars "Singapore 728,Kusu 0.085" unit=km² (name then number in each item).',
  },
  colour: {
    role: 'screen',
    positional: ['value'],
    args: { ...common, value: { type: 'colour', required: true } },
    doc: 'A plain background colour (#rrggbb), eg. under a title.',
  },
  end: {
    role: 'screen',
    positional: [],
    args: { ...common, logo: { type: 'string' }, title: { type: 'string' } },
    doc: 'The end card: a logo=image or a title=name, the label as the call to action (eg. [end title=Majulah | Play the Prologue free / on Steam]). Usually on a line of its own with for=4.',
  },
  // Overlays
  date: {
    role: 'overlay',
    positional: ['text'],
    args: { ...common, text: src, at: { type: 'point' } },
    doc: 'A date stamped on the screen, eg. [date "1923"] or [date "14th century" at=0.7,0.3].',
  },
  cutout: {
    role: 'overlay',
    positional: ['src'],
    args: {
      ...common,
      src,
      at: { type: 'point' },
      size: { type: 'number', min: 0.05, max: 1.5 },
      tilt: { type: 'number', min: -45, max: 45 },
    },
    doc: 'An image popping in over the screen with a white outline and drop shadow, at=x,y, size (share of the width), tilt in degrees.',
  },
  zoom: {
    role: 'overlay',
    positional: ['at'],
    args: { ...common, at: { type: 'point', required: true }, by: scale },
    doc: 'A punch-in on a point of the current screen (by=1.6), held until the overlay ends.',
  },
  circle: {
    role: 'overlay',
    positional: ['at'],
    args: {
      ...common,
      at: { type: 'point', required: true },
      r: { type: 'number', min: 0.01, max: 0.5 },
    },
    doc: 'A hand-drawn red circle around at=x,y with radius r (share of the width).',
  },
  arrow: {
    role: 'overlay',
    positional: ['at'],
    args: { ...common, at: { type: 'point', required: true }, from: { type: 'point' } },
    doc: 'A red arrow pointing at x,y, drawn from from=x,y (default: from the upper right).',
  },
  box: {
    role: 'overlay',
    positional: ['rect'],
    args: { ...common, rect: { type: 'rect', required: true } },
    doc: 'A red box around x,y,w,h.',
  },
  label: {
    role: 'overlay',
    positional: ['text'],
    args: { ...common, text: src, at: { type: 'point' } },
    doc: 'A small tag of text at=x,y, eg. label "Kusu Island" at=0.6,0.4.',
  },
  freeze: {
    role: 'overlay',
    positional: [],
    args: { ...common },
    doc: 'Freezes the footage and drains its colour while the overlay lasts (pair it with circle, arrow or label).',
  },
  // Sounds
  sfx: {
    role: 'sound',
    positional: ['name'],
    args: { ...common, name: src, gain: { type: 'number', min: -40, max: 12 } },
    doc: 'A sound effect on the word: whoosh, pop, impact, riser, ding, or a file in sfx/.',
  },
  // Style switches
  style: {
    role: 'switch',
    positional: ['name'],
    args: { name: src },
    doc: 'Switches the look from this word on, eg. [style plain] for a stretch of real photos in a scrapbook video.',
  },
} as const satisfies Record<string, TagSpec>;

export type Kind = keyof typeof TAGS;
export type Point = readonly [number, number];
export type Rect = readonly [number, number, number, number];
export type ArgValue = string | number | Point | Rect | readonly string[];

export const isKind = (k: string): k is Kind => Object.hasOwn(TAGS, k);
