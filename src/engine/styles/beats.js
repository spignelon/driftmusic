// Track-based styles: each track has its own key, tempo, chords and hook.
import * as T from "../theory.js";
import * as G from "../grammar.js";
import { BASS, ev, melodyOf, chordNotes, sections } from "./common.js";

// Voice each chord of a progression, leading smoothly from one to the next.
function voicings(c, chords, low = 52, high = 71, size = c.style.chordSize) {
  let voicing = [];
  return chords.map(degree => {
    const pcs = T.chordPcs(c.root, c.mode, degree, size);
    voicing = T.voiceLead(voicing, pcs.slice(1), low, high);
    return { degree, pcs, voicing };
  });
}
const motifOf = (c, low, high, grid = 2) => G.newMotif(c.ideas, c.line, c.rng.uniform(low, high), grid);
const newKey = c => {
  c.root = (c.root + c.rng.choice([2, 3, 4, 5, 7, 9, 10])) % 12;
  c.lastMelody = null;
};

function pickTwo(c, list) {
  const first = c.rng.choice(list);
  return [first, c.rng.choice(list.filter(x => x !== first))];
}

function leadLine(c, motif, pcs, lead, { centre = 76, octave = 0, velocity = 0.55, resolve = false } = {}) {
  return c.melodyLine(motif, pcs, centre, resolve, false).map(e =>
    ({ ...ev(lead, e.pos, e.length, e.pitch + octave, velocity), lead: true }));
}

// ---------------------------------------------------------------------- lofi
// Four-chord loops, kick placements and the arrangement of one track.
const LOOPS = [[1, 4, 0, 5], [0, 5, 1, 4], [3, 2, 1, 0], [3, 4, 2, 5], [5, 1, 4, 0],
  [3, 2, 5, 5], [0, 2, 3, 4], [5, 3, 0, 4], [1, 4, 2, 5], [3, 0, 1, 5]];
const KICKS = [[0, 10], [0, 7, 10], [0, 3, 10], [0, 10, 11], [0, 8, 10], [0, 6, 9, 10]];
const ARRANGEMENT = [["intro", 4], ["verse", 8], ["hook", 8], ["bridge", 8], ["break", 4], ["hook", 8], ["outro", 4]];

function groove(c, kicks, snare, hats, energy, fill) {
  const out = kicks.map(pos => ev("drums", pos, 2, "boom", pos === 0 ? 0.9 : 0.75));
  for (const pos of [4, 12]) out.push(ev("drums", pos, 2, "snap", 0.75), ev("drums", pos, 2, snare, 0.6));
  const step = Math.min(energy > 0.35 ? 2 : 4, hats);
  for (let pos = 0; pos < 16; pos += step) out.push(ev("drums", pos, 2, "hat", c.velocity(pos % 4 ? 0.38 : 0.55, 0.08)));
  if (fill && c.rng.random() < 0.6) out.push(ev("drums", 13, 1, "snare", 0.35), ev("drums", 15, 1, "snare", 0.35));
  return out;
}

function* lofi(c) {
  const rng = c.rng;
  for (let number = 1; ; number++) {
    c.root = (c.root + rng.choice([2, 3, 4, 5, 7, 9, 10])) % 12;
    const tempo = rng.uniform(...c.style.tempo);
    const loop = rng.choice(LOOPS), kicks = rng.choice(KICKS);
    const keys = rng.choice(["epiano", "epiano", "piano"]);
    const lead = rng.choice(["epiano", "piano", "glock"].filter(i => i !== keys));
    const bridgeLoop = rng.choice(LOOPS.filter(l => l !== loop));
    const [comping, otherComping] = pickTwo(c, [[0], [0, 10], [0, 7], [0, 6, 11], [0, 3, 10], [2, 8]]);
    const [kicksVerse, kicksBridge] = [kicks, rng.choice(KICKS.filter(k => k !== kicks))];
    const hats = rng.choice([2, 2, 4]), snare = rng.choice(["snare", "rim"]);
    const motif = (low, high) => motifOf(c, low, high);
    const hook = motif(0.3, 0.5), counter = motif(0.2, 0.4);
    const main = voicings(c, loop), bridge = voicings(c, bridgeLoop);
    c.lastMelody = null;
    const identity = JSON.stringify([c.root, loop, bridgeLoop, Math.round(tempo), kicks, keys, lead, comping, hats, snare, hook]);
    const bell = lead === "glock";
    const play = (idea, pcs) => leadLine(c, idea, pcs, lead, { octave: bell ? 12 : 0, velocity: bell ? 0.34 : 0.55 });

    for (const [section, length, closing] of sections(c, ARRANGEMENT)) {
      if (section === "intro" && number === 1 && c.skipIntro) continue;
      const away = section === "bridge" || section === "break";
      const chords = away ? bridge : main;
      for (let i = 0; i < length; i++) {
        const energy = c.level("energy", 0.55 + c.energyBias, 0.25);
        const { degree, pcs, voicing: chord } = chords[i % 4];
        const events = [];
        const pattern = away ? otherComping : comping;
        pattern.forEach((pos, j) => chord.forEach((pitch, k) =>
          events.push(ev(keys, pos + k * 0.18, (pattern[j + 1] ?? 16) - pos, pitch, c.velocity(0.42, 0.06)))));
        if (section !== "intro" && section !== "outro") {
          const bass = T.nearest(BASS.filter(n => n % 12 === pcs[0]), 38);
          events.push(ev("sub", 0, 9, bass, 0.75), ev("sub", 10, 5, bass, 0.6));
        }
        if (["verse", "hook", "bridge"].includes(section))
          events.push(...groove(c, away ? kicksBridge : kicksVerse, snare, hats, energy, i === length - 1));
        // What the lead plays: the hook, a second tune over the bridge, or short fills.
        let idea = null;
        if (section === "hook" || (section === "outro" && i < 2)) idea = i % 2 ? G.answer(c.ideas, hook) : hook;
        else if (section === "bridge") idea = i % 2 ? G.answer(c.ideas, counter) : counter;
        else if (section === "break") idea = i % 2 ? null : G.vary(c.ideas, hook, G.GENTLE);
        else if (section === "verse" && i % 4 === 3) idea = motif(0.2, 0.35);
        if (idea) events.push(...play(idea, pcs));
        const info = { chord: [c.root, c.mode, degree], key: c.keyName(), tempo: Math.round(tempo), energy,
          progression: chords.map(x => x.degree), at: i % 4,
          track: number, identity, section, left: closing ? length - i : undefined, melody: melodyOf(events) };
        yield c.timedBar(events, info, 60 / tempo / 4);
      }
    }
  }
}

// ---------------------------------------------------------------------- jazz
// Four-bar cells of common changes, as scale degrees.
const CHANGES = [[1, 4, 0, 0], [1, 4, 0, 5], [2, 5, 1, 4], [0, 5, 1, 4], [3, 3, 2, 5], [1, 4, 2, 5], [3, 4, 0, 5],
  [5, 1, 4, 0], [3, 6, 2, 5], [0, 3, 1, 4]];
// Where the piano puts its chords: [position, length].
const COMPING = [[[0, 5], [6, 4]], [[2, 4], [10, 5]], [[6, 8]], [[0, 3], [10, 4]], [[4, 3], [14, 2]], [[2, 3], [8, 3], [14, 2]]];
const JAZZ_FORM = [["intro", 4], ["head", 8], ["head", 8], ["solo", 8], ["solo", 8], ["head", 8], ["ending", 2]];

function walk(c, pcs, nextPcs, previous) {
  // One note per beat: the root, two chord or scale notes, then a step into the next root.
  const scale = T.scaleNotes(c.root, c.mode, 31, 50);
  const roots = scale.filter(n => n % 12 === pcs[0]);
  const first = T.nearest(roots, previous);
  const target = T.nearest(scale.filter(n => n % 12 === nextPcs[0]), first);
  const at = scale.indexOf(first), up = target >= first ? (first < 45 ? 1 : -1) : (first > 36 ? -1 : 1);
  const clamp = i => scale[Math.max(0, Math.min(scale.length - 1, i))];
  const second = clamp(at + up * c.rng.choice([1, 2, 2]));
  const third = clamp(scale.indexOf(second) + up * c.rng.choice([1, 2]));
  const lead = clamp(scale.indexOf(target) + (c.rng.random() < 0.5 ? 1 : -1));
  return [first, second, third, lead];
}

function brushwork(c, energy, final) {
  const out = [ev("brushes", 0, 16, "stir", c.velocity(0.34, 0.05))];
  for (const pos of [4, 12]) out.push(ev("brushes", pos, 2, "brush", c.velocity(0.3 + 0.25 * energy, 0.06)), ev("brushes", pos, 2, "chick", 0.45));
  for (const pos of [0, 4, 6, 8, 12, 14]) out.push(ev("brushes", pos, 2, "ride", c.velocity(pos % 4 ? 0.22 : 0.34, 0.06)));
  if (c.rng.random() < 0.2 + 0.3 * energy) out.push(ev("brushes", c.rng.choice([6, 10, 14]), 2, "brush", c.velocity(0.22, 0.05)));
  if (final) out.push(ev("brushes", 14, 2, "brush", 0.5));
  return out;
}

function* jazz(c) {
  const rng = c.rng;
  let bassNote = 40;
  for (let number = 1; ; number++) {
    newKey(c);
    if (rng.random() < 0.4) c.mode = rng.choice(c.style.modes);
    const tempo = rng.uniform(...c.style.tempo) * (1 + 0.15 * c.energyBias);
    const [first, second] = pickTwo(c, CHANGES);
    const progression = voicings(c, [...first, ...second], 50, 67);
    const comping = pickTwo(c, COMPING);
    const head = [motifOf(c, 0.3, 0.55), motifOf(c, 0.25, 0.45), motifOf(c, 0.35, 0.55)];
    const identity = JSON.stringify([c.root, c.mode, first, second, Math.round(tempo), head]);
    let place = 0;
    for (const [section, length, closing] of sections(c, JAZZ_FORM)) {
      if (section === "intro" && number === 1 && c.skipIntro) continue;
      for (let i = 0; i < length; i++) {
        const energy = c.level("energy", 0.45 + c.energyBias, 0.25);
        const ending = section === "ending";
        // The ending settles on the home chord.
        const { degree, pcs, voicing } = ending ? voicings(c, [0], 50, 67)[0] : progression[i % 8];
        const next = ending || i === length - 1 ? progression[0] : progression[(i + 1) % 8];
        const events = [];
        const pattern = ending ? [[0, 16]] : comping[rng.random() < 0.65 ? 0 : 1];
        for (const [pos, hold] of pattern)
          for (const pitch of voicing) events.push(ev("piano", pos, hold, pitch, c.velocity(0.24 + 0.12 * energy, 0.05)));
        const line = walk(c, pcs, next.pcs, bassNote);
        bassNote = line[3];
        if (ending) events.push(ev("bass", 0, 12, line[0], 0.7));
        else line.forEach((pitch, beat) => events.push(ev("bass", beat * 4, 4, pitch, c.velocity(beat % 2 ? 0.48 : 0.62, 0.05))));
        if (section !== "intro" && !ending) events.push(...brushwork(c, energy, i === length - 1));
        let idea = null;
        if (section === "head") idea = [head[0], G.answer(c.ideas, head[0]), head[1], G.answer(c.ideas, head[2])][i % 4];
        else if (section === "solo" && (i % 4 !== 3 || rng.random() < 0.3)) // new ideas, with room to breathe
          idea = i % 2 ? G.answer(c.ideas, motifOf(c, 0.45, 0.6 + 0.2 * energy)) : G.vary(c.ideas, head[i % 3], G.TRANSFORMS);
        if (idea) events.push(...leadLine(c, idea, pcs, "piano", { centre: 74, velocity: c.velocity(0.5 + 0.15 * energy),
          resolve: i % 4 === 3 || (section === "head" && i % 2 === 1) }));
        const info = { chord: [c.root, c.mode, degree], key: c.keyName(), tempo: Math.round(tempo), energy,
          track: number, identity, section, place: place++,
          progression: ending ? [0] : progression.map(x => x.degree), at: ending ? 0 : i % 8, left: closing ? length - i : undefined, melody: melodyOf(events) };
        yield c.timedBar(events, info, 60 / tempo / 4);
      }
    }
  }
}

// ----------------------------------------------------------- synthwave, chip
const NIGHT = [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 5, 4], [0, 5, 6, 0], [3, 5, 0, 6], [0, 2, 5, 6], [5, 6, 0, 0],
  [0, 3, 6, 2], [0, 5, 3, 6], [5, 2, 6, 0]];
const BRIGHT = [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 2, 5], [1, 4, 0, 0], [0, 2, 3, 4],
  [3, 0, 4, 5], [0, 3, 0, 4], [5, 1, 4, 0]];
const ARPS = [[0, 1, 2, 3], [0, 2, 1, 3], [3, 2, 1, 0], [0, 1, 2, 1], [0, 2, 3, 2], [1, 0, 2, 3], [0, 3, 1, 2]];
const BASSLINES = [[0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14], [0, 2, 3, 6, 8, 10, 11, 14], [0, 4, 6, 8, 12, 14]];
const SYNTH_FORM = [["intro", 4], ["verse", 8], ["chorus", 8], ["verse", 8], ["break", 4], ["chorus", 8], ["outro", 4]];
const CHIP_FORM = [["A", 8], ["A", 8], ["B", 8], ["A", 8], ["C", 8], ["A", 8]];

function* synthwave(c) {
  const rng = c.rng;
  for (let number = 1; ; number++) {
    newKey(c);
    if (rng.random() < 0.4) c.mode = rng.choice(c.style.modes);
    const tempo = rng.uniform(...c.style.tempo) * (1 + 0.12 * c.energyBias);
    const [verseLoop, chorusLoop] = pickTwo(c, NIGHT);
    const verse = voicings(c, verseLoop, 52, 70), chorus = voicings(c, chorusLoop, 52, 70);
    const arp = rng.choice(ARPS), arpStep = rng.choice([1, 2, 2]), bassline = rng.choice(BASSLINES);
    const floor = rng.random() < 0.5, hook = motifOf(c, 0.3, 0.45), second = motifOf(c, 0.2, 0.4);
    const identity = JSON.stringify([c.root, c.mode, verseLoop, chorusLoop, Math.round(tempo), arp, arpStep, bassline, hook]);
    for (const [section, length, closing] of sections(c, SYNTH_FORM)) {
      if (section === "intro" && number === 1 && c.skipIntro) continue;
      for (let i = 0; i < length; i++) {
        const energy = c.level("energy", 0.5 + c.energyBias, 0.25);
        const { degree, pcs, voicing } = (section === "chorus" ? chorus : verse)[i % 4];
        const events = voicing.map(pitch => ev("pad", 0, 16, pitch, c.velocity(0.3, 0.04)));
        const tones = chordNotes(pcs, 60, 79);
        if (section !== "break")
          for (let pos = 0, n = 0; pos < 16; pos += energy < 0.3 ? 4 : arpStep, n++)
            events.push(ev("arp", pos, arpStep, tones[arp[n % 4] % tones.length], c.velocity(n % 4 ? 0.3 : 0.45, 0.05)));
        if (section === "verse" || section === "chorus") {
          const bass = T.nearest(BASS.filter(n => n % 12 === pcs[0]), 38);
          bassline.forEach((pos, n) => events.push(ev("sbass", pos, (bassline[n + 1] ?? 16) - pos, bass, c.velocity(n ? 0.5 : 0.65, 0.04))));
          for (const pos of floor && energy > 0.45 ? [0, 4, 8, 12] : [0, 8]) events.push(ev("edrums", pos, 2, "boom", 0.8));
          for (const pos of [4, 12]) events.push(ev("edrums", pos, 2, "snare", 0.6));
          for (let pos = 0; pos < 16; pos += energy > 0.4 ? 2 : 4) events.push(ev("edrums", pos, 1, "hat", c.velocity(pos % 4 ? 0.3 : 0.45, 0.06)));
          if (i === length - 1) for (const pos of [13, 14, 15]) events.push(ev("edrums", pos, 1, "snare", 0.3 + (pos - 13) * 0.1));
        }
        let idea = null;
        if (section === "chorus") idea = i % 2 ? G.answer(c.ideas, hook) : hook;
        else if (section === "break" || (section === "verse" && i % 4 >= 2)) idea = i % 2 ? G.answer(c.ideas, second) : second;
        if (idea) events.push(...leadLine(c, idea, pcs, "synlead", { centre: 74, velocity: 0.5, resolve: i % 4 === 3 }));
        const info = { chord: [c.root, c.mode, degree], key: c.keyName(), tempo: Math.round(tempo), energy,
          progression: (section === "chorus" ? chorus : verse).map(x => x.degree), at: i % 4,
          track: number, identity, section, left: closing ? length - i : undefined, melody: melodyOf(events) };
        yield c.timedBar(events, info, 60 / tempo / 4);
      }
    }
  }
}

function* chiptune(c) {
  const rng = c.rng;
  for (let number = 1; ; number++) {
    newKey(c);
    if (rng.random() < 0.4) c.mode = rng.choice(c.style.modes);
    const tempo = rng.uniform(...c.style.tempo) * (1 + 0.12 * c.energyBias);
    const loops = {};
    const names = ["A", "B", "C"];
    const chosen = [];
    for (const name of names) {
      const loop = rng.choice(BRIGHT.filter(l => !chosen.includes(l)));
      chosen.push(loop);
      loops[name] = { chords: voicings(c, loop, 55, 72), motifs: [motifOf(c, 0.4, 0.65), motifOf(c, 0.3, 0.5)] };
    }
    const arp = rng.choice(ARPS), jump = rng.choice([[0, 12, 0, 12], [0, 0, 7, 0], [0, 7, 12, 7], [0, 12, 7, 12]]);
    const identity = JSON.stringify([c.root, c.mode, chosen, Math.round(tempo), arp, jump, loops.A.motifs]);
    for (const [section, length, closing] of sections(c, CHIP_FORM)) {
      for (let i = 0; i < length; i++) {
        const energy = c.level("energy", 0.5 + c.energyBias, 0.25);
        const { chords, motifs } = loops[section];
        const { degree, pcs } = chords[i % 4];
        const events = [];
        const bass = T.nearest(BASS.filter(n => n % 12 === pcs[0]), 41);
        // The fifth is taken from the chord so that it stays in key.
        const fifth = bass + ((pcs[2] - pcs[0] + 12) % 12);
        jump.forEach((up, n) => events.push(ev("triangle", n * 4, 3, up === 7 ? fifth : bass + up, c.velocity(0.6, 0.03))));
        const tones = chordNotes(pcs, 60, 76);
        for (let pos = 0; pos < 16; pos += energy > 0.45 ? 1 : 2)
          events.push(ev("pulse", pos, 1, tones[arp[pos % 4] % tones.length], c.velocity(pos % 4 ? 0.22 : 0.34, 0.03)));
        for (const pos of [0, 8]) events.push(ev("chipdrums", pos, 2, "boom", 0.7));
        for (const pos of [4, 12]) events.push(ev("chipdrums", pos, 2, "snare", 0.5));
        for (let pos = 2; pos < 16; pos += energy > 0.6 ? 2 : 4) events.push(ev("chipdrums", pos, 1, "hat", 0.35));
        const motif = motifs[Math.floor(i / 2) % 2];
        const idea = i % 2 ? G.answer(c.ideas, motif) : i % 4 === 2 ? G.vary(c.ideas, motif, G.GENTLE) : motif;
        events.push(...leadLine(c, idea, pcs, "square", { centre: 77, velocity: 0.5, resolve: i % 4 === 3 }));
        const info = { chord: [c.root, c.mode, degree], key: c.keyName(), tempo: Math.round(tempo), energy,
          progression: chords.map(x => x.degree), at: i % 4,
          track: number, identity, section, left: closing ? length - i : undefined, melody: melodyOf(events) };
        yield c.timedBar(events, info, 60 / tempo / 4);
      }
    }
  }
}

export const BEATS = { tracks: lofi, jazz, synth: synthwave, chip: chiptune };
