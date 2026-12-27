<script lang="ts">
  import { session } from "./lib/app";
  import { shell } from "./lib/shell";
  import Stage from "./components/Stage.svelte";
  import StylePicker from "./components/StylePicker.svelte";
  import Hero from "./components/Hero.svelte";
  import Dock from "./components/Dock.svelte";
  import Mixer from "./components/Mixer.svelte";
  import Timers from "./components/Timers.svelte";
  import Saved from "./components/Saved.svelte";
  import Settings from "./components/Settings.svelte";
  import Icon from "./components/Icon.svelte";
  import Live from "./components/Live.svelte";
  import Shuffle from "./components/Shuffle.svelte";
  import Update from "./components/Update.svelte";

  const TABS = [
    { id: "mixer", label: "Mixer", view: Mixer },
    { id: "timers", label: "Timers", view: Timers },
    { id: "saved", label: "Saved", view: Saved },
    { id: "settings", label: "Settings", view: Settings },
  ];
  let tab = $state("mixer");
  let open = $state(false); // only matters where the panel is a sheet or drawer
  let view = $state<"player" | "live" | "shuffle">("player"); // what fills the middle
  const View = $derived(TABS.find(t => t.id === tab)!.view);

  function show(id: string) {
    open = !(open && tab === id);
    tab = id;
  }

  function toggleView(id: "live" | "shuffle") {
    view = view === id ? "player" : id;
    open = false;
  }

  function keys(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") return void (open ? (open = false) : (view = "player"));
    const on = event.target as HTMLElement;
    if (on.matches("input, select, textarea")) return;
    const key = event.key.toLowerCase();
    if (key === " ") {
      if (on.matches("button, a")) return; // the button handles it
      session.toggle();
    } else if (key === "p") session.togglePause();
    else if (key === "n") session.changeTune();
    else if (key === "s") session.toggleSaved();
    else if (key === "l") toggleView("live");
    else if (key === "arrowup") session.setVolume(session.settings.volume + 0.05);
    else if (key === "arrowdown") session.setVolume(session.settings.volume - 0.05);
    else return;
    event.preventDefault();
  }

  // Short messages go away by themselves.
  $effect(() => {
    if (!session.notice || session.queued !== null) return;
    const timer = setTimeout(() => (session.notice = ""), 8000);
    return () => clearTimeout(timer);
  });

  if (shell) Object.assign(window, { drift: {
    play: () => void session.start(),
    pause: () => session.pause(),
    stop: () => session.stop(),
    next: () => session.changeTune(),
    back: () => { // true if there was something to close
      const closed = open || view !== "player";
      if (open) open = false; else view = "player";
      return closed;
    },
  } });

  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => session.start());
    navigator.mediaSession.setActionHandler("pause", () => session.pause());
    navigator.mediaSession.setActionHandler("stop", () => session.stop());
    navigator.mediaSession.setActionHandler("nexttrack", () => session.changeTune());
  }
</script>

<svelte:window onkeydown={keys} onhashchange={() => session.openLink(location.hash)} />
<svelte:document onvisibilitychange={() => session.tick()} />

<Stage />

<div class="app" style:--hue={session.style.hue}>
  <header>
    <a class="logo" href="/" aria-label="Drift Music">
      <img src="/icon.svg" alt="" width="30" height="30" /> <span>Drift Music</span>
    </a>
    <p class="tagline">Original music, composed live by your device’s randomness and maths</p>
    <nav aria-label="Panels">
      <button class={{ active: session.settings.shuffle.on }} aria-pressed={view === "shuffle"} onclick={() => toggleView("shuffle")}>
        <Icon name="shuffle" size={18} /> <span>Shuffle</span>
      </button>
      <button aria-pressed={view === "live"} onclick={() => toggleView("live")}>
        <Icon name="live" size={18} /> <span>Live score</span>
      </button>
      {#each TABS as { id, label } (id)}
        <button aria-expanded={open && tab === id} aria-controls="panel" onclick={() => show(id)}>
          <Icon name={id} size={18} /> <span>{label}</span>
        </button>
      {/each}
      <a class="github" href="https://github.com/spignelon/driftmusic" target="_blank" rel="noopener" aria-label="Source code on GitHub" title="Source code on GitHub">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>
      </a>
    </nav>
  </header>

  <main>
    {#if view === "live"}
      <div class="score"><Live onclose={() => (view = "player")} /></div>
    {:else if view === "shuffle"}
      <div class="score"><Shuffle onclose={() => (view = "player")} /></div>
    {:else}
      <div class="library"><StylePicker /></div>
      <div class="centre"><Hero /></div>
    {/if}
    <aside id="panel" class={{ open }} aria-label="Panel">
      <div class="tabs">
        <div class="segmented" role="tablist">
          {#each TABS as { id, label } (id)}
            <button role="tab" aria-selected={tab === id} onclick={() => (tab = id)}>{label}</button>
          {/each}
        </div>
        <button class="icon close" onclick={() => (open = false)} aria-label="Close panel"><Icon name="close" /></button>
      </div>
      <div class="body" role="tabpanel"><View /></div>
    </aside>
    {#if open}<button class="scrim" onclick={() => (open = false)} aria-label="Close panel" tabindex="-1"></button>{/if}
  </main>

  <div class="player"><Update /><Dock /></div>
</div>

<style>
  /* Accent colours follow the style being played. */
  .app { --accent: hsl(var(--hue) 82% 76%); --accent-soft: hsl(var(--hue) 70% 62% / 0.17); height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  :global([data-theme="light"]) .app { --accent: hsl(var(--hue) 62% 40%); --accent-soft: hsl(var(--hue) 70% 50% / 0.13); }

  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px max(18px, env(safe-area-inset-right)) 6px max(18px, env(safe-area-inset-left)); }
  .logo { flex: none; display: flex; align-items: center; gap: 10px; color: var(--ink); text-decoration: none; font-weight: 700; font-size: 18px; letter-spacing: -0.02em; }
  .tagline { margin: 0 auto 0 0; padding-left: 12px; border-left: 1px solid var(--soft); color: var(--soft); font-size: 14px; line-height: 1.3; }
  nav { flex: none; display: flex; gap: 6px; }
  nav button { display: inline-flex; align-items: center; gap: 7px; }
  nav button.active { color: var(--accent); }
  nav button[aria-expanded="true"] { border-color: var(--accent); color: var(--accent); }

  .github { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-2); color: var(--ink); transition: border-color 0.2s; }
  .github:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }

  main { display: grid; grid-template-columns: minmax(290px, 340px) minmax(0, 1fr); min-height: 0; position: relative; }
  .library { overflow-y: auto; padding: 10px 14px 24px 18px; scrollbar-width: thin; }
  .centre { overflow-y: auto; padding: 12px 20px; }
  .score { grid-column: 1 / -1; overflow-y: auto; padding: 8px 18px 24px; min-width: 0; }

  aside {
    position: fixed; z-index: 20; top: 0; right: 0; bottom: 0; width: min(380px, 100%);
    display: grid; grid-template-rows: auto minmax(0, 1fr);
    background: var(--bg);
    border-left: 1px solid var(--line);
    transform: translateX(105%); visibility: hidden;
    transition: transform 0.25s ease, visibility 0.25s;
  }
  aside.open { transform: none; visibility: visible; }
  .tabs { display: flex; gap: 8px; padding: 12px; align-items: center; }
  .tabs .segmented { flex: 1; }
  .tabs .segmented button { padding-inline: 6px; font-size: 13px; }
  .body { overflow-y: auto; padding: 6px 16px calc(24px + env(safe-area-inset-bottom)); }
  .scrim { position: fixed; inset: 0; z-index: 10; border: 0; border-radius: 0; background: rgb(0 0 0 / 0.45); }
  .scrim:active { transform: none; }

  /* Wide screens: the panel is always there, so the header buttons are not needed. */
  @media (min-width: 1200px) and (min-height: 501px) {
    nav button[aria-controls], .close, .scrim { display: none; }
    .score { grid-column: 1 / 3; }
    main { grid-template-columns: minmax(320px, 380px) minmax(0, 1fr) 360px; }
    aside { position: static; width: auto; min-height: 0; transform: none; visibility: visible; background: var(--surface); transition: none; }
  }
  @media (min-width: 1900px) {
    main { grid-template-columns: 560px minmax(0, 1fr) 420px; }
  }

  /* No room beside the buttons: the line moves below the name. */
  @media (max-width: 1199px) {
    header { flex-wrap: wrap; row-gap: 4px; }
    .tagline { order: 3; width: 100%; padding-left: 0; border-left: 0; font-size: 13px; }
  }
  /* Seven names do not fit on a small tablet. */
  @media (max-width: 999px) {
    nav button { width: 44px; padding: 0; justify-content: center; }
    nav span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  @media (max-width: 859px) {
    nav { gap: 4px; }
  }
  @media (max-height: 500px) and (max-width: 1199px) {
    .tagline { display: none; }
  }

  /* Phones: one scrolling page, player fixed at the bottom, panels as bottom sheets. */
  @media (max-width: 759px) {
    .app { display: block; height: auto; min-height: 100dvh; padding-bottom: calc(190px + env(safe-area-inset-bottom)); }
    .app:has(:global(.update)) { padding-bottom: calc(260px + env(safe-area-inset-bottom)); }
    header { padding-inline: 14px; }
    .logo span { font-size: 16px; }
    main { display: flex; flex-direction: column; }
    .library { order: 2; overflow: visible; padding: 18px 12px; }
    .centre { overflow: visible; padding: 14px 16px 4px; }
    .score { overflow: visible; padding: 6px 10px 18px; }
    .player { position: fixed; z-index: 5; left: 0; right: 0; bottom: 0; background: var(--bg); }
    aside { top: auto; left: 0; width: auto; height: min(78dvh, 640px); border-left: 0; border-top: 1px solid var(--line); border-radius: 22px 22px 0 0; transform: translateY(105%); }
    aside.open { transform: none; }
  }
  @media (max-width: 479px) {
    .logo span { display: none; }
  }
  @media (max-width: 399px) {
    header { padding-inline: 10px; column-gap: 6px; }
    nav { gap: 2px; }
    nav button, .github { width: 40px; }
  }
  @media (max-width: 359px) {
    header { column-gap: 4px; }
    nav { gap: 1px; }
    nav button, .github { width: 36px; }
  }
</style>
