// Node side of voiceover timing: finds the take, asks Whisper (or the pauses) when each word is said, and
// keeps the result next to the script as `<script>.timing.json`, valid while the take's bytes are the same.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import {
  downloadSpeechModel,
  speechDownloadDisclosure,
  speechModelReady,
  transcribeWords,
} from '@trailerforge/analysis';
import { Egress } from '@trailerforge/core';
import { resolveTools } from '@trailerforge/media';
import type { Script } from '../src/script/parse';
import { timeFromHeard, type HeardWord, type VoiceTiming } from '../src/voice/align';
import { heardFromPauses, spansFromSilencedetect } from '../src/voice/pauses';

export const appHome = () => process.env.TFORGE_HOME ?? path.join(homedir(), '.trailerforge');

export type TimingFile = {
  audio: string;
  sha256: string;
  method: 'whisper' | 'pauses';
  heard: HeardWord[];
};

export const timingPath = (scriptFile: string) => `${scriptFile}.timing.json`;
export const voicePath = (scriptFile: string, script: Script) =>
  script.settings.voiceover
    ? path.resolve(path.dirname(scriptFile), script.settings.voiceover)
    : null;

const sha256 = (file: string) =>
  new Promise<string>((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(file)
      .on('data', (c) => h.update(c))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });

function probeDuration(file: string): number {
  const r = spawnSync(
    resolveTools().ffprobe,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  );
  const d = Number(r.stdout.trim());
  if (!Number.isFinite(d)) throw new Error(`cannot read ${file}: ${r.stderr.trim()}`);
  return d;
}

function heardByPauses(file: string, script: Script): HeardWord[] {
  const noise = process.env.VO_NOISE ?? '-35dB';
  const minPause = Number(process.env.VO_MIN_PAUSE ?? '0.3');
  const r = spawnSync(
    resolveTools().ffmpeg,
    [
      '-hide_banner',
      '-nostats',
      '-i',
      file,
      '-af',
      `silencedetect=noise=${noise}:d=${minPause}`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`FFmpeg could not read ${file}`);
  return heardFromPauses(script, spansFromSilencedetect(r.stderr, probeDuration(file)));
}

// Asks before the one-time model download (or takes --yes), then downloads through Egress
export async function getModel(yes: boolean): Promise<void> {
  const home = appHome();
  if (await speechModelReady(home)) {
    console.log('The speech model is already installed.');
    return;
  }
  const d = speechDownloadDisclosure();
  console.log(
    `${d.title} (${d.license}, ${d.source}): ${(d.totalBytes / 1e6).toFixed(0)} MB from ${d.hosts.join(', ')}.\n${d.sends}\n${d.afterwards}`,
  );
  let ok = yes;
  if (!ok) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    ok = /^y(es)?$/i.test((await rl.question('Download it now? [y/N] ')).trim());
    rl.close();
  }
  if (!ok) return;
  const egress = new Egress({ logFile: path.join(home, 'logs', 'egress.jsonl') });
  let last = -1;
  await downloadSpeechModel({
    home,
    egress,
    consent: true,
    onProgress: (f) => {
      const pct = Math.floor(f * 100);
      if (pct !== last && pct % 10 === 0) console.log(`  ${pct}%`);
      last = pct;
    },
  });
  console.log('Installed.');
}

// Times the take (or reuses the saved timing while the take is unchanged)
export async function timeVoice(
  scriptFile: string,
  script: Script,
  o: { pauses?: boolean; fresh?: boolean } = {},
): Promise<{ file: TimingFile; voice: VoiceTiming; reused: boolean }> {
  const audio = voicePath(scriptFile, script);
  if (!audio) throw new Error('the script has no @voiceover');
  if (!existsSync(audio))
    throw new Error(`no voiceover at ${audio} (record it, or fix @voiceover)`);
  const sha = await sha256(audio);
  const saved = timingPath(scriptFile);
  const want = o.pauses ? 'pauses' : undefined;
  if (!o.fresh && existsSync(saved)) {
    const f = JSON.parse(readFileSync(saved, 'utf8')) as TimingFile;
    if (f.sha256 === sha && (!want || f.method === want))
      return { file: f, voice: timeFromHeard(script, f.heard), reused: true };
  }
  const home = appHome();
  let file: TimingFile;
  if (!o.pauses && (await speechModelReady(home))) {
    const prompt = script.lines.flatMap((l) => l.words.map((w) => w.text)).join(' ');
    const r = await transcribeWords(audio, {
      home,
      cacheDir: path.join(home, 'cache', 'speech'),
      prompt,
    });
    file = { audio: path.basename(audio), sha256: sha, method: 'whisper', heard: r.words };
  } else {
    file = {
      audio: path.basename(audio),
      sha256: sha,
      method: 'pauses',
      heard: heardByPauses(audio, script),
    };
  }
  writeFileSync(saved, `${JSON.stringify(file, null, 1)}\n`);
  return { file, voice: timeFromHeard(script, file.heard), reused: false };
}

// The saved timing, if it still belongs to the take on disk
export async function savedVoice(scriptFile: string, script: Script): Promise<VoiceTiming | null> {
  const audio = voicePath(scriptFile, script);
  const saved = timingPath(scriptFile);
  if (!audio || !existsSync(audio) || !existsSync(saved)) return null;
  const f = JSON.parse(readFileSync(saved, 'utf8')) as TimingFile;
  if (f.sha256 !== (await sha256(audio))) {
    console.warn(
      `warning: ${path.basename(audio)} changed since it was timed: run \`short time\` again (using the draft timing)`,
    );
    return null;
  }
  return timeFromHeard(script, f.heard);
}
