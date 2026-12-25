// Turns a seed into an endless stream of bars of note events. No audio code here.
// This file is the shared core; how each style writes its bars is in styles/.
import { Pink, stream } from "./random.js";
import * as T from "./theory.js";
import * as G from "./grammar.js";
import { pickNote } from "./melody.js";
import { amounts, punctuate, shape, tempoAt } from "./expression.js";
import { isDrum, straight, waltzFeel } from "./feel.js";
import { STYLES } from "./styles.js";
import { BASS, ev } from "./styles/common.js";
import { SONG } from "./styles/song.js";
import { BEATS } from "./styles/beats.js";
import { ragaBars } from "./styles/raga.js";

const SECTION_BARS = 8, WINDOW = 4, LOOP_TILE = 4;
const CHARACTERS = ["flowing", "nocturne", "sonata"];

export class Composer {
  // `without` names rules to leave out, to hear or measure what each one does.
  constructor(styleName, seed, energyBias = 0, without = []) {
    this.name = styleName;
    this.style = STYLES[styleName];
    this.seed = seed;
    this.energyBias = energyBias; // may be changed while running
    this.hold = false; // so may this: stay with the present tune instead of moving on
    const rng = n => stream(seed, `${styleName}:${n}`);
    this.rng = rng("main");
    this.ideas = rng("motifs");
    this.human = rng("human");
    this.arc = rng("movements");
    this.drift = Object.fromEntries(["energy", "density", "register", "tempo"].map(k => [k, new Pink(rng(k), 5)]));
    this.line = new Pink(rng("melody"), 6);
    this.touch = new Pink(rng("touch"), 6);
    this.pick = rng("tune"); // choosing melody notes
    this.accompany = rng("accompany");
    this.without = new Set(without);
    this.feel = styleName === "waltz" && !this.without.has("feel") ? waltzFeel : straight; // beats change it from track to track
    this.clock = new Pink(rng("clock"), 6); // the player's slowly wandering sense of time
    this.wander = 0;
    this.touches = rng("ornaments");
    this.leap = 0;
    this.run = 0; // small steps taken in a row in one direction
    this.phrasing = rng("phrasing"); // where phrases land, which notes are long, which runs go on
    this.root = this.rng.below(12);
    this.mode = this.rng.choice(this.style.modes);
    this.baseTempo = this.rng.uniform(...this.style.tempo);
    this.degree = 0;
    this.voicing = [];
    this.lastMelody = null;
    this.motifs = [];
    this.seen = new Set();
    this.tail = [];
    this.section = 0;
    this.nextKeyChange = this.rng.int(5, 9);
    this.movement = null;
    this.movementNumber = 0;
    this.time = 0;
    this.voice = { lead: this.style.melody, range: this.style.range };
  }

  bars() {
    const kind = this.style.kind;
    if (kind === "song") return this.songBars();
    if (kind === "loops") return this.loopsBars();
    if (kind === "raga") return ragaBars(this);
    return BEATS[kind](this);
  }

  level(name, base, spread) {
    return Math.max(0, Math.min(1, base + spread * this.drift[name].next()));
  }
  velocity(base, spread = 0.12) {
    return Math.max(0.08, Math.min(1, base + spread * this.touch.next() + this.human.uniform(-0.03, 0.03)));
  }
  changeKey() {
    [this.root, this.mode] = T.nearKey(this.rng, this.root, this.mode, this.style.modes);
    this.nextKeyChange = this.section + this.rng.int(5, 9);
  }
  keyName() {
    return `${T.KEY_NAMES[this.root]} ${this.mode}`;
  }

  // ---------------------------------------------------------------- song styles
  newMovement() {
    const arc = this.arc, previous = this.movement ?? {};
    const character = this.name === "journey"
      ? arc.choice(CHARACTERS.filter(c => c !== previous.character))
      : ({ nocturne: "nocturne", sonata: "sonata" }[this.name] ?? "flowing");
    this.movementNumber++;
    let tempo = arc.uniform(0.86, 1.14);
    if (this.name === "journey") tempo *= { nocturne: 0.9, sonata: 1.2, flowing: 1 }[character];
    this.movement = {
      character, tempo,
      figure: arc.choice(T.range(0, 8).filter(f => f !== previous.figure)),
      register: arc.uniform(-4, 4), weight: arc.uniform(-0.18, 0.18), density: arc.uniform(0.75, 1.25),
      until: this.section + arc.int(6, 12),
      theme: null, // the first section's tune, which comes back later
    };
  }

  *songBars() {
    for (;;) {
      if (!this.hold && this.section >= this.nextKeyChange) this.changeKey();
      if (!this.movement || (!this.hold && this.section >= this.movement.until)) this.newMovement();
      const energy = this.level("energy", 0.5 + 0.9 * this.energyBias + this.movement.weight, 0.2);
      const tempo = this.baseTempo * this.movement.tempo * (1 + 0.28 * this.energyBias) * (1 + 0.04 * this.drift.tempo.next());
      const [events, infos] = this.uniqueSection(energy);
      const plays = this.without.has("expression") ? {} : amounts(this.name, this.movement.character);
      for (let i = 0; i < events.length; i++) {
        const last = !this.hold && this.section === this.movement.until - 1;
        const extra = { tempo: Math.round(tempo), energy, character: this.movement.character, movement: this.movementNumber };
        if (this.name === "elpiano") extra.texture = this.comper?.texture;
        if (last) extra.left = events.length - i;
        const pcs = bar => T.chordPcs(infos[bar].chord[0], infos[bar].chord[1], infos[bar].chord[2], this.style.chordSize);
        const played = shape(events[i], { amount: plays.dynamics, at: i, chord: pcs(i), next: infos[i + 1] && pcs(i + 1),
          root: this.root, centre: infos[i].centre, bar: this.style.bar });
        yield this.timedBar(played, { ...infos[i], ...extra }, 60 / tempo / 4,
          { clock: plays.clock, speed: plays.tempo ? at => tempoAt(i + at, plays.tempo, last) : null });
      }
      this.section++;
    }
  }

  // Compose a section; re-roll if any run of WINDOW bars was heard before.
  uniqueSection(energy) {
    const start = [this.degree, this.voicing, this.lastMelody, this.motifs.slice()];
    let events, infos, keys, joined;
    const back = this.themeDue();
    for (let attempt = 0; attempt < 12; attempt++) {
      [events, infos] = this.compose(energy, attempt < 8 && back);
      joined = [...this.tail, ...events.map((e, i) => this.signature(e, infos[i]))];
      keys = [];
      for (let i = 0; i + WINDOW <= joined.length; i++) keys.push(joined.slice(i, i + WINDOW).join("|"));
      if (new Set(keys).size === keys.length && !keys.some(k => this.seen.has(k))) break;
      [this.degree, this.voicing, this.lastMelody] = start;
      this.motifs = start[3].slice();
    }
    if (this.draft && this.draft.tune.filter(line => line.length).length >= 6) [this.movement.theme, this.movement.heard] = [this.draft, this.section];
    else if (infos[0].theme === "returns") this.movement.heard = this.section;
    if (this.movement.heard !== this.section) for (const info of infos) info.theme = undefined;
    for (const key of keys) this.seen.add(key);
    while (this.seen.size > 20000) this.seen.delete(this.seen.values().next().value);
    this.tail = joined.slice(-(WINDOW - 1));
    return [events, infos];
  }

  // Should the movement's theme return now? Listeners like unfamiliar music better, and find
  // it more human, when passages come back (Margulis 2013), but not too often: about one
  // section in five, and never within two sections of the last time.
  themeDue() {
    const { theme, heard, until } = this.movement;
    if (!theme || this.without.has("themes")) return false;
    const gap = this.section - heard;
    if (gap < 3) return false;
    return gap > 4 || (!this.hold && this.section === until - 1) || this.touches.random() < (gap === 3 ? 0.25 : 0.6);
  }

  signature(events, info) {
    const notes = events.filter(e => typeof e.pitch === "number").map(e => `${e.instrument}.${+e.pos.toFixed(2)}.${e.pitch}`);
    return `${info.chord.join(",")};${notes.sort().join(",")}`;
  }

  compose(energy, back = false) {
    const { rng, style, movement } = this;
    const degrees = back ? movement.theme.degrees : T.range(0, SECTION_BARS).map(bar => {
      this.degree = bar === 0 && rng.random() < 0.5 ? 0 : T.nextDegree(rng, this.mode, this.degree);
      return this.degree;
    });
    // Most sections close with a cadence: a chord that leads away, the dominant, and home.
    const cadence = !back && !this.without.has("cadence") && rng.random() < 0.6;
    if (cadence) {
      degrees.splice(5, 3, rng.choice([3, 1]), 4, 0);
      this.degree = 0;
    }
    const density = style.density * (0.6 + 0.8 * this.level("density", 0.5, 0.5)) * movement.density * (0.75 + 0.5 * energy);
    const register = this.drift.register.next();
    const song = SONG[this.name] ?? SONG.default;
    this.voice = song.voice?.(this) ?? { lead: style.melody, range: style.range };
    const [low, high] = this.voice.range;
    const centre = (low + high) / 2 + register * 5 + movement.register;
    const slots = { A: this.pickMotif(density), B: this.pickMotif(Math.min(1, density * 1.2)) };
    if (!this.without.has("weight"))
      for (const slot of ["A", "B"]) slots[slot] = G.weigh(this.phrasing, slots[slot], style.strong, style.grid);
    const form = G.chooseForm(rng);
    const silent = new Set(T.range(0, 4).filter(() => rng.random() < 0.35 * (1 - energy)));
    const stringPattern = rng.below(4);
    const events = [], infos = [], tune = [];
    const recalled = back && this.recall(movement.theme, centre);
    degrees.forEach((degree, bar) => {
      // At the cadence the seventh makes the way home clear.
      const pcs = T.chordPcs(this.root, this.mode, degree, degree === 4 && bar === 6 ? 4 : style.chordSize);
      this.voicing = T.voiceLead(this.voicing, pcs.slice(1), 52, 71);
      const bass = T.nearest(BASS.filter(n => n % 12 === pcs[0]), 40);
      const final = bar === SECTION_BARS - 1;
      const barEvents = song.comp(this, { pcs, bass, energy, pattern: stringPattern, bar, final });
      const phrase = Math.floor(bar / 2), label = form[phrase];
      let motif = slots[label[0]];
      // A' restates the motif (only its answer differs); A'' is gently varied.
      if (label.endsWith("''")) motif = G.vary(stream(this.seed, `v${this.section}:${label}`), motif, G.GENTLE, style.bar);
      if (bar % 2 === 1) motif = G.answer(this.ideas, motif);
      const landing = this.landing(bar);
      if (landing !== null) motif = G.land(motif, landing, style.bar);
      let line = [];
      const middle = centre + [0, 2, 5, -1][phrase];
      if (recalled) line = recalled[bar];
      else if (!silent.has(phrase)) line = this.melodyLine(motif, pcs, middle, bar % 2 === 1, final, landing !== null, true);
      tune.push(line);
      if (!this.without.has("expression")) line = punctuate(line);
      barEvents.push(...this.shade(line, energy, phrase));
      events.push(barEvents);
      infos.push({ chord: [this.root, this.mode, degree], key: this.keyName(), melody: line.map(e => [e.pos, e.pitch]),
        motif: silent.has(phrase) || back ? null : motif, form: back ? undefined : form, phrase, progression: degrees, at: bar, density,
        centre: middle, cadence: cadence && bar > 4, lead: this.voice.lead, theme: back ? "returns" : movement.theme ? undefined : "first" });
    });
    // The first full section of a movement is its theme.
    if (back) this.lastMelody = tune.flat().at(-1)?.pitch ?? this.lastMelody;
    this.draft = back || movement.theme ? null : { degrees, tune, root: this.root, mode: this.mode, lead: this.voice.lead };
    return [events, infos];
  }

  // The theme again, in the present key and register, with a few added notes.
  recall({ tune, root, mode }, centre) {
    const notes = tune.flat(), rng = this.touches;
    const average = notes.reduce((a, e) => a + e.pitch, 0) / notes.length;
    const shift = 12 * Math.round((centre - average - (this.root - root)) / 12);
    const place = pitch => { // the same step of the scale, wherever that now lies
      const above = pitch - root, octave = Math.floor(above / 12), step = T.MODES[mode].indexOf(above - 12 * octave);
      return this.root + 12 * octave + T.MODES[this.mode][step] + shift;
    };
    return tune.map((line, bar) => line.flatMap((e, i) => {
      const pitch = place(e.pitch);
      const same = ev(this.voice.lead, e.pos, e.length, pitch, this.velocity(0.55), { lead: true });
      if (e.length < 4 || rng.random() > 0.3 || (bar === 7 && i === line.length - 1)) return [same];
      const half = e.length / 2, scale = T.scaleNotes(this.root, this.mode, pitch - 4, pitch + 4);
      const beside = scale[scale.indexOf(pitch) + rng.choice([-1, 1])];
      return [{ ...same, length: half }, { ...same, pos: e.pos + half, length: half, pitch: beside, velocity: same.velocity * 0.85 }];
    }));
  }

  pickMotif(density) {
    if (this.motifs.length && this.ideas.random() < 0.35) return G.vary(this.ideas, this.ideas.choice(this.motifs), G.TRANSFORMS, this.style.bar);
    const motif = G.newMotif(this.ideas, this.line, density, this.style.grid, this.style.bar);
    this.motifs.push(motif);
    if (this.motifs.length > 24) this.motifs.shift();
    return motif;
  }

  // Where in this bar the tune comes to rest, if it does. A section always ends on a strong
  // beat; its middle often does, and the other phrases are mostly left open.
  landing(bar) {
    if (this.without.has("landing") || bar % 2 === 0) return null;
    const { strong, bar: length } = this.style, late = length > strong ? strong : 0;
    const [often, early] = [this.phrasing.random(), this.phrasing.random()];
    if (often >= [0.25, 0.6, 0.25, 1][(bar - 1) / 2]) return null;
    return early < 0.3 ? 0 : late;
  }

  // `lands`: the last note is a landing. `runs`: small steps may carry on by themselves.
  melodyLine(motif, pcs, centre, phraseEnd, final, lands = false, runs = false) {
    this.motifUsed = motif;
    const [low, high] = this.voice.range;
    const { bar, strong } = this.style;
    const scale = T.scaleNotes(this.root, this.mode, low, high);
    const tones = pcs.slice(0, 4);
    const chord = scale.filter(n => tones.includes(n % 12));
    const degreeOf = pitch => T.MODES[this.mode].indexOf((pitch - this.root + 120) % 12);
    // A section ends on the home note if the chord has it, otherwise on the chord's root.
    const home = lands && final ? [pcs.includes(this.root) ? this.root : pcs[0]] : null;
    const goal = home && T.nearest(scale.filter(n => home.includes(n % 12)), ((this.lastMelody ?? centre) + centre) / 2);
    return motif.map((beat, i) => {
      const onBeat = beat.pos % strong === 0 || beat.length >= 6;
      // The first note of a bar moves from the last one by as much as the motif starts high or low.
      let step = i ? beat.step - motif[i - 1].step : Math.max(-2, Math.min(2, beat.step));
      // A run of small steps goes on seven times in ten, up to four in a row (after Narmour, in
      // Brown and others 2015), unless the motif itself turns sharply here.
      if (runs && !this.without.has("runs")) {
        const goesOn = this.phrasing.random() < 0.7;
        if (goesOn && this.run > 0 && this.run < 4 && Math.abs(step) <= 1) step = Math.sign(this.leap);
      }
      let pitch = pickNote(this.pick, { scale, chord, degreeOf, mode: this.mode, centre,
        previous: this.lastMelody, leap: this.leap, step, strong: onBeat, without: this.without,
        goal: i === motif.length - 2 ? goal : null });
      let length = beat.length;
      if (phraseEnd && i === motif.length - 1) { // resolve
        const rest = pcs.slice(0, final ? 2 : 3);
        if (home) pitch = goal;
        else pitch = T.nearest(chord.filter(n => rest.includes(n % 12) && n !== this.lastMelody), pitch) ?? pitch;
        length = Math.max(length, bar - beat.pos);
      }
      const leap = this.lastMelody === null ? 0 : pitch - this.lastMelody;
      this.run = !leap || Math.abs(leap) > 4 ? 0 : leap * this.leap > 0 ? this.run + 1 : 1;
      this.leap = leap;
      this.lastMelody = pitch;
      return ev(this.voice.lead, beat.pos, length, pitch, this.velocity(0.55 + (beat.pos % strong === 0 ? 0.08 : 0)), { lead: true });
    });
  }

  // Dynamics and colour for the right hand.
  shade(line, energy, phrase) {
    const { character } = this.movement;
    let swell = 0.5 + 0.5 * energy;
    if (character === "sonata") swell *= [1.15, 0.7, 1.2, 0.9][phrase];
    const out = [];
    for (const e of line) {
      const velocity = Math.max(0.12, Math.min(1, e.velocity * (0.45 + 0.75 * swell)));
      out.push({ ...e, velocity });
      if (e.instrument !== "piano" || this.name === "sleep") continue;
      if (energy > 0.75 && e.pos % 4 === 0) out.push({ ...e, pitch: e.pitch - 12, velocity: velocity * 0.8 });
      else if (character === "nocturne" && e.length >= 6 && this.rng.random() < 0.35) {
        const above = T.scaleNotes(this.root, this.mode, e.pitch + 1, e.pitch + 4)[0];
        out.push(ev("piano", Math.max(0, e.pos - 0.5), 0.5, above, velocity * 0.6));
      }
    }
    return out;
  }

  // Shape one bar of a track, `at` bars into its phrase.
  express(events, at, chord, next, centre) {
    const plays = this.without.has("expression") ? {} : amounts(this.name);
    return shape(events, { amount: plays.dynamics, at, chord, next, root: this.root, centre });
  }

  // Turn written positions into seconds: the players' feel, then the tempo of the phrase,
  // then a clock that wanders slowly and hands that are never quite exact.
  timedBar(events, info, step, { clock = 0.006, speed = null } = {}) {
    const start = this.time, { bar } = this.style, feel = this.feel;
    // Seconds from the start of the bar to each sixteenth.
    const reach = [0];
    for (let i = 0; i < bar; i++) reach.push(reach[i] + step / (speed ? speed((i + 0.5) / bar) : 1));
    const duration = reach[bar];
    const seconds = pos => {
      const i = Math.max(0, Math.min(bar - 1, Math.floor(pos)));
      return reach[i] + (pos - i) * (reach[i + 1] - reach[i]);
    };
    const drift = [this.wander, ...T.range(0, bar / 4).map(() => clock * this.clock.next())];
    this.wander = drift.at(-1);
    const wander = pos => {
      const beat = Math.max(0, Math.min(bar / 4 - 1, Math.floor(pos / 4))), x = pos / 4 - beat;
      return clock + drift[beat] + (drift[beat + 1] - drift[beat]) * x;
    };
    const notes = [...events].sort((a, b) => a.pos - b.pos).map(e => {
      const hand = this.human.gauss(0, 0.004); // drawn for every note, so that all styles use the stream alike
      const steady = feel.machine ? isDrum(e) || e.instrument === "sub" : false;
      const time = seconds(feel.warp(e.pos, e)) + feel.lag(e.pos, e, step) + (clock ? wander(e.pos) : 0) + (steady ? 0 : hand);
      const note = { instrument: e.instrument, pos: e.pos, time: Math.max(start, start + time),
        duration: e.length * step, pitch: e.pitch, velocity: e.velocity };
      if (e.from !== undefined) note.from = e.from; // glide up or down from this pitch
      if (e.tune !== undefined) note.tune = e.tune; // tuned drum: the pitch class to match
      return note;
    });
    this.time += duration;
    if (speed) info.tempo = Math.round((15 * bar) / duration);
    if (feel.name !== "straight") info.feel = { ...feel, warp: undefined, lag: undefined };
    info.live = this.probe(info, clock > 0);
    return { start, duration, notes, signature: this.signature(events, info), info };
  }

  // What the generators held when this bar was written. Only reads; changes nothing.
  probe(info, ticking = false) {
    const pinks = { ...this.drift, melody: this.line, touch: this.touch, ...(ticking && { clock: this.clock }) };
    const motif = "motif" in info ? info.motif : this.motifUsed;
    this.motifUsed = null;
    return {
      motif: motif?.map(b => ({ ...b })) ?? null,
      pinks: Object.entries(pinks).filter(([, p]) => p.value !== undefined)
        .map(([name, p]) => ({ name, value: p.value, rows: [...p.rows], changed: p.changed })),
      remembered: this.seen.size,
    };
  }

  // ---------------------------------------------------------------- ambient loops
  // Independent loops whose periods do not line up, each rewritten now and then.
  *loopsBars() {
    const rng = this.rng;
    const voices = [["cellos", 36, 52, 0.35], ["strings", 55, 70, 0.3], ["strings", 62, 76, 0.25], ["harp", 60, 84, 0.35],
      ["piano", 60, 84, 0.3], ["glock", 79, 96, 0.14], ["harp", 48, 72, 0.3]];
    const make = voice => {
      const [instrument, low, high, level] = voices[voice];
      const scale = T.scaleNotes(this.root, this.mode, low, high);
      const steady = [0, 7, T.MODES[this.mode][2], T.MODES[this.mode][1]];
      const pad = instrument === "cellos" || instrument === "strings";
      const pool = pad ? scale.filter(n => steady.includes((n - this.root + 120) % 12)) : scale;
      const count = pad || instrument === "glock" ? 1 : rng.int(1, 4);
      const pink = new Pink(stream(rng.below(2 ** 30), "loop"), 4);
      let index = rng.below(pool.length), at = 0;
      const phrase = T.range(0, count).map(() => {
        index = Math.max(0, Math.min(pool.length - 1, index + Math.round(pink.next() * 3)));
        const note = { at, length: pad ? rng.uniform(8, 9) : rng.uniform(2.5, 5), pitch: pool[index] };
        at += rng.uniform(0.6, 2.2);
        return note;
      });
      const period = pad ? rng.uniform(7.3, 9.7) : rng.uniform(14, 37);
      let wait = pad ? rng.uniform(0, 1.5) : rng.uniform(0, period * 0.5);
      if (voice === 0 && !this.time) wait = 0;
      return { voice, instrument, level, pad, period, phrase, next: this.time + wait };
    };
    const loops = voices.map((_, i) => make(i));
    let pending = [];
    for (let tile = 0; ; tile++) {
      if (tile && tile % 45 === 0) {
        if (rng.random() < 0.3 && !this.hold) this.changeKey();
        const i = rng.below(loops.length);
        loops[i] = make(loops[i].voice);
        this.section++;
      }
      const energy = this.level("energy", 0.5 + this.energyBias, 0.4);
      const end = this.time + LOOP_TILE;
      for (const loop of loops) {
        for (; loop.next < end; loop.next += loop.period) {
          if (!loop.pad && rng.random() >= 0.55 + 0.45 * energy) continue;
          for (const n of loop.phrase) pending.push({ instrument: loop.instrument, time: loop.next + n.at + Math.abs(this.human.gauss(0, 0.02)),
            duration: n.length, pitch: n.pitch, velocity: this.velocity(loop.level) });
        }
      }
      const notes = pending.filter(n => n.time < end).sort((a, b) => a.time - b.time);
      pending = pending.filter(n => n.time >= end);
      const signature = notes.map(n => `${n.instrument}.${Math.round((n.time - this.time) * 4)}.${n.pitch}`).join(",");
      const info = { key: this.keyName(), energy, chord: [this.root, this.mode, 0],
        loops: loops.map(l => ({ instrument: l.instrument, period: l.period, next: l.next - this.time, notes: l.phrase.map(n => n.pitch) })) };
      info.live = this.probe(info);
      yield { start: this.time, duration: LOOP_TILE, notes, signature, info };
      this.time = end;
    }
  }
}
