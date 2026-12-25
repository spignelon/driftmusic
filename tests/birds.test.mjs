import test from "node:test";
import assert from "node:assert/strict";
import { birdsong, RATE } from "../src/engine/birds.js";

const [left, right] = birdsong();
const level = (data, from = 0, to = data.length) => Math.sqrt(data.subarray(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from));

test("the birds are the same every time", () => {
  assert.deepEqual(birdsong(), [left, right]);
});

test("the birds are heard on both sides, without clipping", () => {
  for (const side of [left, right]) {
    assert.ok(side.every(x => Math.abs(x) < 0.6)); // also catches NaN
    assert.ok(level(side) > 0.01);
  }
  assert.notDeepEqual(left, right);
});

test("the birds come and go, but never fall quite silent", () => {
  const seconds = Array.from({ length: 61 }, (_, i) => level(left, i * RATE, (i + 1) * RATE));
  assert.ok(Math.min(...seconds) > 0.0005);
  assert.ok(Math.max(...seconds) > 10 * Math.min(...seconds));
});

test("the end of the birds runs into the start", () => {
  for (const side of [left, right]) {
    // Curvature: how far each sample lies from the line through its neighbours.
    const bend = i => Math.abs(side.at(i - 1) - 2 * side.at(i) + side.at((i + 1) % side.length));
    const usual = Math.max(...Array.from({ length: RATE }, (_, i) => bend(i + 1)));
    for (const i of [-2, -1, 0]) assert.ok(bend(i) <= usual, `${bend(i)} against ${usual}`);
    assert.ok(level(side, side.length - 500) < 4 * level(side, 0, 500) && level(side, 0, 500) < 4 * level(side, side.length - 500));
  }
});
