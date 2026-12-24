// Accompaniments for the "song" styles: what plays under the melody in one bar.
// comp(c, {pcs, bass, energy, pattern, bar, final}) returns note events.
import * as T from "../theory.js";
import { ev, chordNotes } from "./common.js";
import { Comper } from "../comping.js";

// Left-hand figures as [position, chord-tone index].
const FLOWING = [
  [[0, 1], [4, 2], [8, 3], [12, 2]], [[0, 1], [2, 2], [4, 3], [6, 4], [8, 3], [10, 2]], [[8, 1], [8, 2], [8, 3]],
  [[6, 3], [8, 2], [14, 4]], [[2, 2], [6, 3], [10, 4], [14, 3]], [[4, 1], [4, 3], [12, 2], [12, 4]],
  [[3, 2], [6, 4], [9, 3], [12, 5]],
];
const NOCTURNE = [[2, 3, 4, 3, 2], [1, 3, 5, 4, 3], [3, 4, 5, 4, 2], [2, 4, 3, 5, 4]];

// The left hand breathes with the phrase: a full bar, then one that leaves off early,
// a full bar again, and at the end a chord left ringing.
function breathe(c, out, bar, length, level) {
  if (bar % 2 === 0) return out;
  const closing = bar % 4 === 3, cut = length === 12 ? (closing ? 4 : 8) : (closing ? 8 : 12);
  const kept = out.filter(e => e.pos < cut);
  if (closing)
    c.voicing.slice(-3).forEach((n, i) => kept.push(ev(out[0].instrument, cut + i * 0.35, length - cut, n, c.velocity(level, 0.05))));
  return kept;
}

function piano(c, { pcs, bass, energy, bar }) {
  const low = bass >= 36 ? bass : bass + 12;
  // Leave room above the bass: close notes this low blur together.
  const tones = [low, ...T.range(Math.max(low + 7, 47), low + 31).filter(n => pcs.slice(0, 4).includes(n % 12))];
  const { character } = c.movement;
  // The figure changes from phrase to phrase within a movement.
  let figure = c.movement.figure + Math.floor(bar / 4);
  const loud = 0.26 + 0.24 * energy;
  const out = [];
  const play = (pos, index, length, level = loud) =>
    out.push(ev("piano", pos, length, tones[index % tones.length], c.velocity(level, 0.08)));

  if (character === "nocturne") {
    const shape = NOCTURNE[figure % NOCTURNE.length];
    for (const half of [0, 8]) {
      play(half, 0, 8, loud + 0.04);
      shape.forEach((index, i) => play(half + ((i + 1) * 8) / 6, index, 8 - ((i + 1) * 8) / 6, loud - 0.08));
    }
  } else if (character === "sonata") {
    figure %= 4;
    if (figure === 0) { // Alberti bass
      const step = energy > 0.6 ? 1 : 2;
      for (let i = 0; i < (energy > 0.6 ? 16 : 8); i++) play(i * step, [1, 3, 2, 3][i % 4], step, loud + (i % 4 ? -0.04 : 0.1));
    } else if (figure === 1) { // repeated chords
      for (let i = 0; i < 16; i += energy > 0.5 ? 2 : 4)
        for (const index of [1, 2, 3]) play(i, index, 2, loud + (i ? -0.06 : 0.14));
    } else if (figure === 2) { // rolling octaves
      const step = energy > 0.7 ? 1 : 2;
      for (let i = 0; i < 16; i += step) out.push(ev("piano", i, 2, low + ((i / step) % 2 ? 12 : 0), c.velocity(loud, 0.08)));
    } else { // triplets
      for (let i = 0; i < 12; i++) play((i * 4) / 3, 1 + (i % 3), 4 / 3, loud + (i % 3 ? -0.05 : 0.08));
    }
    if (figure !== 2) play(0, 0, figure === 3 ? 16 : 4, loud + 0.12);
  } else {
    play(0, 0, 16, loud + 0.06);
    for (const [pos, index] of FLOWING[figure % FLOWING.length]) {
      if (pos && c.rng.random() > 0.55 + energy * 0.45) continue;
      play(pos, index, 16 - pos);
    }
  }
  if (energy > 0.72) out.push(ev("piano", 0, 8, low >= 40 ? low - 12 : low + 12, c.velocity(loud + 0.12)));
  return breathe(c, out, bar, 16, loud - 0.04);
}

function strings(c, { pcs, bass, energy, pattern }) {
  const out = [ev("cellos", 0, 17, bass < 36 ? bass + 12 : bass, c.velocity(0.45 + 0.2 * energy))];
  for (const n of c.voicing.slice(energy > 0.45 ? -3 : -2)) out.push(ev("strings", 0, 17, n, c.velocity(0.3 + 0.25 * energy)));
  if (pattern === 1 || pattern === 2 || energy > 0.7) {
    const chord = [...c.voicing, c.voicing[0] + 12, c.voicing[1 % c.voicing.length] + 12];
    const step = energy > 0.6 ? 2 : 4;
    for (let i = 0; i * step < 16; i++) out.push(ev("harp", i * step, 8, chord[i % chord.length], c.velocity(0.3)));
  }
  if (pattern === 3) out.push(ev("bass", 0, 8, bass, c.velocity(0.5)));
  return out;
}

function sleep(c, { bass, energy }) {
  const low = bass >= 36 ? bass : bass + 12;
  const out = [ev("organ", 0, 17, low + 12, c.velocity(0.22, 0.04))];
  for (const n of c.voicing.slice(-2)) out.push(ev("strings", 0, 17, n, c.velocity(0.2 + 0.1 * energy, 0.04)));
  out.push(ev("piano", 0, 16, low, c.velocity(0.22, 0.04)));
  // Two or three quiet notes drifting upwards in the second half.
  c.voicing.slice(0, 2 + (c.movement.figure % 2)).forEach((n, i) =>
    out.push(ev("piano", 6 + i * 3, 10 - i * 3, n, c.velocity(0.18, 0.04))));
  return out;
}

// Deep focus: a steady marimba figure that changes only between movements.
const OSTINATI = [[0, 3, 6, 8, 11, 14], [0, 2, 5, 8, 10, 13], [0, 4, 6, 10, 12, 14], [0, 3, 6, 9, 12, 14],
  [0, 2, 6, 8, 12, 14], [0, 3, 7, 8, 11, 15], [0, 4, 7, 10, 12, 15], [0, 2, 4, 8, 10, 12]];
const SHAPES = [[0, 2, 1, 2], [0, 1, 2, 3], [3, 1, 2, 0], [0, 2, 3, 1]];

function focus(c, { pcs, energy }) {
  const tones = chordNotes(pcs.slice(0, 4), 52, 69);
  const shape = SHAPES[c.movement.figure % SHAPES.length];
  const out = OSTINATI[c.movement.figure].map((pos, i) =>
    ev("marimba", pos, 3, tones[shape[i % shape.length] % tones.length], c.velocity((i ? 0.3 : 0.42) + 0.1 * energy, 0.05)));
  for (const n of c.voicing.slice(-3)) out.push(ev("epiano", 0, 15, n, c.velocity(0.22, 0.04)));
  out.push(ev("strings", 0, 17, c.voicing[0], c.velocity(0.16 + 0.1 * energy, 0.03)));
  return out;
}

function musicbox(c, { pcs, bass, energy }) {
  const low = bass >= 43 ? bass : bass + 12;
  const tones = chordNotes(pcs.slice(0, 3), low + 3, low + 22);
  const shape = SHAPES[c.movement.figure % SHAPES.length];
  const out = [ev("harp", 0, 8, low, c.velocity(0.3, 0.04))];
  const step = energy > 0.65 ? 2 : 4;
  for (let pos = step, i = 0; pos < 16; pos += step, i++)
    out.push(ev("harp", pos, 8, tones[shape[i % 4] % tones.length], c.velocity(0.2 + 0.08 * energy, 0.04)));
  return out;
}

function waltz(c, { bass, energy, pattern, bar }) {
  const low = bass >= 36 ? bass : bass + 12;
  const loud = 0.22 + 0.22 * energy;
  const out = [ev("upright", 0, 6, low, c.velocity(loud + 0.14, 0.06))];
  const chord = c.voicing.slice(-3);
  if (pattern === 1 && energy > 0.35) { // flowing version
    [4, 6, 8, 10].forEach((pos, i) => out.push(ev("upright", pos, 3, chord[[0, 1, 2, 1][i] % chord.length], c.velocity(loud - 0.03, 0.05))));
  } else {
    for (const pos of [4, 8]) for (const n of chord) out.push(ev("upright", pos, 3, n, c.velocity(loud - 0.05, 0.05)));
  }
  if (energy > 0.45 || pattern === 3)
    for (const n of c.voicing.slice(-2)) out.push(ev("strings", 0, 13, n, c.velocity(0.18 + 0.2 * energy, 0.04)));
  return [...breathe(c, out.filter(e => e.instrument === "upright"), bar, 12, loud - 0.06), ...out.filter(e => e.instrument !== "upright")];
}

function elpiano(c, { pcs, bass, energy, bar, final }) {
  if (c.comper?.movement !== c.movementNumber) {
    c.comper = new Comper(c.accompany, { instrument: "epiano", level: 0.32, textures: ["block", "rolled", "broken"] });
    c.comper.movement = c.movementNumber;
  }
  const out = c.comper.bar(c, { pcs, energy, place: bar });
  const fifth = T.nearest(chordNotes([pcs[2]], 31, 52), bass + 7);
  out.push(ev("bass", 0, final ? 16 : [8, 10, 6, 12][bar % 4], bass, c.velocity(0.55)));
  if (energy > 0.3 && bar % 4 !== 3) out.push(ev("bass", bar % 2 ? 10 : 8, 6, fifth, c.velocity(0.4)));
  return out;
}

// Fingerpicking: chord-tone index for each eighth note. 0 is the bass string.
const PICKING = [[0, 2, 3, 1, 0, 2, 4, 3], [0, 3, 2, 3, 1, 3, 2, 3], [0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 4, 2, 1, 3, 4, 3],
  [0, 3, 1, 2, 0, 3, 1, 2], [0, 4, 3, 2, 1, 2, 3, 2], [0, 2, 3, 4, 1, 4, 3, 2], [0, 1, 3, 2, 4, 2, 3, 1]];

function guitar(c, { pcs, bass, energy }) {
  const low = bass >= 40 ? bass : bass + 12;
  const tones = [low, ...chordNotes(pcs.slice(0, 4), low + 3, low + 24)];
  return PICKING[c.movement.figure].flatMap((index, i) => {
    // Gentle playing leaves some of the off-beats out.
    if (i % 2 && c.rng.random() > 0.5 + energy) return [];
    return [ev("guitar", i * 2, i % 4 ? 6 : 10, tones[index % tones.length], c.velocity((i % 4 ? 0.26 : 0.4) + 0.12 * energy, 0.06))];
  });
}

function cello(c, { pcs, bass, energy, pattern }) {
  const low = bass >= 36 ? bass : bass + 12;
  const out = [ev("piano", 0, 16, low, c.velocity(0.28 + 0.1 * energy, 0.05))];
  const tones = chordNotes(pcs.slice(0, 4), 57, 74);
  const shape = SHAPES[c.movement.figure % SHAPES.length];
  const step = energy > 0.6 ? 2 : 4;
  for (let pos = step, i = 0; pos < 16; pos += step, i++)
    out.push(ev(pattern === 2 ? "harp" : "piano", pos, 8, tones[shape[i % 4] % tones.length], c.velocity(0.18 + 0.1 * energy, 0.04)));
  return out;
}

// The winds take turns, one per section.
const SOLOISTS = [["flute", [69, 88]], ["oboe", [64, 83]], ["clarinet", [58, 77]], ["horn", [50, 68]],
  ["flute", [69, 88]], ["clarinet", [58, 77]], ["oboe", [64, 83]], ["bassoon", [46, 65]]];

function chamber(c, { pcs, bass, energy, pattern, bar, final }) {
  const out = [ev("cellos", 0, 17, bass < 36 ? bass + 12 : bass, c.velocity(0.35 + 0.2 * energy))];
  for (const n of c.voicing.slice(energy > 0.5 ? -3 : -2)) out.push(ev("strings", 0, 17, n, c.velocity(0.22 + 0.24 * energy)));
  if (pattern % 2 === 0 || energy > 0.6)
    for (const pos of energy > 0.65 ? [0, 4, 8, 12] : [0, 8]) out.push(ev("bass", pos, 4, bass, c.velocity(0.42 + 0.15 * energy)));
  // A second wind holds a harmony note under the soloist in fuller passages.
  if (energy > 0.55 && bar % 2 === 0) {
    const partner = c.voice.lead === "clarinet" ? "bassoon" : "clarinet";
    const notes = partner === "bassoon" ? chordNotes(pcs.slice(1, 3), 46, 60) : chordNotes(pcs.slice(1, 3), 57, 70);
    out.push(ev(partner, 0, 16, notes[0], c.velocity(0.26)));
  }
  if (final && energy > 0.55) {
    const drum = bass < 40 ? bass + 12 : bass;
    for (const pos of energy > 0.7 ? [8, 10, 12, 14] : [12]) out.push(ev("timpani", pos, 4, drum, c.velocity(0.3 + 0.2 * energy)));
  }
  return out;
}

export const SONG = {
  default: { comp: piano },
  strings: { comp: strings },
  sleep: { comp: sleep },
  focus: { comp: focus },
  musicbox: { comp: musicbox },
  waltz: { comp: waltz },
  elpiano: { comp: elpiano },
  guitar: { comp: guitar },
  cello: { comp: cello },
  chamber: {
    comp: chamber,
    voice: c => {
      const [lead, range] = SOLOISTS[c.section % SOLOISTS.length];
      return { lead, range };
    },
  },
};
