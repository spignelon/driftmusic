// A new version of the site: applied by itself on a fresh page, and never while music plays.
// Serves the built site from a small server of its own, which can "deploy" a second version.
import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json" };

let server: Server, url: string, version: number;

test.beforeEach(async () => {
  version = 1;
  server = createServer(async (request, response) => {
    const path = normalize(new URL(request.url!, "http://x").pathname);
    const file = path === "/" ? "/index.html" : path;
    try {
      let body: Buffer | string = await readFile(join("dist", file));
      // Each version has its own title, and the worker's file list names a new index.html.
      if (file === "/index.html") body = body.toString().replace(/<title>/, `<title>v${version} `);
      if (file === "/sw.js") {
        body = body.toString().replace(/(url:"index\.html",revision:")/, `$1v${version}-`);
        expect(body).toContain(`v${version}-`);
      }
      response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain", "cache-control": "max-age=0, must-revalidate" }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
});
test.afterEach(() => { server.closeAllConnections(); server.close(); });

const button = (page: Page) => page.getByRole("button", { name: "Update", exact: true });
const play = async (page: Page) => {
  await page.locator(".dock").getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".dock .now .muted")).toHaveText(/Tune \d+/, { timeout: 30_000 });
};
const check = (page: Page) => page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
// Installed, and in charge of the page as on any later visit.
async function visit(page: Page) {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page).toHaveTitle(/^v1 /);
}
// Counted inside the page: Firefox also reports a load for the blank page a tab starts with.
async function countLoads(page: Page) {
  await page.addInitScript(() => {
    if (location.protocol === "http:") sessionStorage.loads = Number(sessionStorage.loads ?? 0) + 1;
  });
  return () => page.evaluate(() => Number(sessionStorage.loads ?? 0));
}

test("a fresh page updates by itself, once", async ({ page }) => {
  await visit(page);
  version = 2;
  const seen = await countLoads(page);
  await page.goto(url);
  await expect(page).toHaveTitle(/^v2 /, { timeout: 15_000 });
  await page.waitForTimeout(3000);
  expect(await seen()).toBe(2); // the visit, then one reload: no loop
  await expect(button(page)).toHaveCount(0);
});

test("a first visit and an unchanged site never reload", async ({ page }) => {
  const seen = await countLoads(page);
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await check(page);
  await page.waitForTimeout(3000);
  expect(await seen()).toBe(1);
  await expect(button(page)).toHaveCount(0);
});

test("playing music is never cut; Update applies the new version", async ({ page }) => {
  await visit(page);
  await play(page);
  const seen = await countLoads(page), tune = await page.locator(".dock .now .muted").innerText();
  version = 2;
  await check(page);
  await expect(button(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Updating stops the music.")).toBeVisible();
  await page.waitForTimeout(3000);
  expect(await seen()).toBe(0);
  await expect(page.locator(".dock .now .muted")).toHaveText(tune);
  await button(page).click();
  await expect(page).toHaveTitle(/^v2 /, { timeout: 15_000 });
  await page.waitForTimeout(5000); // past the fallback timer
  expect(await seen()).toBe(1);
});

test("a page in use asks first, and Later hides the question", async ({ page }) => {
  await visit(page);
  await page.locator('[data-style="lofi"]').click();
  const seen = await countLoads(page);
  version = 2;
  await check(page);
  await expect(button(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Update later" }).click();
  await expect(button(page)).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(await seen()).toBe(0);
  await page.goto(url); // the next visit takes the waiting version, and keeps the settings
  await expect(page).toHaveTitle(/^v2 /, { timeout: 15_000 });
  await expect(page.locator('[data-style="lofi"]')).toHaveAttribute("aria-pressed", "true");
});

test("another tab updating does not cut the music here", async ({ page, context }) => {
  await visit(page);
  await play(page);
  const seen = await countLoads(page);
  version = 2;
  const other = await context.newPage();
  await other.goto(url);
  await expect(other).toHaveTitle(/^v2 /, { timeout: 15_000 });
  await expect(button(page)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2000);
  expect(await seen()).toBe(0);
  await expect(page.locator(".dock .now .muted")).toHaveText(/Tune \d+/);
  // The old page can still load a style it has not used yet.
  await page.locator('[data-style="cello"]').click();
  await expect(page.locator(".dock")).toHaveAttribute("data-heard", "cello", { timeout: 45_000 });
  await button(page).click();
  await expect(page).toHaveTitle(/^v2 /, { timeout: 15_000 });
});

test("a shared tune survives the update", async ({ page }) => {
  await visit(page);
  version = 2;
  await page.goto("about:blank");
  await page.goto(`${url}#style=jazz&seed=123456789&energy=0`);
  await expect(page).toHaveTitle(/^v2 /, { timeout: 15_000 });
  await expect(page.getByText("A shared tune is ready")).toBeVisible();
  await play(page);
  await expect(page.locator(".dock .now .muted")).toHaveText("Tune 456789");
  await expect(page.locator(".dock")).toHaveAttribute("data-heard", "jazz");
});
