<script lang="ts">
  import { session } from "../lib/app";
  import { applyUpdate, update } from "../lib/update.svelte";
  import Icon from "./Icon.svelte";
</script>

<div aria-live="polite">
  {#if update.ready}
    <div class="update">
      <p>A new version is ready.{session.playing ? " Updating stops the music." : ""}</p>
      <button class="primary" onclick={applyUpdate}>Update</button>
      <button class="icon" onclick={() => (update.ready = false)} aria-label="Update later" title="Later"><Icon name="close" size={18} /></button>
    </div>
  {/if}
</div>

<style>
  .update { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 8px 14px; background: var(--accent-soft); border-top: 1px solid var(--line); font-size: 14px; }
  p { margin: 0; }
</style>
