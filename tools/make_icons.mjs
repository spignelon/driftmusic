// Draws the PNG icons and the share picture from public/icon.svg.
//   node tools/make_icons.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const svg = readFileSync(new URL("../public/icon.svg", import.meta.url), "utf8");
const out = name => new URL(`../public/icons/${name}`, import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();

async function shot(name, width, height, html) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:transparent}</style>${html}`);
  await page.screenshot({ path: out(name), omitBackground: true });
}
const icon = size => svg.replace("<svg ", `<svg width="${size}" height="${size}" `);
for (const size of [192, 512]) await shot(`icon-${size}.png`, size, size, icon(size));
// Maskable icons are cropped by the phone, so the drawing sits inside a full square.
await shot("maskable-512.png", 512, 512, `<div style="background:#0a0b10;width:512px;height:512px;display:grid;place-items:center">${icon(410)}</div>`);
await shot("share.png", 1200, 630, `<div style="width:1200px;height:630px;display:flex;align-items:center;justify-content:center;gap:56px;
  background:radial-gradient(circle at 30% 40%,#2b2550,#0a0b10 70%);color:#f2f0fa;font-family:Inter,system-ui,sans-serif">
  ${icon(240)}<div><div style="font-size:96px;font-weight:700;letter-spacing:-.03em">Drift Music</div>
  <div style="font-size:34px;color:#b4b1c8;max-width:640px;margin-top:12px">Original music, composed live by your device's randomness and maths.</div></div></div>`);
await browser.close();
