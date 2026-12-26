<script lang="ts">
  import { CHANGE_MINUTES, shortTitle } from "../lib/catalog";
  import { session } from "../lib/app";
  import { clock } from "../lib/clock";
  import Icon from "./Icon.svelte";

  const heard = $derived(session.heard);
  const index = $derived(session.settings.changeIndex);
  const minutes = $derived(session.changeMinutes);
  const beats = $derived(heard.group === "Beats");
  const next = $derived(session.shuffling && session.upNext ? shortTitle(session.upNext) : "");
  const note = $derived(
    next && !session.playing && session.queued === null ? `Starts with ${next}`
    : next && session.playing && !session.changing && session.nextIn !== null ? `${next} in ${clock(session.nextIn)}`
    : !minutes ? "Moves on by itself"
    : session.changing ? "Changing now"
    : session.nextIn !== null ? `Next tune in ${clock(session.nextIn)}`
    : `A new tune every ${minutes} min`);
</script>

<footer class="dock" data-heard={session.now?.style}>
  <div class="now">
    <strong>{heard.title}</strong>
    <span class="muted">{session.now ? `Tune ${String(session.now.seed).slice(-6)}` : "Not playing"}</span>
  </div>

  <div class="transport">
    <button class="icon" onclick={() => session.toggleSaved()} disabled={!session.current}
      aria-pressed={session.isSaved} aria-label={session.isSaved ? "Remove from saved" : "Save this tune"} title="Save (S)">
      <Icon name="heart" filled={session.isSaved} />
    </button>
    <button class="icon play primary" onclick={() => session.toggle()} aria-label={session.playing ? "Stop" : "Play"} title="Play or stop (Space)">
      <Icon name={session.playing ? "stop" : "play"} size={24} />
    </button>
    <button class="icon" onclick={() => session.togglePause()} disabled={!session.playing}
      aria-label={session.paused ? "Resume" : "Pause"} title="Pause or resume this tune (P)">
      <Icon name={session.paused ? "play" : "pause"} />
    </button>
    <button class="change" onclick={() => session.changeTune()} title="Change tune (N)">
      <Icon name="next" /> <span>Change tune</span>
    </button>
  </div>

  <button class="icon shuffle" aria-pressed={session.settings.shuffle.on} aria-label="Shuffle styles"
    title="Shuffle: a different style for each new tune" onclick={() => session.setShuffle(!session.settings.shuffle.on)}>
    <Icon name="shuffle" />
  </button>

  <div class="auto">
    <label for="auto-change">
      <span>Auto change: <strong>{index ? `every ${minutes} min` : minutes ? `Auto, ${minutes} min` : "Auto"}</strong></span>
      <span class="muted">{note}</span>
    </label>
    <input id="auto-change" type="range" min="0" max={CHANGE_MINUTES.length - 1} step="1" value={index}
      style:--fill="{(100 * index) / (CHANGE_MINUTES.length - 1)}%"
      aria-valuetext={minutes ? `every ${minutes} minutes` : "automatic"}
      oninput={e => session.setChangeIndex(Number(e.currentTarget.value))} />
    <div class="ticks" aria-hidden="true">
      {#each CHANGE_MINUTES as m, i (m)}<span class={{ on: i === index }}>{m || "Auto"}</span>{/each}
    </div>
    {#if beats && minutes >= 10}<p class="muted hint">One beat lasts the whole time, so long settings sound more repetitive.</p>{/if}
  </div>

  <div class="volume">
    <Icon name="volume" />
    <input type="range" min="0" max="1" step="0.01" value={session.settings.volume} aria-label="Volume"
      style:--fill="{100 * session.settings.volume}%" oninput={e => session.setVolume(Number(e.currentTarget.value))} />
  </div>
</footer>

<style>
  .dock {
    display: grid;
    grid-template-columns: minmax(150px, 1fr) auto auto minmax(280px, 2.2fr) minmax(130px, 0.9fr);
    align-items: center;
    gap: 10px 22px;
    padding: 10px max(18px, env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
    background: var(--surface);
    border-top: 1px solid var(--line);
  }
  .now { display: grid; min-width: 0; }
  .now strong, .now span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .transport { display: flex; align-items: center; gap: 8px; }
  .transport .play { width: 56px; height: 56px; border-radius: 50%; }
  .change { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
  button:disabled { opacity: 0.4; cursor: default; }
  label { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; }
  label .muted { text-align: right; font-variant-numeric: tabular-nums; }
  .auto input { display: block; height: 26px; }
  /* The numbers sit under the matching positions of the thumb (18px wide). */
  .ticks { display: flex; justify-content: space-between; margin: -4px 0 0; font-size: 10px; color: var(--soft); }
  .ticks span { width: 18px; display: flex; justify-content: center; white-space: nowrap; }
  .ticks span.on { color: var(--accent); font-weight: 700; }
  .hint { font-size: 11px; }
  .volume { display: flex; align-items: center; gap: 10px; color: var(--soft); }

  @media (max-width: 1099px) {
    .dock { grid-template-columns: auto 1fr auto; }
    .now { grid-column: 1 / 3; }
    .shuffle { grid-row: 2; }
    .auto { grid-column: 2 / -1; grid-row: 2; }
    .volume { display: none; }
  }
  @media (max-width: 759px) {
    .dock { padding-inline: 12px; gap: 6px 10px; }
    .change { width: 44px; padding: 0; justify-content: center; }
    .change span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  @media (max-width: 359px) {
    label { font-size: 12px; }
  }
  @media (max-height: 500px) {
    .dock { grid-template-columns: auto auto 1fr; padding-block: 4px; }
    .auto, .shuffle { grid-column: auto; grid-row: auto; }
    .now, .volume, .hint { display: none; }
  }
</style>
