// Shorts command line (run with tsx): pnpm --filter @trailerforge/shorts short <command> <script.short>
//   check <file>               errors, warnings and the beat sheet (when each line and tag lands, draft timing)
//   timeline <file> [out.json] the timeline the video is drawn from
//   kinds                      every tag kind with its arguments
//   time <file> [--pauses] [--fresh]   times the @voiceover take: Whisper when the model is installed, else the
//                              pauses; saved as <file>.timing.json and used by check, timeline and render
//   get-model [--yes]          downloads the speech model once (asks first)
//   new <folder>               a new video: <folder>/<name>.short from a template, credits.md, images/, sfx/, vo/
//   grab <url> --find "text" [--out file.png]   screenshots a real page as a phone shows it, scrolled to the text,
//                              and prints the [screenshot … mark=…] tag for it
//   read <file>                the voiceover script to read out: the spoken lines only, numbered
//   palette <images…>          a look's colours, measured from reference pictures, with suggested roles
//   fontmatch <crop.png> --text "the words in it" [--fonts "A,B"]   installed open fonts ranked by likeness
//   compare <sheet.png> <refs…> --out <file.png>   references beside a contact sheet
//   new-style <name>           a new style pack from the template, registered
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseScript } from '../src/script/parse';
import { TAGS } from '../src/script/tags';
import { buildTimeline } from '../src/script/timeline';
import { musicPlan } from '../src/sound/mix';
import { fromCaller } from './caller';
import { grab } from './grab';
import { compare, fontmatch, newStyle, palette } from './style-tools';
import { getModel, savedVoice, timeVoice } from './voice';

const NEW_SCRIPT = `# {title}: a short. Check it with: short check, look with: frames, render with: render
@title {title}
@style scrapbook
@voiceover vo/{slug}.wav
# @music music/track.mp3 drop=12.0
# @source game = ../../../Assets/Art/Sprites

[colour #1d3557 | {title}] The hook: one surprising line in under two seconds.
[colour #264653] The second line pays it off.
^[colour #7f5539] The drop lands here.
[end for=3 title=Majulah | Play the Prologue free / on Steam]
`;

const argv = process.argv.slice(2);
// Options with a value (--find "text") come out first
const values: Record<string, string> = {};
for (const name of ['--find', '--out', '--text', '--fonts']) {
  const i = argv.indexOf(name);
  if (i >= 0) values[name] = argv.splice(i, 2)[1] ?? '';
}
if (values['--out']) values['--out'] = fromCaller(values['--out']);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const positional = argv.filter((a) => !a.startsWith('--'));
// Every argument after the command is a path (relative to where the command was run), except a style's name
if (!['kinds', 'new-style', 'get-model'].includes(positional[0] ?? ''))
  for (let k = 1; k < positional.length; k++) positional[k] = fromCaller(positional[k]!);
const [cmd, file, out] = positional;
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
if (cmd === 'new') {
  if (!file) throw new Error('usage: short new <folder>');
  const slug = path.basename(path.resolve(file));
  const target = path.join(file, `${slug}.short`);
  if (existsSync(target)) throw new Error(`${target} already exists`);
  for (const d of ['images', 'sfx', 'vo']) mkdirSync(path.join(file, d), { recursive: true });
  writeFileSync(
    target,
    NEW_SCRIPT.replace(/\{title\}/g, slug.replace(/-/g, ' ')).replace(/\{slug\}/g, slug),
  );
  writeFileSync(
    path.join(file, 'credits.md'),
    `# Sources and credits: ${slug}\n\n| What | Source | Licence / note |\n| --- | --- | --- |\n`,
  );
  console.log(`${target}\n${path.join(file, 'credits.md')}`);
  process.exit(0);
}
if (cmd === 'grab') {
  if (!file || !values['--find'])
    throw new Error('usage: short grab <url> --find "text on the page" [--out images/page.png]');
  const out =
    values['--out'] ??
    path.join('images', `${new URL(file).pathname.split('/').filter(Boolean).pop() ?? 'page'}.png`);
  const g = await grab(file, values['--find'], out);
  console.log(`found: "${g.found}"`);
  console.log(
    `[screenshot ${g.file.split(path.sep).join('/')} mark=${g.mark.join(',')} credit="${new URL(file).hostname}"]`,
  );
  process.exit(0);
}
if (cmd === 'read') {
  if (!file) throw new Error('usage: short read <file.short>');
  const s = parseScript(readFileSync(file, 'utf8'));
  console.log(
    `${s.settings.title}: read each line, pause about half a second, then the next. Say the line again if you trip; the last take is used.\n`,
  );
  s.lines
    .filter((l) => l.words.length)
    .forEach((l, k) =>
      console.log(`${String(k + 1).padStart(2)}. ${l.words.map((w) => w.text).join(' ')}`),
    );
  process.exit(0);
}
if (cmd === 'palette') {
  const files = positional.slice(1);
  if (!files.length) throw new Error('usage: short palette <image> [more images]');
  const p = palette(files);
  for (const sw of p.swatches.filter((x) => x.share >= 0.005))
    console.log(
      `${sw.hex}  ${(sw.share * 100).toFixed(1).padStart(5)}%  light ${sw.light.toFixed(2)}  sat ${sw.sat.toFixed(2)}`,
    );
  console.log(
    `\nsuggested: ${Object.entries(p.roles)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}`,
  );
  process.exit(0);
}
if (cmd === 'fontmatch') {
  if (!file || !values['--text'])
    throw new Error(
      'usage: short fontmatch <crop.png> --text "the words in the crop" [--fonts "A,B"]',
    );
  const ranked = await fontmatch(
    file,
    values['--text'],
    values['--fonts']?.split(',').map((x) => x.trim()),
  );
  for (const r of ranked.slice(0, 10))
    console.log(`${r.score.toFixed(3)}  ${r.family} ${r.weight}  (${r.licence})`);
  if (!ranked.length)
    console.log(
      'no installed open-licence fonts to try: pnpm --filter @trailerforge/shorts add @fontsource/<name>',
    );
  process.exit(0);
}
if (cmd === 'compare') {
  const files = positional.slice(1);
  if (files.length < 2 || !values['--out'])
    throw new Error('usage: short compare <sheet.png> <ref…> --out <file.png>');
  console.log(compare(files[0]!, files.slice(1), values['--out']));
  process.exit(0);
}
if (cmd === 'new-style') {
  if (!file) throw new Error('usage: short new-style <name>');
  console.log(newStyle(file));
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
