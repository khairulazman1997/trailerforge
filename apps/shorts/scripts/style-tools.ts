// Tools for making a style from reference pictures (the /new-style skill):
//   palette <images…>                       the colours, measured, with suggested token roles
//   fontmatch <crop.png> --text "…" [--fonts a,b]   bundled-or-installed open fonts ranked by how closely they
//                                           draw the lettering in the crop
//   compare <sheet.png> <refs…> --out f.png the references beside a style's contact sheet, to judge by eye
//   new-style <name>                        a new style pack from the template, registered
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { resolveTools } from '@trailerforge/media';
import { chromium } from 'playwright-core';
import { similarity, type Gray } from '../src/style-tools/glyphs';
import { measurePalette } from '../src/style-tools/palette';
import { appRoot } from './stage';

const ffmpeg = () => resolveTools().ffmpeg;

function raw(file: string | Buffer, filter: string, pix: 'rgb24' | 'gray'): Buffer {
  const input = typeof file === 'string' ? file : 'pipe:0';
  const r = spawnSync(
    ffmpeg(),
    [
      '-v',
      'error',
      '-i',
      input,
      '-vf',
      filter,
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-pix_fmt',
      pix,
      'pipe:1',
    ],
    {
      maxBuffer: 64 * 1024 * 1024,
      ...(typeof file === 'string' ? {} : { input: file }),
    },
  );
  if (r.status !== 0)
    throw new Error(
      `cannot read ${typeof file === 'string' ? file : 'image'}: ${r.stderr.toString().trim()}`,
    );
  return r.stdout;
}

export function palette(files: string[]) {
  const parts = files.map((f) => raw(f, 'scale=200:-2', 'rgb24'));
  return measurePalette(Uint8Array.from(Buffer.concat(parts)));
}

// A picture as grey levels, `height` pixels high
function gray(file: string | Buffer, height = 80): Gray {
  const data = raw(file, `scale=-2:${height}`, 'gray');
  return { width: data.length / height, height, data: new Uint8Array(data) };
}

export type FontCandidate = { family: string; dir: string; licence: string; weights: number[] };
const FREE = /^(OFL-1\.1|Apache-2\.0|MIT)$/;

// @fontsource packages installed for the kit (`pnpm --filter @trailerforge/shorts add @fontsource/<name>` adds one)
export function fontCandidates(): FontCandidate[] {
  const roots = [
    path.join(appRoot, 'node_modules/@fontsource'),
    path.join(appRoot, '../../node_modules/@fontsource'),
  ].filter(existsSync);
  const seen = new Map<string, FontCandidate>();
  for (const root of roots)
    for (const name of readdirSync(root)) {
      const dir = path.join(root, name);
      const pkgFile = path.join(dir, 'package.json');
      const files = path.join(dir, 'files');
      if (!existsSync(pkgFile) || !existsSync(files) || seen.has(name)) continue;
      const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as { license?: string };
      const css = existsSync(path.join(dir, 'index.css'))
        ? readFileSync(path.join(dir, 'index.css'), 'utf8')
        : '';
      const family = /font-family:\s*'([^']+)'/.exec(css)?.[1] ?? name;
      const weights = [
        ...new Set(
          readdirSync(files)
            .map((f) => /latin-(\d+)-normal\.woff2$/.exec(f)?.[1])
            .filter(Boolean)
            .map(Number),
        ),
      ].sort((a, b) => a - b);
      seen.set(name, { family, dir, licence: pkg.license ?? 'unknown', weights });
    }
  return [...seen.values()];
}

export async function fontmatch(
  crop: string,
  text: string,
  only?: string[],
): Promise<{ family: string; weight: number; score: number; licence: string }[]> {
  const ref = gray(crop);
  const fonts = fontCandidates().filter(
    (f) => !only || only.some((o) => o.toLowerCase() === f.family.toLowerCase()),
  );
  const refused = fonts.filter((f) => !FREE.test(f.licence));
  for (const f of refused)
    console.warn(`skipping ${f.family}: licence ${f.licence} is not OFL, Apache or MIT`);
  const executablePath = [process.env.TFORGE_CHROMIUM, '/opt/pw-browsers/chromium'].find(
    (p) => p && existsSync(p),
  );
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const out: { family: string; weight: number; score: number; licence: string }[] = [];
  try {
    const page = await browser.newPage({ viewport: { width: 2400, height: 400 } });
    for (const f of fonts.filter((x) => FREE.test(x.licence)))
      for (const w of f.weights.filter((x) => x >= 300 && x <= 900)) {
        // Embedded: a page made with setContent may not load file:// fonts (it silently falls back)
        const woff2 = readdirSync(path.join(f.dir, 'files')).find((nm) =>
          nm.endsWith(`latin-${w}-normal.woff2`),
        )!;
        const file = `data:font/woff2;base64,${readFileSync(path.join(f.dir, 'files', woff2)).toString('base64')}`;
        await page.setContent(
          `<style>@font-face{font-family:T;src:url(${file});font-weight:${w}}body{margin:0;background:#fff}#t{display:inline-block;padding:20px;font:${w} 120px T;color:#000;white-space:pre}</style><div id="t"></div>`,
        );
        await page.evaluate(`document.getElementById('t').textContent = ${JSON.stringify(text)}`);
        await page.evaluate('document.fonts.ready.then(() => document.fonts.check("120px T"))');
        await page.waitForTimeout(50);
        const shot = await page.locator('#t').screenshot();
        out.push({
          family: f.family,
          weight: w,
          score: similarity(ref, gray(shot)),
          licence: f.licence,
        });
      }
  } finally {
    await browser.close();
  }
  return out.sort((a, b) => b.score - a.score);
}

// References, each 1000 px high, then the sheet
export function compare(sheet: string, refs: string[], out: string) {
  const inputs = [...refs, sheet].flatMap((f) => ['-i', f]);
  const n = refs.length + 1;
  const graph = `${Array.from({ length: n }, (_, i) => `[${i}]scale=-2:1000[s${i}]`).join(';')};${Array.from({ length: n }, (_, i) => `[s${i}]`).join('')}hstack=inputs=${n}[o]`;
  const r = spawnSync(
    ffmpeg(),
    [
      '-v',
      'error',
      '-y',
      ...inputs,
      '-filter_complex',
      graph,
      '-map',
      '[o]',
      '-frames:v',
      '1',
      out,
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return out;
}

// A new pack from src/styles/_template, added to names.ts and registry.ts
export function newStyle(name: string) {
  if (!/^[a-z][a-z0-9-]*$/.test(name))
    throw new Error('a style name is lowercase letters, digits and dashes, eg. heritage-poster');
  const dir = path.join(appRoot, 'src/styles', name);
  if (existsSync(dir)) throw new Error(`src/styles/${name} already exists`);
  mkdirSync(dir, { recursive: true });
  const id = name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  const template = readFileSync(path.join(appRoot, 'src/styles/_template/index.tsx'), 'utf8');
  writeFileSync(
    path.join(dir, 'index.tsx'),
    template.replace(/__NAME__/g, name).replace(/__ID__/g, id),
  );
  const namesFile = path.join(appRoot, 'src/styles/names.ts');
  const names = readFileSync(namesFile, 'utf8');
  writeFileSync(
    namesFile,
    names.replace(
      /export const STYLE_NAMES = \[([^\]]*)\] as const;/,
      (_m, list: string) =>
        `export const STYLE_NAMES = [${list.trim().replace(/,$/, '')}, '${name}'] as const;`,
    ),
  );
  const regFile = path.join(appRoot, 'src/styles/registry.ts');
  let reg = readFileSync(regFile, 'utf8');
  reg = reg.replace(
    "import { scrapbook } from './scrapbook';",
    `import { scrapbook } from './scrapbook';\nimport { ${id} } from './${name}';`,
  );
  reg = reg.replace(
    /(export const STYLES: Record<StyleName, StyleKit> = \{[\s\S]*?)(\n\};)/,
    `$1\n  '${name}': defineStyle(${id}),$2`,
  );
  writeFileSync(regFile, reg);
  return path.join(dir, 'index.tsx');
}
