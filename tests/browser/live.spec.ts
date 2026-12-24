// The live score must show real numbers for every kind of composer.
import { test, expect } from "@playwright/test";

const CASES: [style: string, cards: string[]][] = [
  ["piano", ["This bar", "Slow drift", "Harmony", "Form", "Timing", "Sound"]],
  ["lofi", ["Slow drift", "Harmony", "Timing", "Sound"]],
  ["chiptune", ["Harmony", "Rhythm", "Melody", "Sound"]],
  ["indian", ["Raga", "Timing", "Sound"]],
  ["ambient", ["Tape loops", "Slow drift", "Sound"]],
];

for (const [style, cards] of CASES) {
  test(`live score explains ${style}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto("/");
    await page.locator(`[data-style="${style}"]`).click();
    await expect(page.locator(".dock")).toHaveAttribute("data-heard", style, { timeout: 45_000 });
    await page.getByRole("button", { name: "Live score" }).click();
    for (const card of cards) await expect(page.getByRole("heading", { name: card }).first()).toBeVisible({ timeout: 45_000 });
    await expect(page.getByLabel("Piano roll of the notes being played")).toBeVisible();
    await expect(page.locator(".live")).not.toContainText(/NaN|undefined|Infinity|\[object/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.getByRole("button", { name: "Back to player" }).click();
    await expect(page.locator(`[data-style="${style}"]`)).toBeVisible();
    expect(errors).toEqual([]);
  });
}
