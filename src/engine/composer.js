// Turns a seed into an endless stream of bars of note events. No audio code here.
// This file is the shared core; how each style writes its bars is in styles/.
import { Pink, stream } from "./random.js";
import * as T from "./theory.js";
import * as G from "./grammar.js";
import { pickNote } from "./melody.js";
import { STYLES } from "./styles.js";
import { BASS, ev } from "./styles/common.js";
import { SONG } from "./styles/song.js";
import { BEATS } from "./styles/beats.js";
import { ragaBars } from "./styles/raga.js";

const SECTION_BARS = 8, WINDOW = 4, LOOP_TILE = 4;
const CHARACTERS = ["flowing", "nocturne", "sonata"];
// Tempo over the eight bars of a phrase, after the KTH "phrase arch" rule.
const ARCH = [0.965, 0.995, 1.015, 1.03, 1.03, 1.015, 0.985, 0.945];
const STEADY = new Set(["sleep", "focus"]);

export class Composer {
  constructor(styleName, seed, energyBias = 0) {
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
    this.swing = this.style.swing; // a style may change the feel from track to track
    this.leap = 0;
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
    this.root = (this.root + this.rng.choice([5, 7, 5, 7, 2, 10, 3])) % 12;
    if (this.rng.random() < 0.4) this.mode = this.rng.choice(this.style.modes);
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
    };
  }

  *songBars() {
    for (;;) {
      if (!this.hold && this.section >= this.nextKeyChange) this.changeKey();
      if (!this.movement || (!this.hold && this.section >= this.movement.until)) this.newMovement();
      const energy = this.level("energy", 0.5 + 0.9 * this.energyBias + this.movement.weight, 0.2);
      const tempo = this.baseTempo * this.movement.tempo * (1 + 0.28 * this.energyBias) * (1 + 0.04 * this.drift.tempo.next());
      const [events, infos] = this.uniqueSection(energy);
      for (let i = 0; i < events.length; i++) {
        const arch = STEADY.has(this.name) ? 1 : ARCH[i];
        for (const e of events[i]) e.velocity = Math.min(1, e.velocity * (1 + 2 * (arch - 1)));
        const extra = { tempo: Math.round(tempo * arch), energy, character: this.movement.character, movement: this.movementNumber };
        if (this.name === "elpiano") extra.texture = this.comper?.texture;
        if (!this.hold && this.section === this.movement.until - 1) extra.left = events.length - i;
        yield this.timedBar(events[i], { ...infos[i], ...extra }, 60 / (tempo * arch) / 4);
      }
      this.section++;
    }
  }

  // Compose a section; re-roll if any run of WINDOW bars was heard before.
  uniqueSection(energy) {
    const start = [this.degree, this.voicing, this.lastMelody, this.motifs.slice()];
    let events, infos, keys, joined;
    for (let attempt = 0; attempt < 12; attempt++) {
      [events, infos] = this.compose(energy);
      joined = [...this.tail, ...events.map((e, i) => this.signature(e, infos[i]))];
      keys = [];
      for (let i = 0; i + WINDOW <= joined.length; i++) keys.push(joined.slice(i, i + WINDOW).join("|"));
      if (new Set(keys).size === keys.length && !keys.some(k => this.seen.has(k))) break;
      [this.degree, this.voicing, this.lastMelody] = start;
      this.motifs = start[3].slice();
    }
    for (const key of keys) this.seen.add(key);
    while (this.seen.size > 20000) this.seen.delete(this.seen.values().next().value);
    this.tail = joined.slice(-(WINDOW - 1));
    return [events, infos];
  }

  signature(events, info) {
    const notes = events.filter(e => typeof e.pitch === "number").map(e => `${e.instrument}.${+e.pos.toFixed(2)}.${e.pitch}`);
    return `${info.chord.join(",")};${notes.sort().join(",")}`;
  }

  compose(energy) {
    const { rng, style, movement } = this;
    const degrees = T.range(0, SECTION_BARS).map(bar => {
      this.degree = bar === 0 && rng.random() < 0.5 ? 0 : T.nextDegree(rng, this.mode, this.degree);
      return this.degree;
    });
    const density = style.density * (0.6 + 0.8 * this.level("density", 0.5, 0.5)) * movement.density * (0.75 + 0.5 * energy);
    const register = this.drift.register.next();
    const song = SONG[this.name] ?? SONG.default;
    this.voice = song.voice?.(this) ?? { lead: style.melody, range: style.range };
    const [low, high] = this.voice.range;
    const centre = (low + high) / 2 + register * 5 + movement.register;
    const slots = { A: this.pickMotif(density), B: this.pickMotif(Math.min(1, density * 1.2)) };
    const form = G.chooseForm(rng);
    const silent = new Set(T.range(0, 4).filter(() => rng.random() < 0.35 * (1 - energy)));
    const stringPattern = rng.below(4);
    const events = [], infos = [];
    degrees.forEach((degree, bar) => {
      const pcs = T.chordPcs(this.root, this.mode, degree, style.chordSize);
      this.voicing = T.voiceLead(this.voicing, pcs.slice(1), 52, 71);
      const bass = T.nearest(BASS.filter(n => n % 12 === pcs[0]), 40);
      const final = bar === SECTION_BARS - 1;
      const barEvents = song.comp(this, { pcs, bass, energy, pattern: stringPattern, bar, final });
      const phrase = Math.floor(bar / 2), label = form[phrase];
      let motif = slots[label[0]];
      // A' restates the motif (only its answer differs); A'' is gently varied.
      if (label.endsWith("''")) motif = G.vary(stream(this.seed, `v${this.section}:${label}`), motif, G.GENTLE, style.bar);
      if (bar % 2 === 1) motif = G.answer(this.ideas, motif);
      let line = [];
      if (!silent.has(phrase)) {
        line = this.melodyLine(motif, pcs, centre + [0, 2, 5, -1][phrase], bar % 2 === 1, bar === SECTION_BARS - 1);
        barEvents.push(...this.shade(line, energy, phrase));
      }
      events.push(barEvents);
      infos.push({ chord: [this.root, this.mode, degree], key: this.keyName(), melody: line.map(e => [e.pos, e.pitch]),
        motif: silent.has(phrase) ? null : motif, form, phrase, progression: degrees, at: bar, density });
    });
    return [events, infos];
  }

  pickMotif(density) {
    if (this.motifs.length && this.ideas.random() < 0.35) return G.vary(this.ideas, this.ideas.choice(this.motifs), G.TRANSFORMS, this.style.bar);
    const motif = G.newMotif(this.ideas, this.line, density, this.style.grid, this.style.bar);
    this.motifs.push(motif);
    if (this.motifs.length > 24) this.motifs.shift();
    return motif;
  }

  melodyLine(motif, pcs, centre, phraseEnd, final) {
    this.motifUsed = motif;
    const [low, high] = this.voice.range;
    const { bar, strong } = this.style;
    const scale = T.scaleNotes(this.root, this.mode, low, high);
    const tones = pcs.slice(0, 4);
    const chord = scale.filter(n => tones.includes(n % 12));
    return motif.map((beat, i) => {
      const onBeat = beat.pos % strong === 0 || beat.length >= 6;
      // The first note of a bar moves from the last one by as much as the motif starts high or low.
      const step = i ? beat.step - motif[i - 1].step : Math.max(-2, Math.min(2, beat.step));
      let pitch = pickNote(this.pick, { scale, chord, root: this.root, mode: this.mode, centre,
        previous: this.lastMelody, leap: this.leap, step, strong: onBeat });
      let length = beat.length;
      if (phraseEnd && i === motif.length - 1) { // resolve
        const rest = pcs.slice(0, final ? 2 : 3);
        pitch = T.nearest(chord.filter(n => rest.includes(n % 12) && n !== this.lastMelody), pitch) ?? pitch;
        length = Math.max(length, bar - beat.pos);
      }
      this.leap = this.lastMelody === null ? 0 : pitch - this.lastMelody;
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

  timedBar(events, info, step) {
    const start = this.time, swing = this.swing;
    const notes = [...events].sort((a, b) => a.pos - b.pos).map(e => {
      let offset = e.pos;
      if (swing !== 0.5 && Math.floor(e.pos) % 4 === 2) offset += (swing - 0.5) * 4;
      // Players differ: the soloist leads slightly in classical playing and lags on the beat
      // in swung music, where the off-beats stay with the band.
      let lag = e.late ?? 0;
      if (e.lead) lag += swing === 0.5 ? -0.014 : e.pos % 4 === 0 ? 0.36 * step : 0;
      const jitter = this.human.gauss(0, e.lead || e.comp ? 0.004 : 0.006) + lag;
      const note = { instrument: e.instrument, time: Math.max(start, start + offset * step + jitter),
        duration: e.length * step, pitch: e.pitch, velocity: e.velocity };
      if (e.from !== undefined) note.from = e.from; // glide up or down from this pitch
      if (e.tune !== undefined) note.tune = e.tune; // tuned drum: the pitch class to match
      return note;
    });
    const duration = this.style.bar * step;
    this.time += duration;
    info.live = this.probe(info);
    return { start, duration, notes, signature: this.signature(events, info), info };
  }

  // What the generators held when this bar was written. Only reads; changes nothing.
  probe(info) {
    const pinks = { ...this.drift, melody: this.line, touch: this.touch };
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
