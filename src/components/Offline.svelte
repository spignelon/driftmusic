<script lang="ts">
  import { cancelDownload, checkOffline, download, MEGABYTES, offline } from "../lib/offline.svelte";

  checkOffline();
  const done = $derived(offline.total > 0 && offline.saved === offline.total && !offline.busy && !offline.error);
  const percent = $derived(offline.total ? Math.floor((100 * offline.saved) / offline.total) : 0);
  const left = $derived(Math.max(1, Math.round(MEGABYTES * (1 - (offline.total ? offline.saved / offline.total : 0)))));
</script>

{#if offline.supported}
  <h3 class="heading">Offline</h3>
  {#if done}
    <p role="status">✓ Every style is saved and plays without internet.</p>
    {#if offline.wanted}<p class="muted">When an update brings new sounds, they are saved too, the next time you open the app online.</p>{/if}
    {#if !offline.kept}
      <p class="muted">Your browser may clear it if the device runs low on space. Installing the site as an app from the browser's menu makes that less likely.</p>
    {/if}
  {:else if offline.busy}
    <p>Saving all styles… {percent}%</p>
    <progress max="100" value={percent} aria-label="Download for offline"></progress>
    <button onclick={cancelDownload}>Stop download</button>
  {:else}
    <p class="muted">{offline.wanted && offline.saved
      ? "Some sounds are still missing. They will be saved when you are online, or press the button."
      : "Save every style on this device, for flights, trains and anywhere without internet."}</p>
    <button class="primary" onclick={() => download()}>Download for offline (about {left} MB)</button>
    {#if offline.error}<p role="alert">{offline.error}</p>{/if}
  {/if}
{/if}

<style>
  progress { width: 100%; height: 8px; accent-color: var(--accent); }
</style>
