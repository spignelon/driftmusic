// Screenshots at common sizes, for reviewing the layout:  node tools/screenshots.mjs <url> <folder>
import { chromium } from "@playwright/test";

const [url = "http://127.0.0.1:4173", folder = "test-results/shots"] = process.argv.slice(2);
const SIZES = [["phone-360", 360, 740], ["phone-412", 412, 915], ["tablet-768", 768, 1024], ["laptop-1024", 1024, 700],
  ["desktop-1440", 1440, 900], ["wide-2560", 2560, 1440], ["landscape", 844, 390]];
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
for (const [name, width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("console", m => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Play", exact: true }).first().click();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${folder}/${name}.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const small = await page.evaluate(() => [...document.querySelectorAll("button")].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width && (r.width < 36 || r.height < 36);
  }).map(b => b.textContent.trim() || b.getAttribute("aria-label")));
  console.log(name, "overflow", overflow, "small buttons", small.length ? small : "none", errors.length ? errors : "");
  if (name === "phone-412" || name === "laptop-1024") {
    await page.getByRole("button", { name: "Mixer" }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${folder}/${name}-mixer.png` });
  }
  if (name === "desktop-1440") {
    await page.getByRole("tab", { name: "Timers" }).click();
    await page.getByRole("button", { name: "Start Pomodoro" }).click();
    await page.getByLabel(/Auto change/).fill("4");
    await page.getByRole("button", { name: "Save this tune" }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${folder}/desktop-timers.png` });
    await page.getByRole("tab", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Light" }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${folder}/desktop-light.png` });
  }
  await page.close();
}
await browser.close();
