// Plays composed bars with sampled instruments and effects, using Web Audio only.
import { Composer } from "./composer.js";
import { STYLES } from "./styles.js";
import { stream } from "./random.js";
import { SYNTHS, computed } from "./synth.js";

// instrument: gain, attack s, release s, pan, reverb send
const VOICES = {
  piano: [0.55, 0.002, 0.35, 0, 1], epiano: [0.42, 0.003, 0.25, -0.1, 1], violin: [0.34, 0.12, 0.5, 0.15, 1.2],
  strings: [0.2, 0.7, 1.2, -0.2, 1.2], cellos: [0.24, 0.5, 1, 0.25, 1], bass: [0.55, 0.004, 0.15, 0, 0.2],
  harp: [0.32, 0.002, 1, -0.35, 1.3], glock: [0.14, 0.001, 1, 0.35, 1.5], drums: [0.5, 0.001, 0.2, 0, 0.4],
  sub: [0.34, 0.01, 0.08, 0, 0],
  upright: [0.55, 0.002, 0.35, 0, 1], marimba: [0.32, 0.001, 0.5, -0.25, 1], organ: [0.14, 0.6, 1.2, 0, 1],
  flute: [0.34, 0.07, 0.3, 0.15, 1.2], oboe: [0.24, 0.06, 0.3, -0.1, 1.1], clarinet: [0.28, 0.07, 0.3, 0.25, 1.1],
  bassoon: [0.3, 0.06, 0.3, 0.3, 1], horn: [0.3, 0.1, 0.5, -0.3, 1.2], timpani: [0.4, 0.002, 0.8, 0.2, 1],
  solocello: [0.42, 0.1, 0.5, 0.05, 1], guitar: [0.6, 0.002, 0.5, -0.05, 0.9], sitar: [0.45, 0.002, 0.9, 0, 1],
  tanpura: [0.16, 0.02, 1.5, -0.15, 1], musicbox: [0.3, 0.001, 1.2, 0, 1.3],
  pad: [0.13, 0.35, 0.8, 0, 1.2], arp: [0.18, 0.003, 0.2, 0.3, 1], sbass: [0.3, 0.005, 0.08, 0, 0.1],
  synlead: [0.2, 0.02, 0.2, -0.15, 1], square: [0.14, 0.004, 0.04, -0.1, 0.6], pulse: [0.1, 0.002, 0.03, 0.3, 0.6],
  triangle: [0.34, 0.004, 0.05, 0, 0.3],
  tabla: [0.45, 0.001, 0.25, 0.15, 0.4], brushes: [0.4, 0.002, 0.3, 0, 0.6],
  edrums: [0.42, 0.001, 0.05, 0, 0.3], chipdrums: [0.25, 0.001, 0.02, 0, 0.1],
};
// Percussion kits, with the loudness of each stroke. Their "pitch" is a name.
const KITS = {
  drums: { boom: 1.15, snap: 0.45, kick: 1, snare: 0.55, rim: 0.45, hat: 0.28, hat_open: 0.22 },
  brushes: { brush: 0.7, stir: 0.4, ride: 0.28, chick: 0.3 },
  tabla: { na: 0.7, na_s: 0.6, na_o: 0.6, ghe1: 0.9, ghe2: 0.8, te1: 0.5, te2: 0.45, ke1: 0.5, ke2: 0.45, re: 0.45 },
  edrums: { boom: 1.1, snare: 0.5, hat: 0.2 },
  chipdrums: { boom: 1, snare: 0.5, hat: 0.25 },
};
const DRUM_PAN = { hat: 0.3, hat_open: 0.3, rim: -0.1, ride: 0.3, chick: -0.25 };
const DUCK = 0.4;
const SOFTENED = new Set(["piano", "epiano", "guitar"]);
// Struck strings were recorded at two or three strengths. In between, the treble is tilted:
// in our recordings it grows about 14 dB from the softest touch to the hardest.
const STRUCK = new Set(["piano", "upright"]), TILT = 14, TREBLE = 2500;

// Transitions. Ramps are exponential, so they sound even to the ear.
// The same for every change: by button, by timer, and when a style moves on by itself.
export const FADE = 3; // seconds down, and again up
export const PAUSE = 0.5; // near silence in between
export const FLOOR = 0.004; // about -48 dB: as low as a fade goes before the cut

// ------------------------------------------------------------------- samples
const SAMPLES = "/samples/";
let manifest;
const banks = new Map();

async function fetchBuffer(ctx, file) {
  const response = await fetch(`${SAMPLES}${file}`);
  if (!response.ok) throw new Error(`could not load ${file} (${response.status})`);
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  // MP3 adds a little silence at the start; skip it.
  const data = buffer.getChannelData(0);
  let first = 0;
  while (first < data.length && Math.abs(data[first]) < 0.01) first++;
  return { buffer, offset: Math.max(0, first - 64) / buffer.sampleRate };
}

function machineDrums(ctx) {
  let phase = 0, smooth = 0;
  const rng = stream(3, "snare");
  const boom = computed(ctx, 0.35, t => {
    phase += (2 * Math.PI * (46 + 90 * Math.exp(-t / 0.028))) / ctx.sampleRate;
    return Math.tanh(1.8 * Math.sin(phase) * Math.exp(-t / 0.14));
  });
  const snap = computed(ctx, 0.35, t => {
    smooth = 0.6 * smooth + 0.4 * rng.gauss(0, 1);
    return smooth * Math.exp(-t / 0.07) + 0.6 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.05);
  });
  return { boom: [{ layer: 0.5, cents: 0, ...boom }], snap: [{ layer: 0.5, cents: 0, ...snap }] };
}

async function loadInstrument(ctx, name, progress) {
  if (name in SYNTHS) return SYNTHS[name](ctx);
  const bank = name === "drums" ? machineDrums(ctx) : {};
  const entries = manifest[name];
  for (let i = 0; i < entries.length; i += 6) {
    const loaded = await Promise.all(entries.slice(i, i + 6).map(async e => ({ ...e, ...(await fetchBuffer(ctx, e.file)) })));
    for (const sample of loaded) (bank[sample.key] ??= []).push(sample);
    progress?.(loaded.length);
  }
  return bank;
}

// Keeps only the current style's instruments decoded, to limit memory on phones.
export async function loadBanks(ctx, styleName, progress) {
  manifest ??= await (await fetch(`${SAMPLES}manifest.json`)).json();
  const names = STYLES[styleName].instruments;
  for (const name of banks.keys()) if (!names.includes(name)) banks.delete(name);
  const total = names.reduce((n, name) => n + (banks.has(name) ? 0 : manifest[name]?.length ?? 0), 0);
  const found = Object.fromEntries(names.map(name => [name, banks.get(name)])); // safe from other loads meanwhile
  let done = 0;
  for (const name of names) {
    found[name] ??= await loadInstrument(ctx, name, n => progress?.((done += n), total));
    banks.set(name, found[name]);
  }
  return found;
}

// Forget all other instruments, for example those of a style that was loaded ahead but is not wanted.
export function keepBanks(found) {
  banks.clear();
  for (const [name, bank] of Object.entries(found)) banks.set(name, bank);
}

// ------------------------------------------------------------------- effects
const impulses = new WeakMap(); // ctx -> {kind: buffer}, so a new tune starts quickly
function impulse(ctx, seconds, strings = 0) {
  if (!impulses.has(ctx)) impulses.set(ctx, {});
  return (impulses.get(ctx)[`${seconds} ${strings}`] ??= makeImpulse(ctx, seconds, strings));
}

// With the pedal down, every string of a piano rings along through the bridge. Bank and
// others (2003) model that as one shared filter with many resonances; this is such a
// filter: the first partials of the strings, slightly stretched, dying away. It is added to
// the room's filter, so it costs nothing extra to run.
function sympathetic(rate) {
  const length = Math.round(2.2 * rate), rng = stream(11, "strings");
  const sides = [new Float32Array(length), new Float32Array(length)];
  for (let key = 28; key <= 92; key++) {
    const fundamental = 440 * 2 ** ((key - 69) / 12), stiffness = 2e-4 * 2 ** ((key - 60) / 10);
    for (let n = 1; n <= 3; n++) {
      const frequency = n * fundamental * Math.sqrt(1 + stiffness * n * n);
      if (frequency > 4000) break;
      // A decaying sine by recurrence, which needs no sine per sample.
      const data = sides[(key + n) % 2], angle = (2 * Math.PI * frequency) / rate;
      const decay = Math.exp(-6.9 / (rate * 2.2 * 2 ** (-(key - 40) / 26) / n ** 0.5));
      const turn = 2 * decay * Math.cos(angle), shrink = decay * decay, level = 1 / n, phase = rng.uniform(0, 2 * Math.PI);
      let last = level * Math.sin(phase - angle) / decay, now = level * Math.sin(phase);
      for (let i = 0; i < length && Math.abs(now) + Math.abs(last) > 1e-5; i++) {
        data[i] += now;
        [last, now] = [now, turn * now - shrink * last];
      }
    }
  }
  for (const data of sides) {
    let energy = 0;
    // The strings need a moment to take up the sound, so the attack is left alone.
    for (let i = 0; i < length; i++) energy += (data[i] *= 1 - Math.exp(-i / (0.04 * rate))) ** 2;
    for (let i = 0; i < length; i++) data[i] /= Math.sqrt(energy);
  }
  return sides;
}

function makeImpulse(ctx, seconds, strings) {
  const length = Math.round(seconds * ctx.sampleRate), skip = Math.round(0.012 * ctx.sampleRate);
  const ringing = strings ? sympathetic(ctx.sampleRate) : null;
  const buffer = ctx.createBuffer(2, Math.max(length, ringing?.[0].length ?? 0), ctx.sampleRate);
  const rng = stream(7, "room");
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0, slow = 0, energy = 0;
    for (let i = skip; i < length; i++) {
      low += 0.5 * (rng.gauss(0, 1) - low); // roll off the top
      slow += 0.03 * (low - slow); // and the bottom
      data[i] = (low - slow) * Math.exp((-6.9 * i) / length);
      energy += data[i] ** 2;
    }
    for (let i = skip; i < length; i++) data[i] /= Math.sqrt(energy);
    ringing?.[channel].forEach((x, i) => (data[i] += strings * x));
  }
  return buffer;
}

export const node = (ctx, type, settings = {}) => {
  const n = ctx[`create${type}`]();
  for (const [key, value] of Object.entries(settings)) {
    if (n[key] instanceof AudioParam) n[key].value = value;
    else n[key] = value;
  }
  return n;
};
export const chain = (...nodes) => nodes.reduce((a, b) => (a.connect(b), b));

// -------------------------------------------------------------------- player
// Plays one tune. To change tunes, fade this player out and start another.
export class Player {
  constructor(ctx, banks, styleName, seed, { energy = 0, hold = false, levels = {}, startAt, fadeIn = 1, resonance = true, without = [],
    destination = ctx.destination, onNote } = {}) {
    const style = STYLES[styleName], fx = style.fx;
    this.ctx = ctx;
    this.banks = banks;
    this.seed = seed;
    this.onNote = onNote;
    this.composer = new Composer(styleName, seed, energy, without);
    this.composer.hold = hold;
    this.bars = this.composer.bars();
    this.scheduled = 0;
    this.history = [];
    this.variant = 0;
    this.sources = []; // things that run until the player is disposed
    this.started = startAt ?? ctx.currentTime + 0.15;
    this.stopAt = Infinity;

    const mix = node(ctx, "Gain");
    this.soft = fx.soft; // darken keyboard notes played gently
    this.duck = fx.duck ?? DUCK;
    this.pedal = resonance ? (fx.strings ?? 0) / fx.mix : 0; // how strongly the piano's strings ring along
    // Music and drums have separate paths so the music can dip under the kick.
    this.ducks = [];
    const path = ducked => {
      const dry = node(ctx, "Gain"), send = node(ctx, "Gain");
      const room = node(ctx, "Convolver", { normalize: false });
      room.buffer = impulse(ctx, fx.reverb, this.pedal);
      const wetLevel = node(ctx, "Gain", { gain: fx.mix });
      if (ducked) {
        const a = node(ctx, "Gain"), b = node(ctx, "Gain");
        this.ducks.push(a.gain, b.gain);
        chain(dry, a, mix);
        chain(send, b, room, wetLevel, mix);
      } else {
        dry.connect(mix);
        chain(send, room, wetLevel, mix);
      }
      return { dry, send };
    };
    const music = path(true);
    const drums = style.instruments.some(name => name in KITS) ? path(false) : null;

    this.channels = {};
    this.mixer = {}; // one volume per instrument, for the listener
    for (const name of style.instruments) {
      const [, , , pan, amount] = VOICES[name];
      const target = name in KITS ? drums : music;
      const level = (this.mixer[name] = node(ctx, "Gain", { gain: levels[name] ?? 1 }));
      level.connect(target.dry);
      chain(level, node(ctx, "Gain", { gain: amount }), target.send);
      const pans = {};
      this.channels[name] = hit => {
        const p = name in KITS ? DRUM_PAN[hit] ?? pan : pan;
        if (!pans[p]) {
          pans[p] = node(ctx, "StereoPanner", { pan: p });
          pans[p].connect(level);
        }
        return pans[p];
      };
    }

    let out = mix;
    if (fx.wobble) {
      const delay = node(ctx, "Delay", { delayTime: 0.012 });
      for (const [hz, depth] of [[0.55, 0.0022], [6.3, 0.00012]]) {
        const lfo = node(ctx, "Oscillator", { frequency: hz });
        chain(lfo, node(ctx, "Gain", { gain: depth * fx.wobble }), delay.delayTime);
        lfo.start();
        this.sources.push(lfo);
      }
      out = chain(out, delay);
    }
    if (fx.drive) {
      const curve = Float32Array.from({ length: 2048 }, (_, i) => Math.tanh(((i / 2047) * 2 - 1) * fx.drive) / fx.drive);
      out = chain(out, node(ctx, "WaveShaper", { curve }));
    }
    // `dip` softens the joins between pieces of one tune; `output` fades the whole tune.
    this.dip = node(ctx, "Gain");
    this.output = node(ctx, "Gain", { gain: FLOOR });
    chain(out, node(ctx, "BiquadFilter", { type: "lowpass", frequency: fx.lowpass, Q: -3 }),
      node(ctx, "Gain", { gain: fx.gain }), this.dip, this.output, destination);
    this.ramp = { from: FLOOR, to: 1, start: this.started, end: this.started + Math.max(0.05, fadeIn) };
    this.output.gain.setValueAtTime(this.ramp.from, this.ramp.start);
    this.output.gain.exponentialRampToValueAtTime(1, this.ramp.end);
  }

  // The fade level at a moment (AudioParam.value is not reliable during a ramp).
  levelAt(time) {
    const { from, to, start, end } = this.ramp;
    if (time <= start) return from;
    return time >= end ? to : from * (to / from) ** ((time - start) / (end - start));
  }

  // Fade to near silence from `at`, taking `seconds`, and stop composing after that.
  fadeOut(at, seconds) {
    const gain = this.output.gain, now = this.ctx.currentTime;
    const start = Math.max(now, at);
    // Leave a ramp that finishes before then alone; otherwise hold the present level.
    const done = start >= this.ramp.end, level = done ? this.ramp.to : this.levelAt(now);
    gain.cancelScheduledValues(done ? start : now);
    if (!done) gain.setValueAtTime(level, now);
    gain.setValueAtTime(level, start);
    gain.exponentialRampToValueAtTime(FLOOR, start + seconds);
    gain.linearRampToValueAtTime(0, start + seconds + 0.05);
    this.ramp = { from: level, to: FLOOR, start, end: start + seconds };
    this.stopAt = start + seconds + 0.1;
  }

  // Call off a fade-out that was planned or under way.
  resume() {
    const gain = this.output.gain, now = this.ctx.currentTime, level = this.levelAt(now);
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    gain.exponentialRampToValueAtTime(1, now + 1);
    this.ramp = { from: level, to: 1, start: now, end: now + 1 };
    this.stopAt = Infinity;
  }

  // Drop everything, including notes already queued.
  dispose() {
    this.stopAt = 0;
    this.output.disconnect();
    for (const source of this.sources) source.stop();
    this.sources = [];
  }

  setEnergy(value) { this.composer.energyBias = value; }
  setHold(value) { this.composer.hold = value; }
  setLevel(name, value) { this.mixer[name]?.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05); }

  // Compose and schedule everything that starts within `ahead` seconds.
  fill(ahead) {
    const now = this.ctx.currentTime;
    // After a suspension, carry on from now instead of playing the backlog at once.
    if (this.started + this.scheduled < now) this.started = now + 0.1 - this.scheduled;
    while (this.started + this.scheduled < Math.min(now + ahead, this.stopAt)) {
      const bar = this.bars.next().value;
      this.join(bar, now);
      for (const note of bar.notes) this.play(note, this.started + note.time);
      this.scheduled = bar.start + bar.duration;
      this.history.push(bar);
    }
    while (this.history.length > 1 && this.started + this.history[1].start <= now) this.history.shift();
  }

  // Soften the join where one piece ends and the style moves to the next by itself.
  join(bar, now) {
    const { track, piece: raga, movement, left } = bar.info;
    const piece = track ?? raga ?? movement;
    const gain = this.dip.gain;
    let at = this.started + bar.start;
    if (this.piece !== undefined && piece !== this.piece) {
      if (!this.dipping) { // no warning: fade over whatever time is left
        gain.setValueAtTime(1, Math.max(now, at - FADE));
        gain.exponentialRampToValueAtTime(FLOOR, Math.max(now + 0.05, at));
      }
      this.started += PAUSE;
      at += PAUSE;
      gain.setValueAtTime(FLOOR, at);
      gain.exponentialRampToValueAtTime(1, at + FADE);
      this.dipping = null;
    } else if (this.dipping && left === undefined) { // the listener held the tune after all
      const { start, end } = this.dipping;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(FLOOR ** Math.max(0, Math.min(1, (now - start) / (end - start))), now);
      gain.exponentialRampToValueAtTime(1, now + FADE);
      this.dipping = null;
    } else if (left !== undefined && left * bar.duration < FADE + bar.duration && !(this.dipping?.start <= now)) {
      // Aim to reach silence exactly at the join, and aim again if a last bar turns out slower.
      const end = at + left * bar.duration, start = Math.max(now, end - FADE);
      if (this.dipping) gain.cancelScheduledValues(this.dipping.start);
      gain.setValueAtTime(1, start);
      gain.exponentialRampToValueAtTime(FLOOR, end);
      this.dipping = { start, end };
    }
    this.piece = piece;
  }

  info() { return this.history[0]?.info ?? {}; }

  play(note, when) {
    const ctx = this.ctx;
    let [gain, attack, release] = VOICES[note.instrument];
    const bank = this.banks[note.instrument];
    let sample, ratio = 1, length, from;
    if (note.instrument in KITS) {
      sample = bank[note.pitch][this.variant++ % bank[note.pitch].length];
      gain *= KITS[note.instrument][note.pitch];
      // Tune the ringing strokes to the home note, moving as little as possible.
      if (note.tune !== undefined && sample.pitch !== undefined)
        ratio = 2 ** (((((note.tune - sample.pitch) % 12) + 18) % 12 - 6) / 12);
      length = (sample.buffer.duration - sample.offset) / ratio;
      if (note.pitch === "stir") [length, attack, release] = [Math.min(length, note.duration + 0.3), 0.15, 0.3];
    } else {
      const key = (from = Object.keys(bank).map(Number).reduce((a, b) => (Math.abs(b - note.pitch) < Math.abs(a - note.pitch) ? b : a)));
      sample = bank[key].reduce((a, b) => (Math.abs(b.layer - note.velocity) < Math.abs(a.layer - note.velocity) ? b : a));
      ratio = 2 ** ((note.pitch - key + sample.cents / 100) / 12);
      length = Math.min(note.duration + release, (sample.buffer.duration - sample.offset) / ratio);
    }
    release = Math.min(release, length / 2);
    attack = Math.min(attack, length - release);
    const level = gain * note.velocity ** 1.3;
    const source = node(ctx, "BufferSource", { playbackRate: ratio });
    source.buffer = sample.buffer;
    if (note.from !== undefined) { // glide in from the previous note, as on a sitar or flute
      source.playbackRate.setValueAtTime(ratio * 2 ** ((note.from - note.pitch) / 12), when);
      source.playbackRate.linearRampToValueAtTime(ratio, when + Math.min(0.16, length / 3));
    }
    const envelope = node(ctx, "Gain", { gain: 0 });
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, when + attack);
    envelope.gain.setValueAtTime(level, when + length - release);
    envelope.gain.linearRampToValueAtTime(0, when + length);
    let head = source;
    if (this.soft && SOFTENED.has(note.instrument)) // brighter only when played harder
      head = chain(source, node(ctx, "BiquadFilter", { type: "lowpass", frequency: 700 + 5000 * note.velocity ** 2, Q: -3 }));
    else if (this.pedal && STRUCK.has(note.instrument)) // fill the gaps between the recorded strengths
      head = chain(source, node(ctx, "BiquadFilter", { type: "highshelf", frequency: TREBLE,
        gain: Math.max(-6, Math.min(3, TILT * (note.velocity - sample.layer))) }));
    chain(head, envelope, this.channels[note.instrument](note.pitch));
    source.onended = () => envelope.disconnect();
    source.start(when, sample.offset);
    source.stop(when + length + 0.02);
    this.onNote?.(when, note, { from, ratio, level });
    if (note.pitch === "boom")
      for (const duck of this.ducks) {
        duck.setTargetAtTime(1 - this.duck, when, 0.004);
        duck.setTargetAtTime(1, when + 0.015, 0.16);
      }
  }
}
