// Shorts command line (run with tsx): pnpm --filter @trailerforge/shorts short <command> <script.short>
//   check <file>               errors, warnings and the beat sheet (when each line and tag lands, draft timing)
//   timeline <file> [out.json] the timeline the video is drawn from
//   kinds                      every tag kind with its arguments
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseScript } from '../src/script/parse';
import { TAGS } from '../src/script/tags';
import { buildTimeline } from '../src/script/timeline';

const [cmd, file, out] = process.argv.slice(2);
const usage = 'usage: short check|timeline <file.short> [out.json] | short kinds';

const time = (frames: number, fps: number) => {
  const s = frames / fps;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

if (cmd === 'kinds') {
  for (const [kind, spec] of Object.entries(TAGS)) {
    const pos = spec.positional.join(' ');
    const named = Object.keys(spec.args)
      .filter((a) => !(spec.positional as readonly string[]).includes(a))
      .map((a) => `${a}=`)
      .join(' ');
    console.log(
      `[${[kind, pos, named].filter(Boolean).join(' ')}]  (${spec.role})\n    ${spec.doc}\n`,
    );
  }
  process.exit(0);
}
if ((cmd !== 'check' && cmd !== 'timeline') || !file) {
  console.error(usage);
  process.exit(2);
}

const script = parseScript(readFileSync(file, 'utf8'));
for (const e of script.errors) console.error(`${file}:${e.line}:${e.col}: ${e.message}`);
if (script.errors.length) process.exit(1);
const tl = buildTimeline(script);
for (const w of tl.warnings) console.warn(`${file}: warning: ${w}`);

if (cmd === 'timeline') {
  const json = JSON.stringify(tl, null, 2);
  if (out) writeFileSync(out, json);
  else console.log(json);
  process.exit(0);
}

console.log(
  `${tl.title}: ${time(tl.durationInFrames, tl.fps)} (draft timing at ${script.settings.wps} words/s)${tl.dropFrame !== undefined ? `, drop at ${time(tl.dropFrame, tl.fps)}` : ''}\n`,
);
const rows: { at: number; text: string }[] = [];
for (const c of tl.captions)
  rows.push({
    at: c.from,
    text: `   "${c.words.map((w) => (w.emph ? `*${w.text}*` : w.text)).join(' ')}"`,
  });
for (const s of tl.screens)
  rows.push({
    at: s.from,
    text: `▶ ${s.shot ?? s.kind}${s.shot ? '' : ' ' + String(s.args['src'] ?? s.args['place'] ?? s.args['value'] ?? '')}${s.label ? `  | ${s.label.replace('\n', ' / ')}` : ''}  (${((s.to - s.from) / tl.fps).toFixed(1)} s)`,
  });
for (const o of tl.overlays)
  rows.push({
    at: o.from,
    text: `  + ${o.kind} ${String(o.args['src'] ?? o.args['at'] ?? o.args['text'] ?? '')}  (${((o.to - o.from) / tl.fps).toFixed(1)} s)`,
  });
for (const s of tl.sounds) rows.push({ at: s.at, text: `  ♪ ${s.name}` });
const rank = (t: string) =>
  t.startsWith('▶') ? 0 : t.startsWith('  +') ? 1 : t.startsWith('  ♪') ? 2 : 3;
rows.sort((a, b) => a.at - b.at || rank(a.text) - rank(b.text));
for (const r of rows) console.log(`${time(r.at, tl.fps)}  ${r.text}`);
console.log(
  `\n${path.basename(file)}: ${tl.screens.length} screens, ${tl.overlays.length} overlays, ${tl.sounds.length} sounds`,
);
