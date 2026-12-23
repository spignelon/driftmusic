import { mount } from "svelte";
import { registerSW } from "virtual:pwa-register";
import "@fontsource-variable/inter";
import "./app.css";
import App from "./App.svelte";
import { session } from "./lib/app";

document.documentElement.dataset.theme = session.settings.theme;
mount(App, { target: document.getElementById("app")! });
registerSW({ immediate: true });
