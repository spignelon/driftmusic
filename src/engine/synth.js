// Instruments made from arithmetic instead of recordings. Each returns a bank
// shaped like a sampled one: {key: [{layer, cents, buffer, offset}]}.
import { stream } from "./random.js";

export const PEAK = 0.7;
const TAU = 2 * Math.PI;
const hertz = key => 440 * 2 ** ((key - 69) / 12);

export function computed(ctx, seconds, wave) {
  const length = Math.round(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = wave(i / ctx.sampleRate, i);
  const peak = data.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
  for (let i = 0; i < length; i++) data[i] *= PEAK / peak;
  return { buffer, offset: 0 };
}

const keyed = (ctx, low, high, seconds, waveFor, step = 3) => {
  const bank = {};
  for (let key = low; key <= high; key += step) bank[key] = [{ layer: 0.5, cents: 0, ...computed(ctx, seconds, waveFor(hertz(key))) }];
  return bank;
};

// Sum of harmonics, stopping below 9 kHz so high notes do not alias.
const additive = (hz, amplitude, most = 24) => {
  const parts = [];
  for (let h = 1; h <= most && h * hz < 9000; h++) if (amplitude(h)) parts.push([TAU * h * hz, amplitude(h)]);
  return t => {
    let sum = 0;
    for (const [w, a] of parts) sum += a * Math.sin(w * t);
    return sum;
  };
};
const saw = h => 1 / h;
const square = h => (h % 2 ? 1 / h : 0);

function tanpura(hz) {
  // The curved bridge makes each overtone bloom a little later than the one below.
  const parts = [];
  for (let h = 1; h <= 24 && h * hz < 8000; h++) parts.push({ h, w: TAU * h * hz, a: h ** -0.7 });
  return t => {
    let sum = 0;
    for (const { h, w, a } of parts) {
      const bloom = 0.3 + 0.7 * Math.exp(-(((t - 0.06 * h) / (0.4 + 0.04 * h)) ** 2));
      sum += a * bloom * Math.exp(-t / (3.2 / (1 + 0.06 * h))) * Math.sin(w * t);
    }
    return sum;
  };
}

function kit(ctx, voices) {
  return Object.fromEntries(Object.entries(voices).map(([name, [seconds, wave]]) =>
    [name, [{ layer: 0.5, cents: 0, ...computed(ctx, seconds, wave) }]]));
}

function electronicDrums(ctx) {
  const rng = stream(11, "edrums");
  let phase = 0, low = 0;
  return kit(ctx, {
    boom: [0.4, t => {
      phase += (TAU * (48 + 110 * Math.exp(-t / 0.03))) / ctx.sampleRate;
      return Math.sin(phase) * Math.exp(-t / 0.16);
    }],
    snare: [0.3, t => {
      low += 0.5 * (rng.gauss(0, 1) - low);
      return low * Math.exp(-t / 0.09) + 0.5 * Math.sin(TAU * 200 * t) * Math.exp(-t / 0.04);
    }],
    hat: [0.08, t => {
      const noise = rng.gauss(0, 1), high = noise - low;
      low += 0.6 * high;
      return high * Math.exp(-t / 0.018);
    }],
  });
}

function chipDrums(ctx) {
  const rng = stream(12, "chip");
  let phase = 0, held = 0;
  const noise = (every, decay) => (t, i) => {
    if (i % every === 0) held = rng.random() < 0.5 ? -1 : 1;
    return held * Math.exp(-t / decay);
  };
  return kit(ctx, {
    boom: [0.15, t => {
      phase += (50 + 200 * Math.exp(-t / 0.02)) / ctx.sampleRate;
      return (phase % 1 < 0.5 ? 1 : -1) * Math.exp(-t / 0.05);
    }],
    snare: [0.14, noise(6, 0.035)],
    hat: [0.04, noise(1, 0.01)],
  });
}

// instrument name -> function that builds its bank
export const SYNTHS = {
  sub: ctx => keyed(ctx, 31, 51, 4, hz => {
    const wave = additive(hz, h => [0, 1, 0.22][h] ?? 0, 2);
    return t => wave(t) * Math.exp(-t / 2.5);
  }, 2),
  pad: ctx => keyed(ctx, 51, 72, 4, hz => {
    const soft = h => 1 / h ** 1.5;
    const a = additive(hz * 0.996, soft, 10), b = additive(hz * 1.004, soft, 10);
    return t => a(t) + b(t);
  }),
  arp: ctx => keyed(ctx, 60, 81, 1.2, hz => {
    const wave = additive(hz, square, 11);
    return t => wave(t) * Math.exp(-t / 0.22);
  }),
  sbass: ctx => keyed(ctx, 30, 51, 1.5, hz => {
    const wave = additive(hz, saw, 14);
    return t => wave(t) * Math.exp(-t / 0.7);
  }),
  synlead: ctx => keyed(ctx, 63, 87, 3, hz => {
    const parts = [];
    for (let h = 1; h <= 12 && h * hz < 9000; h++) parts.push([h, 1 / h ** 1.2]);
    let phase = 0;
    return (t, i) => { // a touch of vibrato once the note has settled
      phase += (TAU * hz * (1 + 0.004 * Math.min(1, t * 3) * Math.sin(TAU * 5.5 * t))) / ctx.sampleRate;
      let sum = 0;
      for (const [h, a] of parts) sum += a * Math.sin(h * phase);
      return sum;
    };
  }),
  square: ctx => keyed(ctx, 66, 90, 2, hz => additive(hz, square, 15)),
  pulse: ctx => keyed(ctx, 60, 78, 0.5, hz => {
    const wave = additive(hz, h => Math.sin(Math.PI * h * 0.25) / h, 16);
    return t => wave(t) * Math.exp(-t / 0.12);
  }),
  triangle: ctx => keyed(ctx, 30, 63, 2, hz => additive(hz, h => (h % 2 ? (h % 4 === 1 ? 1 : -1) / h ** 2 : 0), 11)),
  tanpura: ctx => keyed(ctx, 36, 69, 5, tanpura),
  edrums: electronicDrums,
  chipdrums: chipDrums,
};
