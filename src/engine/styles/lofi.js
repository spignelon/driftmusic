// Lofi: each track is one of several bands, with its own loop, bass, drums and feel.
import * as T from "../theory.js";
import * as G from "../grammar.js";
import { Comper, bassBar, BASS_SHAPES } from "../comping.js";
import { lofiFeel, straight } from "../feel.js";
import { ev, melodyOf, sections } from "./common.js";

const TYPES = {
  piano: { keys: "piano", leads: ["piano", "epiano"], textures: ["rolled", "broken", "shell", "block"], drums: 1 },
  epiano: { keys: "epiano", leads: ["piano", "glock"], textures: ["block", "rolled", "shell", "high"], drums: 1 },
  guitar: { keys: "guitar", leads: ["epiano", "piano"], textures: ["broken", "rolled", "shell"], drums: 1 },
  late: { keys: "epiano", leads: ["piano"], textures: ["rolled", "high", "shell"], drums: 0.5 },
  bells: { keys: "piano", leads: ["glock", "epiano"], textures: ["broken", "high", "block"], drums: 0.8 },
};
// Chord loops as scale degrees: two, four and eight bars long.
const LOOPS = {
  major: [[1, 4], [3, 2], [0, 3], [3, 4], [1, 4, 0, 5], [0, 5, 1, 4], [3, 2, 1, 0], [3, 4, 2, 5], [5, 1, 4, 0], [3, 2, 5, 5],
    [0, 2, 3, 4], [5, 3, 0, 4], [3, 0, 1, 5], [0, 5, 3, 4, 2, 5, 1, 4], [3, 4, 2, 5, 1, 4, 0, 0]],
  aeolian: [[0, 3], [5, 6], [0, 5, 2, 6], [0, 3, 6, 2], [5, 6, 0, 0], [0, 6, 5, 6], [3, 4, 0, 5], [0, 3, 4, 0, 5, 2, 3, 4]],
  dorian: [[0, 3], [1, 0], [0, 1, 2, 1], [0, 3, 0, 6], [2, 3, 0, 0], [0, 6, 3, 3], [0, 2, 3, 6, 0, 2, 1, 4]],
};
// A chord taken from the parallel key: [mode it comes from, degree].
const BORROWED = { major: [["aeolian", 3], ["mixolydian", 6]], aeolian: [["dorian", 3]], dorian: [["aeolian", 5]] };
const FORMS = [
  [["intro", 4], ["verse", 8], ["hook", 8], ["bridge", 8], ["break", 4], ["hook", 8], ["outro", 4]],
  [["intro", 4], ["hook", 8], ["verse", 8], ["verse", 8], ["break", 4], ["hook", 8], ["outro", 4]],
  [["intro", 8], ["verse", 8], ["bridge", 4], ["hook", 8], ["verse", 8], ["outro", 4]],
  [["intro", 4], ["verse", 8], ["break", 4], ["hook", 8], ["bridge", 8], ["outro", 8]],
];
const KICKS = [[0, 10], [0, 7, 10], [0, 3, 10], [0, 10, 11], [0, 8, 10], [0, 6, 9, 10], [0, 9], [0, 3, 8, 11], [0, 7]];

// One bar of drums. The pattern stays; small things change every couple of bars.
function groove(c, rng, { kicks, snare, hats, ghosts }, { energy, bar, fill, amount }) {
  const out = [];
  const dropped = bar % 2 === 1 && kicks.length > 1 && rng.random() < 0.3 ? rng.int(1, kicks.length - 1) : -1;
  kicks.forEach((pos, i) => i !== dropped && out.push(ev("drums", pos, 2, "boom", (pos === 0 ? 0.85 : 0.68) * amount)));
  if (bar % 4 === 3 && rng.random() < 0.35) out.push(ev("drums", 15, 1, "boom", 0.4 * amount));
  for (const pos of [4, 12]) {
    if (amount > 0.6) out.push(ev("drums", pos, 2, "snap", 0.6 * amount), ev("drums", pos, 2, snare, 0.55));
    else out.push(ev("drums", pos, 2, "rim", 0.45));
  }
  if (ghosts && rng.random() < 0.55) out.push(ev("drums", rng.choice([7, 9, 15]), 1, "snare", c.velocity(0.18, 0.04)));
  const step = energy > 0.35 ? hats : 4;
  const open = rng.random() < 0.2 ? rng.choice([6, 10, 14]) : -1;
  for (let pos = 0; pos < 16; pos += step) {
    if (pos === open) out.push(ev("drums", pos, 3, "hat_open", 0.4));
    else if (rng.random() > 0.08) out.push(ev("drums", pos, 2, "hat", c.velocity((pos % 4 ? 0.3 : 0.5) * amount, 0.12)));
  }
  if (fill && rng.random() < 0.55)
    for (const pos of rng.choice([[13, 15], [14, 15], [11, 14], [15]])) out.push(ev("drums", pos, 1, "snare", 0.32));
  return out;
}

export function* lofi(c) {
  const rng = c.rng;
  let type = null, bass = 38;
  for (let number = 1; ; number++) {
    c.root = (c.root + rng.choice([2, 3, 4, 5, 7, 9, 10])) % 12;
    const mode = rng.weighted(["major", "dorian", "aeolian"], [5, 3, 2]);
    c.mode = mode;
    const tempo = rng.uniform(...c.style.tempo);
    type = rng.choice(Object.keys(TYPES).filter(t => t !== type));
    const band = TYPES[type];
    const keys = band.keys, lead = rng.choice(band.leads);
    const loop = rng.choice(LOOPS[mode]), bridgeLoop = rng.choice(LOOPS[mode].filter(l => l !== loop));
    const borrowed = rng.random() < 0.55 ? rng.choice(BORROWED[mode]) : null;
    const form = rng.choice(FORMS);
    const comper = new Comper(c.accompany, { instrument: keys, low: keys === "guitar" ? 50 : 52, high: 70,
      level: keys === "guitar" ? 0.4 : 0.36, textures: band.textures });
    const drums = { kicks: rng.choice(KICKS), snare: rng.choice(["snare", "rim"]), hats: rng.choice([2, 2, 4]), ghosts: rng.random() < 0.6 };
    const bridgeKicks = rng.choice(KICKS.filter(k => k !== drums.kicks));
    const bassShapes = [rng.choice(BASS_SHAPES), rng.choice(BASS_SHAPES), rng.choice(BASS_SHAPES)];
    c.feel = c.without.has("feel") ? straight : lofiFeel(rng); // the same in every bar of the track
    const motif = (low, high) => G.newMotif(c.ideas, c.line, c.rng.uniform(low, high), c.style.grid);
    const hook = motif(0.3, 0.5), counter = motif(0.2, 0.4);
    c.lastMelody = null;
    const identity = JSON.stringify([c.root, mode, loop, bridgeLoop, Math.round(tempo), type, lead, drums.kicks, drums.hats,
      bassShapes, hook]);
    const bell = lead === "glock";
    let place = 0;

    for (const [section, length, closing] of sections(c, form)) {
      if (section === "intro" && number === 1 && c.skipIntro) continue;
      const away = section === "bridge" || section === "break";
      const chords = away ? bridgeLoop : loop;
      for (let i = 0; i < length; i++, place++) {
        const energy = c.level("energy", 0.55 + c.energyBias, 0.25);
        const at = i % chords.length;
        // Now and then the last bar of a loop changes, once the loop has settled in.
        let degree = chords[at], barMode = mode;
        if (borrowed && i >= chords.length && at === chords.length - 1 && rng.random() < 0.4) [barMode, degree] = borrowed;
        else if (i >= chords.length && at === chords.length - 1 && rng.random() < 0.25) degree = 4;
        const pcs = T.chordPcs(c.root, barMode, degree, c.style.chordSize);
        const next = T.chordPcs(c.root, mode, chords[(i + 1) % chords.length], c.style.chordSize);
        c.mode = barMode;
        // The tune: the hook, a second idea over the bridge, or short answers.
        let idea = null;
        if (section === "hook") idea = [hook, G.answer(c.ideas, hook), i % 8 < 4 ? hook : G.vary(c.ideas, hook, G.GENTLE), null][i % 4];
        else if (section === "bridge") idea = [counter, G.answer(c.ideas, counter), null, G.vary(c.ideas, counter, G.GENTLE)][i % 4];
        else if (section === "verse" && (i % 4 === 2 || rng.random() < 0.15)) idea = motif(0.2, 0.35);
        else if (section === "outro" && i === 0) idea = hook;
        else if (section === "break" && i % 2 === 0) idea = G.vary(c.ideas, hook, G.GENTLE);
        const line = !idea ? [] : c.melodyLine(idea, pcs, 76, i % 4 === 1, false).map(e =>
          ({ ...ev(lead, e.pos, e.length, e.pitch + (bell ? 12 : 0), e.velocity * (bell ? 0.6 : 1)), lead: true }));
        const events = comper.bar(c, { pcs, next, mode: barMode, tune: line, energy, place });
        events.push(...line);
        const withBass = section !== "outro" && (section !== "intro" || i >= length / 2);
        if (withBass) {
          const shape = bassShapes[section === "hook" ? 1 : away ? 2 : 0];
          const low = bassBar(c, c.accompany, { pcs, next, previous: bass, shape: i % 4 === 3 ? "walk" : shape });
          bass = low.root;
          events.push(...low.events);
        }
        if (["verse", "hook", "bridge"].includes(section))
          events.push(...groove(c, c.accompany, away ? { ...drums, kicks: bridgeKicks } : drums,
            { energy, bar: i, fill: i === length - 1, amount: band.drums }));
        const info = { chord: [c.root, barMode, degree], key: `${T.KEY_NAMES[c.root]} ${mode}`, borrowed: barMode !== mode, tempo: Math.round(tempo), energy,
          progression: chords, at, track: number, identity, section, band: type, texture: comper.texture,
          left: closing ? length - i : undefined, melody: melodyOf(events) };
        yield c.timedBar(c.express(events, i % 8, pcs, next, 76), info, 60 / tempo / 4, { clock: 0 });
        c.mode = mode;
      }
    }
  }
}
