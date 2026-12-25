// The silent media element that keeps phones from freezing the page, and pausing from outside:
// lock screen, headphones, phone calls. That a phone really keeps playing needs a real one.
import { test, expect, type Page } from "@playwright/test";

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => {
    const w = window as any;
    w.elements = []; w.contexts = []; w.actions = {};
    w.Audio = new Proxy(w.Audio, { construct: (T, args) => { const made = new T(...args); w.elements.push(made); return made; } });
    w.AudioContext = new Proxy(w.AudioContext, { construct: (T, args) => { const made = new T(...args); w.contexts.push(made); return made; } });
    if (navigator.mediaSession) navigator.mediaSession.setActionHandler = (name: string, run: any) => { w.actions[name] = run; };
  });
});
test.afterEach(() => expect(errors).toEqual([]));

const dock = (page: Page) => page.locator(".dock");
const tune = (page: Page) => dock(page).locator(".now .muted").innerText();
const button = (page: Page, name: string) => dock(page).getByRole("button", { name, exact: true });
async function play(page: Page) {
  await button(page, "Play").click();
  await expect(dock(page).locator(".now .muted")).toHaveText(/Tune \d+/, { timeout: 30_000 });
}
const media = (page: Page) => page.evaluate(() => {
  const { elements, contexts } = window as any, e = elements.at(-1);
  return { count: elements.length, playing: !e.paused, loop: e.loop, length: e.duration, volume: e.volume, muted: e.muted,
    context: contexts.at(-1).state, time: contexts.at(-1).currentTime, state: navigator.mediaSession?.playbackState };
});
const act = (page: Page, name: string) => page.evaluate(n => (window as any).actions[n](), name);

test("a silent media element plays beside the music until Stop", async ({ page }) => {
  await page.goto("/");
  await play(page);
  await expect.poll(async () => (await media(page)).length).toBe(20);
  expect(await media(page)).toMatchObject({ count: 1, playing: true, loop: true, volume: 1, muted: false, context: "running", state: "playing" });
  await button(page, "Stop").click();
  await expect.poll(async () => { const m = await media(page); return [m.playing, m.context, m.state]; }).toEqual([false, "closed", "none"]);
  expect(await page.evaluate(() => (window as any).elements[0].hasAttribute("src"))).toBe(false);
});

for (const how of ["the lock screen", "the phone itself"]) test(`paused by ${how}, the same tune carries on`, async ({ page }) => {
  await page.goto("/");
  await play(page);
  await page.waitForTimeout(1500);
  const first = await tune(page);
  if (how === "the lock screen") await act(page, "pause");
  else await page.evaluate(() => (window as any).elements[0].pause()); // as Android does for a call
  await expect(page.getByRole("status").first()).toContainText("Paused");
  await expect.poll(async () => (await media(page)).context).toBe("suspended");
  const held = await media(page);
  expect(held).toMatchObject({ playing: false, state: "paused" });
  await page.waitForTimeout(1500);
  expect((await media(page)).time).toBe(held.time);
  if (how === "the lock screen") await act(page, "play");
  else await page.evaluate(() => (window as any).elements[0].play());
  await expect(button(page, "Stop")).toBeVisible();
  await expect.poll(async () => (await media(page)).time).toBeGreaterThan(held.time + 0.5);
  expect(await media(page)).toMatchObject({ count: 1, playing: true, context: "running", state: "playing" });
  expect(await tune(page)).toBe(first);
});

test("rapid pausing and playing settles on the last wish", async ({ page }) => {
  await page.goto("/");
  await play(page);
  await page.evaluate(() => { const a = (window as any).actions; a.pause(); a.play(); a.pause(); a.play(); });
  await page.waitForTimeout(600);
  expect(await media(page)).toMatchObject({ playing: true, context: "running", state: "playing" });
  await page.evaluate(() => { const a = (window as any).actions; a.play(); a.pause(); a.play(); a.pause(); });
  await page.waitForTimeout(600);
  expect(await media(page)).toMatchObject({ playing: false, context: "suspended", state: "paused" });
  await button(page, "Resume").click();
  await expect.poll(async () => (await media(page)).context).toBe("running");
});

test("while paused: next tune, another style and a shared link all play", async ({ page }) => {
  await page.goto("/");
  await play(page);
  await page.waitForTimeout(1000);
  const first = await tune(page);
  await act(page, "pause");
  await act(page, "nexttrack");
  await expect.poll(() => tune(page), { timeout: 12_000 }).not.toBe(first);
  await act(page, "pause");
  await page.locator('[data-style="ambient"]').click();
  await expect(dock(page)).toHaveAttribute("data-heard", "ambient", { timeout: 30_000 });
  await act(page, "pause");
  await page.evaluate(() => { location.hash = "#style=piano&seed=123456789&energy=0"; });
  await button(page, "Resume").click();
  await expect(dock(page).locator(".now .muted")).toHaveText("Tune 456789", { timeout: 30_000 });
  expect((await media(page)).playing).toBe(true);
});

test("the sleep timer waits while paused", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await play(page);
  const opener = page.locator("header nav").getByRole("button", { name: "Timers" });
  if (await opener.isVisible()) await opener.click(); else await page.getByRole("tab", { name: "Timers" }).click();
  await page.getByRole("button", { name: "15 min" }).click();
  await act(page, "pause");
  await page.clock.fastForward("20:00");
  await act(page, "play");
  await page.clock.runFor(1000);
  await expect(page.getByText(/Stops in 1[45]:\d\d/)).toBeVisible();
  await expect(button(page, "Stop")).toBeVisible();
});

test("the pause button keeps the tune; Stop ends it", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(button(page, "Pause")).toBeDisabled();
  await play(page);
  await page.waitForTimeout(1500);
  const first = await tune(page);
  await button(page, "Pause").click();
  await expect.poll(async () => (await media(page)).context).toBe("suspended");
  const held = await media(page);
  await expect(button(page, "Stop")).toBeVisible(); // still there, to end it
  await page.waitForTimeout(1500);
  await button(page, "Resume").click();
  await expect.poll(async () => (await media(page)).time).toBeGreaterThan(held.time + 0.5);
  expect(await tune(page)).toBe(first);
  if (!isMobile) {
    await page.locator("body").press("p");
    await expect(button(page, "Resume")).toBeVisible();
    await page.locator("body").press("p");
    await expect(button(page, "Pause")).toBeVisible();
  }
  await button(page, "Pause").click();
  await button(page, "Stop").click();
  await expect(dock(page).locator(".now .muted")).toHaveText("Not playing");
  await expect(button(page, "Pause")).toBeDisabled();
  await play(page);
  expect(await tune(page)).not.toBe(first);
});

test("in the background the queue grows gradually, not all at once", async ({ page }) => {
  await page.addInitScript(() => {
    const leads: number[] = ((window as any).leads = []);
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest: number[]) {
      leads.push(when - this.context.currentTime);
      start.call(this, when, ...rest);
    };
  });
  await page.goto("/");
  await play(page);
  await page.waitForTimeout(2000);
  const atOnce = await page.evaluate(() => {
    const leads: number[] = (window as any).leads;
    leads.length = 0;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    return { notes: leads.length, furthest: Math.max(0, ...leads) };
  });
  console.log("queued at the moment of hiding", JSON.stringify(atOnce));
  expect(atOnce.furthest).toBeLessThan(14);
  await expect.poll(() => page.evaluate(() => Math.max(0, ...(window as any).leads)), { timeout: 20_000 }).toBeGreaterThan(24);
});

