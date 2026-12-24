// Scores every style's tunes:  node tests/melody-report.mjs
// It measures things that usually separate a tune from random notes. It cannot
// tell whether music is beautiful; only listening can.
import { Composer } from "../src/engine/composer.js";
import { STYLES } from "../src/engine/styles.js";
import { MODES, chordPcs, scaleNotes } from "../src/engine/theory.js";
import { stream } from "../src/engine/random.js";

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], BIASES = [-0.4, 0, 0.4], BARS = 240;

// The melody as a list of notes, bar by bar. With `random`, pitches are replaced
// by random notes of the same scale and range: the yardstick the composer must beat.
function melody(name, random) {
  const style = STYLES[name], tunes = [];
  for (const seed of SEEDS) for (const bias of BIASES) {
    const bars = new Composer(name, seed, bias).bars(), rng = stream(seed, "noise"), notes = [];
    for (let i = 0; i < BARS; i++) {
      const bar = bars.next().value, [root, mode, degree] = bar.info.chord;
      const step = bar.duration / style.bar;
      const chord = style.kind === "raga" ? null : chordPcs(root, mode, degree, Math.min(4, style.chordSize));
      for (const [pos, pitch] of bar.info.melody ?? []) {
        let p = pitch;
        if (random) p = rng.choice(scaleNotes(root, mode, pitch - 9, pitch + 9));
        notes.push({ piece: bar.info.piece ?? bar.info.lead, bar: i, pos, pitch: p, time: bar.start + pos * step, beat: step * (style.kind === "raga" ? 2 : 4), chord, root, mode });
      }
    }
    tunes.push(notes);
  }
  return tunes;
}

function score(name, random = false) {
  const style = STYLES[name];
  const tally = {};
  const count = (key, hit) => {
    const t = (tally[key] ??= [0, 0]);
    t[0] += hit ? 1 : 0;
    t[1]++;
  };
  for (const notes of melody(name, random)) {
    const shapes = [];
    let bar = null, shape = [];
    notes.forEach((n, i) => {
      const next = notes[i + 1], previous = notes[i - 1];
      const gap = next ? next.time - n.time : 8;
      // A new raga, with a new soloist, is a fresh start and not a leap.
      const joined = previous && previous.piece === n.piece && n.time - previous.time < 4 * n.beat;
      if (joined) {
        const move = n.pitch - previous.pitch;
        count("steps", Math.abs(move) <= 5);
        count("bigLeaps", Math.abs(move) > 9);
        if (Math.abs(move) > 7 && next && next.time - n.time < 4 * n.beat)
          count("recover", (next.pitch - n.pitch) * move <= 0 && Math.abs(next.pitch - n.pitch) <= 7);
      }
      if (n.chord) {
        const strong = n.pos % style.strong === 0 || gap >= 1.5 * n.beat;
        const inChord = n.chord.includes(n.pitch % 12);
        if (strong) {
          count("chordFit", inChord);
          // A semitone above a chord note, held or accented, sounds wrong.
          count("clash", !inChord && n.chord.includes((n.pitch + 11) % 12));
        }
      } else count("inRaga", MODES[n.mode].includes((n.pitch - n.root + 120) % 12));
      count("breath", gap >= 1.5 * n.beat);
      if (n.bar !== bar) {
        if (shape.length > 2) shapes.push(shape.join());
        [bar, shape] = [n.bar, []];
      } else shape.push(Math.sign(n.pitch - previous.pitch));
    });
    // Does the outline of a bar come back within the next minute or so?
    shapes.forEach((s, i) => i >= 16 && count("returns", shapes.slice(i - 16, i).includes(s)));
  }
  const out = Object.fromEntries(Object.entries(tally).map(([k, [hit, all]]) => [k, hit / all]));
  // With hardly any big leaps, how they are followed up is not worth measuring.
  if (out.bigLeaps < 0.01) delete out.recover;
  return out;
}

// Lowest (or highest, for bigLeaps and clash) acceptable value of each measure.
export const LIMITS = { steps: 0.72, bigLeaps: 0.06, recover: 0.6, chordFit: 0.72, clash: 0.07, inRaga: 1, breath: 0.05, returns: 0.2 };
const LOWER_IS_BETTER = new Set(["bigLeaps", "clash"]);
// Jazz leans on tension; fast runs and arpeggio-like styles leap more.
const EXCEPTIONS = { jazz: { chordFit: 0.65, clash: 0.12 } };

let failures = 0;
const pct = v => (v === undefined ? "   -" : `${Math.round(v * 100)}%`.padStart(4));
console.log("style".padEnd(11), Object.keys(LIMITS).map(k => k.padStart(9)).join(""));
for (const name of Object.keys(STYLES).filter(n => STYLES[n].kind !== "loops")) {
  const got = score(name), noise = score(name, true), bad = [];
  for (const [key, limit] of Object.entries({ ...LIMITS, ...EXCEPTIONS[name] })) {
    if (got[key] === undefined) continue;
    if (LOWER_IS_BETTER.has(key) ? got[key] > limit : got[key] < limit) bad.push(key);
  }
  failures += bad.length;
  console.log(name.padEnd(11), Object.keys(LIMITS).map(k => pct(got[k]).padStart(9)).join(""), bad.length ? ` FAIL ${bad}` : "");
  console.log("  (random)".padEnd(11), Object.keys(LIMITS).map(k => pct(noise[k]).padStart(9)).join(""));
}
console.log(failures ? `${failures} measures below their limit` : "all styles pass");
process.exitCode = failures ? 1 : 0;
