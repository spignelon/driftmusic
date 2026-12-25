// Birdsong by calculation: sliding whistles in the patterns that garden birds repeat.
// The patterns come from sonograms (see REFERENCES.md); the amounts are our choice.
import { stream } from "./random.js";

export const RATE = 44100;
const SECONDS = 61, LENGTH = RATE * SECONDS, TAU = 2 * Math.PI;

// A song is a list of notes: [start, seconds, pitches passed through in Hz, loudness].
const times = (count, gap, note) => Array.from({ length: count }, (_, i) => [i * gap, ...note(i)]);
function join(...parts) { // [notes, rest after them], one after the other
  let at = 0;
  return parts.flatMap(([notes, rest]) => {
    const from = at;
    at += Math.max(...notes.map(([start, seconds]) => start + seconds)) + rest;
    return notes.map(([start, ...note]) => [from + start, ...note]);
  });
}

const SPECIES = {
  // Three trills, each lower than the last, then a flourish.
  chaffinch(r) {
    const a = r.uniform(4700, 5400), b = a * r.uniform(0.8, 0.86), c = b * r.uniform(0.8, 0.88);
    const trill = (top, count, gap, loud) => times(count, gap, i => [gap * 0.62, [top, top * 0.9, top * 0.66], loud + (0.3 * i) / count]);
    return join([trill(a, r.int(5, 8), 0.115, 0.4), 0.05], [trill(b, r.int(5, 8), 0.1, 0.6), 0.05], [trill(c, r.int(4, 7), 0.085, 0.7), 0.05],
      [[[0, 0.07, [c * 0.8, c * 1.25], 0.9], [0.09, 0.08, [c * 1.35, c * 0.9], 1], [0.19, 0.13, [c * 0.85, c * 1.2, c * 0.8], 0.9]], 0]);
  },
  // Two notes, seesawing: tea-cher, tea-cher.
  greatTit(r) {
    const high = r.uniform(4700, 5300), low = high * r.uniform(0.74, 0.8), beat = r.uniform(0.29, 0.35);
    return times(2 * r.int(3, 6), beat / 2, i => i % 2 ? [beat * 0.36, [low * 1.05, low, low * 0.97], 0.9] : [beat * 0.24, [high * 0.94, high, high * 0.97], 0.75]);
  },
  // A few thin high notes, then a quick lower shiver.
  blueTit(r) {
    const top = r.uniform(6300, 7200), low = top * r.uniform(0.62, 0.7), high = times(r.int(2, 4), 0.17, () => [0.11, [top * 0.98, top, top * 0.97], 0.7]);
    const count = r.int(8, 15);
    return join([high, 0.05], [times(count, 0.056, i => [0.036, [low * 1.06, low * 0.92], 0.8 - (0.4 * i) / count]), 0]);
  },
  // Short clear motifs, each said two to four times.
  songThrush(r) {
    return join(...Array.from({ length: r.int(2, 3) }, () => {
      const f = r.uniform(2500, 3700), motif = r.choice([
        [[0, 0.09, [f, f * 1.18], 0.9], [0.12, 0.1, [f * 1.2, f * 0.92], 1]],
        [[0, 0.07, [f * 1.1, f * 0.9], 0.8], [0.09, 0.07, [f * 1.1, f * 0.9], 0.8], [0.19, 0.12, [f * 0.95, f * 1.15, f], 1]],
        [[0, 0.13, [f * 0.9, f * 1.12, f * 1.02], 1]]]);
      const count = r.int(2, 4);
      return Array.from({ length: count }, (_, i) => [motif, i === count - 1 ? 0.3 : 0.1]);
    }).flat());
  },
  // Silvery phrases: groups of repeated notes, high and low by turns.
  robin(r) {
    let high = r.random() < 0.5;
    return join(...Array.from({ length: r.int(3, 5) }, () => {
      high = !high;
      const f = high ? r.uniform(5000, 6500) : r.uniform(2900, 3900), rising = r.random() < 0.5, count = high ? r.int(3, 7) : r.int(1, 3);
      const long = high ? r.uniform(0.035, 0.055) : r.uniform(0.08, 0.13), curve = rising ? [f * 0.88, f * 1.1] : [f * 1.1, f * 0.95, f * 0.9];
      return [times(count, long * 1.5, i => [long, curve.map(hz => hz * (1 - 0.015 * i)), high ? 0.55 : 0.9]), r.uniform(0.05, 0.12)];
    }));
  },
  // Quick fluty notes from a scale, louder when higher, then a quiet twitter.
  blackbird(r) {
    const home = r.uniform(2050, 2350);
    const notes = Array.from({ length: r.int(4, 6) }, () => {
      const f = home * r.choice([1, 1.125, 1.25, 1.335, 1.5]), long = r.uniform(0.09, 0.17);
      return [[[0, long, r.choice([[f * 0.96, f, f], [f, f * 1.09, f * 1.05], [f * 1.08, f]]), 0.6 + 0.7 * (f / home - 1)]], r.uniform(0.015, 0.05)];
    });
    return join(...notes, [times(r.int(5, 9), 0.055, () => { const f = r.uniform(4600, 6400); return [0.036, [f, f * r.choice([0.8, 1.2])], 0.3]; }), 0]);
  },
  // Plain chirps.
  sparrow(r) {
    const f = r.uniform(3500, 4100);
    let at = 0;
    return Array.from({ length: r.int(3, 6) }, () => {
      const g = f * r.uniform(0.96, 1.05), note = [at, r.uniform(0.06, 0.085), [g * 0.85, g * 1.08, g * 0.78], r.uniform(0.7, 1)];
      at += r.uniform(0.26, 0.5);
      return note;
    });
  },
};

// species, seat from left to right, nearness, brightness, echo, seconds between songs
const SINGERS = [["chaffinch", 0.3, 0.36, 0.6, 0.12, 9], ["greatTit", 0.75, 0.24, 0.55, 0.12, 12], ["robin", 0.5, 0.3, 0.65, 0.12, 9],
  ["songThrush", 0.9, 0.17, 0.42, 0.14, 13], ["blueTit", 0.12, 0.2, 0.6, 0.08, 14], ["blackbird", 0.62, 0.17, 0.4, 0.13, 12],
  ["sparrow", 0.05, 0.14, 0.5, 0.08, 8], ["chaffinch", 0.95, 0.07, 0.3, 0.1, 11], ["robin", 0.2, 0.07, 0.3, 0.1, 10]];

// Everything is written round the end of the loop to its start, so the loop has no seam.
// It takes seconds on a phone, so it runs in a worker (birds.worker.js).
export function birdsong() {
  const left = new Float32Array(LENGTH), right = new Float32Array(LENGTH), echoes = new Float32Array(LENGTH);
  SINGERS.forEach(([species, seat, near, air, echo, pause], who) => {
    const r = stream(8, `singer ${who} ${species.toLowerCase()}`), pan = (0.15 + 0.7 * seat) * (Math.PI / 2);
    const toLeft = near * Math.cos(pan), toRight = near * Math.sin(pan);

    const whistle = (at, seconds, curve, loud) => {
      const count = Math.round(seconds * RATE), from = Math.round(at * RATE), attack = Math.min(0.012, seconds / 4) * RATE;
      const steps = curve.slice(1).map((hz, i) => Math.log(hz / curve[i]));
      let phase = 0, dulled = 0, wobble = 0;
      for (let i = 0; i < count; i++) {
        const x = i / count, along = x * steps.length, k = Math.floor(along), f = along - k;
        wobble += 0.02 * (r.random() - 0.5 - wobble); // muscles are never quite steady
        phase += (TAU / RATE) * curve[k] * Math.exp(steps[k] * f * f * (3 - 2 * f)) * (1 + 0.12 * wobble);
        const rise = Math.min(1, i / attack), fall = Math.min(1, (1 - x) / 0.55), tone = Math.sin(phase);
        const overtones = 0.1 * tone * Math.cos(phase) + 0.015 * tone * (3 - 4 * tone * tone); // the 2nd and 3rd
        const y = loud * rise * (2 - rise) * fall * fall * (3 - 2 * fall) * (1 + 1.5 * wobble) * (tone + overtones);
        dulled += air * (y - dulled); // distance takes off the top
        const j = (from + i) % LENGTH;
        left[j] += dulled * toLeft;
        right[j] += dulled * toRight;
        echoes[j] += dulled * echo;
      }
    };

    const songs = Array.from({ length: 3 }, () => SPECIES[species](r)), starts = [];
    let pick = 0, again = r.int(2, 3);
    for (let at = r.uniform(0, pause); at < SECONDS - 0.5; at += pause * r.uniform(0.7, 1.4)) starts.push(at);
    for (const at of starts) { // a song two or three times over, then the next
      if (!again--) [pick, again] = [(pick + 1) % songs.length, r.int(1, 2)];
      const tune = r.uniform(0.995, 1.005), loud = r.uniform(0.75, 1), cut = r.random() < 0.25 ? 1 : 0;
      for (const [start, seconds, curve, level] of songs[pick].slice(0, songs[pick].length - cut))
        whistle(at + start + r.uniform(0, 0.004), seconds, curve.map(hz => hz * tune), level * loud * r.uniform(0.9, 1));
    }
  });

  let low = 0;
  for (const x of echoes) low += 0.4 * (x - low); // where the filter stands when the loop comes round
  for (let i = 0; i < LENGTH; i++) echoes[i] = low += 0.4 * (echoes[i] - low);
  [left, right].forEach((out, side) => {
    const hedge = stream(side, "hedge");
    for (let tap = 0; tap < 45; tap++) { // a short echo, as in a garden
      const late = 0.008 + 0.32 * hedge.random() ** 1.4, gain = (hedge.random() < 0.5 ? -0.3 : 0.3) * Math.exp(-late * 11);
      const delay = Math.round(late * RATE);
      for (let i = 0; i < delay; i++) out[i] += gain * echoes[LENGTH - delay + i];
      for (let i = delay; i < LENGTH; i++) out[i] += gain * echoes[i - delay];
    }
    // Leaves: soft noise that swells a whole number of times. Its tail fades into its head.
    const rng = stream(side, "leaves"), head = new Float32Array(RATE);
    let a = 0, b = 0;
    for (let i = 0; i < LENGTH + RATE; i++) {
      a += 0.3 * (rng.gauss(0, 1) - a);
      b += 0.035 * (a - b);
      const j = i % LENGTH, turn = (TAU * j) / LENGTH, x = (Math.PI / 2) * (j / RATE);
      let rustle = a - b;
      if (i < RATE) { head[i] = rustle; continue; }
      if (i >= LENGTH) rustle = head[j] * Math.sin(x) + rustle * Math.cos(x);
      out[j] += 0.012 * (0.65 + 0.2 * Math.sin(4 * turn) + 0.15 * Math.sin(9 * turn + 1)) * rustle;
    }
  });
  return [left, right];
}
