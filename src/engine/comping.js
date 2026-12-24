// An accompanist. It plans four bars at a time, never repeats the bar before,
// re-spaces each chord every time it plays it, and gives way to the melody.
import { MODES, nearest, range, voiceLead } from "./theory.js";
import { ev } from "./styles/common.js";

// How strong each sixteenth of the bar is (Longuet-Higgins and Lee).
const WEIGHT = [0, -4, -3, -4, -2, -4, -3, -4, -1, -4, -3, -4, -2, -4, -3, -4];

// A note on a weak step that is still sounding over a stronger one is syncopated.
export function syncopation(onsets) {
  return onsets.reduce((total, pos, i) => {
    const end = onsets[i + 1] ?? 16;
    let strongest = WEIGHT[pos];
    for (let p = pos + 1; p < end; p++) strongest = Math.max(strongest, WEIGHT[p]);
    return total + strongest - WEIGHT[pos];
  }, 0);
}

// Half-bar rhythm cells, as sixteenth steps. An empty cell is a rest.
const CELLS = [[0], [2], [3], [4], [6], [0, 3], [0, 6], [2, 6], [3, 6], [0, 4], [2, 4], [], []];

// A rhythm that is neither too plain nor too busy, and unlike those in `avoid`.
function rhythm(rng, avoid, [low, high] = [2, 9]) {
  for (let attempt = 0; ; attempt++) {
    const onsets = [...rng.choice(CELLS), ...rng.choice(CELLS).map(p => p + 8)];
    const score = onsets.length ? syncopation(onsets) : 0;
    const fits = onsets.length && score >= low && score <= high && !avoid.some(a => a.join() === onsets.join());
    // Most bars leave the first beat to the drums and bass.
    if (fits && (onsets[0] !== 0 || rng.random() < 0.45)) return onsets;
    if (attempt > 60) return [2, 10];
  }
}

// Close notes low down blur together, so the lower of the two moves up an octave.
const room = low => (low < 48 ? 7 : low < 55 ? 3 : 0);
export function roomy(notes) {
  let out = [...new Set(notes)].sort((a, b) => a - b);
  for (;;) {
    const at = out.findIndex((n, i) => i + 1 < out.length && out[i + 1] - n < room(n));
    if (at < 0) return out;
    out = [...new Set(out.map((n, i) => (i === at ? n + 12 : n)))].sort((a, b) => a - b);
  }
}

export const TEXTURES = ["block", "rolled", "broken", "shell", "high"];

export class Comper {
  constructor(rng, { instrument, low = 52, high = 71, level = 0.4, textures = TEXTURES, quartal = false }) {
    Object.assign(this, { rng, instrument, low, high, level, textures, quartal });
    this.voicing = [];
    this.previous = [];
    this.bars = 0;
  }

  // Two ideas, each heard twice at most and never twice running: a b a' c.
  phrase() {
    const rng = this.rng;
    const a = rhythm(rng, [this.previous]), b = rhythm(rng, [a]);
    const again = rng.random() < 0.5 ? a : rhythm(rng, [b, a]);
    this.plan = [a, b, again, rhythm(rng, [again, b])];
    this.texture = rng.choice(this.textures.filter(t => t !== this.texture)) ?? this.textures[0];
  }

  // Build a chord downwards from its top note, taking the notes that matter most first:
  // seventh, third, ninth, fifth, root (Dias, Guedes and Marques 2014).
  stack([root, third, fifth, seventh, ninth], top) {
    const clash = ninth === undefined || (ninth - root + 12) % 12 === 1;
    const wanted = [seventh, third, clash ? undefined : ninth, fifth, root].filter(pc => pc !== undefined);
    const start = nearest(range(this.low + 7, this.high + 1).filter(n => wanted.slice(0, 4).includes(n % 12)), top);
    const notes = [start], left = wanted.filter(pc => pc !== start % 12).slice(0, this.rng.random() < 0.5 ? 2 : 3);
    for (const pc of left) {
      const under = range(notes.at(-1) - 15, notes.at(-1) - 2).filter(n => n % 12 === pc && n >= 45);
      if (under.length) notes.push(under.at(-1));
    }
    return notes;
  }

  // Three notes a fourth apart, as steps of the scale, for minor chords in jazz.
  fourths(top, scale) {
    const at = scale.indexOf(nearest(scale, top));
    return [at, at - 3, at - 6].filter(i => i >= 0).map(i => scale[i]);
  }

  // A fresh spacing of the chord, close to the last one so that voices move smoothly.
  // Notes near the bottom need room between them, or they turn to mud.
  voice(pcs, scale) {
    const notes = this.space(pcs, scale);
    return this.plain ? notes : roomy(notes);
  }
  space(pcs, scale) {
    const rng = this.rng, wide = pcs.length > 3 && !this.plain;
    const top = this.voicing.length ? this.voicing.at(-1) + rng.int(-2, 2) : this.high - 5;
    if (wide && this.quartal && (pcs[1] - pcs[0] + 12) % 12 === 3 && rng.random() < 0.3) return this.fourths(top, scale);
    if (wide && rng.random() < 0.35) return this.stack(pcs, top);
    const [root, third, fifth, seventh, ninth] = pcs;
    let tones = [third, fifth, seventh ?? root];
    // A ninth a semitone above the root clashes, so it is left out.
    if (ninth !== undefined && (ninth - root + 12) % 12 !== 1 && rng.random() < 0.6) {
      if (rng.random() < 0.5) tones[1] = ninth;
      else tones.push(ninth);
    }
    if (rng.random() < 0.2) tones.push(root);
    let notes = voiceLead(this.voicing, tones.filter(t => t !== undefined), this.low, this.high);
    this.voicing = notes;
    const way = rng.below(4);
    if (way === 1 && notes.length > 2) notes = [notes.at(-2) - 12, ...notes.slice(0, -2), notes.at(-1)]; // drop two
    else if (way === 2 && notes[0] + 12 <= this.high) notes = [...notes.slice(1), notes[0] + 12]; // turn it over
    else if (way === 3 && notes.length > 3) notes = notes.filter((_, i) => i !== 1); // thinner
    return notes.sort((a, b) => a - b);
  }

  // The events of one bar. `next` is the following chord, `busy` the melody's note positions.
  // The register moves against the tune: up when the tune is low or resting, down when it is high.
  bar(c, { pcs, next, mode = c.mode, tune = [], energy = 0.5, place = this.bars }) {
    const busy = tune.map(e => e.pos);
    this.plain = c.without.has("voicing");
    if (!this.plain) {
      this.home ??= [this.low, this.high];
      const lowest = tune.length ? Math.min(...tune.map(e => e.pitch)) : null;
      const middle = tune.length ? tune.reduce((a, e) => a + e.pitch, 0) / tune.length : 76;
      const lean = lowest === null ? 3 : Math.max(-3, Math.min(3, Math.round((76 - middle) / 3)));
      this.low = this.home[0] + Math.min(0, lean);
      this.high = this.home[1] + lean;
    }
    if (place % 4 === 0 || !this.plan) this.phrase();
    this.bars++;
    const rng = this.rng;
    let onsets = this.plan[place % 4];
    // Under a busy tune, play less.
    if (busy.length >= 3 && onsets.length > 1) onsets = onsets.filter((pos, i) => i === 0 || !busy.some(b => Math.abs(b - pos) < 1));
    this.previous = this.plan[place % 4];
    // Sometimes the next chord arrives early, if it stays within the scale.
    const scale = MODES[mode].map(s => (c.root + s) % 12), notes = range(40, 90).filter(n => scale.includes(n % 12));
    const push = next && next.every(pc => scale.includes(pc)) && place % 2 === 1 && rng.random() < 0.3;
    if (push) onsets = [...onsets.filter(p => p < 13), 14];
    const out = [];
    const loud = () => this.level * (0.85 + 0.3 * energy);
    const texture = this.texture;
    let chord = null;
    onsets.forEach((pos, j) => {
      const length = (onsets[j + 1] ?? 16) - pos;
      const early = push && pos === 14;
      if (early) chord = null;
      chord ??= this.voice(early ? next : pcs, notes);
      const soft = j ? 0.82 : 1;
      const play = (offset, pitch, level, held = length) =>
        out.push(ev(this.instrument, pos + offset, Math.max(1, held), pitch, c.velocity(level * soft, 0.06), { comp: true }));
      if (texture === "block") chord.forEach((pitch, k) => play(k * 0.1, pitch, loud()));
      else if (texture === "rolled") chord.forEach((pitch, k) => play(k * 0.45, pitch, loud() * (0.8 + 0.07 * k)));
      else if (texture === "shell") [chord[0], chord.at(-1)].forEach((pitch, k) => play(k * 0.12, pitch, loud() * 1.05));
      else if (texture === "high") chord.slice(-2).forEach((pitch, k) => play(k * 0.3, pitch + (pitch < 62 ? 12 : 0), loud() * 0.75));
      else { // broken: the notes one after another for as long as there is room
        const order = rng.random() < 0.5 ? chord : [chord[0], ...chord.slice(1).reverse()];
        const count = Math.min(order.length, Math.max(2, Math.floor(length / 2)));
        for (let k = 0; k < count; k++) play(k * Math.min(2, length / count), order[k], loud() * (k ? 0.85 : 1), length - k);
      }
    });
    return out;
  }
}

// A bass line: roots, fifths, rests and a step into the next chord.
export function bassBar(c, rng, { pcs, next, previous, shape, level = 0.7 }) {
  const notes = range(31, 50);
  const root = nearest(notes.filter(n => n % 12 === pcs[0]), previous ?? 38);
  const fifth = nearest(notes.filter(n => n % 12 === pcs[2]), root + 7);
  const scale = notes.filter(n => MODES[c.mode].includes((n - c.root + 120) % 12));
  const target = nearest(notes.filter(n => n % 12 === next[0]), root);
  const at = scale.indexOf(nearest(scale, target));
  const approach = scale[Math.max(0, Math.min(scale.length - 1, at + (target > root ? -1 : 1)))];
  const lines = {
    long: [[0, 12, root]],
    pair: [[0, 7, root], [10, 5, root]],
    fifth: [[0, 7, root], [8, 6, fifth]],
    walk: [[0, 9, root], [14, 2, approach]],
    late: [[3, 7, root], [11, 4, fifth]],
    skip: [[0, 3, root], [6, 4, root], [11, 3, fifth]],
  };
  return { root, events: lines[shape].map(([pos, length, pitch], i) => ev("sub", pos, length, pitch, c.velocity(level * (i ? 0.85 : 1), 0.05))) };
}
export const BASS_SHAPES = ["long", "pair", "fifth", "walk", "late", "skip"];
