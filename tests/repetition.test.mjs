// Guards against music that stamps the same bar again and again.
import test from "node:test";
import assert from "node:assert/strict";
import { repetition } from "./repetition.mjs";

// [same rhythm as the bar before, same notes and rhythm as four bars before]
const LIMITS = { lofi: [0.15, 0.05], jazz: [0.15, 0.05], elpiano: [0.2, 0.05], piano: [0.2, 0.05],
  nocturne: [0.2, 0.05], sonata: [0.2, 0.05], waltz: [0.2, 0.12], journey: [0.2, 0.05] };

for (const [style, [rhythm, four]] of Object.entries(LIMITS)) {
  test(`${style}: accompaniment and tune do not repeat themselves`, () => {
    const got = repetition(style);
    assert.ok(got.sameRhythm <= rhythm, `rhythm repeats ${got.sameRhythm}`);
    assert.ok(got.sameAsFourAgo <= four, `bar repeats ${got.sameAsFourAgo}`);
    assert.ok(got.repeatedPitch <= 0.1, `repeated pitch ${got.repeatedPitch}`);
    if (style === "lofi") assert.ok(got.beatOne <= 0.5, `beat one ${got.beatOne}`);
  });
}
