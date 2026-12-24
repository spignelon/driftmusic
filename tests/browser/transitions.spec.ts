// Renders tune changes offline and measures the loudness around them.
import { test, expect, type Page } from "@playwright/test";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "one engine is enough for measurements");

test.describe.configure({ mode: "serial" }); // rendering is heavy; one at a time
test.setTimeout(360_000);

// Loudness (dB) of each half second. Audio is queued a few seconds at a time, as on the live site.
async function render(page: Page, job: { style: string; seconds: number; change?: number; hold?: boolean }) {
  await page.goto("/");
  return page.evaluate(async ({ style, seconds, change, hold }) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { Player, loadBanks, FADE, PAUSE } = await load("/src/engine/player.js");
    const rate = 22050;
    const ctx = new OfflineAudioContext(2, rate * seconds, rate);
    const banks = await loadBanks(ctx, style);
    const players = [new Player(ctx, banks, style, 42, { fadeIn: 1, hold })];
    const pieces: number[] = [];
    const first = players[0], join = first.join.bind(first);
    first.join = (bar: any, now: number) => {
      const before = first.piece;
      join(bar, now);
      if (before !== undefined && first.piece !== before) pieces.push(first.started + bar.start);
    };
    const step = () => {
      if (change && players.length === 1 && ctx.currentTime + 4 >= change) { // the calls the session makes
        first.fadeOut(change, FADE);
        players.push(new Player(ctx, banks, style, 43, { startAt: change + FADE + PAUSE, fadeIn: FADE }));
      }
      for (const player of players) player.fill(4);
    };
    step();
    for (let at = 2; at < seconds; at += 2) void ctx.suspend(at).then(() => { step(); void ctx.resume(); });
    const audio = await ctx.startRendering();
    const [left, right] = [audio.getChannelData(0), audio.getChannelData(1)];
    const db: number[] = [];
    let peak = 0;
    for (let at = 0; at + rate / 2 <= left.length; at += rate / 2) {
      let sum = 0;
      for (let i = at; i < at + rate / 2; i++) {
        sum += left[i] ** 2 + right[i] ** 2;
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
      }
      db.push(10 * Math.log10(sum / rate + 1e-12));
    }
    return { db, peak, pieces, FADE, PAUSE };
  }, job);
}

const mean = (db: number[], from: number, to: number) => {
  const part = db.slice(Math.round(from * 2), Math.round(to * 2));
  return 10 * Math.log10(part.reduce((a, x) => a + 10 ** (x / 10), 0) / part.length);
};

for (const style of ["lofi", "piano", "indian", "chiptune"]) {
  test(`${style}: a timed change fades down, pauses and fades up`, async ({ page }) => {
    const change = 30;
    const { db, peak, FADE, PAUSE } = await render(page, { style, seconds: 60, change });
    const plain = await render(page, { style, seconds: 60 }); // the same tune, never faded
    // How much quieter than it would have been, over one second.
    const drop = (from: number) => mean(db, from, from + 1) - mean(plain.db, from, from + 1);
    const before = mean(db, change - 15, change);
    const quiet = mean(db, change + FADE, change + FADE + PAUSE);
    const after = mean(db, change + 2 * FADE + PAUSE + 1, 59);
    const curve = [0, 1, 2].map(s => drop(change + s));
    console.log(style, { before: before.toFixed(1), quiet: quiet.toFixed(1), after: after.toFixed(1), fall: curve.map(Math.round), peak: peak.toFixed(2) });
    expect(quiet).toBeLessThan(before - 30);
    expect(after).toBeGreaterThan(before - 9);
    // Falls step by step, about 16 dB a second, rather than cutting.
    curve.slice(1).forEach((value, i) => expect(value).toBeLessThan(curve[i] - 8));
    expect(curve[0]).toBeGreaterThan(-12);
    expect(peak).toBeLessThan(1);
    // Short: untouched just before, and back within a few seconds.
    expect(FADE * 2 + PAUSE).toBeLessThan(7);
    expect(Math.abs(drop(change - 1))).toBeLessThan(1);
  });
}

for (const [style, seconds] of [["lofi", 240], ["jazz", 260], ["chiptune", 140], ["waltz", 175], ["piano", 190]] as const) {
  test(`${style}: moving to the next piece by itself is softened`, async ({ page }) => {
    const { db, pieces, FADE, PAUSE } = await render(page, { style, seconds });
    const joins = pieces.filter(p => p < seconds - 20);
    expect(joins.length).toBeGreaterThan(0);
    for (const at of joins) {
      const quiet = mean(db, at - PAUSE, at), before = mean(db, at - 30, at - 10), after = mean(db, at + 9, at + 19);
      console.log(style, "join at", at.toFixed(1), { quiet: quiet.toFixed(1), before: before.toFixed(1), after: after.toFixed(1) });
      expect(quiet).toBeLessThan(before - 18);
      expect(quiet).toBeLessThan(after - 18);
      // Full loudness until the short fade begins, and again soon after it.
      expect(mean(db, at - PAUSE - FADE - 3, at - PAUSE - FADE)).toBeGreaterThan(before - 10);
      expect(mean(db, at + FADE, at + FADE + 3)).toBeGreaterThan(after - 10);
    }
  });
}
