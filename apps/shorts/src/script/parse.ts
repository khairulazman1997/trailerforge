// Parses a short's script (`*.short`): one spoken line per line, beat tags in square brackets on the words they
// land on. Pure and browser-safe; every problem is collected with its line and column instead of thrown.
//
//   # comment
//   @title Kusu Island                     settings: title, voiceover, music, wps (words a second), gap (pause s)
//   @source cards = ../Majulah3D/Assets/Art/Sprites/Cards     a folder images can come from (cards/badang.png)
//   @shot skyline = footage TF-5PD62 start=0.3                 a reusable tag: [skyline] or [skyline | Label]
//   [skyline | Kusu Island] Or the giant *turtle*              a screen tag, its label, an emphasised word
//   that saw two sailors [cutout cards/kusu.png tilt=-4] shipwrecked at sea,
//   ^[map singapore to=kusu] It turned itself into an island.  ^ lands the music's drop on this line
//   [end for=4]                                                a line of tags only is a silent beat
import { DEFAULT_STYLE, FONT_FAMILIES, isStyleName, STYLE_NAMES } from '../styles/names';
import { findPlace, nearPlaces } from '../maps/places';
import { TAGS, isKind, type ArgSpec, type ArgValue, type Kind, type TagSpec } from './tags';

export type ScriptError = { line: number; col: number; message: string };

export type Tag = {
  kind: Kind;
  args: Readonly<Record<string, ArgValue>>;
  label?: string;
  // The @shot name the tag came from, if any
  shot?: string;
  line: number;
  col: number;
};

export type Word = { text: string; emph: boolean };

export type ScriptLine = {
  line: number;
  drop: boolean;
  words: Word[];
  // Each tag with the index of the word it lands on (words.length = after the last word)
  tags: { tag: Tag; at: number }[];
};

export type Settings = {
  title: string;
  voiceover?: string;
  // @music file drop=14.2 under=-22 up=-10: the track, where its drop is in the file (seconds), and its level (dB)
  // under speech and in the gaps
  music?: string;
  musicOptions: { drop?: number; under: number; up: number };
  // Draft pace, used until the voiceover is timed
  wps: number;
  gap: number;
  // The look (@style), and per-video tweaks of its colours and fonts (@colour accent=#e4002b, @font title=Anton)
  style: string;
  colours: Record<string, string>;
  fonts: Record<string, string>;
};

export type Script = {
  settings: Settings;
  sources: Record<string, string>;
  shots: Record<string, Tag>;
  lines: ScriptLine[];
  errors: ScriptError[];
};

const SETTINGS = [
  'title',
  'voiceover',
  'music',
  'wps',
  'gap',
  'source',
  'shot',
  'style',
  'colour',
  'font',
] as const;

type Token = { text: string; key?: string; col: number };

// Splits a tag body into tokens (double quotes keep spaces) and the label after the first unquoted `|`
export function tokenize(
  body: string,
  col0: number,
): { tokens: Token[]; label?: string; error?: string } {
  const tokens: Token[] = [];
  let cur = '';
  let key: string | undefined;
  let start = -1;
  let quoted = false;
  let had = false;
  const flush = () => {
    if (had)
      tokens.push(
        key === undefined
          ? { text: cur, col: col0 + start }
          : { text: cur, key, col: col0 + start },
      );
    cur = '';
    key = undefined;
    start = -1;
    had = false;
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c === '"') quoted = false;
      else cur += c;
      continue;
    }
    if (c === '|') {
      flush();
      const label = body
        .slice(i + 1)
        .trim()
        .replace(/^"(.*)"$/s, '$1')
        .replace(/\s+\/\s+/g, '\n');
      return label ? { tokens, label } : { tokens };
    }
    if (/\s/.test(c)) {
      flush();
      continue;
    }
    if (start < 0) start = i;
    had = true;
    if (c === '"') quoted = true;
    else if (c === '=' && key === undefined && cur.length > 0) {
      key = cur;
      cur = '';
    } else cur += c;
  }
  if (quoted) return { tokens, error: 'a quote is not closed' };
  flush();
  return { tokens };
}

const numberRe = /^-?(\d+\.?\d*|\.\d+)$/;

type Converted = { ok: true; value: ArgValue } | { ok: false; message: string };

function convert(name: string, spec: ArgSpec, raw: string): Converted {
  const num = (x: string) => (numberRe.test(x.trim()) ? Number(x) : NaN);
  const fail = (message: string): Converted => ({ ok: false, message });
  const ok = (value: ArgValue): Converted => ({ ok: true, value });
  switch (spec.type) {
    case 'number':
    case 'seconds': {
      const n = num(spec.type === 'seconds' ? raw.replace(/s$/, '') : raw);
      if (Number.isNaN(n))
        return fail(
          `${name} must be a number${spec.type === 'seconds' ? ' of seconds' : ''}, not "${raw}"`,
        );
      if (spec.min !== undefined && n < spec.min)
        return fail(`${name} must be at least ${spec.min}`);
      if (spec.max !== undefined && n > spec.max)
        return fail(`${name} must be at most ${spec.max}`);
      return ok(n);
    }
    case 'point':
    case 'rect': {
      const want = spec.type === 'point' ? 2 : 4;
      const parts = raw.split(',').map(num);
      if (parts.length !== want || parts.some(Number.isNaN))
        return fail(
          `${name} must be ${spec.type === 'point' ? 'x,y' : 'x,y,w,h'} (fractions of the frame), not "${raw}"`,
        );
      if (parts.some((p) => p < -0.5 || p > 1.5))
        return fail(`${name} is off the frame: use fractions from 0 to 1`);
      return ok(parts as unknown as ArgValue);
    }
    case 'list':
    case 'entries': {
      const items = raw
        .split(spec.type === 'list' && !raw.includes(';') ? ',' : ';')
        .map((x) => x.trim())
        .filter(Boolean);
      return items.length ? ok(items) : fail(`${name} is empty`);
    }
    case 'colour':
      return /^#[0-9a-fA-F]{6}$/.test(raw)
        ? ok(raw.toLowerCase())
        : fail(`${name} must be a colour like #c8102e`);
    case 'string':
      if (spec.oneOf && !spec.oneOf.includes(raw))
        return fail(`${name} must be one of ${spec.oneOf.join(', ')}, not "${raw}"`);
      return ok(raw);
  }
}

// Builds a tag's arguments from its tokens (the first token, the kind, already removed)
function buildArgs(
  kind: Kind,
  tokens: Token[],
  base: Readonly<Record<string, ArgValue>>,
  err: (col: number, m: string) => void,
): Record<string, ArgValue> | null {
  const spec: TagSpec = TAGS[kind];
  const args: Record<string, ArgValue> = { ...base };
  let pos = 0;
  let ok = true;
  const bad = new Set<string>();
  for (const t of tokens) {
    let name: string;
    if (t.key !== undefined) name = t.key;
    else {
      const p = spec.positional[pos++];
      if (p === undefined) {
        err(
          t.col,
          `${kind} takes ${spec.positional.length || 'no'} plain value${spec.positional.length === 1 ? '' : 's'}: "${t.text}" needs a name (name=value)`,
        );
        ok = false;
        continue;
      }
      name = p;
    }
    const a = spec.args[name];
    if (!a) {
      err(t.col, `${kind} has no "${name}" (it takes ${Object.keys(spec.args).join(', ')})`);
      ok = false;
      continue;
    }
    const v = convert(name, a, t.text);
    if (!v.ok) {
      err(t.col, v.message);
      bad.add(name);
      ok = false;
      continue;
    }
    args[name] = v.value;
  }
  for (const [name, a] of Object.entries(spec.args)) {
    if (a.required && args[name] === undefined && !bad.has(name)) {
      err(-1, `${kind} needs ${spec.positional.includes(name) ? name : `${name}=…`}`);
      ok = false;
    }
  }
  return ok ? args : null;
}

export function parseScript(text: string): Script {
  const settings: Settings = {
    title: 'Untitled',
    musicOptions: { under: -22, up: -10 },
    wps: 2.8,
    gap: 0.35,
    style: DEFAULT_STYLE,
    colours: {},
    fonts: {},
  };
  const sources: Record<string, string> = {};
  const shotDefs: Record<string, { kind: Kind; args: Record<string, ArgValue>; label?: string }> =
    {};
  const shots: Record<string, Tag> = {};
  const lines: ScriptLine[] = [];
  const errors: ScriptError[] = [];
  let dropLine = 0;

  const rows = text.replace(/\r\n?/g, '\n').split('\n');
  rows.forEach((raw, i) => {
    const n = i + 1;
    const err = (col: number, message: string) =>
      errors.push({ line: n, col: col < 0 ? 1 : col + 1, message });
    const s = raw.trim();
    if (!s || s.startsWith('#')) return;
    const indent = raw.length - raw.trimStart().length;

    // A tag body (kind or @shot name first) → a Tag, or null with errors reported
    const makeTag = (tokens: Token[], label: string | undefined, col: number): Tag | null => {
      const [first, ...rest] = tokens;
      if (!first) {
        err(col, 'empty tag');
        return null;
      }
      const def = shotDefs[first.text];
      if (def) {
        if (rest.some((t) => t.key === undefined)) {
          err(col, `[${first.text}] is a @shot: add name=value settings only`);
          return null;
        }
        const args = buildArgs(def.kind, rest, def.args, err);
        if (!args) return null;
        const lab = label ?? def.label;
        return {
          kind: def.kind,
          args,
          shot: first.text,
          line: n,
          col: col + 1,
          ...(lab ? { label: lab } : {}),
        };
      }
      if (!isKind(first.text)) {
        err(
          first.col,
          `"${first.text}" is not a tag kind or a @shot (kinds: ${Object.keys(TAGS).join(', ')})`,
        );
        return null;
      }
      const args = buildArgs(first.text, rest, {}, err);
      if (!args) return null;
      if (first.text === 'map') {
        // Every place the map names must be known (src/maps/places.ts)
        let bad = false;
        for (const key of ['place', 'to', 'pins', 'route', 'fill']) {
          const v = args[key];
          for (const name of Array.isArray(v) ? v : v === undefined ? [] : [v])
            if (typeof name === 'string' && !findPlace(name)) {
              err(
                first.col,
                `no place "${name}" on the map (did you mean ${nearPlaces(name).join(', ')}? places are in src/maps/places.ts)`,
              );
              bad = true;
            }
        }
        if (bad) return null;
      }
      if (first.text === 'style' && !isStyleName(String(args['name']))) {
        err(first.col, `no style "${String(args['name'])}" (styles: ${STYLE_NAMES.join(', ')})`);
        return null;
      }
      if (label && TAGS[first.text].role !== 'screen')
        err(col, `only screen tags take a | label, not ${first.text}`);
      return { kind: first.text, args, line: n, col: col + 1, ...(label ? { label } : {}) };
    };

    if (s.startsWith('@')) {
      const m = /^@(\w+)\s*(.*)$/.exec(s);
      const name = m?.[1] ?? '';
      const value = (m?.[2] ?? '').trim();
      if (!(SETTINGS as readonly string[]).includes(name)) {
        err(
          indent,
          `unknown setting @${name} (settings: ${SETTINGS.map((x) => '@' + x).join(', ')})`,
        );
        return;
      }
      if (name === 'source' || name === 'shot') {
        const eq = /^([\w-]+)\s*=\s*(.+)$/.exec(value);
        if (!eq) {
          err(
            indent,
            `@${name} needs a name and a value: @${name} name = ${name === 'source' ? 'folder' : 'kind args'}`,
          );
          return;
        }
        const [, key, body] = eq as unknown as [string, string, string];
        if (name === 'source') {
          sources[key] = body.trim();
          return;
        }
        if (isKind(key)) {
          err(indent, `"${key}" is a tag kind: give the @shot another name`);
          return;
        }
        const t = tokenize(body, indent + raw.trimStart().indexOf(body));
        if (t.error) return err(indent, t.error);
        const tag = makeTag(t.tokens, t.label, indent);
        if (!tag) return;
        if (TAGS[tag.kind].role !== 'screen')
          return err(indent, '@shot must be a screen (footage, image, map…)');
        shotDefs[key] = {
          kind: tag.kind,
          args: { ...tag.args },
          ...(tag.label ? { label: tag.label } : {}),
        };
        shots[key] = tag;
        return;
      }
      if (!value) return err(indent, `@${name} needs a value`);
      if (name === 'style') {
        if (!isStyleName(value))
          return err(indent, `no style "${value}" (styles: ${STYLE_NAMES.join(', ')})`);
        settings.style = value;
        return;
      }
      if (name === 'colour' || name === 'font') {
        const t = tokenize(value, indent);
        for (const tok of t.tokens) {
          if (tok.key === undefined) {
            err(
              tok.col,
              `@${name} takes name=value, eg. ${name === 'colour' ? '@colour accent=#e4002b' : '@font title="DM Serif Display"'}`,
            );
            continue;
          }
          if (name === 'colour') {
            if (!/^#[0-9a-fA-F]{6}$/.test(tok.text))
              err(tok.col, `${tok.key} must be a colour like #e4002b`);
            else settings.colours[tok.key] = tok.text.toLowerCase();
          } else if (!(FONT_FAMILIES as readonly string[]).includes(tok.text))
            err(tok.col, `font "${tok.text}" is not bundled (fonts: ${FONT_FAMILIES.join(', ')})`);
          else settings.fonts[tok.key] = tok.text;
        }
        return;
      }
      if (name === 'wps' || name === 'gap') {
        const v = Number(value.replace(/s$/, ''));
        if (!Number.isFinite(v) || v <= 0 || v > (name === 'wps' ? 8 : 3))
          return err(indent, `@${name} must be a number above 0`);
        settings[name] = v;
        return;
      }
      if (name === 'music') {
        const t = tokenize(value, indent);
        const file = t.tokens.find((x) => x.key === undefined);
        if (!file) return err(indent, '@music needs a file: @music theme.mp3 drop=14.2');
        settings.music = file.text;
        for (const tok of t.tokens.filter((x) => x.key !== undefined)) {
          const v = Number(tok.text.replace(/s$|dB$/i, ''));
          if (!Number.isFinite(v)) err(tok.col, `${tok.key} must be a number, not "${tok.text}"`);
          else if (tok.key === 'drop' && v >= 0) settings.musicOptions.drop = v;
          else if (tok.key === 'under' && v <= 0 && v >= -60) settings.musicOptions.under = v;
          else if (tok.key === 'up' && v <= 6 && v >= -40) settings.musicOptions.up = v;
          else
            err(
              tok.col,
              `@music takes drop= (seconds, 0 or more), under= and up= (dB, negative), not ${tok.key}=${tok.text}`,
            );
        }
        if (settings.musicOptions.under > settings.musicOptions.up)
          err(indent, '@music under= must be lower than up=');
        return;
      }
      settings[name as 'title' | 'voiceover'] = value;
      return;
    }

    // A spoken line: words and tags
    const line: ScriptLine = { line: n, drop: false, words: [], tags: [] };
    let pos = indent;
    if (raw[pos] === '^') {
      line.drop = true;
      if (dropLine) err(pos, `the drop is already on line ${dropLine}`);
      else dropLine = n;
      pos++;
    }
    let emph = false;
    let word = '';
    let wordEmph = false;
    const endWord = () => {
      const t = word.replace(/\*/g, '');
      if (t) line.words.push({ text: t, emph: wordEmph });
      word = '';
      wordEmph = false;
    };
    while (pos < raw.length) {
      const c = raw[pos]!;
      if (c === '[') {
        endWord();
        let j = pos + 1;
        let q = false;
        while (j < raw.length && (q || raw[j] !== ']')) {
          if (raw[j] === '"') q = !q;
          j++;
        }
        if (j >= raw.length) {
          err(pos, 'a [ is not closed');
          return;
        }
        const t = tokenize(raw.slice(pos + 1, j), pos + 1);
        if (t.error) err(pos, t.error);
        else {
          const tag = makeTag(t.tokens, t.label, pos);
          if (tag) line.tags.push({ tag, at: line.words.length });
        }
        pos = j + 1;
        continue;
      }
      if (c === ']') {
        err(pos, 'a ] without its [');
        pos++;
        continue;
      }
      if (/\s/.test(c)) {
        endWord();
        pos++;
        continue;
      }
      if (c === '*') {
        emph = !emph;
        if (emph) wordEmph = true;
      } else if (emph) wordEmph = true;
      word += c;
      pos++;
    }
    endWord();
    if (emph) err(raw.length - 1, 'a *emphasis* is not closed');
    if (line.words.length === 0 && line.tags.length === 0) return;
    lines.push(line);
  });

  const first = lines[0];
  if (!first) errors.push({ line: 1, col: 1, message: 'the script has no lines' });
  else {
    const opening = first.tags.find((t) => t.at === 0 && TAGS[t.tag.kind].role === 'screen');
    if (!opening)
      errors.push({
        line: first.line,
        col: 1,
        message: 'the first line must start with a screen tag (footage, image, map…)',
      });
  }
  return { settings, sources, shots, lines, errors };
}
