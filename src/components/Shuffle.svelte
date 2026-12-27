<script lang="ts">
  import { CATALOG, GROUPED } from "../lib/catalog";
  import { session } from "../lib/app";
  import Icon from "./Icon.svelte";

  let { onclose }: { onclose: () => void } = $props();

  const on = $derived(session.settings.shuffle.on);
  const ids = (styles: { id: string }[]) => styles.map(s => s.id);
  const count = (styles: { id: string }[]) => styles.filter(s => session.chosen.includes(s.id)).length;
</script>

<section class="shuffle" aria-label="Shuffle">
  <div class="bar">
    <button class="switch" role="switch" aria-checked={on} onclick={() => session.setShuffle(!on)}>
      <Icon name="shuffle" size={18} /> <span>Shuffle</span> <span class="knob" aria-hidden="true"></span>
    </button>
    <button onclick={() => session.choose(ids(CATALOG), true)}>All</button>
    <button onclick={() => session.choose(ids(CATALOG), false)}>None</button>
    <button class="primary done" onclick={onclose}>Done</button>
  </div>
  <p class="muted" aria-live="polite">
    {session.chosen.length ? `${session.chosen.length} of ${CATALOG.length} styles` : "Tick at least one style"}
  </p>

  <div class="groups">
    {#each GROUPED as { group, styles } (group)}
      {const ticked = $derived(count(styles))}
      <fieldset>
        <legend class="sr">{group}</legend>
        <label class="whole">
          <input type="checkbox" aria-label="Shuffle all of {group}" checked={ticked === styles.length}
            indeterminate={ticked > 0 && ticked < styles.length} onchange={e => session.choose(ids(styles), e.currentTarget.checked)} />
          <span class="heading">{group}</span>
        </label>
        {#each styles as style (style.id)}
          <label style:--hue={style.hue}>
            <input type="checkbox" aria-label="Shuffle {style.title}" data-shuffle={style.id} checked={session.chosen.includes(style.id)}
              onchange={e => session.choose([style.id], e.currentTarget.checked)} />
            <span>{style.title}</span>
          </label>
        {/each}
      </fieldset>
    {/each}
  </div>
</section>

<style>
  .shuffle { max-width: 920px; margin: 0 auto; }
  /* Stays in reach however far the list is scrolled. */
  .bar { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 8px; padding: 6px 0; background: var(--bg); }
  .switch { display: flex; align-items: center; gap: 10px; font-weight: 600; }
  .knob { width: 34px; height: 20px; padding: 3px; border-radius: 99px; background: var(--line); transition: background 0.2s; }
  .knob::after { content: ""; display: block; width: 14px; height: 14px; border-radius: 50%; background: var(--ink); transition: transform 0.2s; }
  .switch[aria-checked="true"] { border-color: var(--accent); }
  .switch[aria-checked="true"] .knob { background: var(--accent); }
  .switch[aria-checked="true"] .knob::after { background: var(--on-accent); transform: translateX(14px); }
  .done { margin-left: auto; min-width: 88px; }
  p { font-size: 13px; margin: 2px 0 8px; }
  .groups { columns: 220px; column-gap: 24px; }
  fieldset { break-inside: avoid; margin: 0 0 14px; padding: 0; border: 0; min-width: 0; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  label { display: flex; align-items: center; gap: 12px; min-height: 40px; cursor: pointer; font-size: 14px; }
  label:not(.whole) { --accent: hsl(var(--hue) 82% 76%); padding-left: 14px; }
  :global([data-theme="light"]) label:not(.whole) { --accent: hsl(var(--hue) 62% 40%); }
  .whole { border-bottom: 1px solid var(--line); }
  input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--accent); cursor: pointer; }
  @media (max-width: 379px) {
    .bar { gap: 6px; }
    .bar button { padding-inline: 10px; }
    .done { min-width: 0; }
  }
</style>
