import test from "node:test";
import assert from "node:assert/strict";
import { Composer } from "../src/engine/composer.js";
import { STYLES } from "../src/engine/styles.js";
import { MODES } from "../src/engine/theory.js";
import { RAGAS } from "../src/engine/styles/raga.js";

const take = (style, seed, count, bias = 0) => {
  const bars = new Composer(style, seed, bias).bars();
  return Array.from({ length: count }, () => bars.next().value);
};

for (const style of Object.keys(STYLES)) {
  test(`${style}: same seed same music, notes in key`, () => {
    const a = take(style, 5, 300);
    assert.deepEqual(a, take(style, 5, 300));
    assert.notDeepEqual(a, take(style, 6, 300));
    for (const bar of a) {
      const [root, mode] = bar.info.chord;
      const allowed = new Set(MODES[mode].map(s => (root + s) % 12));
      for (const n of bar.notes) {
        assert.ok(n.duration > 0 && n.velocity > 0 && n.velocity <= 1 && n.time >= 0);
        if (typeof n.pitch !== "number") continue; // percussion
        assert.ok(n.pitch >= 21 && n.pitch <= 108, `pitch ${n.pitch}`);
        if (style !== "ambient") assert.ok(allowed.has(n.pitch % 12), `${style} out of key`);
      }
    }
  });

  test(`${style}: 8 hours without repeats`, () => {
    const signatures = [], tracks = new Map();
    for (const bar of new Composer(style, 2024).bars()) {
      if (bar.start >= 8 * 3600) break;
      if (bar.info.identity) tracks.set(bar.info.track, bar.info.identity);
      else signatures.push(bar.signature);
    }
    if (tracks.size) {
      assert.ok(tracks.size > (style === "lofi" ? 150 : 80), `${tracks.size} tracks`);
      assert.equal(new Set(tracks.values()).size, tracks.size);
    } else {
      const windows = signatures.slice(3).map((_, i) => signatures.slice(i, i + 4).join("|"));
      assert.equal(new Set(windows).size, windows.length);
    }
  });
}

test("intensity changes how busy and loud the sonata is", () => {
  const measure = bias => {
    const bars = take("sonata", 8, 200, bias), notes = bars.flatMap(b => b.notes);
    return [notes.length / bars.at(-1).start, notes.reduce((a, n) => a + n.velocity, 0) / notes.length];
  };
  const smooth = measure(-0.4), intense = measure(0.4);
  assert.ok(intense[0] > 1.4 * smooth[0] && intense[1] > smooth[1]);
});

test("journey visits all three characters", () => {
  assert.equal(new Set(take("journey", 8, 1500).map(b => b.info.character)).size, 3);
});

test("waltz bars hold three beats", () => {
  for (const bar of take("waltz", 3, 60)) {
    assert.ok(Math.abs(bar.duration - (3 * 60) / bar.info.tempo) < 0.05 * bar.duration);
  }
});

test("every raga is played, and lines move only through its own notes", () => {
  const heard = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let previous = null;
    for (const bar of take("indian", seed, 500)) {
      const [root, id] = bar.info.chord, raga = RAGAS[id];
      heard.add(id);
      for (const [, pitch] of bar.info.melody) {
        const rel = (((pitch - root) % 12) + 12) % 12;
        // Desh climbs and falls through different notes; its pakad bends the rule on purpose.
        if (previous && previous.id === id && id !== "desh" && pitch !== previous.pitch)
          assert.ok((pitch > previous.pitch ? raga.up : raga.down).includes(rel));
        assert.ok(raga.up.includes(rel) || raga.down.includes(rel), `${id}: ${rel}`);
        previous = { id, pitch };
      }
    }
  }
  assert.equal(heard.size, Object.keys(RAGAS).length);
});

test("tabla plays only once the composition starts", () => {
  for (const bar of take("indian", 4, 400)) {
    const drums = bar.notes.some(n => n.instrument === "tabla");
    assert.equal(drums, bar.info.section === "gat" || bar.info.section === "jhala");
  }
});
