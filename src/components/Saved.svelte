<script lang="ts">
  import { BY_ID } from "../lib/catalog";
  import { session } from "../lib/app";
  import { shell } from "../lib/shell";
  import type { Tune } from "../lib/storage";
  import Icon from "./Icon.svelte";

  let editing = $state<number | null>(null);
  const when = (at: number) => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const finish = (tune: Tune, value: string) => { session.rename(tune, value); editing = null; };
  const focus = (input: HTMLInputElement) => input.select();
</script>

<div class="stack">
  <button onclick={() => session.share()} disabled={!session.current}>
    <Icon name="share" size={16} /> Share this tune
  </button>

  <h3 class="heading">Favourites</h3>
  {#if !session.settings.favourites.length}
    <p class="muted">Press the heart while a tune plays to keep it here. Saved in this {shell ? "app" : "browser"} only.</p>
  {/if}
  <ul>
    {#each session.settings.favourites as tune (`${tune.style}-${tune.seed}`)}
      <li style:--hue={BY_ID[tune.style]?.hue}>
        {#if editing === tune.seed}
          <input type="text" value={tune.name} aria-label="New name" {@attach focus}
            onblur={e => finish(tune, e.currentTarget.value)}
            onkeydown={e => { if (e.key === "Enter") finish(tune, e.currentTarget.value); }} />
        {:else}
          <button class="open" onclick={() => session.playTune(tune)}>
            <strong>{tune.name}</strong><span class="muted">{BY_ID[tune.style]?.title}</span>
          </button>
          <button class="icon" onclick={() => (editing = tune.seed)} aria-label="Rename {tune.name}"><Icon name="edit" size={16} /></button>
          <button class="icon" onclick={() => session.share(tune)} aria-label="Share {tune.name}"><Icon name="share" size={16} /></button>
          <button class="icon" onclick={() => session.remove(tune)} aria-label="Remove {tune.name}"><Icon name="trash" size={16} /></button>
        {/if}
      </li>
    {/each}
  </ul>

  <h3 class="heading">Recently heard</h3>
  <ul>
    {#each session.settings.recent as tune (`${tune.style}-${tune.seed}`)}
      <li>
        <button class="open" onclick={() => session.playTune(tune)}>
          <strong>{BY_ID[tune.style]?.title}</strong><span class="muted">{when(tune.at)} · {String(tune.seed).slice(-6)}</span>
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  li { display: flex; gap: 4px; }
  .open { flex: 1; display: grid; text-align: left; min-width: 0; line-height: 1.35; }
  .open strong { font-weight: 600; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .open span { font-size: 12px; }
  .stack > button { display: flex; justify-content: center; align-items: center; gap: 8px; }
  button:disabled { opacity: 0.4; }
</style>
