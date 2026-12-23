// Small helpers shared by the style writers.
import * as T from "../theory.js";

export const BASS = T.range(31, 50);
export const ev = (instrument, pos, length, pitch, velocity, extra) => ({ instrument, pos, length, pitch, velocity, ...extra });
export const melodyOf = events => events.filter(e => e.lead).map(e => [e.pos, e.pitch]);
// Notes of the chord between two pitches, low to high.
export const chordNotes = (pcs, low, high) => T.range(low, high + 1).filter(n => pcs.includes(n % 12));

// The sections of one piece, as [name, bars, closing]. While the listener holds
// the tune, the middle comes round again instead of ending.
export function* sections(c, form) {
  const body = form.slice(0, -1), [last, length] = form.at(-1);
  for (const [name, bars] of body) yield [name, bars, false];
  while (c.hold) for (const [name, bars] of body) if (name !== "intro") yield [name, bars, false];
  yield [last, length, true];
}
