// What happens as time passes: hidden tabs, queued changes and the focus timers.
import { test, expect, type Page } from "@playwright/test";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "slow checks, once is enough");
test.setTimeout(150_000);

const tune = (page: Page) => page.locator(".dock .now .muted").innerText();
async function start(page: Page, hidden = false) {
  // A hidden tab makes the session queue 30 seconds ahead instead of 4.
  if (hidden) await page.addInitScript(() => Object.defineProperty(document, "hidden", { get: () => true }));
  await page.goto("/");
  await page.locator(".dock").getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".dock .now .muted")).toHaveText(/Tune \d+/, { timeout: 30_000 });
}

test("a hidden tab still changes the tune on time", async ({ page }) => {
  await start(page, true);
  const first = await tune(page);
  await page.getByLabel(/Auto change/).fill("1");
  await page.waitForTimeout(48_000);
  expect(await tune(page)).toBe(first);
  await expect.poll(() => tune(page), { timeout: 25_000 }).not.toBe(first);
});

test("Change tune overrides a change that is already queued", async ({ page }) => {
  await start(page, true);
  const first = await tune(page);
  await page.getByLabel(/Auto change/).fill("1");
  await page.waitForTimeout(20_000); // by now the timed change is queued
  await page.getByRole("button", { name: "Change tune" }).click();
  await expect.poll(() => tune(page), { timeout: 8_000 }).not.toBe(first);
});

test("going back to Auto calls off a queued change", async ({ page }) => {
  await start(page, true);
  const first = await tune(page);
  await page.getByLabel(/Auto change/).fill("1");
  await page.waitForTimeout(20_000);
  await page.getByLabel(/Auto change/).fill("0");
  await page.waitForTimeout(50_000);
  expect(await tune(page)).toBe(first);
});

test("the sleep timer stops the music and Pomodoro moves to its break", async ({ page }) => {
  await page.clock.install();
  await start(page);
  await page.getByRole("tab", { name: "Timers" }).click();
  await page.getByRole("button", { name: "Start Pomodoro" }).click();
  await page.clock.fastForward("25:02");
  await expect(page.getByText(/Break\s+[45]:\d\d/).first()).toBeVisible();
  await page.getByRole("button", { name: "15 min" }).click();
  await page.clock.fastForward("15:02");
  await expect(page.locator(".dock .now .muted")).toHaveText("Not playing");
});
