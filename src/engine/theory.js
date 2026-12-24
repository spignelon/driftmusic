// Scales, chords and voice leading. Pitches are MIDI note numbers.

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  // Ragas: every note they may use, as semitones above Sa.
  yaman: [0, 2, 4, 6, 7, 9, 11],
  bhupali: [0, 2, 4, 7, 9],
  durga: [0, 2, 5, 7, 9],
  desh: [0, 2, 4, 5, 7, 9, 10, 11],
  malkauns: [0, 3, 5, 8, 10],
  bhairavi: [0, 1, 3, 5, 7, 8, 10],
};
export const MINOR = new Set(["dorian", "aeolian"]);
export const KEY_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

// Weighted moves between scale degrees: degree -> [targets, weights].
const MAJOR_MOVES = [
  [[3, 5, 1, 4, 2], [4, 4, 3, 2, 2]], [[4, 2, 3, 0], [6, 1, 2, 1]], [[5, 3, 1], [5, 3, 1]],
  [[4, 0, 1, 2, 5], [4, 3, 2, 2, 1]], [[0, 5, 2, 3], [5, 3, 2, 1]], [[1, 3, 4, 2], [4, 4, 2, 1]],
  [[0, 2], [3, 2]],
];
const MINOR_MOVES = [
  [[5, 3, 6, 2, 4], [4, 4, 3, 2, 1]], [[4, 0], [4, 1]], [[5, 3, 6], [4, 3, 2]],
  [[6, 0, 4, 2], [4, 3, 2, 1]], [[0, 5, 3], [5, 3, 1]], [[6, 2, 3, 1, 0], [4, 3, 3, 1, 1]],
  [[2, 0, 5], [4, 3, 2]],
];

export const range = (low, high) => Array.from({ length: high - low }, (_, i) => low + i);

export function scaleNotes(root, mode, low, high) {
  const pcs = new Set(MODES[mode].map(s => (root + s) % 12));
  return range(low, high + 1).filter(n => pcs.has(n % 12));
}
export const chordPcs = (root, mode, degree, size) =>
  range(0, size).map(i => (root + MODES[mode][(degree + 2 * i) % 7]) % 12);

// The chords that may follow this one, and how likely each is.
export const moves = (mode, degree) => (MINOR.has(mode) ? MINOR_MOVES : MAJOR_MOVES)[degree];

export function nextDegree(rng, mode, degree) {
  const [targets, weights] = moves(mode, degree);
  return rng.weighted(targets, weights);
}

// The five nearest keys to a major and to a minor key, as [semitones up, family, weight]
// (Temperley 2007, chapter 7). The weights are ours.
const NEAR = {
  major: [[7, "major", 4], [9, "minor", 3], [5, "major", 3], [4, "minor", 1], [0, "minor", 1]],
  minor: [[3, "major", 5], [8, "major", 2], [5, "minor", 2], [7, "minor", 2], [0, "major", 1]],
};
export const family = mode => (MINOR.has(mode) ? "minor" : "major");
export function nearKey(rng, root, mode, modes) {
  const from = family(mode), options = NEAR[from].filter(([, to]) => modes.some(m => family(m) === to));
  const [up, to] = rng.weighted(options, options.map(o => o[2]));
  const same = modes.filter(m => family(m) === to);
  return [(root + up) % 12, to === from && rng.random() < 0.7 ? mode : rng.choice(same)];
}

export const best = (list, score) => list.reduce((a, b) => (score(b) < score(a) ? b : a));
export const nearest = (notes, target) => best(notes, n => Math.abs(n - target));

export function voiceLead(previous, pcs, low, high) {
  let centre = previous.length ? previous.reduce((a, b) => a + b, 0) / previous.length : (low + high) / 2;
  centre = Math.max(low + 4, Math.min(high - 4, centre));
  const voiced = pcs.map(pc => {
    const options = range(low, high + 1).filter(n => n % 12 === pc);
    if (!previous.length) return nearest(options, centre);
    return best(options, n => Math.min(...previous.map(p => Math.abs(n - p))) + 0.3 * Math.abs(n - centre));
  });
  return [...new Set(voiced)].sort((a, b) => a - b);
}
