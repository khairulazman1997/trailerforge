// Word timings of a voiceover through the sidecar's `speech.words` (faster-whisper on the CPU, offline).
// The model is pinned (revision, size, sha256 per file) and downloaded once, with consent, through Egress.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFileAtomic, type Egress } from '@trailerforge/core';
import { resolveTools } from '@trailerforge/media';
import { z } from 'zod';
import { callSidecar, type SidecarCommand } from './sidecar.js';

export interface SpeechModelFile {
  name: string;
  url: string;
  bytes: number;
  sha256: string;
}

export interface SpeechModelManifest {
  id: string;
  title: string;
  license: string;
  source: string;
  files: SpeechModelFile[];
  servedFrom: string[];
}

const REPO = 'Systran/faster-whisper-base.en';
const REVISION = '3d3d5dee26484f91867d81cb899cfcf72b96be6c';
const hf = (file: string) => `https://huggingface.co/${REPO}/resolve/${REVISION}/${file}`;

// Whisper base.en converted for CTranslate2 (MIT, OpenAI weights); pinned 2026-12-01. English only:
// fast on a CPU, and word timings are what matter (the script supplies the spelling).
export const SPEECH_MODEL: SpeechModelManifest = {
  id: 'whisper-base-en',
  title: 'Whisper base.en (faster-whisper)',
  license: 'MIT',
  source: `${REPO}@${REVISION.slice(0, 7)}`,
  files: [
    {
      name: 'model.bin',
      url: hf('model.bin'),
      bytes: 145216508,
      sha256: '2a166925539a16005f14ff328359f9b9adb9dc4fb631bb3b227526862e93e2ef',
    },
    {
      name: 'config.json',
      url: hf('config.json'),
      bytes: 2227,
      sha256: 'f3bc3821e9fc76a27bae538e11ae5b677dcdd352b4600429ce7951d398569aeb',
    },
    {
      name: 'tokenizer.json',
      url: hf('tokenizer.json'),
      bytes: 2128466,
      sha256: '929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df',
    },
    {
      name: 'vocabulary.txt',
      url: hf('vocabulary.txt'),
      bytes: 422309,
      sha256: 'ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf',
    },
  ],
  // Hugging Face redirects large files to its CDN
  servedFrom: ['cas-bridge.xethub.hf.co', 'us.aws.cdn.hf.co'],
};

export const speechModelDir = (home: string, m: Pick<SpeechModelManifest, 'id'> = SPEECH_MODEL) =>
  join(home, 'models', m.id);

const VERIFIED = 'verified.json';

export async function speechModelReady(
  home: string,
  m: SpeechModelManifest = SPEECH_MODEL,
): Promise<boolean> {
  const dir = speechModelDir(home, m);
  try {
    const verified = JSON.parse(await readFile(join(dir, VERIFIED), 'utf8')) as Record<
      string,
      string
    >;
    for (const f of m.files) {
      if (verified[f.name] !== f.sha256) return false;
      if ((await stat(join(dir, f.name))).size !== f.bytes) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export class SpeechConsentRequired extends Error {
  constructor() {
    super('downloading the speech model needs an explicit yes');
    this.name = 'SpeechConsentRequired';
  }
}

export function speechDownloadDisclosure(m: SpeechModelManifest = SPEECH_MODEL) {
  return {
    title: m.title,
    license: m.license,
    source: m.source,
    hosts: [...new Set([...m.files.map((f) => new URL(f.url).host), ...m.servedFrom])],
    totalBytes: m.files.reduce((n, f) => n + f.bytes, 0),
    sends: 'Nothing about you or your videos: this only downloads the model, once.',
    afterwards: 'Voiceovers are timed on this computer; the audio never leaves it.',
  };
}

const sha256Of = (path: string) =>
  new Promise<string>((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(path)
      .on('data', (c) => h.update(c))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });

// One-time download; each file kept only with its pinned size and sha256, the marker written last
export async function downloadSpeechModel(o: {
  home: string;
  egress: Egress;
  consent: boolean;
  manifest?: SpeechModelManifest;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}): Promise<string> {
  if (o.consent !== true) throw new SpeechConsentRequired();
  const m = o.manifest ?? SPEECH_MODEL;
  const dir = speechModelDir(o.home, m);
  await mkdir(dir, { recursive: true });
  const total = m.files.reduce((n, f) => n + f.bytes, 0);
  let done = 0;
  for (const f of m.files) {
    const dest = join(dir, f.name);
    const have = await stat(dest).catch(() => null);
    if (!have || have.size !== f.bytes || (await sha256Of(dest)) !== f.sha256) {
      await o.egress.download(f.url, dest, {
        purpose: `Download the speech model for timing voiceovers (${m.title}, ${m.license}): one time, nothing is uploaded`,
        expectedBytes: f.bytes,
        sha256: f.sha256,
        ...(o.signal ? { signal: o.signal } : {}),
        onProgress: (b) => o.onProgress?.((done + b) / total),
      });
    }
    done += f.bytes;
    o.onProgress?.(done / total);
  }
  await writeFileAtomic(
    join(dir, VERIFIED),
    `${JSON.stringify(Object.fromEntries(m.files.map((f) => [f.name, f.sha256])))}\n`,
  );
  return dir;
}

export const HeardWords = z.strictObject({
  duration: z.number().nonnegative(),
  words: z.array(
    z.strictObject({ word: z.string(), start: z.number(), end: z.number(), p: z.number() }),
  ),
});
export type HeardWords = z.infer<typeof HeardWords>;

// Bumped when the sidecar's decoding changes, so cached results are not reused
export const SPEECH_VERSION = 1;

// Every word in the take with its time. Cached in `cacheDir` by the audio's hash, the model and the prompt.
export async function transcribeWords(
  path: string,
  o: {
    home: string;
    cacheDir: string;
    prompt?: string;
    command?: SidecarCommand;
    signal?: AbortSignal;
    onProgress?: (f: number) => void;
  },
): Promise<HeardWords & { cached: boolean }> {
  const audioHash = await sha256Of(path);
  const key = createHash('sha256')
    .update(JSON.stringify([audioHash, SPEECH_MODEL.id, SPEECH_VERSION, o.prompt ?? '']))
    .digest('hex')
    .slice(0, 32);
  const file = join(o.cacheDir, `speech-${key}.json`);
  const hit = await readFile(file, 'utf8').catch(() => null);
  if (hit) {
    const parsed = HeardWords.safeParse(JSON.parse(hit));
    if (parsed.success) return { ...parsed.data, cached: true };
  }
  const modelDir = speechModelDir(o.home);
  if (!(await speechModelReady(o.home))) throw new Error('the speech model is not downloaded yet');
  const raw = await callSidecar(
    'speech.words',
    { path, modelDir, ffmpeg: resolveTools().ffmpeg, ...(o.prompt ? { prompt: o.prompt } : {}) },
    {
      ...(o.command ? { command: o.command } : {}),
      ...(o.signal ? { signal: o.signal } : {}),
      ...(o.onProgress ? { onProgress: o.onProgress } : {}),
    },
  );
  const heard = HeardWords.parse(raw);
  await mkdir(o.cacheDir, { recursive: true });
  await writeFileAtomic(file, `${JSON.stringify(heard)}\n`);
  return { ...heard, cached: false };
}
