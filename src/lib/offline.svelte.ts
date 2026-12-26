// Saves every recording on the device, so that all styles play without a network.
// The app itself is stored by the service worker, which also answers from this same cache.
import { shell } from "./shell";
import { BY_ID } from "./catalog";

const CACHE = "driftmusic-samples"; // named in vite.config.ts too
const AT_ONCE = 6, QUIETLY = 2; // recordings at a time: when asked, and by itself
const WANTED = "driftmusic:offline"; // remembers that the listener asked for everything
export const MEGABYTES = 25; // all recordings together; checked by tests/offline.test.mjs

function remembered() {
  try { return localStorage.getItem(WANTED); } catch { return "no"; } // private mode
}

function want(value: boolean) {
  offline.wanted = value;
  try { localStorage.setItem(WANTED, value ? "yes" : "no"); } catch { /* private mode */ }
}

export const offline = $state({
  supported: !shell && "serviceWorker" in navigator && "caches" in globalThis,
  total: 0,
  saved: 0,
  wanted: remembered() === "yes",
  busy: false,
  kept: true, // the browser promised not to clear it when space runs low
  error: "",
});

async function stored() {
  const manifest: Record<string, { file: string }[]> = await (await fetch("/samples/manifest.json")).json();
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map(request => new URL(request.url).pathname));
  return { manifest, cache, have };
}

async function missing() {
  const { manifest, cache, have } = await stored();
  const files = [...new Set(Object.values(manifest).flat().map(e => `/samples/${e.file}`))];
  const left = files.filter(file => !have.has(file));
  offline.total = files.length;
  offline.saved = files.length - left.length;
  return { cache, left };
}

// Those of these styles that would play without a network.
export async function playable(styles: string[]) {
  if (!offline.supported) return styles;
  const { manifest, have } = await stored();
  return styles.filter(id => BY_ID[id].instruments.every(name => (manifest[name] ?? []).every(e => have.has(`/samples/${e.file}`))));
}

export async function checkOffline() {
  if (!offline.supported || offline.busy) return;
  try {
    const { left } = await missing();
    // Complete, but from before the site remembered the wish.
    if (!left.length && remembered() === null) want(true);
    offline.kept = (await navigator.storage?.persisted?.()) ?? true;
  } catch { /* offline before the first visit finished: nothing to report */ }
}

let stopper: AbortController | null = null;
export function cancelDownload() {
  want(false);
  stopper?.abort();
}

// Whoever asked for everything also gets the recordings that a new version brings.
export function keepComplete() {
  const topUp = async () => {
    if (!navigator.onLine || document.hidden) return;
    await checkOffline();
    const frugal = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (offline.wanted && offline.saved < offline.total && !frugal) await download(true);
  };
  addEventListener("online", topUp);
  document.addEventListener("visibilitychange", topUp);
  topUp();
}

const appStored = (signal: AbortSignal) => Promise.race([
  navigator.serviceWorker.ready,
  new Promise((_, fail) => {
    const give = () => fail(new Error("the app itself could not be saved"));
    setTimeout(give, 30_000);
    signal.addEventListener("abort", give);
  }),
]);

export async function download(quietly = false) {
  if (offline.busy) return;
  const { signal } = (stopper = new AbortController());
  offline.busy = true;
  offline.error = "";
  try {
    // Firefox asks the listener about this, so do not wait for the answer.
    if (!quietly) want(true);
    if (!quietly) navigator.storage?.persist?.().then(kept => (offline.kept = kept), () => {});
    const { cache, left } = await missing();
    await Promise.all(Array.from({ length: quietly ? QUIETLY : AT_ONCE }, async () => {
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
        : quietly ? "" // it tries again by itself
        : !navigator.onLine || error instanceof TypeError ? "The connection was lost. What was saved is kept, and the rest follows when you are online."
        : `The download stopped: ${(error as Error).message}.`;
      stopper.abort(); // and the other lanes with it
    }
  } finally {
    offline.busy = false;
  }
}
