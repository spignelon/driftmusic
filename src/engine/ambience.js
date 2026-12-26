// Background sounds computed in the browser: rain, vinyl, waves, wind, fire and birds.
// They run beside the music, so they carry on steadily while tunes change.
import { stream } from "./random.js";
import { node, chain } from "./player.js";

const TAU = 2 * Math.PI;

// A stereo loop. The tail is cross-faded into the head so the seam cannot click.
function noiseLoop(ctx, name, seconds, make) {
  const rate = ctx.sampleRate;
  const length = Math.round(seconds * rate), overlap = rate;
  const buffer = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const sample = make(stream(channel, name), rate);
    const raw = new Float32Array(length + overlap);
    for (let i = 0; i < raw.length; i++) raw[i] = sample(i / rate);
    for (let i = 0; i < overlap; i++) {
      const x = (i / overlap) * (Math.PI / 2);
      raw[i] = raw[i] * Math.sin(x) + raw[length + i] * Math.cos(x);
    }
    buffer.copyToChannel(raw.subarray(0, length), channel);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

const filter = (ctx, type, frequency, Q = 0.7) => node(ctx, "BiquadFilter", { type, frequency, Q });
const swell = (t, seconds, cycles, shift = 0) => 0.5 - 0.5 * Math.cos(TAU * ((cycles * t) / seconds + shift));

// Birdsong takes a while to compute, so a worker does it and the page stays free.
// The result is kept, because pressing Play again opens a new audio context.
let birdsong;
const loadBirdsong = () => (birdsong ??= new Promise((resolve, reject) => {
  const worker = new Worker(new URL("./birds.worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data: { rate, channels } }) => {
    worker.terminate();
    const buffer = new AudioBuffer({ numberOfChannels: 2, length: channels[0].length, sampleRate: rate });
    channels.forEach((channel, i) => buffer.copyToChannel(channel, i));
    resolve(buffer);
  };
  worker.onerror = () => {
    worker.terminate();
    birdsong = null; // so that it can be tried again
    reject(new Error("could not prepare the birds"));
  };
}));

// name -> [loudness at full slider, builder returning {source, output, extra}]
// A builder that is not ready yet returns no source, and starts one itself later.
const SOUNDS = {
  rain: [1.5, ctx => {
    const source = noiseLoop(ctx, "rain", 31, (rng, rate) => () => rng.gauss(0, 0.014) + (rng.random() < 25 / rate ? rng.gauss(0, 0.07) : 0));
    return { source, output: chain(source, filter(ctx, "bandpass", 1300, 0.45)) };
  }],
  vinyl: [1.3, ctx => {
    const source = noiseLoop(ctx, "vinyl", 23, (rng, rate) => () =>
      rng.gauss(0, 0.001) + (rng.random() < 9 / rate ? (rng.random() < 0.5 ? -1 : 1) * -Math.log(1 - rng.random()) * 0.02 : 0));
    return { source, output: chain(source, filter(ctx, "highpass", 600)) };
  }],
  waves: [1, ctx => {
    const source = noiseLoop(ctx, "waves", 37, rng => {
      let low = 0;
      return t => {
        low += 0.12 * (rng.gauss(0, 1) - low);
        const tide = 0.12 + 0.62 * swell(t, 37, 4) ** 3 + 0.26 * swell(t, 37, 7, 0.3) ** 2;
        return 0.14 * low * tide;
      };
    });
    return { source, output: chain(source, filter(ctx, "lowpass", 1700, 0.4)) };
  }],
  wind: [1, ctx => {
    const source = noiseLoop(ctx, "wind", 29, rng => t => rng.gauss(0, 0.06) * (0.35 + 0.65 * swell(t, 29, 3) * swell(t, 29, 5, 0.4)));
    const band = filter(ctx, "bandpass", 480, 1.1);
    const lfo = node(ctx, "Oscillator", { frequency: 0.07 });
    chain(lfo, node(ctx, "Gain", { gain: 220 }), band.frequency);
    lfo.start();
    return { source, output: chain(source, band), extra: lfo };
  }],
  fire: [1, ctx => {
    const source = noiseLoop(ctx, "fire", 27, (rng, rate) => {
      let low = 0, pop = 0, decay = 0.99;
      return () => {
        low = 0.985 * low + 0.015 * rng.gauss(0, 1);
        if (rng.random() < 7 / rate) [pop, decay] = [0.03 - Math.log(1 - rng.random()) * 0.05, 1 - 1 / (rate * rng.uniform(0.0006, 0.006))];
        pop *= decay;
        return 0.11 * low + pop * rng.gauss(0, 0.6);
      };
    });
    return { source, output: chain(source, filter(ctx, "lowpass", 5200)) };
  }],
  birds: [0.2, ctx => {
    const output = node(ctx, "Gain", { gain: 0 });
    loadBirdsong().then(buffer => {
      const source = node(ctx, "BufferSource", { buffer, loop: true });
      source.connect(output);
      output.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
      source.start();
    }).catch(error => console.warn(error.message));
    return { output };
  }],
};

export const AMBIENCE = Object.keys(SOUNDS);

export class Ambience {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.destination = destination;
    this.running = {};
  }
  // value 0..1. A sound is only built the first time it is wanted.
  set(name, value) {
    let sound = this.running[name];
    if (!sound) {
      if (!value) return;
      const [, build] = SOUNDS[name];
      const { source, output } = build(this.ctx);
      const gain = node(this.ctx, "Gain", { gain: 0 });
      chain(output, gain, this.destination);
      source?.start();
      sound = this.running[name] = { gain };
    }
    sound.gain.gain.setTargetAtTime(value * SOUNDS[name][0], this.ctx.currentTime, 0.3);
  }
}
