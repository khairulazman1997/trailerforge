import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Egress } from '@trailerforge/core';
import { describe, expect, it } from 'vitest';
import {
  downloadSpeechModel,
  SPEECH_MODEL,
  SpeechConsentRequired,
  speechDownloadDisclosure,
  speechModelDir,
  speechModelReady,
  transcribeWords,
  type SpeechModelManifest,
} from './speech.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

// A tiny manifest whose "files" a fake Egress writes, checking what it was asked for
function fakeModel() {
  const content: Record<string, string> = { 'model.bin': 'weights', 'config.json': '{}' };
  const manifest: SpeechModelManifest = {
    ...SPEECH_MODEL,
    files: Object.entries(content).map(([name, c]) => ({
      name,
      url: `https://example.test/${name}`,
      bytes: c.length,
      sha256: sha(c),
    })),
  };
  const calls: { url: string; purpose: string; sha256: string }[] = [];
  const egress = {
    download: async (url: string, dest: string, o: { purpose: string; sha256: string }) => {
      calls.push({ url, purpose: o.purpose, sha256: o.sha256 });
      await writeFile(dest, content[url.split('/').pop()!]!);
      return { bytes: 0 };
    },
  } as unknown as Egress;
  return { manifest, egress, calls };
}

describe('speech model', () => {
  it('is pinned to exact files on Hugging Face', () => {
    expect(SPEECH_MODEL.files.map((f) => f.name)).toEqual([
      'model.bin',
      'config.json',
      'tokenizer.json',
      'vocabulary.txt',
    ]);
    for (const f of SPEECH_MODEL.files) {
      expect(f.url).toMatch(
        /^https:\/\/huggingface\.co\/Systran\/faster-whisper-base\.en\/resolve\/[0-9a-f]{40}\//,
      );
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    const d = speechDownloadDisclosure();
    expect(d.license).toBe('MIT');
    expect(d.hosts).toContain('huggingface.co');
    expect(d.totalBytes).toBe(147769510);
  });

  it('downloads only with consent, through Egress, and is ready afterwards', async () => {
    const home = await mkdtemp(join(tmpdir(), 'speech-'));
    const { manifest, egress, calls } = fakeModel();
    await expect(
      downloadSpeechModel({ home, egress, consent: false, manifest }),
    ).rejects.toBeInstanceOf(SpeechConsentRequired);
    expect(calls).toHaveLength(0);
    expect(await speechModelReady(home, manifest)).toBe(false);
    await downloadSpeechModel({ home, egress, consent: true, manifest });
    expect(calls.map((c) => c.url)).toEqual(manifest.files.map((f) => f.url));
    expect(calls[0]!.purpose).toMatch(/nothing is uploaded/);
    expect(await speechModelReady(home, manifest)).toBe(true);
    // A second run keeps verified files
    await downloadSpeechModel({ home, egress, consent: true, manifest });
    expect(calls).toHaveLength(2);
    // A file whose size changed is no longer ready (sizes are checked; hashes only when downloading)
    await writeFile(join(speechModelDir(home, manifest), 'model.bin'), 'weights, truncated?');
    expect(await speechModelReady(home, manifest)).toBe(false);
  });
});

describe('transcribeWords', () => {
  it('refuses without the model and reuses a cached result', async () => {
    const home = await mkdtemp(join(tmpdir(), 'speech-'));
    const cacheDir = join(home, 'cache');
    const audio = join(home, 'vo.wav');
    await writeFile(audio, 'not really audio');
    await expect(transcribeWords(audio, { home, cacheDir })).rejects.toThrow(/not downloaded/);

    // Seed the cache the way a real run writes it
    const heard = { duration: 1, words: [{ word: 'Kusu', start: 0.1, end: 0.4, p: 0.9 }] };
    const key = createHash('sha256')
      .update(JSON.stringify([sha('not really audio'), SPEECH_MODEL.id, 1, '']))
      .digest('hex')
      .slice(0, 32);
    const { mkdir } = await import('node:fs/promises');
    await mkdir(cacheDir, { recursive: true });
    await writeFile(join(cacheDir, `speech-${key}.json`), JSON.stringify(heard));
    expect(await transcribeWords(audio, { home, cacheDir })).toEqual({ ...heard, cached: true });
    // A different prompt is a different result
    await expect(transcribeWords(audio, { home, cacheDir, prompt: 'Kusu' })).rejects.toThrow(
      /not downloaded/,
    );
    expect(JSON.parse(await readFile(join(cacheDir, `speech-${key}.json`), 'utf8'))).toEqual(heard);
  });
});
