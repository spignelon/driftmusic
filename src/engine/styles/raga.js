// Meditation and Indian classical: one fixed home note (Sa), a raga, and a drone.
// Ragas are not chord progressions. Each has notes it may use going up (aroha) and
// coming down (avaroha), notes it leans on (vadi, samvadi) and a typical phrase (pakad).
import * as T from "../theory.js";
import { Pink, stream } from "../random.js";
import { ev } from "./common.js";

// All values are semitones above Sa; negative numbers are below it.
export const RAGAS = {
  yaman: { name: "Yaman", up: [0, 2, 4, 6, 7, 9, 11], down: [0, 2, 4, 6, 7, 9, 11], vadi: 4, samvadi: 11,
    rest: [0, 4, 7, 11], pakad: [-1, 2, 4, 2, 0, 7, 6, 4, 2, 0] },
  bhupali: { name: "Bhupali", up: [0, 2, 4, 7, 9], down: [0, 2, 4, 7, 9], vadi: 4, samvadi: 9,
    rest: [0, 4, 7, 9], pakad: [7, 4, 2, 4, 0, 2, -3, 0] },
  durga: { name: "Durga", up: [0, 2, 5, 7, 9], down: [0, 2, 5, 7, 9], vadi: 5, samvadi: 0,
    rest: [0, 5, 7], pakad: [2, 5, 7, 9, 5, 2, 0, 2, -3, 0] },
  desh: { name: "Desh", up: [0, 2, 5, 7, 11], down: [0, 2, 4, 5, 7, 9, 10], vadi: 2, samvadi: 7,
    rest: [0, 2, 7], pakad: [2, 5, 7, 10, 9, 7, 5, 4, 2, 0] },
  malkauns: { name: "Malkauns", up: [0, 3, 5, 8, 10], down: [0, 3, 5, 8, 10], vadi: 5, samvadi: 0,
    rest: [0, 5], pakad: [3, 5, 8, 5, 3, 5, 3, 0] },
  bhairavi: { name: "Bhairavi", up: [0, 1, 3, 5, 7, 8, 10], down: [0, 1, 3, 5, 7, 8, 10], vadi: 5, samvadi: 0,
    rest: [0, 5, 7], pakad: [3, 5, 3, 1, 0, -4, -2, 0] },
};

// Teentaal: sixteen beats in four groups of four.
export const THEKA = ["dha", "dhin", "dhin", "dha", "dha", "dhin", "dhin", "dha",
  "dha", "tin", "tin", "ta", "ta", "dhin", "dhin", "dha"];
const BOLS = { dha: ["na", "ghe1"], dhin: ["na_s", "ghe2"], tin: ["na_o"], ta: ["na"] };

const pc = n => ((n % 12) + 12) % 12;

class Performance {
  constructor(c, ragaName, lead, sa) {
    this.c = c;
    this.id = ragaName;
    this.raga = RAGAS[ragaName];
    this.lead = lead;
    this.sa = sa;
    this.low = sa - 5;
    this.high = sa + (lead === "sitar" ? 17 : 16);
    this.at = sa;
  }

  notes(direction) {
    const set = direction > 0 ? this.raga.up : this.raga.down;
    return T.range(this.low, this.high + 1).filter(n => set.includes(pc(n - this.sa)));
  }
  // Move `count` notes of the raga up or down from `from`.
  step(from, direction, count = 1) {
    let note = from;
    for (let i = 0; i < count; i++) {
      const next = direction > 0 ? this.notes(1).find(n => n > note) : this.notes(-1).findLast(n => n < note);
      if (next === undefined) break;
      note = next;
    }
    return note;
  }
  // A line of `count` pitches drifting towards `centre`.
  phrase(count, centre) {
    const { c } = this;
    const out = [];
    let direction = this.at < centre ? 1 : -1;
    for (let i = 0; i < count; i++) {
      if (c.ideas.random() < 0.28) direction = -direction;
      if (this.at > centre + 6) direction = -1;
      if (this.at < centre - 6) direction = 1;
      let next = this.step(this.at, direction, c.ideas.random() < 0.14 ? 2 : 1);
      if (next === this.at) next = this.step(this.at, (direction = -direction));
      this.at = next;
      out.push(next);
    }
    return out;
  }
  // Finish on a note the raga likes to rest on.
  resolve(line) {
    const last = line[line.length - 1], before = line[line.length - 2] ?? last;
    const direction = last >= before ? 1 : -1;
    const stable = this.notes(direction).filter(n => this.raga.rest.includes(pc(n - this.sa)));
    const options = stable.filter(n => (n - before) * direction >= 0);
    let end = T.nearest(options.length ? options : stable, last);
    // Never jump to get there.
    if (Math.abs(end - before) > 7) end = T.nearest(stable, before);
    this.at = line[line.length - 1] = end;
    return line;
  }
  // Rewrite the end of a line so that it walks to a resting note near `home`.
  // `from` is the note sung just before the line.
  arrive(line, home, from, count = 5) {
    const first = Math.max(0, line.length - count);
    let note = line[first - 1] ?? from;
    for (let i = first; i < line.length; i++) {
      const away = home - note, left = line.length - i;
      const size = Math.min(2, Math.max(1, Math.ceil(Math.abs(away) / (3 * left))));
      note = this.step(note, away ? Math.sign(away) : i % 2 ? 1 : -1, size);
      line[i] = note;
    }
    return this.resolve(line);
  }
  pakad() {
    const line = this.raga.pakad.map(s => this.sa + s);
    this.at = line[line.length - 1];
    return line;
  }

  // Turn pitches and lengths into events, sometimes gliding from the note before.
  sing(line, positions, lengths, level, glide = 0.3) {
    const { c } = this;
    return line.map((pitch, i) => {
      const previous = i ? line[i - 1] : null;
      const slide = previous !== null && Math.abs(previous - pitch) <= 5 && previous !== pitch && c.rng.random() < glide;
      const rel = pc(pitch - this.sa);
      const accent = rel === this.raga.vadi ? 0.08 : rel === this.raga.samvadi ? 0.05 : 0;
      return { ...ev(this.lead, positions[i], lengths[i], pitch, c.velocity(level + accent, 0.07), slide ? { from: previous } : {}), lead: true };
    });
  }

  drone(level = 0.34) {
    const { c, raga, sa } = this;
    const fifth = raga.up.includes(7) ? sa - 5 : sa - 7; // Pa below, or Ma when the raga has no Pa
    return [fifth, sa, sa, sa - 12].map((pitch, i) => ev("tanpura", i * 4 + c.human.uniform(0, 0.15), 12, pitch, c.velocity(level, 0.04)));
  }

  // Free-time opening: one or two unhurried phrases, then silence.
  alap(progress, sparse, extra = 0) {
    const { c } = this;
    // Climb slowly from low Sa to the upper notes and come back.
    const centre = this.sa - 2 + 12 * Math.sin(Math.PI * progress);
    const count = Math.max(2, c.rng.int(3, sparse ? 6 : 8) + extra);
    const line = c.rng.random() < (progress < 0.15 ? 0.7 : 0.12) ? this.pakad().slice(0, 8) : this.resolve(this.phrase(count, centre));
    const lengths = line.map((_, i) => c.rng.choice(i === line.length - 1 ? [3, 4, 5] : [0.75, 1, 1, 1.5, 2, 3]));
    const total = lengths.reduce((a, b) => a + b, 0);
    const room = sparse ? 12 : 13.5, scale = Math.min(1, room / total);
    let pos = c.rng.uniform(0.5, Math.max(0.6, 15 - total * scale - 1));
    const positions = lengths.map(length => {
      const here = pos;
      pos += length * scale;
      return here;
    });
    return this.sing(line, positions, lengths.map(l => l * scale * 1.05), 0.5, 0.45);
  }

  // A pulse appears: even notes in small groups.
  jor(progress, energy) {
    const centre = this.sa + 2 + 7 * progress;
    const line = this.resolve(this.phrase(energy > 0.55 ? 12 : 8, centre));
    const step = 16 / line.length;
    return this.sing(line, line.map((_, i) => i * step), line.map((_, i) => (i === line.length - 1 ? step * 1.5 : step)), 0.46, 0.2);
  }

  // The composed refrain for one sixteen-beat cycle.
  compose(centre) {
    const { c } = this;
    // Each ends on a held note, so the refrain can breathe.
    const rhythms = [[0, 2, 3, 4, 6, 8, 10, 11, 12], [0, 1, 2, 4, 6, 7, 8, 10, 12], [0, 3, 4, 6, 8, 9, 10, 12],
      [0, 2, 4, 5, 6, 8, 10, 11, 12]];
    const positions = c.ideas.choice(rhythms);
    this.at = T.nearest(this.notes(1), centre);
    const line = this.resolve(this.phrase(positions.length, centre));
    return { positions, line };
  }
  place({ positions, line }, level) {
    this.at = line[line.length - 1];
    return this.sing(line, positions, line.map((_, i) => (positions[i + 1] ?? 16) - positions[i]), level);
  }
  // Keep the opening of the refrain and improvise the rest, ending near `home`,
  // the note the next cycle starts on.
  develop(refrain, energy, level, home) {
    const keep = refrain.positions.filter(p => p < 8).length;
    const opening = refrain.line.slice(0, keep);
    this.at = opening[keep - 1];
    const fast = this.c.rng.random() < 0.25 + 0.5 * energy;
    const positions = fast ? [8, 9, 10, 11, 12, 13] : [8, 10, 11, 12];
    const from = this.at;
    const line = this.arrive(this.phrase(positions.length, this.sa + this.c.rng.uniform(-1, 11)), home, from);
    return this.place({ positions: [...refrain.positions.slice(0, keep), ...positions], line: [...opening, ...line] }, level);
  }
  // A quick run across the whole cycle.
  taan(energy, level, home) {
    const fast = energy > 0.55, count = fast ? 24 : 12, step = fast ? 0.5 : 1;
    const line = [], from = this.at;
    for (const centre of [this.sa + 2, this.sa + 10, this.sa + 9, this.sa + 2]) line.push(...this.phrase(count / 4, centre));
    this.arrive(line, home, from, 6); // lands on beat 13 and is held to the end of the cycle
    const end = count * step;
    return this.sing(line, line.map((_, i) => (i === count - 1 ? 12 : i * step)),
      line.map((_, i) => (i === count - 1 ? 16 - 12 : step)), level - 0.04, 0.08);
  }
  // Fast finish: the melody note, then the high drone strings struck between.
  jhala() {
    const { c } = this;
    const line = this.resolve(this.phrase(4, this.sa + c.rng.uniform(0, 9)));
    const out = this.sing(line, [0, 4, 8, 12], [1, 1, 1, 1], 0.55, 0);
    const chikari = this.lead === "sitar" ? this.sa + 12 : this.sa;
    for (let pos = 1; pos < 16; pos++) if (pos % 4) out.push(ev(this.lead, pos, 1, chikari, c.velocity(0.24, 0.05)));
    return out;
  }

  tabla(energy, final) {
    const { c } = this;
    const out = [];
    const strike = (pos, stroke, level) => out.push(ev("tabla", pos, 1, stroke, c.velocity(level, 0.05), { tune: pc(this.sa) }));
    const fill = final && c.rng.random() < 0.3 + 0.5 * energy;
    THEKA.forEach((bol, pos) => {
      const level = pos === 0 ? 0.75 : pos % 4 === 0 ? 0.55 : 0.4;
      if (fill && pos >= 12) {
        strike(pos, "te1", 0.4);
        strike(pos + 0.5, "ke1", 0.35);
        return;
      }
      for (const stroke of BOLS[bol]) strike(pos, stroke, stroke.startsWith("ghe") ? level * 0.85 : level);
      // Extra light strokes between beats when playing is busy.
      if (energy > 0.6 && c.rng.random() < 0.3) strike(pos + 0.5, c.rng.choice(["te2", "re", "ke2"]), 0.22);
    });
    return out;
  }
}

export function* ragaBars(c) {
  const style = c.style, indian = c.name === "indian";
  const pick = stream(c.seed, `${c.name}:raga`);
  const contour = new Pink(stream(c.seed, `${c.name}:contour`), 4);
  const saClass = pick.choice([0, 1, 2]);
  let previous = null, turn = pick.below(2);
  for (let number = 1; ; number++) {
    const ragaName = pick.choice(style.ragas.filter(r => r !== previous));
    previous = ragaName;
    const lead = indian ? ["sitar", "flute"][turn++ % 2] : "flute";
    const sa = (lead === "sitar" ? 48 : 60) + saClass;
    const p = new Performance(c, ragaName, lead, sa);
    c.root = sa % 12;
    c.mode = ragaName;
    const tempo = pick.uniform(...style.tempo);
    const plan = indian
      ? [["alap", pick.int(8, 13)], ["jor", pick.int(5, 9)], ["gat", pick.int(28, 45)], ["jhala", 8], ["close", 2]]
      : [["alap", pick.int(30, 46)], ["close", 2]];
    let refrain, high;
    const held = indian ? "gat" : "alap";
    for (let part = 0; part < plan.length; part++) {
      const [phase, length] = plan[part];
      for (let i = 0; i < length; i++) {
        const energy = c.level("energy", 0.45 + c.energyBias, 0.25);
        if (phase === "jhala" && energy < 0.3) continue; // smooth listening skips the fast finish
        const events = p.drone(indian ? 0.3 : 0.36);
        let melody = [];
        let step = 60 / tempo / 2;
        if (phase === "alap") {
          step = 60 / tempo / 2 * 1.25;
          if (!indian) step /= 1 + 0.4 * c.energyBias;
          // Meditation leaves whole cycles to the drone; more of them when smooth.
          const quiet = !indian && i % 4 === 3 && c.rng.random() < 0.6 - c.energyBias;
          if (!quiet) melody = p.alap(i / length, !indian, indian ? 0 : Math.round(5 * c.energyBias));
        } else if (phase === "jor") {
          melody = p.jor(i / length, energy);
        } else if (phase === "gat") {
          step /= 1 + 0.12 * (i / length) + 0.15 * c.energyBias;
          if (i % 12 === 0) refrain = p.compose(sa + 3 + contour.next() * 3);
          if (i % 12 === 6) high = p.compose(sa + 9);
          // Cycles run: refrain, variation, refrain or antara, two variations, fast run.
          // Each variation ends by walking to where the next cycle begins.
          const turnOf = i % 6, antara = i % 12 >= 6;
          const home = (turnOf === 4 || turnOf === 5 ? refrain : (i + 1) % 12 >= 6 ? high ?? refrain : refrain).line[0];
          if (turnOf === 0 || (turnOf === 2 && !antara)) melody = p.place(refrain, 0.55);
          else if (turnOf === 2) melody = p.develop(high, energy, 0.52, home);
          else if (turnOf === 5) melody = p.taan(energy, 0.52, home);
          else melody = p.develop(antara ? high : refrain, energy, 0.5, home);
          events.push(...p.tabla(energy, i % 4 === 3));
        } else if (phase === "jhala") {
          step /= 1.45;
          melody = p.jhala();
          events.push(...p.tabla(Math.max(energy, 0.65), i === length - 1));
        } else { // close: come home to Sa
          step = 60 / tempo / 2 * 1.25;
          p.at = sa + 2;
          melody = i ? [] : p.sing([p.step(sa, 1), sa], [1, 5], [4, 10], 0.45, 1);
        }
        events.push(...melody);
        const info = { chord: [c.root, ragaName, 0], key: `${p.raga.name} · Sa ${T.KEY_NAMES[c.root]}`, energy, section: phase,
          piece: number, left: phase === "close" ? length - i : undefined, tempo: phase === "alap" || phase === "close" ? undefined : Math.round(30 / step),
          melody: melody.filter(e => e.lead).map(e => [e.pos, e.pitch]) };
        yield c.timedBar(events, info, step);
      }
      if (c.hold && phase === held) part--; // stay with this raga
    }
    c.section++;
  }
}
