<script lang="ts">
  import { AMBIENCE_NAMES, instrumentName } from "../lib/catalog";
  import { session } from "../lib/app";

  const levels = $derived(session.settings.mix[session.settings.style] ?? {});
  const percent = (v: number) => `${Math.round(100 * v)}%`;
</script>

<div class="stack">
  <label class="field">
    <span>Master volume <span class="value">{percent(session.settings.volume)}</span></span>
    <input type="range" min="0" max="1" step="0.01" value={session.settings.volume} aria-label="Master volume"
      style:--fill={percent(session.settings.volume)} oninput={e => session.setVolume(Number(e.currentTarget.value))} />
  </label>

  <h3 class="heading">Instruments in {session.style.title}</h3>
  {#each session.style.instruments as instrument (instrument)}
    {const value = $derived(levels[instrument] ?? 1)}
    <label class="field">
      <span>{instrumentName(instrument)} <span class="value">{percent(value)}</span></span>
      <input type="range" min="0" max="1.5" step="0.05" {value} aria-label={instrumentName(instrument)} style:--fill={percent(value / 1.5)}
        oninput={e => session.setLevel(instrument, Number(e.currentTarget.value))} />
    </label>
  {/each}
  <button onclick={() => session.resetMix()}>Reset instruments</button>

  <h3 class="heading">Background sounds</h3>
  {#each Object.entries(AMBIENCE_NAMES) as [id, name] (id)}
    {const value = $derived(session.settings.ambience[id] ?? 0)}
    <label class="field">
      <span>{name} <span class="value">{value ? percent(value) : "Off"}</span></span>
      <input type="range" min="0" max="1" step="0.05" {value} aria-label={name} style:--fill={percent(value)}
        oninput={e => session.setAmbience(id, Number(e.currentTarget.value))} />
    </label>
  {/each}
</div>
