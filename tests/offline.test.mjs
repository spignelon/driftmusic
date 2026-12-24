import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";

test("the download button states the true size of the recordings", () => {
  const stated = Number(readFileSync("src/lib/offline.svelte.ts", "utf8").match(/MEGABYTES = (\d+)/)[1]);
  const bytes = readdirSync("public/samples", { recursive: true }).filter(f => f.endsWith(".mp3"))
    .reduce((sum, f) => sum + statSync(`public/samples/${f}`).size, 0);
  assert.ok(Math.abs(bytes / 1e6 - stated) < 1.5, `${(bytes / 1e6).toFixed(1)} MB`);
});
