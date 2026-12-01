// Renders a composition headless: node scripts/render.mjs <compositionId> [out.mp4] [--props file.json] [--still frame]
//   --script file.short  renders the Short composition from a script (draft timing), via `short timeline`
// Uses TFORGE_CHROMIUM (or the Playwright Chromium here) so no browser download is needed.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  return args.splice(i, 2)[1];
};
const propsFile = flag('--props');
const still = flag('--still');
const scriptFile = flag('--script');
const [id = 'Hello', outArg] = args;
let inputProps = propsFile ? JSON.parse(await readFile(propsFile, 'utf8')) : {};
if (scriptFile) {
  const r = spawnSync('pnpm', ['-s', 'short', 'timeline', scriptFile], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
  inputProps = { timeline: JSON.parse(r.stdout) };
}
const browserExecutable =
  [process.env.TFORGE_CHROMIUM, '/opt/pw-browsers/chromium'].find((p) => p && existsSync(p)) ??
  null;
const chromiumOptions = { gl: 'angle' };

const serveUrl = await bundle({ entryPoint: path.join(root, 'src/index.ts') });
const composition = await selectComposition({
  serveUrl,
  id,
  inputProps,
  browserExecutable,
  chromiumOptions,
});
const out = outArg ?? path.join(root, 'out', still ? `${id}.png` : `${id}.mp4`);
await mkdir(path.dirname(out), { recursive: true });
if (still !== undefined) {
  await renderStill({
    composition,
    serveUrl,
    output: out,
    frame: Number(still),
    inputProps,
    browserExecutable,
    chromiumOptions,
  });
} else {
  await renderMedia({
    composition,
    serveUrl,
    outputLocation: out,
    codec: 'h264',
    crf: 18,
    inputProps,
    browserExecutable,
    chromiumOptions,
    concurrency: 2,
  });
}
console.log(out);
