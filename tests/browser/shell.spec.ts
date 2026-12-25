// The site inside the Android app, with a stand-in for the native shell.
import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any, told: any[] = (w.told = []);
    w.DriftShell = Object.fromEntries(["playback", "theme", "share"].map(name => [name, (...args: any[]) => { told.push([name, ...args]); }]));
  });
});
const told = (page: Page, name: string) => page.evaluate(n => (window as any).told.filter((t: any[]) => t[0] === n).map((t: any[]) => t.slice(1)), name);
const last = async (page: Page) => (await told(page, "playback")).at(-1);
const tell = (page: Page, what: string) => page.evaluate(w => (window as any).drift[w](), what);
const heard = (page: Page) => page.locator(".dock .now .muted");

test("tells the shell what is playing, and does what it says", async ({ page }) => {
  await page.goto("/");
  expect(await told(page, "theme")).toEqual([["dark"]]);
  await page.locator(".dock").getByRole("button", { name: "Play" }).click();
  expect(await last(page)).toEqual(["playing", "Solo piano"]); // at once, while still on screen
  await expect(heard(page)).toHaveText(/Tune \d+/, { timeout: 30_000 });
  const first = await heard(page).innerText();
  await page.waitForTimeout(1000);
  await tell(page, "pause");
  expect(await last(page)).toEqual(["paused", "Solo piano"]);
  await tell(page, "play");
  expect(await last(page)).toEqual(["playing", "Solo piano"]);
  expect(await heard(page).innerText()).toBe(first);
  await page.locator(".dock").getByRole("button", { name: "Pause" }).click(); // the app's own button
  expect(await last(page)).toEqual(["paused", "Solo piano"]);
  await page.locator(".dock").getByRole("button", { name: "Resume" }).click();
  expect(await last(page)).toEqual(["playing", "Solo piano"]);
  await tell(page, "next");
  await expect.poll(() => heard(page).innerText(), { timeout: 12_000 }).not.toBe(first);
  await page.locator('[data-style="lofi"]').click();
  await expect.poll(() => last(page), { timeout: 30_000 }).toEqual(["playing", "Lofi beats"]);
  await tell(page, "stop");
  expect((await last(page))[0]).toBe("none");
});

test("back closes what is open; sharing, theme and settings fit the app", async ({ page, isMobile }) => {
  await page.goto("/");
  expect(await tell(page, "back")).toBe(false);
  await page.getByRole("button", { name: "Live score" }).click();
  expect(await tell(page, "back")).toBe(true);
  expect(await tell(page, "back")).toBe(false);
  if (isMobile) await page.locator("header nav").getByRole("button", { name: "Settings" }).click();
  else await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.getByText("Every sound is inside the app")).toBeVisible();
  await expect(page.getByRole("button", { name: /Download for offline/ })).toHaveCount(0);
  await expect(page.getByText("Keyboard")).toHaveCount(0);
  await page.getByRole("button", { name: "Light" }).click();
  expect((await told(page, "theme")).at(-1)).toEqual(["light"]);
  if (isMobile) expect(await tell(page, "back")).toBe(true);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length))).toBe(0);
});
