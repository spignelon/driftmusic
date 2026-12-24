// "Download for offline", on the built site with its service worker.
import { test, expect, type Page } from "@playwright/test";
import { CATALOG_IDS } from "./styles";
import { serve, type Site } from "./site";

const URL_ = "http://127.0.0.1:4175/";
async function settings(page: Page) {
  const opener = page.locator("header nav").getByRole("button", { name: "Settings" });
  if (await opener.isVisible()) await opener.click(); else await page.getByRole("tab", { name: "Settings" }).click();
}
const start = (page: Page) => page.getByRole("button", { name: /Download for offline/ });
const done = (page: Page) => page.getByText("Every style is saved");
const saved = (page: Page) => page.evaluate(async () => (await (await caches.open("driftmusic-samples")).keys()).length);

test("one press saves everything, on the very first visit", async ({ page }) => {
  await page.goto(URL_);
  await settings(page);
  await expect(start(page)).toHaveText("Download for offline (about 25 MB)");
  await start(page).click();
  await expect(done(page)).toBeVisible({ timeout: 60_000 });
  expect(await saved(page)).toBe(396);
  await page.reload();
  await settings(page);
  await expect(done(page)).toBeVisible();
});

test("every style then plays offline", async ({ page, context, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || !isMobile, "offline mode, once, as a phone");
  test.setTimeout(240_000);
  await page.goto(URL_);
  await settings(page);
  await start(page).click();
  await expect(done(page)).toBeVisible({ timeout: 60_000 });
  await context.setOffline(true);
  await page.reload();
  for (const id of CATALOG_IDS) {
    await page.locator(`[data-style="${id}"]`).click();
    await expect(page.locator(".dock")).toHaveAttribute("data-heard", id, { timeout: 45_000 });
  }
});

test("without the download, a style that is not saved says what to do", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "offline mode");
  await page.goto(URL_);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await context.setOffline(true);
  await page.locator('[data-style="lofi"]').click();
  await expect(page.getByRole("status").first()).toContainText("not saved yet");
});

test("stopped, or cut off, it carries on from there", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "offline mode");
  // Slow enough to interrupt. Requests may come from the page or from the service worker.
  await context.route("**/*.mp3", async route => { await new Promise(r => setTimeout(r, 60)); await route.continue().catch(() => {}); });
  await page.goto(URL_);
  await settings(page);
  await start(page).click();
  await expect.poll(() => saved(page)).toBeGreaterThan(20);
  await page.getByRole("button", { name: "Stop download" }).click();
  await expect(start(page)).toBeVisible();
  const part = await saved(page);
  expect(part).toBeLessThan(396);
  await start(page).click();
  await expect.poll(() => saved(page)).toBeGreaterThan(part + 20);
  await context.setOffline(true);
  await expect(page.getByRole("alert")).toContainText("connection was lost");
  expect(await saved(page)).toBeLessThan(396);
  await context.setOffline(false); // no need to press again
  await expect(done(page)).toBeVisible({ timeout: 60_000 });
  expect(await saved(page)).toBe(396);
});

test("a web page sent in place of a recording is not saved", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "once is enough");
  await context.route("**/*.mp3", route => route.fulfill({ status: 200, contentType: "text/html", body: "<p>sign in</p>" }));
  await page.goto(URL_);
  await settings(page);
  await start(page).click();
  await expect(page.getByRole("alert")).toContainText("recording is missing");
});

test.describe("an update with new instruments", () => {
  let site: Site;
  test.beforeEach(async () => { site = await serve(); site.without = ["sitar", "tanpura"]; });
  test.afterEach(() => site.close());

  // Reopens the page until the new version has taken over.
  async function update(page: Page) {
    site.version = 2;
    site.without = [];
    site.sent = [];
    await page.reload();
    await expect(page).toHaveTitle(/^v2 /, { timeout: 20_000 });
  }

  test("saves the new sounds by itself, and only those", async ({ page, context, browserName }) => {
    await page.goto(site.url);
    await settings(page);
    await start(page).click();
    await expect(done(page)).toBeVisible({ timeout: 60_000 });
    const before = await saved(page);
    expect(before).toBeLessThan(396);
    await update(page);
    await expect.poll(() => saved(page), { timeout: 20_000 }).toBe(396);
    expect(new Set(site.sent).size).toBe(396 - before);
    await settings(page);
    await expect(done(page)).toBeVisible();
    if (browserName !== "chromium") return; // offline mode
    await context.setOffline(true);
    await page.reload();
    await page.locator('[data-style="indian"]').click();
    await expect(page.locator(".dock")).toHaveAttribute("data-heard", "indian", { timeout: 45_000 });
  });

  test("leaves everyone else's data alone", async ({ page }) => {
    await page.goto(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
    await update(page);
    await page.waitForTimeout(2000);
    expect(site.sent).toEqual([]);
  });

  test("a download from before this was remembered counts, and Stop is respected", async ({ page }) => {
    await page.goto(site.url);
    await settings(page);
    await start(page).click();
    await expect(done(page)).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => localStorage.removeItem("driftmusic:offline"));
    await page.reload();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("driftmusic:offline"))).toBe("yes");
    await page.evaluate(() => localStorage.setItem("driftmusic:offline", "no")); // as Stop download does
    await update(page);
    await page.waitForTimeout(2000);
    expect(site.sent).toEqual([]);
  });

  test("without a connection it waits, then carries on once online", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "offline mode");
    await page.goto(site.url);
    await settings(page);
    await start(page).click();
    await expect(done(page)).toBeVisible({ timeout: 60_000 });
    const all = await saved(page);
    // Lose a few, as if the update had come just before the train entered a tunnel.
    await page.evaluate(async () => {
      const cache = await caches.open("driftmusic-samples");
      for (const key of (await cache.keys()).slice(0, 9)) await cache.delete(key);
    });
    await context.setOffline(true);
    await page.reload();
    await settings(page);
    await expect(page.getByText("Some sounds are still missing")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await context.setOffline(false);
    await expect(done(page)).toBeVisible({ timeout: 20_000 });
    expect(await saved(page)).toBe(all);
  });

  test("released while offline: both the version and its sounds arrive with the connection", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "offline mode");
    await page.goto(site.url);
    await settings(page);
    await start(page).click();
    await expect(done(page)).toBeVisible({ timeout: 60_000 });
    await context.setOffline(true);
    await page.reload();
    Object.assign(site, { version: 2, without: [] });
    await expect(page).toHaveTitle(/^v1 /);
    await context.setOffline(false);
    await expect(page).toHaveTitle(/^v2 /, { timeout: 20_000 });
    await expect.poll(() => saved(page), { timeout: 20_000 }).toBe(396);
  });
});
