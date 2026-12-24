// Chooses the notes of a tune. Each candidate is scored as
//   range x closeness x key x contour
// (the first three after Temperley's model of melody), and the best one wins.
import { MODES } from "./theory.js";

const RANGE = 29, CLOSE = 7.2; // spread in semitones squared, around the centre and the last note
// How settled each degree of the scale sounds: home, third and fifth most.
const STABLE = [1, 0.55, 0.85, 0.5, 0.9, 0.6, 0.45];

// scale, chord: notes on offer. previous: the last note or null. step: the motif's move in scale steps.
export function pickNote(rng, { scale, chord, root, mode, centre, previous, leap, step, strong }) {
  const offer = strong ? chord : scale;
  const from = previous === null ? null : scale.indexOf(nearestOf(scale, previous));
  const aim = from === null ? null : scale[Math.max(0, Math.min(scale.length - 1, from + step))];
  let best = offer[0], top = -Infinity;
  for (const pitch of offer) {
    const degree = MODES[mode].indexOf((pitch - root + 120) % 12);
    let score = -((pitch - centre) ** 2) / (2 * RANGE) + Math.log(STABLE[degree] ?? 0.3);
    if (previous !== null) {
      const move = pitch - previous;
      score -= move ** 2 / (2 * CLOSE);
      score -= (pitch - aim) ** 2 / 5; // follow the outline of the motif
      if (move === 0) score -= step === 0 ? 1.5 : 4; // standing still is dull
      if (Math.abs(move) > 9) score -= 20;
      if (leap > 7 && move > 0) score -= 4; // after a leap, turn back
      if (leap < -7 && move < 0) score -= 4;
    }
    score += 0.45 * rng.random();
    if (score > top) [best, top] = [pitch, score];
  }
  return best;
}

const nearestOf = (notes, target) => notes.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
