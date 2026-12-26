// Birds are the one background sound that is prepared in a worker, after the slider has moved.
import { test, expect, type Page } from "@playwright/test";

const BUILT = "http://127.0.0.1:4175/";

// Counts the bird loops that start: the only looped sound of 61 seconds.
const listen = (page: Page) => page.addInitScript(() => {
  (window as any).birds = 0;
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...when) {
    if (this.loop && Math.round(this.buffer?.duration ?? 0) === 61) (window as any).birds++;
    return start.apply(this, when);
  };
});
const birds = (page: Page) => page.evaluate(() => (window as any).birds as number);
async function mixer(page: Page) {
  const opener = page.locator("header nav").getByRole("button", { name: "Mixer" });
  if (await opener.isVisible()) await opener.click(); else await page.getByRole("tab", { name: "Mixer" }).click();
}
const playing = (page: Page) => expect(page.locator(".dock .now .muted")).toHaveText(/Tune \d+/, { timeout: 30_000 });
const play = (page: Page) => page.locator(".dock").getByRole("button", { name: "Play" }).click();

test("the slider brings in the birds, and is remembered", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (["error", "warning"].includes(m.type())) errors.push(m.text()); });
  await listen(page);
  await page.goto(BUILT);
  // Settings saved before there were birds.
  await page.evaluate(() => localStorage.setItem("driftmusic:v1", JSON.stringify({ version: 2, ambience: { rain: 0.5 } })));
  await page.reload();
  await mixer(page);
  await expect(page.getByLabel(/^Rain/)).toHaveValue("0.5");
  await expect(page.getByLabel(/^Birds/)).toHaveValue("0");
  await page.keyboard.press("Escape");
  await play(page);
  await playing(page);
  expect(await birds(page)).toBe(0); // nothing is prepared until it is wanted
  await mixer(page);
  await page.getByLabel(/^Birds/).fill("0.6");
  await expect.poll(() => birds(page), { timeout: 30_000 }).toBe(1);
  await page.reload();
  await mixer(page);
  await expect(page.getByLabel(/^Birds/)).toHaveValue("0.6");
  expect(errors).toEqual([]);
});

test("the birds sing offline", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "offline mode");
  await listen(page);
  await page.goto(BUILT);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await play(page); // saves the piano
  await playing(page);
  await context.setOffline(true);
  await mixer(page);
  await page.getByLabel(/^Birds/).fill("1");
  await expect.poll(() => birds(page), { timeout: 30_000 }).toBe(1);
});

// Moves the slider through `values` at once, then records `seconds` and returns the levels.
async function record(page: Page, values: number[], seconds: number) {
  await listen(page);
  await page.goto("/");
  return page.evaluate(async ({ values, seconds }) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { Ambience } = await load("/src/engine/ambience.js");
    const ctx = new OfflineAudioContext(2, 44100 * seconds, 44100), ambience = new Ambience(ctx, ctx.destination);
    for (const value of values) ambience.set("birds", value);
    while (!(window as any).birds) await new Promise(r => setTimeout(r, 20));
    const data = (await ctx.startRendering()).getChannelData(0);
    let peak = 0, sum = 0;
    for (let i = 0; i < data.length; i++) { peak = Math.max(peak, Math.abs(data[i])); if (i > 44100 * 4) sum += data[i] ** 2; }
    return { peak, level: Math.sqrt(sum / (data.length - 44100 * 4)) };
  }, { values, seconds });
}

test("the last position of the slider counts, however fast it moves", async ({ page }) => {
  test.setTimeout(120_000);
  const full = await record(page, [1], 70); // past the end of the loop
  expect(full.level).toBeGreaterThan(0.002);
  expect(full.peak).toBeLessThan(0.3);
  expect((await record(page, [1, 0], 20)).peak).toBeLessThan(0.0001);
  const half = await record(page, [1, 0, 0.5], 70);
  expect(half.level / full.level).toBeCloseTo(0.5, 2);
});

test("the page stays free while the birds are prepared", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "slows the processor");
  await listen(page);
  await page.goto("/");
  await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const longest = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { Ambience } = await load("/src/engine/ambience.js");
    const ctx = new OfflineAudioContext(2, 44100, 44100), { port1, port2 } = new MessageChannel();
    await new Promise(r => setTimeout(r, 300));
    let last = performance.now(), longest = 0;
    port2.onmessage = () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; port1.postMessage(0); };
    port1.postMessage(0);
    new Ambience(ctx, ctx.destination).set("birds", 1);
    while (!(window as any).birds) await new Promise(r => setTimeout(r, 20));
    port1.close();
    return longest;
  });
  expect(longest).toBeLessThan(250);
});
