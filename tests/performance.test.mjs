// The rules taken from research on how people play: see REFERENCES.md.
import test from "node:test";
import assert from "node:assert/strict";
import { Composer } from "../src/engine/composer.js";
import { STYLES } from "../src/engine/styles.js";
import { drummerRatio, soloistDelay, soloistRatio } from "../src/engine/feel.js";
import { charge, tempoAt } from "../src/engine/expression.js";
import { roomy } from "../src/engine/comping.js";

const take = (style, seed, count, ...rest) => {
  const bars = new Composer(style, seed, 0, ...rest).bars();
  return Array.from({ length: count }, () => bars.next().value);
};

test("lofi: drums and bass sit in exactly the same place in every bar of a track", () => {
  for (const seed of [1, 2, 3]) {
    const places = new Map();
    for (const bar of take("lofi", seed, 200)) {
      const step = bar.duration / 16;
      for (const n of bar.notes) {
        if (n.instrument !== "sub" && n.instrument !== "drums") continue;
        const key = `${bar.info.track} ${n.instrument} ${n.pitch === "hat_open" ? "hat" : n.instrument === "sub" ? "" : n.pitch} ${n.pos}`;
        const late = (n.time - bar.start) / step - n.pos;
        if (places.has(key)) assert.ok(Math.abs(places.get(key) - late) < 1e-6, key);
        else places.set(key, late);
      }
    }
    for (const [key, late] of places) {
      if (key.endsWith("boom 0")) assert.ok(Math.abs(late) < 1e-9, "the first kick is the anchor");
      if (/boom (3|6|7|9|10|11)$/.test(key)) assert.ok(late > 0.1 && late < 0.3, key);
      if (key.includes(" sub ")) assert.ok(late > 0.1, "bass is late");
    }
  }
});

test("lofi: most tracks have an early snare, and tracks differ", () => {
  const feels = new Map();
  for (const seed of [1, 2, 3, 4]) for (const bar of take("lofi", seed, 700)) feels.set(`${seed} ${bar.info.track}`, bar.info.feel);
  const early = [...feels.values()].filter(f => f.snare < 0).length / feels.size;
  assert.ok(feels.size > 30 && early > 0.4 && early < 0.8, `${early} of ${feels.size}`);
  assert.ok(new Set([...feels.values()].map(f => f.drag)).size === feels.size);
});

test("jazz: drummers swing hard when slow, soloists stay under 2:1 and arrive late", () => {
  assert.ok(drummerRatio(110) > 2.7 && Math.abs(drummerRatio(200) - 2.1) < 0.1 && drummerRatio(300) < 1.2);
  for (const tempo of [90, 130, 200, 300]) assert.ok(soloistRatio(tempo) >= 1 && soloistRatio(tempo) < 2);
  // The delay follows from the two ratios; measured delays were 50 to 90 ms near 130 bpm, 30 near 200.
  const ms = tempo => (soloistDelay(tempo) * 60000) / tempo;
  assert.ok(ms(130) > 50 && ms(130) < 90 && ms(200) > 20 && ms(200) < 45 && ms(300) < 10);
  // And in the music itself: the ride cymbal's pairs of eighths.
  for (const bar of take("jazz", 4, 60)) {
    const ride = pos => bar.notes.find(n => n.pitch === "ride" && n.pos === pos)?.time;
    if (ride(4) === undefined) continue;
    const ratio = (ride(6) - ride(4)) / (ride(8) - ride(6));
    assert.ok(Math.abs(ratio - bar.info.feel.drummer) < 0.6, `${ratio} ${bar.info.feel.drummer}`);
  }
});

for (const style of ["piano", "nocturne", "waltz", "chamber", "focus"]) {
  test(`${style}: the theme comes back, but not often`, () => {
    let sections = 0, back = 0, last = -9;
    for (const bar of take(style, 77, 1600)) {
      if (bar.info.at !== 0) continue;
      sections++;
      if (bar.info.theme === "first") last = sections;
      if (bar.info.theme === "returns") {
        assert.ok(sections - last >= 3);
        back++;
        last = sections;
      }
    }
    assert.ok(back / sections > 0.1 && back / sections < 0.28, `${back} of ${sections}`);
  });
}

test("a returning theme keeps its outline and takes new notes underneath", () => {
  let first = null, checked = 0;
  const strong = bars => bars.flatMap((b, i) => b.info.melody.filter(([pos]) => pos % 8 === 0).map(([pos, p]) => [i, pos, p]));
  const bars = take("piano", 12, 1200);
  for (let i = 0; i + 8 <= bars.length; i += 8) {
    const section = bars.slice(i, i + 8);
    if (section[0].info.theme === "first") first = strong(section);
    if (section[0].info.theme !== "returns") continue;
    // Notes may be added, but every note of the theme is there and moves the same way.
    const again = new Map(strong(section).map(([bar, pos, pitch]) => [`${bar} ${pos}`, pitch]));
    const found = first.map(([bar, pos]) => again.get(`${bar} ${pos}`));
    assert.ok(found.every(pitch => pitch !== undefined));
    for (let k = 0; k + 1 < first.length; k++) assert.equal(Math.sign(found[k + 1] - found[k]), Math.sign(first[k + 1][2] - first[k][2]));
    checked++;
  }
  assert.ok(checked > 5);
});

test("phrases bend the tempo and leave its average alone; steady styles do not bend", () => {
  const points = Array.from({ length: 800 }, (_, i) => tempoAt((i + 0.5) / 100, 1, false));
  assert.ok(Math.abs(points.reduce((a, b) => a + b, 0) / 800 - 1) < 0.005);
  assert.ok(Math.max(...points) > 1.02 && Math.min(...points) > 0.9);
  assert.ok(tempoAt(7.99, 1, true) < 0.6 && tempoAt(5, 1, true) > 0.95);
  assert.equal(tempoAt(3, 0, true), 1);
  for (const style of ["lofi", "jazz"]) {
    const lengths = new Map();
    for (const bar of take(style, 3, 200)) {
      if (lengths.has(bar.info.track)) assert.ok(Math.abs(lengths.get(bar.info.track) - bar.duration) < 1e-9);
      lengths.set(bar.info.track, bar.duration);
    }
  }
});

test("notes stay in order and inside the music", () => {
  for (const style of Object.keys(STYLES)) {
    let end = 0;
    for (const bar of take(style, 9, 120)) {
      assert.ok(Math.abs(bar.start - end) < 1e-6, style);
      end = bar.start + bar.duration;
      for (const n of bar.notes) assert.ok(n.time >= bar.start - 1e-9 && n.time < end + 0.5, style);
    }
  }
});

test("tension is distance on the circle of fifths, and low chords have room", () => {
  assert.deepEqual([0, 7, 2, 9, 4, 11, 6, 5].map(pc => charge(pc, 0)), [0, 1, 2, 3, 4, 5, 6, 1]);
  for (const chord of [[41, 45, 48], [50, 51, 57], [47, 50, 53, 57], [40, 52, 53, 57]]) {
    const out = roomy(chord);
    out.slice(1).forEach((n, i) => assert.ok(n - out[i] >= (out[i] < 48 ? 7 : out[i] < 55 ? 3 : 1), out.join()));
  }
});

test("each rule can be left out", () => {
  for (const rule of ["profile", "inertia", "themes", "cadence", "expression", "voicing", "landing", "weight", "runs"])
    assert.notDeepEqual(take("elpiano", 5, 240), take("elpiano", 5, 240, [rule]), rule);
});

test("the tune comes to rest on a strong beat at the end of a section", () => {
  for (const name of ["piano", "nocturne", "sonata", "waltz", "elpiano"]) {
    const ends = take(name, 5, 240).filter(bar => bar.info.at === 7 && bar.info.melody.length);
    assert.ok(ends.length > 5, name);
    for (const { info } of ends) assert.equal(info.melody.at(-1)[0] % STYLES[name].strong, 0, name);
  }
});
