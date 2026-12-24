// New versions of the site. A page that was only just opened switches to the new version by
// itself. Once the listener has pressed anything, or music is playing, it asks first.
import { registerSW } from "virtual:pwa-register";
import { session } from "./app";
import { toHash } from "./share";

const HOUR = 3_600_000, PAUSE = 5 * 60_000;

export const update = $state({ ready: false });
let touched = false; // the listener has done something on this page
let accepted = false; // the listener pressed Update
let switched = false; // the new version is in charge, but this page still runs the old one
let leaving = false;
let activate = async () => {};

const free = () => !session.playing && !touched;

function reload() {
  if (leaving) return;
  leaving = true;
  // A shared tune that has not been played yet must survive the reload.
  if (session.queued !== null) {
    const { style, energy } = session.settings;
    history.replaceState(null, "", toHash({ style, energy, seed: session.queued }));
  }
  location.reload();
}

export function applyUpdate() {
  accepted = true;
  if (switched) return reload();
  activate();
  setTimeout(reload, 4000); // in case the browser never reports the switch
}

export function watchForUpdates() {
  for (const type of ["click", "keydown", "input"])
    addEventListener(type, () => (touched = true), { capture: true, once: true });

  // The new version took over, perhaps because of another tab. The library can miss that when
  // it happens quickly, so listen to the browser itself.
  const worker = navigator.serviceWorker;
  if (worker?.controller) worker.addEventListener("controllerchange", () => {
    switched = true;
    if (accepted || free()) reload();
    else update.ready = true;
  });

  activate = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (!worker.controller) return; // a slow first install, not an update
      if (free()) activate();
      else update.ready = true;
    },
    onNeedReload() {}, // handled above; without this the library reloads by itself
    // Browsers look for a new version when a page opens. Tabs can stay open for days, so look again.
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      let last = Date.now();
      const check = () => {
        last = Date.now();
        registration.update().catch(() => {}); // offline: try again later
      };
      setInterval(check, HOUR);
      addEventListener("online", check);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && Date.now() - last > PAUSE) check();
      });
    },
  });
}
