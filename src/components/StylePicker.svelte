<script lang="ts">
  import { GROUPED } from "../lib/catalog";
  import { session } from "../lib/app";
</script>

<div class="picker">
  {#each GROUPED as { group, styles } (group)}
    <section aria-labelledby="group-{group}">
      <h2 class="heading" id="group-{group}">{group}</h2>
      <div class="cards">
        {#each styles as style (style.id)}
          <div class="slot" style:--hue={style.hue}>
            <button class="card" data-style={style.id}
              aria-pressed={session.settings.style === style.id} onclick={() => session.selectStyle(style.id)}>
              <span class={["dot", { on: session.playing && session.settings.style === style.id }]} aria-hidden="true"></span>
              <span class="title">{style.title}</span>
              <span class="line">{style.line}</span>
            </button>
          </div>
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .picker { display: grid; gap: 20px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-top: 8px; }
  /* each card glows in its own colour */
  .slot { --accent: hsl(var(--hue) 82% 76%); --accent-soft: hsl(var(--hue) 70% 62% / 0.22); position: relative; display: grid; }
  :global([data-theme="light"]) .slot { --accent: hsl(var(--hue) 62% 40%); --accent-soft: hsl(var(--hue) 70% 50% / 0.16); }
  .card {
    display: grid;
    grid-template-columns: auto 1fr;
    align-content: start;
    column-gap: 8px;
    text-align: left;
    padding: 11px 12px;
    background: var(--surface);
  }
  .card[aria-pressed="true"] {
    background: linear-gradient(140deg, var(--accent-soft), transparent 80%), var(--surface);
  }
  .dot { width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 10px var(--accent); }
  .dot.on { animation: pulse 2.4s ease-in-out infinite; }
  .title { font-weight: 600; font-size: 14px; line-height: 1.35; color: var(--ink); }
  .line { grid-column: -2; margin-top: 2px; font-size: 12px; line-height: 1.35; color: var(--soft); }
  @keyframes pulse { 50% { transform: scale(1.7); opacity: 0.5; } }
</style>
