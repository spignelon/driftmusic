<script lang="ts">
  import { session } from "../lib/app";
  import { clock, duration } from "../lib/clock";

  const SLEEP = [0, 15, 30, 45, 60, 90, 120];
  let chosen = $state(0);
  $effect(() => { if (session.sleepLeft === null) chosen = 0; });

  const today = $derived(session.settings.listened.day === new Date().toDateString() ? session.settings.listened.seconds : 0);
  const clamp = (v: string, fallback: number) => Math.max(1, Math.min(180, Math.round(Number(v)) || fallback));
</script>

<div class="stack">
  <h3 class="heading">Sleep timer</h3>
  <p class="muted">Fades out over the last minute, then stops.</p>
  <div class="grid">
    {#each SLEEP as minutes (minutes)}
      <button aria-pressed={chosen === minutes}
        onclick={() => { chosen = minutes; session.setSleep(minutes); }}>{minutes ? `${minutes} min` : "Off"}</button>
    {/each}
  </div>
  {#if session.sleepLeft !== null}<p>Stops in <strong>{clock(session.sleepLeft)}</strong></p>{/if}

  <h3 class="heading">Pomodoro</h3>
  <p class="muted">A chime marks each change. Music fades out for breaks and returns after.</p>
  <div class="pair">
    <label class="field"><span>Focus (min)</span>
      <input type="number" min="1" max="180" value={session.settings.workMinutes}
        onchange={e => { session.settings.workMinutes = clamp(e.currentTarget.value, 25); session.save(); }} />
    </label>
    <label class="field"><span>Break (min)</span>
      <input type="number" min="1" max="180" value={session.settings.restMinutes}
        onchange={e => { session.settings.restMinutes = clamp(e.currentTarget.value, 5); session.save(); }} />
    </label>
  </div>
  {#if session.pomodoro}
    <p class="count"><span class="muted">{session.pomodoro.phase === "work" ? "Focus" : "Break"}</span> {clock(session.pomodoro.left)}</p>
    <button onclick={() => session.stopPomodoro()}>End Pomodoro</button>
  {:else}
    <button class="primary" onclick={() => session.startPomodoro()}>Start Pomodoro</button>
  {/if}

  <h3 class="heading">Listened today</h3>
  <p class="count">{duration(today)}</p>
</div>

<style>
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .grid button { padding-inline: 2px; white-space: nowrap; font-size: 13px; }
  .count { font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .count span { font-size: 13px; }
</style>
