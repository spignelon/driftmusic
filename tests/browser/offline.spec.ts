// "Download for offline", on the built site with its service worker.
import { test, expect, type Page } from "@playwright/test";
import { CATALOG_IDS } from "./styles";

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
  await context.setOffline(false);
  await start(page).click();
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
