// Brings a rendered video's sound to the loudness TikTok, Reels and Shorts expect (about -14 LUFS, true peak under
// -1.5 dB): a gentle limiter, then loudnorm measured and applied as one linear gain, copying the picture untouched.
import { spawnSync } from 'node:child_process';
import { renameSync, rmSync } from 'node:fs';
import { resolveTools } from '@trailerforge/media';

export const TARGET = { lufs: -14, truePeak: -1.5, range: 11 } as const;

export type Loudness = { lufs: number; truePeak: number };

type Pass1 = {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
};

export const hasAudio = (file: string) => {
  const r = spawnSync(
    resolveTools().ffprobe,
    [
      '-v',
      'error',
      '-select_streams',
      'a:0',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'csv=p=0',
      file,
    ],
    { encoding: 'utf8' },
  );
  return r.stdout.trim() === 'audio';
};

const loudnorm = `loudnorm=I=${TARGET.lufs}:TP=${TARGET.truePeak}:LRA=${TARGET.range}`;
// Gain first, then a limiter just under the ceiling (sample peaks run a little below true peaks): music with a
// loud drop would otherwise stop short of the target at the peak ceiling
const limiter = `alimiter=limit=${(10 ** ((TARGET.truePeak - 0.5) / 20)).toFixed(3)}:attack=5:release=60:level=false`;
const gained = (db: number) => `volume=${db.toFixed(2)}dB,${limiter}`;

function analyse(file: string, chain: string): (Loudness & { raw: Pass1 }) | null {
  const r = spawnSync(
    resolveTools().ffmpeg,
    [
      '-hide_banner',
      '-nostats',
      '-i',
      file,
      '-vn',
      '-af',
      `${chain}:print_format=json`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' },
  );
  const json = /\{[^{}]*"input_i"[^{}]*\}/.exec(r.stderr)?.[0];
  if (!json) return null;
  const raw = JSON.parse(json) as Pass1;
  const lufs = Number(raw.input_i);
  return Number.isFinite(lufs) ? { lufs, truePeak: Number(raw.input_tp), raw } : null;
}

// How loud a file is as it stands
export const measure = (file: string) => analyse(file, loudnorm);

// Normalises in place; null when there is no sound to measure (a silent video). The limiter takes a little off
// the loudness, so the gain is corrected once after measuring what it leaves.
export function normalizeLoudness(file: string): { before: Loudness; after: Loudness } | null {
  if (!hasAudio(file)) return null;
  const before = measure(file);
  if (!before) return null;
  const first = TARGET.lufs - before.lufs;
  const limited = analyse(file, `${gained(first)},${loudnorm}`);
  const gain = first + (limited ? TARGET.lufs - limited.lufs : 0);
  const tmp = `${file}.norm.mp4`;
  const r = spawnSync(
    resolveTools().ffmpeg,
    [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      '-c:v',
      'copy',
      '-af',
      gained(gain),
      '-c:a',
      'aac',
      '-b:a',
      '256k',
      '-ar',
      '48000',
      '-movflags',
      '+faststart',
      tmp,
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) {
    rmSync(tmp, { force: true });
    throw new Error(`loudness pass failed: ${r.stderr.trim().split('\n').pop()}`);
  }
  renameSync(tmp, file);
  const after = measure(file);
  return {
    before: { lufs: before.lufs, truePeak: before.truePeak },
    after: after ? { lufs: after.lufs, truePeak: after.truePeak } : before,
  };
}
