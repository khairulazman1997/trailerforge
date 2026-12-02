// Changes the settings of one tag in a script's text, leaving everything else as written: used by drag-to-place
// in the Studio. The tag is found by its line and the column of its `[`; a setting already there is replaced in
// place (by name, or as the positional value it was given as), a new one is added before the tag's `| label`.
import { TAGS, isKind } from '../script/tags';

type Span = { start: number; end: number; text: string; key?: string };

// Tokens of a tag body with their spans, up to an unquoted `|`
function spans(body: string): { tokens: Span[]; labelAt: number } {
  const tokens: Span[] = [];
  let i = 0;
  while (i < body.length) {
    const c = body[i]!;
    if (c === '|') return { tokens, labelAt: i };
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const start = i;
    let quoted = false;
    while (i < body.length && (quoted || (!/\s/.test(body[i]!) && body[i] !== '|'))) {
      if (body[i] === '"') quoted = !quoted;
      i++;
    }
    const text = body.slice(start, i);
    const eq = /^([A-Za-z]\w*)=/.exec(text);
    tokens.push(eq ? { start, end: i, text, key: eq[1]! } : { start, end: i, text });
  }
  return { tokens, labelAt: body.length };
}

export type EditError = { error: string };

// Settings drag-to-place may write, and the form their values must have
const VALUE = {
  point: /^-?\d*\.?\d+,-?\d*\.?\d+$/,
  rect: /^-?\d*\.?\d+(,-?\d*\.?\d+){3}$/,
  number: /^-?\d*\.?\d+$/,
};
export const EDITABLE: Record<string, keyof typeof VALUE> = {
  at: 'point',
  from: 'point',
  focus: 'point',
  zoom: 'point',
  rect: 'rect',
  mark: 'rect',
  size: 'number',
  tilt: 'number',
  r: 'number',
  by: 'number',
  cx: 'number',
};

export function setTagArgs(
  source: string,
  line: number,
  col: number,
  set: Record<string, string>,
): string | EditError {
  for (const [k, v] of Object.entries(set)) {
    const form = EDITABLE[k];
    if (!form) return { error: `${k} cannot be set by dragging` };
    if (!VALUE[form].test(v)) return { error: `${k}=${v} is not a ${form}` };
  }
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const raw = lines[line - 1];
  if (raw === undefined) return { error: `there is no line ${line}` };
  const open = col - 1;
  if (raw[open] !== '[')
    return { error: `line ${line} has no tag at column ${col} (was the script edited?)` };
  let close = open + 1;
  let quoted = false;
  while (close < raw.length && (quoted || raw[close] !== ']')) {
    if (raw[close] === '"') quoted = !quoted;
    close++;
  }
  if (close >= raw.length) return { error: `the tag on line ${line} is not closed` };
  let body = raw.slice(open + 1, close);
  const { tokens } = spans(body);
  const kind = tokens[0]?.text ?? '';
  const positional: readonly string[] = isKind(kind) ? TAGS[kind].positional : [];
  // Replace from the end so earlier spans stay valid; new settings go after the last token
  const edits: { start: number; end: number; text: string }[] = [];
  const added: string[] = [];
  for (const [k, v] of Object.entries(set)) {
    const named = tokens.find((t) => t.key === k);
    if (named) {
      edits.push({ start: named.start, end: named.end, text: `${k}=${v}` });
      continue;
    }
    const p = positional.indexOf(k);
    const plain = tokens.slice(1).filter((t) => t.key === undefined);
    if (p >= 0 && plain[p]) edits.push({ start: plain[p]!.start, end: plain[p]!.end, text: v });
    else added.push(`${k}=${v}`);
  }
  const lastEnd = tokens.at(-1)?.end ?? body.length;
  if (added.length) edits.push({ start: lastEnd, end: lastEnd, text: ` ${added.join(' ')}` });
  for (const e of edits.sort((a, b) => b.start - a.start))
    body = body.slice(0, e.start) + e.text + body.slice(e.end);
  lines[line - 1] = raw.slice(0, open + 1) + body + raw.slice(close);
  return lines.join(nl);
}

// A value as the script writes it: at most 3 decimals, no trailing zeros
export const num = (v: number) => String(Math.round(v * 1000) / 1000);
export const point = (x: number, y: number) => `${num(x)},${num(y)}`;
