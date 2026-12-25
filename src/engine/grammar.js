// A small tree grammar: section -> phrases -> motifs, plus motif transforms.
// A motif is one bar of {pos, length, step} on a 16th-note grid.

const FORMS = [["A", "A'", "B", "A''"], ["A", "B", "A'", "B'"], ["A", "A'", "A''", "B"], ["A", "B", "B'", "A'"]];
const FORM_WEIGHTS = [4, 3, 2, 2];
export const chooseForm = rng => rng.weighted(FORMS, FORM_WEIGHTS);

export function euclid(hits, steps, rotation = 0) {
  const onsets = [];
  for (let i = 0; i < steps; i++) if ((i * hits) % steps < hits) onsets.push((i + rotation) % steps);
  return onsets.sort((a, b) => a - b);
}

function rhythm(rng, density, grid, bar) {
  const slots = bar / grid;
  const hits = Math.max(1, Math.min(slots, Math.round(density * slots + rng.uniform(-1, 1))));
  const positions = euclid(hits, slots, rng.below(slots)).map(p => p * grid);
  return positions.map((p, i) => [p, (positions[i + 1] ?? bar) - p]);
}

export function newMotif(rng, pink, density, grid, bar = 16) {
  return rhythm(rng, density, grid, bar).map(([pos, length]) => ({ pos, length, step: Math.round(pink.next() * 5) }));
}

// The clave, 3-2 and its reverse. In 240 jazz tunes, 29% of the bars of melody on average
// fitted the tune's main clave direction (Odekerken and others 2017). A note may be left out.
const CLAVE = [[0, 3, 6, 10, 12], [2, 4, 8, 11, 14]];
export function claveMotif(rng, pink) {
  const pattern = rng.choice(CLAVE), skip = rng.random() < 0.5 ? rng.below(5) : -1;
  const positions = pattern.filter((_, i) => i !== skip);
  return positions.map((pos, i) => ({ pos, length: (positions[i + 1] ?? 16) - pos, step: Math.round(pink.next() * 5) }));
}

const transpose = (rng, m) => {
  const shift = rng.choice([-2, -1, 1, 2]);
  return m.map(b => ({ ...b, step: b.step + shift }));
};
const invert = (rng, m) => m.map(b => ({ ...b, step: 2 * m[0].step - b.step }));
const reverse = (rng, m) => m.map((b, i) => ({ ...b, step: m[m.length - 1 - i].step }));
const rotate = (rng, m, bar) => {
  const lengths = m.map(b => b.length);
  lengths.push(lengths.shift());
  let pos = m[0].pos;
  return m.map((b, i) => {
    const beat = { pos: pos % bar, length: lengths[i], step: b.step };
    pos += lengths[i];
    return beat;
  }).sort((a, b) => a.pos - b.pos);
};
const thin = (rng, m) => {
  if (m.length < 3) return transpose(rng, m);
  const drop = 1 + rng.below(m.length - 1);
  const out = m.map(b => ({ ...b }));
  const [gone] = out.splice(drop, 1);
  out[drop - 1].length += gone.length;
  return out;
};
const ornament = (rng, m) => {
  const long = m.map((b, i) => (b.length >= 4 ? i : -1)).filter(i => i >= 0);
  if (!long.length) return transpose(rng, m);
  const i = rng.choice(long), b = m[i], half = Math.floor(b.length / 2);
  const extra = { pos: b.pos + half, length: b.length - half, step: b.step + rng.choice([-1, 1]) };
  return [...m.slice(0, i), { ...b, length: half }, extra, ...m.slice(i + 1)];
};
// Same opening, new ending: the classic question and answer.
export const answer = (rng, m) => {
  const cut = Math.max(1, Math.floor(m.length / 2)), shift = rng.choice([-3, -2, 2, 3]);
  return [...m.slice(0, cut), ...m.slice(cut).map(b => ({ ...b, step: b.step + shift }))];
};

// Longer notes on strong beats (Brown, Gifford and Davidson 2015). A strong note may take in
// the one after it, and a long weak note is split in return, so that the pace stays the same.
// The rule is theirs in words; the odds are ours.
export function weigh(rng, motif, strong, grid) {
  const out = motif.map(b => ({ ...b }));
  if (out[0].pos && rng.random() < 0.5) { // begin on the beat
    out[0].length += out[0].pos;
    out[0].pos = 0;
  }
  let taken = 0;
  for (let i = 0; i + 1 < out.length; i++) {
    if (out[i].pos % strong || out[i + 1].pos % strong === 0 || rng.random() >= 0.6) continue;
    out[i].length += out[i + 1].length;
    out.splice(i + 1, 1);
    taken++;
  }
  for (let i = 0; i < out.length && taken; i++) {
    const half = Math.floor(out[i].length / 2 / grid) * grid;
    if (out[i].pos % strong === 0 || !half) continue;
    out.splice(i + 1, 0, { pos: out[i].pos + half, length: out[i].length - half, step: out[i].step + rng.choice([-1, 1]) });
    out[i].length = half;
    taken--;
    i++;
  }
  return out;
}
// The same bar, but coming to rest at `at` on one long note.
export function land(motif, at, bar) {
  const before = motif.filter(b => b.pos < at).map(b => ({ ...b, length: Math.min(b.length, at - b.pos) }));
  return [...before, { pos: at, length: bar - at, step: (before.at(-1) ?? motif[0]).step }];
}

export const isClave = positions => CLAVE.some(c => positions.length >= 4 && positions.every(p => c.includes(p)));

export const TRANSFORMS = [transpose, invert, reverse, rotate, thin, ornament, answer];
export const GENTLE = [transpose, ornament, thin];
export const vary = (rng, motif, transforms = TRANSFORMS, bar = 16) => rng.choice(transforms)(rng, motif, bar);
