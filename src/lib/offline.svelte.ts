// Saves every recording on the device, so that all styles play without a network.
// The app itself is stored by the service worker, which also answers from this same cache.
const CACHE = "driftmusic-samples"; // named in vite.config.ts too
const AT_ONCE = 6;
export const MEGABYTES = 25; // all recordings together; checked by tests/offline.test.mjs

export const offline = $state({
  supported: "serviceWorker" in navigator && "caches" in globalThis,
  total: 0,
  saved: 0,
  busy: false,
  kept: true, // the browser promised not to clear it when space runs low
  error: "",
});

async function missing() {
  const manifest: Record<string, { file: string }[]> = await (await fetch("/samples/manifest.json")).json();
  const files = [...new Set(Object.values(manifest).flat().map(e => `/samples/${e.file}`))];
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map(request => new URL(request.url).pathname));
  const left = files.filter(file => !have.has(file));
  offline.total = files.length;
  offline.saved = files.length - left.length;
  return { cache, left };
}

export async function checkOffline() {
  if (!offline.supported || offline.busy) return;
  try {
    await missing();
    offline.kept = (await navigator.storage?.persisted?.()) ?? true;
  } catch { /* offline before the first visit finished: nothing to report */ }
}

let stopper: AbortController | null = null;
export const cancelDownload = () => stopper?.abort();

const appStored = (signal: AbortSignal) => Promise.race([
  navigator.serviceWorker.ready,
  new Promise((_, fail) => {
    const give = () => fail(new Error("the app itself could not be saved"));
    setTimeout(give, 30_000);
    signal.addEventListener("abort", give);
  }),
]);

export async function download() {
  if (offline.busy) return;
  const { signal } = (stopper = new AbortController());
  offline.busy = true;
  offline.error = "";
  try {
    // Firefox asks the listener about this, so do not wait for the answer.
    navigator.storage?.persist?.().then(kept => (offline.kept = kept), () => {});
    const { cache, left } = await missing();
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let file; (file = left.pop()) && !signal.aborted; offline.saved++) {
        const response = await fetch(file, { signal });
        // A missing file may be answered with a web page; never keep that.
        if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) throw new Error(`a recording is missing (${response.status})`);
        await cache.put(file, response);
      }
    }));
    if (!signal.aborted) await appStored(signal);
  } catch (error) {
    if (!signal.aborted) {
      offline.error = (error as Error).name === "QuotaExceededError" ? "There is not enough free space on this device."
        : !navigator.onLine || error instanceof TypeError ? "The connection was lost. What was saved is kept, so you can carry on later."
        : `The download stopped: ${(error as Error).message}.`;
      stopper.abort(); // and the other lanes with it
    }
  } finally {
    offline.busy = false;
  }
}
