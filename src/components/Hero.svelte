<script lang="ts">
  import { BY_ID, INTENSITIES } from "../lib/catalog";
  import { session } from "../lib/app";
  import { clock } from "../lib/clock";

  const heard = $derived(BY_ID[session.now?.style ?? session.settings.style] ?? session.style);
  const section = $derived(session.info.section ?? (heard.id === "journey" ? session.info.character : ""));
  const facts = $derived([section, session.info.key, session.info.tempo && `${session.info.tempo} bpm`].filter(Boolean));
  const status = $derived(session.loading
    || (session.changing && !session.paused ? "Fading into the next tune…" : session.notice
      || (session.paused ? "Paused. Press ▶ below to carry on." : session.playing ? "" : "Press play, or pick a style.")));
</script>

<div class="hero">
  <p class="heading">{heard.group}</p>
  <h1>{heard.title}</h1>
  <p class="line">{heard.line}</p>

  <ul class="facts" aria-label="About this tune">
    {#each facts as fact (fact)}<li>{fact}</li>{/each}
  </ul>

  <button class="big primary" onclick={() => session.toggle()} aria-label={session.playing ? "Stop" : "Play"}>
    <span class={["ring", { on: session.sounding && !session.loading }]} aria-hidden="true"></span>
    {session.playing ? "Stop" : "Play"}
  </button>

  <p class="status" role="status">{status}</p>

  <div class="segmented intensity" role="group" aria-label="Intensity">
    {#each INTENSITIES as { value, label } (value)}
      <button aria-pressed={session.settings.energy === value} onclick={() => session.setEnergy(value)}>{label}</button>
    {/each}
  </div>

  {#if session.pomodoro}
    <p class="chip">{session.pomodoro.phase === "work" ? "Focus" : "Break"} · {clock(session.pomodoro.left)}</p>
  {/if}
  {#if session.sleepLeft !== null}
    <p class="chip">Sleeping in {clock(session.sleepLeft)}</p>
  {/if}
</div>

<style>
  .hero { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 10px; min-height: 100%; }
  h1 { font-size: clamp(28px, 4.2vw, 54px); line-height: 1.1; letter-spacing: -0.03em; font-weight: 700; max-width: 14ch; }
  .line { color: var(--soft); max-width: 36ch; }
  .facts { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; min-height: 28px; margin: 0; padding: 0; list-style: none; }
  .facts li, .chip { padding: 3px 11px; border: 1px solid var(--line); border-radius: 99px; background: var(--surface); font-size: 12px; color: var(--soft); font-variant-numeric: tabular-nums; }
  .chip { color: var(--accent); }
  .big { position: relative; width: 132px; height: 132px; margin: 14px 0 6px; border-radius: 50%; font-size: 20px; box-shadow: 0 0 60px var(--accent-soft); }
  .ring { position: absolute; inset: -12px; border-radius: 50%; border: 1px solid var(--accent); opacity: 0.25; }
  .ring.on { animation: breathe 6s ease-in-out infinite; }
  .status { min-height: 1.5em; color: var(--soft); max-width: 40ch; font-size: 14px; }
  .intensity { width: min(100%, 320px); }
  @keyframes breathe { 50% { transform: scale(1.12); opacity: 0.06; } }
  @media (max-height: 500px) {
    .hero { gap: 4px; justify-content: flex-start; }
    .hero .heading, .hero .line { display: none; }
    h1 { font-size: 24px; }
    .big { width: 84px; height: 84px; margin: 8px 0 2px; }
  }
  @media (max-width: 759px) {
    .hero { gap: 8px; }
    .big { width: 108px; height: 108px; margin: 10px 0 4px; }
  }
</style>
