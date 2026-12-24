import { mount } from "svelte";
import "@fontsource-variable/inter";
import "./app.css";
import App from "./App.svelte";
import { session } from "./lib/app";
import { keepComplete } from "./lib/offline.svelte";
import { shell } from "./lib/shell";
import { watchForUpdates } from "./lib/update.svelte";

document.documentElement.dataset.theme = session.settings.theme;
mount(App, { target: document.getElementById("app")! });
if (shell) shell.theme(session.settings.theme);
else { // the Android app holds everything already, and is updated as an app
  watchForUpdates();
  keepComplete();
}
