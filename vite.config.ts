import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    svelte(),
    VitePWA({
      registerType: "prompt", // src/lib/update.svelte.ts decides when, so it never cuts the music
      injectRegister: false,
      manifest: {
        name: "Drift Music",
        short_name: "Drift Music",
        description: "Original music, composed live by your device's randomness and maths.",
        display: "standalone",
        background_color: "#0a0b10",
        theme_color: "#0a0b10",
        categories: ["music", "productivity"],
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
      workbox: {
        // The app itself is stored at once; recordings are stored as they are first played,
        // or all together by src/lib/offline.svelte.ts, in the same cache.
        globPatterns: ["**/*.{js,css,html,svg,woff2}", "samples/manifest.json", "icons/*.png"],
        globIgnores: ["**/*-{cyrillic,greek,vietnamese}*.woff2", "icons/share.png"],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith(".mp3"),
            handler: "CacheFirst", // files are named by their content, so never stale
            options: { cacheName: "driftmusic-samples", expiration: { maxEntries: 1000 } },
          },
        ],
      },
    }),
  ],
});
