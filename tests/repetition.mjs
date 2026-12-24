// How samey the accompaniment and the tune are, over 12 tunes of 120 bars.
import { Composer } from "../src/engine/composer.js";
import { STYLES } from "../src/engine/styles.js";

export function repetition(style) {
  const tally = { sameRhythm: 0, sameAsFourAgo: 0, beatOne: 0, repeatedPitch: 0, steps: 0, leaps: 0 };
  let bars = 0, pairs = 0, fours = 0, intervals = 0;
  for (let s = 1; s <= 12; s++) {
    const composer = new Composer(style, s * 7919);
    composer.skipIntro = true;
    const it = composer.bars(), history = [];
    let previous = null;
    for (let i = 0; i < 120; i++) {
      const bar = it.next().value, step = bar.duration / STYLES[style].bar;
      const melody = bar.info.melody ?? [], tune = new Set(melody.map(m => m[1]));
      // The accompaniment: pitched notes that are neither bass nor tune.
      const comp = bar.notes.filter(n => typeof n.pitch === "number" && !["sub", "bass"].includes(n.instrument) && !tune.has(n.pitch));
      const rhythm = [...new Set(comp.map(n => Math.round((n.time - bar.start) / step)))].join(",");
      const full = `${rhythm}|${[...new Set(comp.map(n => n.pitch))].sort().join(",")}`;
      bars++;
      tally.beatOne += /^0(,|$)/.test(rhythm);
      if (history.length) { pairs++; tally.sameRhythm += history.at(-1).rhythm === rhythm; }
      if (history.length >= 4) { fours++; tally.sameAsFourAgo += history.at(-4).full === full; }
      history.push({ rhythm, full });
      for (const [, pitch] of melody) {
        if (previous !== null) {
          const move = Math.abs(pitch - previous);
          intervals++;
          tally.repeatedPitch += move === 0;
          tally.steps += move === 1 || move === 2;
          tally.leaps += move > 4;
        }
        previous = pitch;
      }
    }
  }
  return { sameRhythm: tally.sameRhythm / pairs, sameAsFourAgo: tally.sameAsFourAgo / fours, beatOne: tally.beatOne / bars,
    repeatedPitch: tally.repeatedPitch / intervals, steps: tally.steps / intervals, leaps: tally.leaps / intervals };
}
