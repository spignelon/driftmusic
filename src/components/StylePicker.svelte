<script lang="ts">
  import { CATALOG, GROUPED, shortTitle } from "../lib/catalog";
  import { session } from "../lib/app";
  import Icon from "./Icon.svelte";

  const shuffle = $derived(session.settings.shuffle.on);
  const ids = (styles: { id: string }[]) => styles.map(s => s.id);
  const count = (styles: { id: string }[]) => styles.filter(s => session.chosen.includes(s.id)).length;
  const summary = $derived(!session.chosen.length ? "Tick at least one style. Until then, the style stays the same."
    : `${session.chosen.length} of ${CATALOG.length} styles ticked.${session.upNext ? ` Next: ${shortTitle(session.upNext)}.` : ""}`);
</script>

<div class="picker">
  <div class="options">
    <button class="switch" role="switch" aria-checked={shuffle} onclick={() => session.setShuffle(!shuffle)}>
      <Icon name="shuffle" size={18} /> <span>Shuffle styles</span> <span class="knob" aria-hidden="true"></span>
    </button>
    {#if shuffle}
      <button onclick={() => session.choose(ids(CATALOG), true)}>All</button>
      <button onclick={() => session.choose(ids(CATALOG), false)}>None</button>
    {/if}
    <p class="muted">{shuffle ? summary : "Plays a different style for each new tune, from the ones you tick."}</p>
  </div>

  {#each GROUPED as { group, styles } (group)}
    {const ticked = $derived(count(styles))}
    <section aria-labelledby="group-{group}">
      <div class="title-row">
        <h2 class="heading" id="group-{group}">{group}</h2>
        {#if shuffle}
          <label class="whole">
            <span class="muted">{ticked} of {styles.length}</span>
            <input type="checkbox" aria-label="Shuffle all of {group}" checked={ticked === styles.length}
              indeterminate={ticked > 0 && ticked < styles.length} onchange={e => session.choose(ids(styles), e.currentTarget.checked)} />
          </label>
        {/if}
      </div>
      <div class="cards">
        {#each styles as style (style.id)}
          <div class={["slot", { shuffle }]} style:--hue={style.hue}>
            <button class="card" data-style={style.id}
              aria-pressed={session.settings.style === style.id} onclick={() => session.selectStyle(style.id)}>
              <span class={["dot", { on: session.playing && session.settings.style === style.id }]} aria-hidden="true"></span>
              <span class="title">{style.title}</span>
              <span class="line">{style.line}</span>
            </button>
            {#if shuffle}
              <label class="tick">
                <input type="checkbox" aria-label="Shuffle {style.title}" checked={session.chosen.includes(style.id)}
                  onchange={e => session.choose([style.id], e.currentTarget.checked)} />
              </label>
            {/if}
          </div>
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .picker { display: grid; gap: 20px; }
  .options { display: flex; flex-wrap: wrap; gap: 8px; }
  .options p { width: 100%; }
  .switch { flex: 1; display: flex; align-items: center; gap: 10px; text-align: left; font-weight: 600; font-size: 14px; white-space: nowrap; }
  .knob { margin-left: auto; width: 34px; height: 20px; padding: 3px; border-radius: 99px; background: var(--line); transition: background 0.2s; }
  .knob::after { content: ""; display: block; width: 14px; height: 14px; border-radius: 50%; background: var(--ink); transition: transform 0.2s; }
  .switch[aria-checked="true"] { border-color: var(--accent); }
  .switch[aria-checked="true"] .knob { background: var(--accent); }
  .switch[aria-checked="true"] .knob::after { background: var(--on-accent); transform: translateX(14px); }

  .title-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .whole { display: flex; align-items: center; justify-content: flex-end; gap: 10px; min-width: 120px; min-height: 44px; padding-right: 12px; cursor: pointer; }
  input[type="checkbox"] { width: 20px; height: 20px; margin: 0; accent-color: var(--accent); cursor: pointer; }

  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin-top: 8px; }
  .title-row:has(.whole) + .cards { margin-top: 0; }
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
  /* The tick takes the place of the dot, with room for a finger. */
  .tick { position: absolute; inset: 0 auto 0 0; width: 44px; display: grid; justify-content: center; padding-top: 12px; align-content: start; cursor: pointer; }
  .slot.shuffle .card { padding-left: 42px; grid-template-columns: 1fr; }
  .slot.shuffle .dot { display: none; }
  .dot { width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 10px var(--accent); }
  .dot.on { animation: pulse 2.4s ease-in-out infinite; }
  .title { font-weight: 600; font-size: 14px; line-height: 1.35; color: var(--ink); }
  .line { grid-column: -2; margin-top: 2px; font-size: 12px; line-height: 1.35; color: var(--soft); }
  @media (max-width: 359px) {
    .options button { padding-inline: 10px; font-size: 13px; }
  }
  @keyframes pulse { 50% { transform: scale(1.7); opacity: 0.5; } }
</style>
