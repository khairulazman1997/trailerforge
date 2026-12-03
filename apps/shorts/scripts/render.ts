// Rendering commands (run with tsx), Chromium from TFORGE_CHROMIUM or the Playwright copy:
//   render <file.short> [out.mp4] [--style name] [--still frame] [--range a-b] [--gl swangle|angle]
//   render <CompositionId> [out] [--still frame]                   any other composition (Hello, StyleFrames…)
//   frames <file.short> [sheet.png] [--style name]                 a contact sheet: every screen at its middle,
//                                                                  with its line and kind, to check a style
//   studio <file.short>                                            the Studio with this script and the grid,
//                                                                  re-staged whenever the script is saved
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, watch, writeFileSync } from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { resolveTools } from '@trailerforge/media';
import { fromCaller } from './caller';
import { normalizeLoudness } from './loudness';
import { startEditServer } from './edit-server';
import { appRoot, stage } from './stage';

const argv = process.argv.slice(2);
const opt = (name: string) => {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv.splice(i, 2)[1];
};
const style = opt('--style');
const still = opt('--still');
// Frames a-b only (a quick check of one moment)
const range = opt('--range')?.split('-').map(Number) as [number, number] | undefined;
// Chromium's GL backend
const gl = (opt('--gl') ?? 'angle') as 'swangle' | 'angle' | 'egl' | 'swiftshader';
// One tab by default: with two, some frames of a map flight came out as repeated tiles (stills were fine)
const concurrency = Number(process.env.TFORGE_SHORTS_CONCURRENCY ?? 1);
const [cmd, rawTarget, rawOut] = argv;
// A script or output path may be relative to where the command was run; a composition id is not a path
const target = rawTarget?.endsWith('.short') ? fromCaller(rawTarget) : rawTarget;
const outArg = rawOut && fromCaller(rawOut);
const browserExecutable =
  [process.env.TFORGE_CHROMIUM, '/opt/pw-browsers/chromium'].find((p) => p && existsSync(p)) ??
  null;
const chromiumOptions = { gl };

async function staged(file: string) {
  const s = await stage(file, style ? { style } : {});
  for (const w of s.timeline.warnings) console.warn(`warning: ${w}`);
  for (const m of s.missing) console.warn(`warning: no file for "${m}" (drawn as a placeholder)`);
  console.log(
    `${s.timeline.title}: ${(s.timeline.durationInFrames / s.timeline.fps).toFixed(1)} s, ${s.timed ? 'timed from the voiceover' : 'draft timing'}, style ${style ?? s.timeline.style}`,
  );
  return s;
}

async function main() {
  if (cmd === 'studio') {
    if (!target) throw new Error('usage: studio <file.short>');
    let editUrl = '';
    const write = async () => {
      try {
        const s = await staged(target);
        Object.assign(s.timeline, { editUrl });
        mkdirSync(path.join(appRoot, 'public/local/studio'), { recursive: true });
        writeFileSync(
          path.join(appRoot, 'public/local/studio/timeline.json'),
          JSON.stringify(s.timeline),
        );
      } catch (e) {
        console.error((e as Error).message);
      }
    };
    // Drag-to-place writes into the script through a helper on this computer only
    editUrl = (await startEditServer(path.resolve(target), write)).url;
    await write();
    let timer: NodeJS.Timeout | undefined;
    watch(target, () => {
      clearTimeout(timer);
      timer = setTimeout(() => void write(), 200);
    });
    console.log(
      'Open the "Studio" composition and turn on grid in its props: drag the handles to place things (saved into the script), click elsewhere to copy x,y.',
    );
    spawn('npx', ['remotion', 'studio', 'src/index.ts'], {
      cwd: appRoot,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    return;
  }
  if (!target || !['render', 'frames'].includes(cmd ?? ''))
    throw new Error('usage: render|frames|studio <file.short | CompositionId> …');
  const isScript = target.endsWith('.short');
  const s = isScript ? await staged(target) : null;
  const inputProps = s ? { timeline: s.timeline, grid: false } : {};
  const id = s ? 'Short' : target;
  const serveUrl = await bundle({ entryPoint: path.join(appRoot, 'src/index.ts') });
  const composition = await selectComposition({
    serveUrl,
    id,
    inputProps,
    browserExecutable,
    chromiumOptions,
  });
  const base = s ? path.basename(target, '.short') : id;

  if (cmd === 'frames') {
    if (!s) throw new Error('frames needs a .short script');
    const dir = path.join(appRoot, 'out', `${base}-frames`);
    mkdirSync(dir, { recursive: true });
    // Each screen at its middle, then each overlay at its middle (where it is fully in)
    const shots = [
      ...s.timeline.screens.map((b) => ({
        frame: Math.round((b.from + b.to) / 2),
        what: `line ${b.line} ${b.shot ?? b.kind}`,
      })),
      ...s.timeline.overlays.map((b) => ({
        frame: Math.round((b.from + b.to) / 2),
        what: `line ${b.line} + ${b.kind}`,
      })),
    ].map((x, k) => ({ ...x, k, label: `${k + 1} ${x.what}` }));
    for (const x of shots) {
      await renderStill({
        composition,
        serveUrl,
        output: path.join(dir, `${String(x.k).padStart(3, '0')}.png`),
        frame: x.frame,
        inputProps,
        browserExecutable,
        chromiumOptions,
        scale: 0.4,
      });
    }
    // Grid of 6 across, each labelled
    const sheet =
      outArg ?? path.join(appRoot, 'out', `${base}-${style ?? s.timeline.style}-sheet.png`);
    const cols = Math.min(6, shots.length);
    const ins = shots.flatMap((x) => ['-i', path.join(dir, `${String(x.k).padStart(3, '0')}.png`)]);
    const lab = shots
      .map(
        (x, i) =>
          `[${i}]drawbox=y=0:w=iw:h=40:color=black@0.7:t=fill,drawtext=text='${x.label.replace(/[':]/g, ' ')}':x=10:y=8:fontsize=24:fontcolor=white[l${i}]`,
      )
      .join(';');
    const rows = Math.ceil(shots.length / cols);
    const pad = Array.from(
      { length: rows * cols - shots.length },
      (_, i) => `color=black:s=432x768:d=1[p${i}]`,
    ).join(';');
    const all = [
      ...shots.map((_, i) => `[l${i}]`),
      ...Array.from({ length: rows * cols - shots.length }, (_, i) => `[p${i}]`),
    ];
    const layout = all.map((_, i) => `${(i % cols) * 432}_${Math.floor(i / cols) * 768}`).join('|');
    const graph = `${lab}${pad ? ';' + pad : ''};${all.join('')}xstack=inputs=${all.length}:layout=${layout}[out]`;
    const r = spawnSync(
      resolveTools().ffmpeg,
      [
        '-v',
        'error',
        '-y',
        ...ins,
        '-filter_complex',
        graph,
        '-map',
        '[out]',
        '-frames:v',
        '1',
        sheet,
      ],
      { encoding: 'utf8' },
    );
    if (r.status !== 0) throw new Error(r.stderr);
    console.log(sheet);
    return;
  }

  const out =
    outArg ??
    path.join(appRoot, 'out', still !== undefined ? `${base}-${still}.png` : `${base}.mp4`);
  mkdirSync(path.dirname(out), { recursive: true });
  if (still !== undefined)
    await renderStill({
      composition,
      serveUrl,
      output: out,
      frame: Number(still),
      inputProps,
      browserExecutable,
      chromiumOptions,
    });
  else
    await renderMedia({
      composition,
      serveUrl,
      outputLocation: out,
      codec: 'h264',
      crf: 18,
      inputProps,
      browserExecutable,
      chromiumOptions,
      concurrency,
      ...(range ? { frameRange: range } : {}),
    });
  if (still === undefined) {
    const l = normalizeLoudness(out);
    if (l)
      console.log(
        `loudness ${l.before.lufs.toFixed(1)} → ${l.after.lufs.toFixed(1)} LUFS, true peak ${l.after.truePeak.toFixed(1)} dB`,
      );
    else console.log('no sound in this video');
  }
  console.log(out);
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
