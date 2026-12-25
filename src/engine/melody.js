// Chooses the notes of a tune. Each candidate is scored as
//   range x closeness x key x contour
// (the first three are Temperley's model of melody, 2008), and the best one wins.
import { MINOR } from "./theory.js";

export const RANGE = 29, CLOSE = 7.2; // variances in semitones squared: around the centre, and around the last note
// How often each degree of the scale is sung in 6,217 folk songs (Temperley 2007, figure 4.7).
// The other modes borrow the profile of the scale they are closest to.
export const PROFILE = {
  major: [0.184, 0.155, 0.191, 0.109, 0.214, 0.078, 0.055],
  minor: [0.192, 0.149, 0.179, 0.144, 0.201, 0.038, 0.053],
};
export const profile = mode => PROFILE[MINOR.has(mode) ? "minor" : "major"];
const PLAIN = [1, 0.55, 0.85, 0.5, 0.9, 0.6, 0.45]; // before the published values were used

// scale, chord: notes on offer. previous: the last note or null. step: the motif's move in scale steps.
export function pickNote(rng, { scale, chord, degreeOf, mode, centre, previous, leap, step, strong, without, goal = null }) {
  const offer = strong ? chord : scale;
  const from = previous === null ? null : scale.indexOf(nearestOf(scale, previous));
  const aim = from === null ? null : scale[Math.max(0, Math.min(scale.length - 1, from + step))];
  const settled = without.has("profile") ? PLAIN : profile(mode);
  let best = offer[0], top = -Infinity;
  for (const pitch of offer) {
    let score = -((pitch - centre) ** 2) / (2 * RANGE) + Math.log(settled[degreeOf(pitch)] ?? 0.05);
    if (previous !== null) {
      const move = pitch - previous;
      score -= move ** 2 / (2 * CLOSE);
      score -= (pitch - aim) ** 2 / 5; // follow the outline of the motif
      if (move === 0) score -= step === 0 ? 1.5 : 4; // standing still is dull
      if (Math.abs(move) > 9) score -= 20;
      if (leap > 7 && move > 0) score -= 4; // after a leap, turn back
      if (leap < -7 && move < 0) score -= 4;
      // A small step tends to be followed by another the same way.
      if (!without.has("inertia") && leap && Math.abs(leap) <= 2 && Math.abs(move) <= 3 && move * leap > 0) score += 0.5;
    }
    // Just before a landing: close to the note it will land on, but not on it.
    if (goal !== null) score -= pitch === goal ? 6 : (pitch - goal) ** 2 / 12;
    score += 0.45 * rng.random();
    if (score > top) [best, top] = [pitch, score];
  }
  return best;
}

const nearestOf = (notes, target) => notes.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
