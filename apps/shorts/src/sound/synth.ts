// The sound effects a script can name without a file: the effects package's whoosh, riser, impact and sub-drop,
// plus four short ones for these videos. Deterministic (same samples every run), 48 kHz mono. A file with the
// same name in the script's sfx/ folder wins (scripts/stage.ts).
import { encodeWav, SFX_KINDS, SFX_SPECS, synthSfx, type SfxKind } from '@trailerforge/effects';

export const SAMPLE_RATE = 48_000;
export const SHORT_KINDS = ['pop', 'ding', 'stamp', 'click'] as const;
export type ShortKind = (typeof SHORT_KINDS)[number];
export const GENERATED = [...SFX_KINDS, ...SHORT_KINDS] as const;
export type GeneratedName = (typeof GENERATED)[number];
export const isGenerated = (n: string): n is GeneratedName =>
  (GENERATED as readonly string[]).includes(n);

// Bump when a sound changes, so served copies are regenerated
export const SYNTH_VERSION = 1;

type Spec = { seconds: number; peak: number; db: number };
// Length (s), where the loudest moment is (share of the length) and level (dB) of each
export const SPECS: Record<GeneratedName, Spec> = {
  ...(Object.fromEntries(
    SFX_KINDS.map((k) => [
      k,
      { seconds: SFX_SPECS[k].seconds, peak: SFX_SPECS[k].peakOffset, db: SFX_SPECS[k].gainDb },
    ]),
  ) as Record<SfxKind, Spec>),
  pop: { seconds: 0.25, peak: 0.04, db: -6 },
  ding: { seconds: 1.2, peak: 0.01, db: -9 },
  stamp: { seconds: 0.55, peak: 0.02, db: -2 },
  click: { seconds: 0.08, peak: 0.05, db: -10 },
};

const TAU = Math.PI * 2;

// A decaying sine: `f` Hz, glide to `f2`, decay time constant `tau` seconds
function tone(n: number, f: number, f2: number, tau: number, amp: number): Float32Array {
  const x = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    phase += (TAU * (f + (f2 - f) * Math.min(1, t / (tau * 2)))) / SAMPLE_RATE;
    x[i] = Math.sin(phase) * Math.exp(-t / tau) * amp;
  }
  return x;
}

// Seeded noise burst, one-pole low-passed (`k` close to 1 = darker)
function noise(n: number, seed: number, k: number, tau: number, amp: number): Float32Array {
  let a = seed >>> 0;
  const x = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
    lp = k * lp + (1 - k) * r * 2;
    x[i] = lp * Math.exp(-(i / SAMPLE_RATE) / tau) * amp;
  }
  return x;
}

const mix = (...parts: Float32Array[]) => {
  const out = new Float32Array(Math.max(...parts.map((p) => p.length)));
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i]! += p[i]!;
  return out;
};

// Peak 0.5, like the effects package's sounds, so the levels in SPECS are comparable
function normalise(x: Float32Array): Float32Array {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < x.length; i++) x[i]! *= 0.5 / peak;
  // 3 ms fade in and a short fade at the end: no clicks
  const a = Math.round(0.003 * SAMPLE_RATE);
  for (let i = 0; i < a && i < x.length; i++) x[i]! *= i / a;
  const b = Math.min(x.length, Math.round(0.02 * SAMPLE_RATE));
  for (let i = 0; i < b; i++) x[x.length - 1 - i]! *= i / b;
  return x;
}

export function synth(name: GeneratedName): Float32Array {
  const n = Math.round(SPECS[name].seconds * SAMPLE_RATE);
  switch (name) {
    case 'pop':
      return normalise(mix(tone(n, 620, 240, 0.045, 1), noise(n, 7, 0.4, 0.008, 0.25)));
    case 'ding':
      return normalise(
        mix(
          tone(n, 1320, 1320, 0.32, 1),
          tone(n, 1980, 1980, 0.18, 0.35),
          tone(n, 2640, 2640, 0.09, 0.15),
        ),
      );
    case 'stamp':
      // A thump: a low sine falling fast, a dull knock of noise, a short paper slap on top
      return normalise(
        mix(
          tone(n, 120, 52, 0.09, 1),
          noise(n, 11, 0.85, 0.05, 0.7),
          noise(n, 13, 0.1, 0.012, 0.3),
        ),
      );
    case 'click':
      return normalise(mix(tone(n, 2400, 1800, 0.006, 1), noise(n, 5, 0.2, 0.004, 0.4)));
    default:
      return Float32Array.from(synthSfx(name));
  }
}

// WAV bytes of a generated sound, and the file name it is served under (names carry the synth version)
export const wavOf = (name: GeneratedName) => encodeWav(synth(name), SAMPLE_RATE);
export const generatedFileName = (name: GeneratedName) => `sfx-${name}-v${SYNTH_VERSION}.wav`;
