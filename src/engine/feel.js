// Where each player puts a note against the written beat.
// warp(pos, e) moves a position, in sixteenth steps; lag(pos, e, step) adds seconds.
const DRUMMERS = new Set(["drums", "brushes", "edrums", "chipdrums"]);
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));

// Players with a steady beat. A pianist's melody runs about 20 ms ahead of the
// accompaniment (Friberg, Bresin and Sundberg 2006), so everything else waits for it.
export const LEAD = 0.02;
export const straight = {
  name: "straight",
  warp: pos => pos,
  lag: (pos, e) => (e.lead ? 0 : LEAD),
};
// Synthesizers and game consoles: everything on the grid.
export const machine = { name: "straight", warp: pos => pos, lag: () => 0, machine: true };

// ---------------------------------------------------------------------- jazz
// Long to short ratio of a pair of eighths: straight lines through the measurements in
// Friberg and Sundstrom 2002, figures 1 and 5.
export const drummerRatio = tempo => clamp(4.15 - 0.0103 * tempo, 1, 3.5);
export const soloistRatio = tempo => clamp(1.9 - 0.003 * tempo, 1, 2);
const share = ratio => ratio / (1 + ratio);
// The soloist meets the drummer on the off-beats, so an evener ratio means playing late
// on the beat. In beats.
export const soloistDelay = tempo => Math.max(0, share(drummerRatio(tempo)) - share(soloistRatio(tempo)));

export function jazzFeel(tempo) {
  const off = share(drummerRatio(tempo)), delay = soloistDelay(tempo);
  return {
    name: "swing", drummer: drummerRatio(tempo), soloist: soloistRatio(tempo), delay: (delay * 60) / tempo,
    warp(pos, e) {
      const beat = Math.floor(pos / 4), x = pos / 4 - beat;
      const swung = x < 0.5 ? 2 * x * off : off + (2 * x - 1) * (1 - off);
      return 4 * (beat + swung + (e.lead ? delay * Math.abs(1 - 2 * x) : 0));
    },
    // The bass sits slightly behind the cymbal, more so when slow (figure 8).
    lag: (pos, e) => (e.instrument === "bass" ? Math.max(0, 0.045 - 0.0002 * tempo) : e.comp ? 0.008 : 0),
  };
}

// ---------------------------------------------------------------------- lofi
// J Dilla's way of placing beats, read from the figures in Kinnunen 2026, in steps:
// the later sixteenths drag, kicks after the first beat are late, the bass is later
// still and the snare is often early. Each track draws its own and repeats it exactly.
const DRAG = [0, 0.37, 0.46, 0.43, 0];

export function lofiFeel(rng) {
  const drag = rng.uniform(0.55, 1);
  const kind = rng.weighted(["early", "centred", "late"], [6, 2, 2]);
  const snare = { early: -rng.uniform(0.05, 0.17), centred: 0, late: rng.uniform(0.05, 0.14) }[kind];
  const kick = 0.26 * drag, bass = rng.uniform(0.15, 0.32);
  const dragged = pos => {
    const x = ((pos % 4) + 4) % 4, i = Math.floor(x);
    return pos + drag * (DRAG[i] + (x - i) * (DRAG[i + 1] - DRAG[i]));
  };
  return {
    name: "dilla", kind, drag, snare, kick, bass, machine: true,
    warp(pos, e) {
      if (e.instrument === "sub") return pos + bass;
      if (e.instrument === "drums") {
        if (e.pitch === "boom") return pos % 4 ? pos + kick : pos;
        if (e.pitch !== "hat" && e.pitch !== "hat_open" && (pos === 4 || pos === 12)) return pos + snare;
      }
      return dragged(pos) + (e.lead && pos % 4 === 0 ? 0.2 : 0);
    },
    lag: () => 0,
  };
}

// --------------------------------------------------------------------- waltz
// Three beats: short, long, in between (Bengtsson and Gabrielsson, as cited by the KTH
// overview). The amounts are ours.
const BEATS = [0, 3.8, 8.04, 12];
export const waltzFeel = {
  name: "waltz",
  warp(pos) {
    if (pos < 0 || pos >= 12) return pos;
    const i = Math.floor(pos / 4);
    return BEATS[i] + ((pos - 4 * i) / 4) * (BEATS[i + 1] - BEATS[i]);
  },
  lag: straight.lag,
};

export const isDrum = e => DRUMMERS.has(e.instrument);
