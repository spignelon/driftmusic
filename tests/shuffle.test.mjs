// Shuffle: which styles take part, and the order they come in.
import test from "node:test";
import assert from "node:assert/strict";
import { STYLES, GROUPS } from "../src/engine/styles.js";
import { choose, chosen, draw, everything, turn } from "../src/lib/shuffle.ts";
import { defaults, upgrade } from "../src/lib/storage.ts";

const IDS = Object.keys(STYLES), of = (...groups) => IDS.filter(id => groups.includes(STYLES[id].group));
const none = () => choose(everything(), IDS, false);
const pick = ids => choose(none(), ids, true);

test("whole groups and single styles can be ticked and unticked", () => {
  assert.deepEqual(chosen(everything()), IDS);
  assert.deepEqual(chosen(none()), []);
  assert.deepEqual(chosen(pick(of("Piano"))), of("Piano"));
  assert.deepEqual(chosen(pick(of("Piano", "Beats", "Strings and winds"))), of("Piano", "Beats", "Strings and winds"));
  assert.deepEqual(chosen(choose(everything(), of("World"), false)), IDS.filter(id => STYLES[id].group !== "World"));
  assert.deepEqual(chosen(pick(["waltz", "piano"])), ["piano", "waltz"]);
});

test("a group counts as whole exactly when all its styles are ticked", () => {
  assert.deepEqual(everything().groups, GROUPS);
  const partly = choose(everything(), ["waltz"], false);
  assert.ok(!partly.groups.includes("Piano"));
  assert.deepEqual(partly.styles, of("Piano").filter(id => id !== "waltz"));
  assert.deepEqual(choose(partly, ["waltz"], true), everything()); // so later styles of the group join by themselves
  assert.deepEqual(choose(partly, ["piano", "piano"], true), partly);
});

for (const from of [IDS, of("Piano"), ["piano", "waltz", "jazz"], ["piano", "waltz"]]) {
  test(`${from.length} styles: each has a turn in every round, never twice in a row`, () => {
    let current = "piano", played = turn(from, [], current);
    const heard = [current];
    for (let i = 1; i < from.length * 200; i++) {
      const next = draw(from, played, current);
      assert.notEqual(next, current);
      played = turn(from, played, next);
      heard.push(current = next);
    }
    for (let i = 0; i < heard.length; i += from.length)
      assert.deepEqual(heard.slice(i, i + from.length).sort(), [...from].sort(), `round at ${i}`);
    if (from.length > 2) assert.ok(new Set(heard.join().match(new RegExp(`(\\w+,){${from.length}}`, "g"))).size > 5, "the order varies");
  });
}

test("one style repeats, none gives none, and a style outside the choice does not disturb the round", () => {
  assert.equal(draw(["piano"], ["piano"], "piano"), "piano");
  assert.equal(draw([], [], "piano"), null);
  const from = ["piano", "waltz", "jazz"];
  let played = turn(from, turn(from, [], "piano"), "indian"); // picked by hand
  const rest = [draw(from, played, "indian")];
  played = turn(from, played, rest[0]);
  rest.push(draw(from, played, rest[0]));
  assert.deepEqual(rest.sort(), ["jazz", "waltz"]);
});

test("settings from before shuffle still load, with it off and everything ticked", () => {
  const old = upgrade({ version: 2, style: "lofi", changeIndex: 3 });
  assert.equal(old.style, "lofi");
  assert.deepEqual(old.shuffle, defaults().shuffle);
  assert.equal(old.shuffle.on, false);
  assert.deepEqual(chosen(old.shuffle), IDS);
});
