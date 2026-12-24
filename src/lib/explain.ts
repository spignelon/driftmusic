// Turns the composer's numbers into the names a listener knows.
import { MODES, KEY_NAMES, chordPcs } from "../engine/theory.js";

const MODE = MODES as Record<string, number[]>;
const KEYS = KEY_NAMES as string[];
const SARGAM = ["S", "r", "R", "g", "G", "m", "M", "P", "d", "D", "n", "N"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

export const noteName = (midi: number) => `${KEYS[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const pitchName = (pc: number) => KEYS[((pc % 12) + 12) % 12];
export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const sargam = (semitones: number) => {
  const octave = Math.floor(semitones / 12);
  return SARGAM[((semitones % 12) + 12) % 12] + (octave < 0 ? "̣" : octave > 0 ? "̇" : ""); // dot below or above
};
export const scaleOf = (root: number, mode: string) => MODE[mode].map(s => pitchName(root + s));

export function chord(root: number, mode: string, degree: number, size: number) {
  const pcs: number[] = chordPcs(root, mode, degree, size);
  const [third, fifth, seventh, ninth] = pcs.slice(1).map(p => (p - pcs[0] + 12) % 12);
  const minor = third === 3, dim = minor && fifth === 6;
  let name = pitchName(pcs[0]);
  if (size <= 3) name += dim ? "dim" : minor ? "m" : fifth === 8 ? "+" : "";
  else {
    const top = size > 4 && ninth === 2 ? "9" : "7";
    if (dim) name += seventh === 10 ? "m7♭5" : "dim7";
    else if (minor) name += seventh === 11 ? `m(maj${top})` : `m${top}`;
    else name += seventh === 11 ? `maj${top}` : top;
  }
  const roman = minor ? ROMAN[degree].toLowerCase() : ROMAN[degree];
  return { name, roman: roman + (dim ? "°" : ""), notes: pcs.map(pitchName), intervals: pcs.map((_, i) => (degree + 2 * i) % 7) };
}
