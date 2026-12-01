// Shorts command line (run with tsx): pnpm --filter @trailerforge/shorts short <command> <script.short>
//   check <file>               errors, warnings and the beat sheet (when each line and tag lands, draft timing)
//   timeline <file> [out.json] the timeline the video is drawn from
//   kinds                      every tag kind with its arguments
//   time <file> [--pauses] [--fresh]   times the @voiceover take: Whisper when the model is installed, else the
//                              pauses; saved as <file>.timing.json and used by check, timeline and render
//   get-model [--yes]          downloads the speech model once (asks first)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseScript } from '../src/script/parse';
import { TAGS } from '../src/script/tags';
import { buildTimeline } from '../src/script/timeline';
import { musicPlan } from '../src/sound/mix';
import { getModel, savedVoice, timeVoice } from './voice';

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const [cmd, file, out] = argv.filter((a) => !a.startsWith('--'));
const usage =
  'usage: short check|timeline|time <file.short> [out.json] | short kinds | short get-model [--yes]';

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
if (cmd === 'get-model') {
  await getModel(flags.has('--yes'));
  process.exit(0);
}
if ((cmd !== 'check' && cmd !== 'timeline' && cmd !== 'time') || !file) {
  console.error(usage);
  process.exit(2);
}

const script = parseScript(readFileSync(file, 'utf8'));
for (const e of script.errors) console.error(`${file}:${e.line}:${e.col}: ${e.message}`);
if (script.errors.length) process.exit(1);
if (cmd === 'time') {
  const {
    file: tf,
    voice,
    reused,
  } = await timeVoice(file, script, { pauses: flags.has('--pauses'), fresh: flags.has('--fresh') });
  console.log(
    `${reused ? 'Saved' : 'New'} timing from ${tf.audio} (${tf.method === 'whisper' ? 'Whisper, word by word' : 'the pauses between lines'})\n`,
  );
  voice.report.forEach((r) => {
    const lt = voice.timing[script.lines.findIndex((l) => l.line === r.line)]!;
    const flag = voice.doubtful.includes(r.line) ? '  <- listen again' : '';
    const notes = [
      r.missing.length ? `not heard: ${r.missing.join(' ')}` : '',
      r.extra.length ? `extra: ${r.extra.join(' ')}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    console.log(
      `${lt.start.toFixed(2).padStart(6)}s  line ${String(r.line).padEnd(3)} ${String(Math.round(r.matched * 100)).padStart(3)}%  ${notes}${flag}`,
    );
  });
  console.log(
    `\n${voice.segments.length} piece${voice.segments.length === 1 ? '' : 's'} of the take, pauses over @gap ${script.settings.gap}s cut down`,
  );
  if (tf.method === 'pauses')
    console.log('Tip: `short get-model` installs Whisper for word-by-word timing.');
  process.exit(0);
}
const voice = await savedVoice(file, script);
const tl = voice
  ? buildTimeline(script, voice.timing, { voice: voice.segments })
  : buildTimeline(script);
for (const w of tl.warnings) console.warn(`${file}: warning: ${w}`);

if (cmd === 'timeline') {
  const json = JSON.stringify(tl, null, 2);
  if (out) writeFileSync(out, json);
  else console.log(json);
  process.exit(0);
}

console.log(
  `${tl.title}: ${time(tl.durationInFrames, tl.fps)} (${voice ? 'timed from the voiceover' : `draft timing at ${script.settings.wps} words/s`})${tl.dropFrame !== undefined ? `, drop at ${time(tl.dropFrame, tl.fps)}` : ''}\n`,
);
const rows: { at: number; text: string }[] = [];
const plan = musicPlan(tl);
if (plan && tl.music)
  rows.push({
    at: plan.startFrame,
    text: `♫ music ${tl.music.src}${plan.trimFrames ? ` (from ${(plan.trimFrames / tl.fps).toFixed(1)} s in)` : ''}, ${tl.music.under} dB under speech, ${tl.music.up} dB in the gaps${tl.dropFrame !== undefined && tl.music.drop !== undefined ? `, its drop at ${time(tl.dropFrame, tl.fps)}` : ''}`,
  });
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
