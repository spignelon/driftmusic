import { mount } from "svelte";
import "@fontsource-variable/inter";
import "./app.css";
import App from "./App.svelte";
import { session } from "./lib/app";
import { watchForUpdates } from "./lib/update.svelte";

document.documentElement.dataset.theme = session.settings.theme;
mount(App, { target: document.getElementById("app")! });
watchForUpdates();
