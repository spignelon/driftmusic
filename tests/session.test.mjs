// Holding a tune, the markers used to fade between pieces, and share links.
import test from "node:test";
import assert from "node:assert/strict";
import { Composer } from "../src/engine/composer.js";
import { STYLES } from "../src/engine/styles.js";
import { fromHash, toHash } from "../src/lib/share.ts";
import { defaults } from "../src/lib/storage.ts";

const pieceOf = bar => bar.info.track ?? bar.info.piece ?? bar.info.movement;

function run(style, seed, seconds, hold) {
  const composer = new Composer(style, seed);
  composer.hold = hold;
  const bars = [];
  for (const bar of composer.bars()) {
    if (bar.start >= seconds) return bars;
    bars.push(bar);
  }
}

for (const style of Object.keys(STYLES)) {
  test(`${style}: a held tune stays one piece for an hour and keeps playing`, () => {
    const bars = run(style, 11, 3600, true);
    assert.equal(new Set(bars.map(pieceOf)).size, 1);
    assert.ok(bars.every(b => b.info.left === undefined), "a held tune never announces its end");
    assert.ok(bars.slice(-50).some(b => b.notes.length));
  });

  test(`${style}: every change of piece is announced beforehand`, () => {
    const bars = run(style, 3, 2 * 3600, false);
    for (let i = 1; i < bars.length; i++) {
      if (pieceOf(bars[i]) === pieceOf(bars[i - 1])) continue;
      assert.equal(bars[i - 1].info.left, 1, `no warning before bar ${i}`);
    }
  });
}

test("releasing a held tune lets it end", () => {
  for (const style of ["lofi", "jazz", "chiptune", "indian", "piano"]) {
    const composer = new Composer(style, 9), bars = composer.bars();
    composer.hold = true;
    let bar;
    for (let i = 0; i < 600; i++) bar = bars.next().value;
    composer.hold = false;
    const first = pieceOf(bar);
    let changed = false;
    for (let i = 0; i < 400 && !changed; i++) changed = pieceOf(bars.next().value) !== first;
    assert.ok(changed, style);
  }
});

test("share links survive a round trip and reject nonsense", () => {
  const tune = { style: "lofi", seed: 123456789012345, energy: 0.4 };
  const known = id => id in STYLES;
  assert.deepEqual(fromHash(toHash(tune), known), tune);
  for (const bad of ["", "#style=nope&seed=1", "#style=lofi", "#style=lofi&seed=-4", "#style=lofi&seed=abc", "#style=__proto__&seed=1"])
    assert.equal(fromHash(bad, id => Object.hasOwn(STYLES, id)), null, bad);
  assert.equal(fromHash("#style=lofi&seed=5&energy=99", known).energy, 0.4);
  assert.equal(defaults().changeIndex, 0);
});
