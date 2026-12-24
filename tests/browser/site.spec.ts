import { test, expect, type Page } from "@playwright/test";
import { CATALOG_IDS } from "./styles";

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

const playing = (page: Page) => expect(page.locator(".dock .now .muted")).toHaveText(/Tune \d+/, { timeout: 30_000 });
const tune = (page: Page) => page.locator(".dock .now .muted").innerText();
async function panel(page: Page, name: string) {
  const opener = page.locator("header nav").getByRole("button", { name });
  const sheet = (await opener.isVisible()) && !(await page.locator("#panel.open").count());
  if (sheet) await opener.click();
  else await page.getByRole("tab", { name }).click();
}
const play = (page: Page) => page.locator(".dock").getByRole("button", { name: "Play" }).click();

test("every style loads and plays", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "one engine is enough");
  test.setTimeout(240_000);
  await page.goto("/");
  for (const id of CATALOG_IDS) {
    await page.locator(`[data-style="${id}"]`).click();
    await expect(page.locator(`[data-style="${id}"]`)).toHaveAttribute("aria-pressed", "true");
    // Heard, not just selected: its instruments have loaded and its tune has taken over.
    await expect(page.locator(".dock")).toHaveAttribute("data-heard", id, { timeout: 45_000 });
    await expect(page.locator(".facts li").first()).toBeVisible();
  }
});

test("play, change tune with a fade, stop", async ({ page }) => {
  await page.goto("/");
  await play(page);
  await playing(page);
  const first = await tune(page);
  await page.waitForTimeout(1000); // let the first tune begin
  await page.getByRole("button", { name: "Change tune" }).click();
  await expect(page.getByRole("status")).toContainText("Fading");
  expect(await tune(page)).toBe(first); // the old tune is still the one heard
  await expect.poll(() => tune(page), { timeout: 10_000 }).not.toBe(first);
  await expect(page.getByRole("status")).not.toContainText("Fading", { timeout: 10_000 });
  await page.locator(".dock").getByRole("button", { name: "Stop" }).click();
  await expect(page.locator(".dock .now .muted")).toHaveText("Not playing");
});

test("the slider changes the tune by itself", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "a minute-long wait, once is enough");
  test.setTimeout(150_000);
  await page.goto("/");
  await play(page);
  await playing(page);
  const first = await tune(page);
  await page.getByLabel(/Auto change/).fill("1");
  await expect(page.locator(".dock")).toContainText("every 1 min");
  await expect(page.locator(".dock")).toContainText(/Next tune in 0:\d\d/);
  await page.waitForTimeout(40_000);
  expect(await tune(page)).toBe(first);
  await expect.poll(() => tune(page), { timeout: 40_000 }).not.toBe(first);
});

test("mixer, timers, favourites, theme and keyboard", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.locator('[data-style="lofi"]').click(); // a style with drums to mix
  await playing(page);
  await panel(page, "Mixer");
  await page.getByLabel(/^Drums/).fill("0.4");
  await page.getByLabel(/^Rain/).fill("0.5");
  await panel(page, "Timers");
  await page.getByRole("button", { name: "30 min" }).click();
  await expect(page.getByText(/Stops in (30:00|29:5\d)/)).toBeVisible();
  await page.getByRole("button", { name: "Start Pomodoro" }).click();
  await expect(page.getByText(/Focus\s+2[45]:\d\d/).first()).toBeVisible();
  await page.getByRole("button", { name: "End Pomodoro" }).click();
  await panel(page, "Settings");
  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save this tune" }).click();
  await panel(page, "Saved");
  await expect(page.getByRole("button", { name: /Lofi beats 1/ }).first()).toBeVisible();
  if (!isMobile) {
    await page.locator("body").press("n");
    await expect(page.getByRole("status")).toContainText("Fading");
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await panel(page, "Saved");
  await expect(page.getByRole("button", { name: /Lofi beats 1/ }).first()).toBeVisible();
  await panel(page, "Mixer");
  await expect(page.getByLabel(/^Drums/)).toHaveValue("0.4");
});

test("opens on solo piano, also for visitors who had the old default saved", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".dock .now strong")).toHaveText("Solo piano");
  await page.evaluate(() => localStorage.setItem("driftmusic:v1", JSON.stringify({ style: "lofi" })));
  await page.reload();
  await expect(page.locator(".dock .now strong")).toHaveText("Solo piano");
  // Chosen since then, lofi stays.
  await page.evaluate(() => localStorage.setItem("driftmusic:v1", JSON.stringify({ version: 2, style: "lofi" })));
  await page.reload();
  await expect(page.locator(".dock .now strong")).toHaveText("Lofi beats");
});

test("a shared link opens the same tune and waits for Play", async ({ page }) => {
  await page.goto("/#style=jazz&seed=123456789&energy=0.4");
  await expect(page.getByRole("status")).toContainText("shared tune");
  await expect(page.locator(".dock .now strong")).toHaveText("Jazz trio");
  await expect(page.locator(".dock .now .muted")).toHaveText("Not playing");
  await expect(page.getByRole("button", { name: "Intense" })).toHaveAttribute("aria-pressed", "true");
  await play(page);
  await expect(page.locator(".dock .now .muted")).toHaveText("Tune 456789", { timeout: 30_000 });
});

test("works offline after a first visit", async ({ page, context, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "service worker check, once");
  await page.goto("http://127.0.0.1:4175/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await play(page);
  await playing(page);
  await page.locator(".dock").getByRole("button", { name: "Stop" }).click();
  await context.setOffline(true);
  await page.reload();
  await play(page);
  await playing(page);
});
