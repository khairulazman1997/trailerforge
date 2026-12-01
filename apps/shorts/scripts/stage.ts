// Gets a script ready to draw: parses it, times it (the saved voiceover timing, else the draft), finds every
// picture and take it names, and serves them (and the voiceover) to the renderer from public/local/.
//
// A name is looked up as written, then with the usual extensions, next to the script, in footage/ and images/
// beside it and in every @source folder ("cards/kusu.png" = the kusu.png in the folder @source cards names).
// A take code (TF-5PD62 or a shot spec name) finds its newest take: <code>_takeNN.mp4|mov, or Previews/ copies.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTools } from '@trailerforge/media';
import { parseScript, type Script } from '../src/script/parse';
import { buildTimeline, type Beat, type ShortTimeline } from '../src/script/timeline';
import { mediaName, type MediaInfo, type MediaMap } from '../src/styles/media-ref';
import { generatedFileName, isGenerated, SPECS, wavOf } from '../src/sound/synth';
import { savedVoice } from './voice';

export const appRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(appRoot, 'public');

const VIDEO = ['.mp4', '.mov', '.webm', '.mkv', '.m4v'];
const IMAGE = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];
const AUDIO = ['.wav', '.mp3', '.m4a', '.ogg', '.flac', '.aac'];

// Which arguments of which tags name files
const MEDIA_ARGS: Record<string, string[]> = {
  footage: ['src', 'still'],
  image: ['src'],
  screenshot: ['src'],
  split: ['a', 'b'],
  montage: ['items'],
  end: ['logo'],
  cutout: ['src'],
  facts: ['photo', 'photo2'],
};

export function mediaRefs(beats: Beat[]): string[] {
  const out = new Set<string>();
  for (const b of beats)
    for (const key of MEDIA_ARGS[b.kind] ?? []) {
      const v = b.args[key];
      for (const x of Array.isArray(v) ? v : [v])
        if (typeof x === 'string' && x) out.add(mediaName(x));
    }
  return [...out];
}

function newestTake(dir: string, code: string): string | null {
  if (!existsSync(dir)) return null;
  const re = new RegExp(
    `^${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_take(\\d+)\\.(mp4|mov|webm)$`,
    'i',
  );
  const takes = readdirSync(dir)
    .map((f) => ({ f, m: re.exec(f) }))
    .filter((x) => x.m)
    .sort(
      (a, b) => Number(b.m![1]) - Number(a.m![1]) || (a.m![2]!.toLowerCase() === 'mp4' ? -1 : 1),
    );
  return takes[0] ? path.join(dir, takes[0].f) : null;
}

// A music track or sound effect: as written (next to the script), else in sfx/, music/ or audio/ beside it or in a
// @source folder, with or without an extension
export function findAudio(
  name: string,
  scriptDir: string,
  sources: Record<string, string>,
): string | null {
  const roots = [
    scriptDir,
    ...['sfx', 'music', 'audio'].map((d) => path.join(scriptDir, d)),
    ...Object.values(sources).map((s) => path.resolve(scriptDir, s)),
  ];
  const bases = path.isAbsolute(name) ? [name] : roots.map((r) => path.join(r, name));
  for (const b of bases) {
    if (existsSync(b) && statSync(b).isFile()) return b;
    for (const ext of AUDIO) if (existsSync(b + ext)) return b + ext;
  }
  return null;
}

export function findMedia(
  name: string,
  scriptDir: string,
  sources: Record<string, string>,
): string | null {
  const roots = [
    scriptDir,
    path.join(scriptDir, 'footage'),
    path.join(scriptDir, 'images'),
    ...Object.values(sources).map((s) => path.resolve(scriptDir, s)),
  ];
  const slash = name.indexOf('/');
  const prefixed =
    slash > 0 && sources[name.slice(0, slash)]
      ? [path.resolve(scriptDir, sources[name.slice(0, slash)]!, name.slice(slash + 1))]
      : [];
  const bases = [
    ...prefixed,
    ...(path.isAbsolute(name) ? [name] : roots.map((r) => path.join(r, name))),
  ];
  for (const b of bases) {
    if (existsSync(b) && statSync(b).isFile()) return b;
    for (const ext of [...VIDEO, ...IMAGE]) if (existsSync(b + ext)) return b + ext;
  }
  if (!/[/\\.]/.test(name))
    for (const r of roots) {
      const t = newestTake(r, name) ?? newestTake(path.join(r, 'Previews'), name);
      if (t) return t;
    }
  return null;
}

function probe(file: string): Omit<MediaInfo, 'src'> {
  const ext = path.extname(file).toLowerCase();
  const kind = VIDEO.includes(ext) ? 'video' : 'image';
  const r = spawnSync(
    resolveTools().ffprobe,
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height:format=duration',
      '-of',
      'json',
      file,
    ],
    { encoding: 'utf8' },
  );
  try {
    const j = JSON.parse(r.stdout) as {
      streams?: { width?: number; height?: number }[];
      format?: { duration?: string };
    };
    const s = j.streams?.[0] ?? {};
    const d = Number(j.format?.duration);
    return {
      kind,
      width: s.width ?? 1000,
      height: s.height ?? 1000,
      ...(kind === 'video' && Number.isFinite(d) ? { duration: d } : {}),
    };
  } catch {
    return { kind, width: 1000, height: 1000 };
  }
}

// Serves a file from public/local/<dir>/, named by its path, size and age (a hard link when possible, so big
// takes are not copied)
export function serve(file: string, dir: string): string {
  const st = statSync(file);
  const id = createHash('sha256')
    .update(`${path.resolve(file)}|${st.size}|${st.mtimeMs}`)
    .digest('hex')
    .slice(0, 16);
  const rel = `local/${dir}/${id}${path.extname(file).toLowerCase()}`;
  const dest = path.join(PUBLIC, rel);
  if (!existsSync(dest)) {
    mkdirSync(path.dirname(dest), { recursive: true });
    try {
      linkSync(file, dest);
    } catch {
      copyFileSync(file, dest);
    }
  }
  return rel;
}

export type Staged = {
  script: Script;
  timeline: ShortTimeline & { media: MediaMap };
  timed: boolean;
  missing: string[];
};

export async function stage(scriptFile: string, o: { style?: string } = {}): Promise<Staged> {
  const script = parseScript(readFileSync(scriptFile, 'utf8'));
  if (script.errors.length) {
    const msg = script.errors
      .map((e) => `${scriptFile}:${e.line}:${e.col}: ${e.message}`)
      .join('\n');
    throw new Error(msg);
  }
  if (o.style) script.settings.style = o.style;
  const voice = await savedVoice(scriptFile, script);
  const tl = voice
    ? buildTimeline(script, voice.timing, { voice: voice.segments })
    : buildTimeline(script);
  if (o.style) for (const b of [...tl.screens, ...tl.overlays, ...tl.captions]) b.style = o.style;
  const dir = path.dirname(path.resolve(scriptFile));
  const media: MediaMap = {};
  const missing: string[] = [];
  for (const name of mediaRefs([...tl.screens, ...tl.overlays])) {
    const file = findMedia(name, dir, script.sources);
    if (!file) {
      missing.push(name);
      continue;
    }
    media[name] = { src: serve(file, 'media'), ...probe(file) };
  }
  if (tl.music) {
    const file = findAudio(tl.music.src, dir, script.sources);
    if (file) tl.music.src = serve(file, 'music');
    else {
      missing.push(`music ${tl.music.src}`);
      delete tl.music;
    }
  }
  // Sound effects: the user's file of that name, else the generated one (written once per synth version)
  const sfx: NonNullable<ShortTimeline['sfx']> = {};
  for (const name of new Set(tl.sounds.map((x) => x.name))) {
    const file = findAudio(name, dir, script.sources);
    if (file) sfx[name] = { src: serve(file, 'sfx'), lead: 0, db: 0 };
    else if (isGenerated(name)) {
      const rel = `local/sfx/${generatedFileName(name)}`;
      const dest = path.join(PUBLIC, rel);
      if (!existsSync(dest)) {
        mkdirSync(path.dirname(dest), { recursive: true });
        writeFileSync(dest, wavOf(name));
      }
      sfx[name] = {
        src: rel,
        lead: Math.round(SPECS[name].peak * SPECS[name].seconds * tl.fps),
        db: SPECS[name].db,
      };
    } else missing.push(`sound ${name}`);
  }
  tl.sfx = sfx;
  if (tl.voiceover) {
    const file = path.resolve(dir, tl.voiceover.src);
    if (existsSync(file)) tl.voiceover.src = serve(file, 'voice');
    else delete tl.voiceover;
  }
  return { script, timeline: { ...tl, media }, timed: voice !== null, missing };
}
