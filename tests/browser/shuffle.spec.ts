// Shuffle: a different style for each new tune, from the ones that are ticked.
import { test, expect, type Page } from "@playwright/test";

const BUILT = "http://127.0.0.1:4175/";
const PIANO = ["piano", "nocturne", "sonata", "journey", "waltz", "elpiano"];
const COMPUTED = ["synthwave", "chiptune"]; // need no recordings

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on("pageerror", e => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

const dock = (page: Page) => page.locator(".dock");
const button = (page: Page, name: string) => dock(page).getByRole("button", { name, exact: true });
const heard = (page: Page) => dock(page).getAttribute("data-heard");
const tune = (page: Page) => dock(page).locator(".now .muted").innerText();
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("driftmusic:v1")!));

const opener = (page: Page) => page.locator("header nav").getByRole("button", { name: "Shuffle", exact: true });
const done = (page: Page) => page.getByRole("button", { name: "Done" }).click();
// Switches shuffle on in its screen, ticks only the given styles, and leaves it.
const toggle = (page: Page) => page.getByRole("switch", { name: "Shuffle" });
async function shuffle(page: Page, ...styles: string[]) {
  await opener(page).click();
  await toggle(page).click();
  if (styles.length) {
    await page.getByRole("button", { name: "None", exact: true }).click();
    for (const id of styles) await page.locator(`[data-shuffle="${id}"]`).check();
  }
  await done(page);
}
async function play(page: Page) {
  await button(page, "Play").click();
  await expect(dock(page).locator(".now .muted")).toHaveText(/Tune \d+/, { timeout: 30_000 });
}
async function change(page: Page) {
  const before = await tune(page);
  await page.waitForTimeout(500);
  await button(page, "Change tune").click();
  await expect.poll(() => tune(page), { timeout: 40_000 }).not.toBe(before);
  return (await heard(page))!;
}
async function tab(page: Page, name: string) {
  const opener = page.locator("header nav").getByRole("button", { name });
  if (await opener.isVisible()) await opener.click(); else await page.getByRole("tab", { name }).click();
}
// As when another tab is in front, or the phone's screen is off.
const hide = (page: Page, hidden: boolean) => page.evaluate(value => {
  Object.defineProperty(document, "hidden", { value, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}, hidden);

test("the shuffle screen opens from the top bar and Done closes it", async ({ page }) => {
  await page.goto("/");
  const picker = page.locator(".picker");
  await expect(picker.getByRole("checkbox")).toHaveCount(0);
  await opener(page).click();
  await expect(toggle(page)).not.toBeChecked(); // looking does not switch it on
  await toggle(page).click();
  await expect(opener(page)).toHaveClass(/active/);
  const finished = page.getByRole("button", { name: "Done" });
  await expect(finished).toBeInViewport();
  await page.getByLabel("Shuffle Chiptune").scrollIntoViewIfNeeded();
  await expect(finished).toBeInViewport(); // however far the list is scrolled
  await finished.click();
  await expect(finished).toHaveCount(0);
  await expect(picker.getByRole("checkbox")).toHaveCount(0); // the list of styles is as it was
  await expect(opener(page)).toHaveAttribute("aria-pressed", "false");
  await opener(page).click();
  await page.keyboard.press("Escape");
  await expect(finished).toHaveCount(0);
});

test("every button in the top bar fits, at any width", async ({ page }) => {
  for (const width of [320, 360, 412, 480, 760, 900, 1024, 1200, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const out = await page.locator("header").evaluate(header => [...header.querySelectorAll("button, a")]
      .filter(e => { const box = e.getBoundingClientRect(); return box.width && (box.left < 0 || box.right > innerWidth + 0.5); }).length);
    expect(out, `${width}px`).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0);
  }
});

test("a whole group: every style has its turn before any comes back", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await opener(page).click();
  await toggle(page).click();
  await page.getByRole("button", { name: "None", exact: true }).click();
  await page.getByLabel("Shuffle all of Piano").check();
  await expect(page.getByText("6 of 20 styles")).toBeVisible();
  await done(page);
  await play(page);
  const order = [(await heard(page))!];
  while (order.length < 6) order.push(await change(page));
  expect(order[0]).not.toBe("piano"); // it was on screen when shuffle was switched on
  expect([...order].sort()).toEqual([...PIANO].sort());
});

test("shows what comes next, and plays that; also after Stop", async ({ page }) => {
  await page.goto("/");
  await shuffle(page, "waltz", "elpiano", "chiptune");
  const title = page.locator(".dock .now strong"), note = dock(page).locator("label .muted");
  for (let i = 0; i < 2; i++) {
    const first = (await note.innerText()).replace("Starts with ", "");
    await play(page);
    await expect(title).toHaveText(first);
    await expect(note).toHaveText(/ in \d/);
    const next = (await note.innerText()).replace(/ in \d.*/, "");
    expect(next).not.toBe(first);
    await change(page);
    await expect(title).toHaveText(next);
    await button(page, "Stop").click();
  }
});

test("groups, single styles and the switch are remembered", async ({ page }) => {
  await page.goto("/");
  await opener(page).click();
  await toggle(page).click();
  await page.getByLabel("Shuffle all of World").uncheck();
  await page.getByLabel("Shuffle Waltz").uncheck();
  const piano = page.getByLabel("Shuffle all of Piano");
  await expect(piano).not.toBeChecked();
  expect(await piano.evaluate((box: HTMLInputElement) => box.indeterminate)).toBe(true);
  await page.reload();
  await expect(opener(page)).toHaveClass(/active/);
  await opener(page).click();
  await expect(page.getByText("18 of 20 styles")).toBeVisible();
  await expect(page.getByLabel("Shuffle Waltz")).not.toBeChecked();
  await expect(page.getByLabel("Shuffle all of World")).not.toBeChecked();
  await piano.check();
  await expect(page.getByLabel("Shuffle Waltz")).toBeChecked();
  await toggle(page).click();
  await done(page);
  await expect(opener(page)).not.toHaveClass(/active/);
  await opener(page).click();
  await expect(toggle(page)).not.toBeChecked(); // it stays off
});

test("with nothing ticked the style stays; with one ticked it moves there and stays", async ({ page }) => {
  await page.goto("/");
  await opener(page).click();
  await toggle(page).click();
  await page.getByRole("button", { name: "None", exact: true }).click();
  await expect(page.getByText("Tick at least one style")).toBeVisible();
  await play(page);
  expect(await heard(page)).toBe("piano");
  expect(await change(page)).toBe("piano");
  await page.getByLabel("Shuffle Chiptune").check();
  expect(await change(page)).toBe("chiptune");
  expect(await change(page)).toBe("chiptune");
});

test("shared links, saved tunes and styles picked by hand play as asked, then it shuffles on", async ({ page }) => {
  await page.goto("/");
  await shuffle(page, "waltz", "chiptune");
  await page.evaluate(() => { location.hash = "#style=jazz&seed=123456789&energy=0"; });
  await expect(dock(page).locator(".now strong")).toHaveText("Jazz trio");
  await expect(dock(page)).not.toContainText("Starts with");
  await play(page);
  expect([await heard(page), await tune(page)]).toEqual(["jazz", "Tune 456789"]);
  await button(page, "Save this tune").click();
  expect(["waltz", "chiptune"]).toContain(await change(page));
  await tab(page, "Saved");
  await page.getByRole("button", { name: /Jazz trio 1/ }).first().click();
  await expect.poll(() => tune(page), { timeout: 20_000 }).toBe("Tune 456789");
  await page.keyboard.press("Escape");
  await page.locator('[data-style="elpiano"]').click();
  await expect(dock(page)).toHaveAttribute("data-heard", "elpiano", { timeout: 30_000 });
  expect(["waltz", "chiptune"]).toContain(await change(page));
  await button(page, "Stop").click();
  await page.locator('[data-style="elpiano"]').click(); // also from silence
  await expect(dock(page)).toHaveAttribute("data-heard", "elpiano", { timeout: 30_000 });
});

test("the mixer follows the style being heard and keeps its levels; the rain goes on", async ({ page }) => {
  await page.goto("/");
  await shuffle(page, "waltz", "chiptune");
  await play(page);
  if ((await heard(page)) !== "waltz") await change(page);
  await tab(page, "Mixer");
  await expect(page.getByText("Instruments in Waltz")).toBeVisible();
  await page.getByLabel(/^Upright piano/).fill("0.4");
  await page.getByLabel(/^Rain/).fill("0.5");
  await page.keyboard.press("Escape");
  await change(page);
  await tab(page, "Mixer");
  await expect(page.getByText("Instruments in Chiptune")).toBeVisible();
  await expect(page.getByLabel(/^Rain/)).toHaveValue("0.5");
  await page.keyboard.press("Escape");
  await change(page);
  await tab(page, "Mixer");
  await expect(page.getByLabel(/^Upright piano/)).toHaveValue("0.4");
  expect((await saved(page)).mix).toEqual({ waltz: { upright: 0.4 } });
});

test("pressing Change tune quickly settles on one style", async ({ page }) => {
  await page.goto("/");
  await shuffle(page, ...PIANO, ...COMPUTED);
  await play(page);
  await page.waitForTimeout(1000);
  for (let i = 0; i < 6; i++) { await button(page, "Change tune").click(); await page.waitForTimeout(120 * i); }
  await expect(page.getByRole("status").first()).toHaveText("", { timeout: 40_000 });
  const now = await heard(page);
  expect((await saved(page)).style).toBe(now);
  await page.waitForTimeout(4000);
  expect(await heard(page)).toBe(now);
});

test("a style that cannot be loaded is passed over", async ({ page }) => {
  await page.route(/\.mp3$/, route => route.abort());
  await page.goto("/");
  await shuffle(page, "waltz", "synthwave", "chiptune");
  await play(page);
  const seen = [await heard(page), await change(page), await change(page), await change(page)];
  expect([...new Set(seen)].sort()).toEqual(["chiptune", "synthwave"]);
  await expect(button(page, "Stop")).toBeVisible();
});

test("when nothing else can be loaded, a new tune in the same style plays", async ({ page }) => {
  await page.goto("/");
  await shuffle(page, "waltz", "jazz");
  await page.locator('[data-style="elpiano"]').click();
  await expect(dock(page)).toHaveAttribute("data-heard", "elpiano", { timeout: 30_000 });
  await page.route(/\.mp3$/, route => route.abort());
  expect(await change(page)).toBe("elpiano");
});

test("offline, only styles saved on the device are drawn", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "offline mode");
  await page.goto(BUILT);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await page.locator('[data-style="waltz"]').click(); // this saves its recordings
  await expect(dock(page)).toHaveAttribute("data-heard", "waltz", { timeout: 30_000 });
  await button(page, "Stop").click();
  await context.setOffline(true);
  await page.reload();
  await shuffle(page); // all styles
  await play(page);
  const seen = [await heard(page)];
  for (let i = 0; i < 4; i++) seen.push(await change(page));
  for (const id of seen) expect(["waltz", ...COMPUTED]).toContain(id);
  expect(new Set(seen).size).toBeGreaterThan(1);
});

test("offline with nothing saved it says so, and plays once online again", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "offline mode");
  await page.goto(BUILT);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await shuffle(page, "waltz", "elpiano");
  await context.setOffline(true);
  await button(page, "Play").click();
  await expect(page.getByRole("status").first()).toContainText("not saved yet");
  await expect(dock(page)).toContainText("Starts with");
  await context.setOffline(false);
  await play(page);
  expect(["waltz", "elpiano"]).toContain(await heard(page));
});

test("in the Android app nothing is held back for want of a network", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "the app is Chromium");
  await page.addInitScript(() => {
    (window as any).DriftShell = { playback: (...told: string[]) => ((window as any).told = told), theme() {}, share() {} };
    Object.defineProperty(navigator, "onLine", { value: false });
  });
  await page.goto("/");
  await shuffle(page, "waltz", "elpiano");
  await play(page);
  const first = await heard(page), second = await change(page);
  expect([first, second].sort()).toEqual(["elpiano", "waltz"]);
  await expect.poll(() => page.evaluate(() => (window as any).told)).toEqual(["playing", second === "waltz" ? "Waltz" : "Electric piano"]);
});

// The audio's own clock, in seconds. A slow computer may let it fall behind the wall clock.
async function audioClock(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.AudioContext = new Proxy(w.AudioContext, { construct: (T, args) => (w.audio = new T(...args)) });
  });
  return () => page.evaluate(() => (window as any).audio.currentTime as number);
}

for (const hidden of [false, true]) test(`the timer moves to the next style without a gap${hidden ? ", with the page hidden" : ""}`, async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile !== hidden, "a minute-long wait, once each is enough");
  test.setTimeout(150_000);
  const clock = await audioClock(page);
  await page.goto("/");
  await shuffle(page, "waltz", "elpiano");
  await page.getByLabel(/Auto change/).fill("1");
  await play(page);
  const first = await heard(page);
  // The next style is loaded in good time, while this one plays.
  await page.evaluate(() => {
    const w = window as any;
    w.waits = 0;
    new MutationObserver(() => { if (/Loading/.test(document.querySelector("[role=status]")!.textContent!)) w.waits++; })
      .observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  if (hidden) await hide(page, true);
  await expect.poll(clock, { timeout: 80_000 }).toBeGreaterThan(55);
  expect(await heard(page)).toBe(first);
  await expect.poll(() => heard(page), { timeout: 30_000 }).not.toBe(first);
  const at = await clock();
  console.log("changed at", at.toFixed(1), "s");
  expect(at).toBeLessThan(65); // a minute, and the fade
  expect(await page.evaluate(() => (window as any).waits)).toBe(0);
  if (hidden) await hide(page, false);
  await expect(dock(page)).toContainText(/(Waltz|Electric piano) in (1:0\d|0:5\d)/, { timeout: 10_000 });
});

test("switched off just before a change, the style stays", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "a long wait, once is enough");
  test.setTimeout(150_000);
  const clock = await audioClock(page);
  await page.goto("/");
  await shuffle(page, "waltz", "elpiano");
  await page.getByLabel(/Auto change/).fill("1");
  await play(page);
  const first = await heard(page), before = await tune(page);
  await hide(page, true); // a hidden page plans the change half a minute ahead
  await expect.poll(async () => (await saved(page)).style, { timeout: 80_000 }).not.toBe(first); // planned already
  expect(await clock()).toBeLessThan(50);
  expect(await heard(page)).toBe(first); // but not heard yet
  await hide(page, false);
  await opener(page).click();
  await toggle(page).click();
  await done(page);
  await page.getByLabel(/Auto change/).fill("0");
  expect((await saved(page)).style).toBe(first);
  await expect.poll(clock, { timeout: 80_000 }).toBeGreaterThan(68);
  expect([await heard(page), await tune(page)]).toEqual([first, before]);
});
