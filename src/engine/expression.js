// How a player shapes the written notes, after the KTH rules (Friberg, Bresin and
// Sundberg 2006). The overview gives the rules in words, so the amounts are ours.
//
// tempo:    how far the beat bends over a phrase. Steady left-hand patterns can carry it;
//           syncopated music cannot (Temperley 2007, chapter 10).
// dynamics: phrase arch, louder when higher, and stress on tense notes and chords.
// clock:    slow 1/f wandering of the beat, in seconds.
const AMOUNTS = {
  nocturne: { tempo: 1.35, dynamics: 1.1, clock: 0.008 },
  flowing: { tempo: 1, dynamics: 1, clock: 0.008 },
  sonata: { tempo: 0.6, dynamics: 1.1, clock: 0.006 },
  waltz: { tempo: 0.6, dynamics: 1, clock: 0.006 },
  guitar: { tempo: 0.6, dynamics: 0.9, clock: 0.007 },
  musicbox: { tempo: 0.5, dynamics: 0.5, clock: 0.004 },
  cello: { tempo: 1, dynamics: 1.1, clock: 0.008 },
  strings: { tempo: 0.8, dynamics: 1, clock: 0.008 },
  chamber: { tempo: 0.7, dynamics: 1, clock: 0.007 },
  elpiano: { tempo: 0.25, dynamics: 0.8, clock: 0.006 },
  sleep: { tempo: 0, dynamics: 0.3, clock: 0.006 },
  focus: { tempo: 0, dynamics: 0.3, clock: 0.003 },
  jazz: { tempo: 0, dynamics: 0.9, clock: 0.005 },
  lofi: { tempo: 0, dynamics: 0.8, clock: 0 },
  synthwave: { tempo: 0, dynamics: 0.4, clock: 0 },
  chiptune: { tempo: 0, dynamics: 0, clock: 0 },
};
const PLAIN = { tempo: 0, dynamics: 0, clock: 0.006 };
export const amounts = (style, character) => AMOUNTS[style] ?? AMOUNTS[character] ?? PLAIN;

// A phrase: 0 at both ends, 1 at its peak just after the middle.
export const arch = (x, peak = 0.55) => 1 - (x < peak ? (peak - x) / peak : (x - peak) / (1 - peak)) ** 2;
const swell = (arch8, arch4) => arch8 - 2 / 3 + 0.5 * (arch4 - 2 / 3); // averages to nothing
// Slowing to a stop at the end, like a runner braking evenly: speed squared falls in a line.
const REST = 0.55, RITARD = 2; // speed at the end, and bars it takes

// Tempo relative to the average, `at` bars into a section of eight. Both levels of phrase
// act at once. `final` marks the end of a piece, where slowing down replaces the arch.
export function tempoAt(at, amount, final) {
  const from = 8 - RITARD, end = Math.min(at, from - 1e-6);
  const bend = amount * 0.07 * swell(arch((final ? end : at) / 8), arch((final ? end : at) % 4 / 4));
  if (!final || at <= from || !amount) return 1 + bend;
  return (1 + bend) * Math.sqrt(1 - (1 - REST ** 2) * ((at - from) / RITARD));
}

// Distance round the circle of fifths: how far a note is from a root, 0 to 6.
export function charge(pc, root) {
  const steps = ((((pc - root) * 7) % 12) + 12) % 12;
  return Math.min(steps, 12 - steps);
}
const mean = list => list.reduce((a, b) => a + b, 0) / (list.length || 1);
export const chordCharge = (pcs, root) => mean(pcs.map(pc => charge(pc, root)));

// Gain follows velocity to the power 1.3, so a change of d dB is this factor.
const louder = db => 10 ** (db / 26);

// Loudness of one bar's notes. chord and next: pitch classes, root first.
export function shape(events, { amount, at, chord, next, root, centre, bar = 16 }) {
  if (!amount) return events;
  const here = chordCharge(chord, root), there = next ? chordCharge(next, root) : here;
  return events.map(e => {
    if (typeof e.pitch !== "number") return e;
    const x = Math.min(1, Math.max(0, e.pos / bar));
    let db = 0;
    if (at !== undefined) db += 3 * swell(arch((at + x) / 8), arch(((at + x) % 4) / 4));
    db += 0.8 * (here + (there - here) * x - 2); // grow towards the tense chords
    if (e.lead) db += (2 * (e.pitch - centre)) / 12 + 0.35 * (charge(e.pitch % 12, chord[0]) - 1.8);
    return { ...e, velocity: Math.max(0.06, Math.min(1, e.velocity * louder(amount * db))) };
  });
}

// Tiny breaths in the tune: after a fragment ends, and between repeats of one note.
export function punctuate(line) {
  return line.map((e, i) => {
    const next = line[i + 1];
    if (!next || next.pos - e.pos > e.length + 0.01) return e;
    if (next.pitch === e.pitch) return { ...e, length: Math.max(0.5, e.length - 0.5) };
    const leap = Math.abs(next.pitch - e.pitch) >= 5, long = e.length >= 4 && next.length <= e.length / 2;
    return leap || long ? { ...e, length: Math.max(0.5, e.length * 0.82) } : e;
  });
}
