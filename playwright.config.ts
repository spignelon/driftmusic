import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  timeout: 90_000,
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4174" },
  // The dev server, so that the tests can also import the engine to render it offline.
  webServer: [
    { command: "npx vite --port 4174 --strictPort --host 127.0.0.1", url: "http://127.0.0.1:4174", reuseExistingServer: false },
    { command: "npx vite build && npx vite preview --port 4175 --strictPort --host 127.0.0.1", url: "http://127.0.0.1:4175", reuseExistingServer: false, timeout: 120_000 },
  ],
  // Nothing is heard while the tests run; the audio itself is computed as usual.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], launchOptions: { firefoxUserPrefs: { "media.autoplay.default": 0, "media.volume_scale": "0.0" } } } },
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions: { args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] } } },
  ],
});
