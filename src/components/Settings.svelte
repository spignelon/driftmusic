<script lang="ts">
  import { session } from "../lib/app";
  let seed = $state("");

  function playSeed() {
    const typed = Number(seed.replace(/\D/g, ""));
    if (seed.trim() && Number.isSafeInteger(typed))
      session.playTune({ style: session.settings.style, seed: typed, energy: session.settings.energy });
  }
</script>

<div class="stack">
  <h3 class="heading">Theme</h3>
  <div class="segmented" role="group" aria-label="Theme">
    <button aria-pressed={session.settings.theme === "dark"} onclick={() => session.setTheme("dark")}>Dark</button>
    <button aria-pressed={session.settings.theme === "light"} onclick={() => session.setTheme("light")}>Light</button>
  </div>

  <h3 class="heading">Phone playback</h3>
  <label class="check">
    <input type="checkbox" checked={session.settings.background} onchange={e => session.setBackground(e.currentTarget.checked)} />
    <span>Play through the media player. Try this if sound stops when the screen is off.</span>
  </label>

  <h3 class="heading">Seed</h3>
  <p class="muted">The same style, seed and intensity always compose the same music.</p>
  {#if session.now}<p class="muted">Now: {session.now.seed}</p>{/if}
  <form onsubmit={e => { e.preventDefault(); playSeed(); }}>
    <input type="text" inputmode="numeric" placeholder="Type a seed" aria-label="Seed" bind:value={seed} />
    <button type="submit">Play</button>
  </form>

  <h3 class="heading">Keyboard</h3>
  <dl>
    <dt>Space</dt><dd>Play or stop</dd>
    <dt>N</dt><dd>Change tune</dd>
    <dt>S</dt><dd>Save tune</dd>
    <dt>L</dt><dd>Live score</dd>
    <dt>↑ ↓</dt><dd>Volume</dd>
    <dt>Esc</dt><dd>Close panel</dd>
  </dl>

  <h3 class="heading">About</h3>
  <p class="muted">Music is composed live on your device from random numbers and musical rules. No AI model, no account, no tracking.
    It keeps working offline for styles you have already played.</p>
  <p class="muted">Code: GPL-3.0, <a href="https://github.com/spignelon/driftmusic" target="_blank" rel="noopener">source on GitHub</a>.</p>
  <p class="muted">Recordings: Salamander Grand Piano by Alexander Holm (CC BY 3.0); Wurlitzer electric piano by Greg Sullivan (CC BY 3.0).
    All others are CC0: VSCO 2 CE, Virtuosity and Swirly drums, Karoryfer cello, FreePats guitar, Dr. N. B. Raikar's sitar,
    Sonic Pi tabla, Joseph Sardin's music box. <a href="/CREDITS.md" target="_blank" rel="noopener">Full credits</a>.</p>
</div>

<style>
  .check { display: flex; gap: 10px; align-items: start; font-size: 14px; }
  .check input { width: 20px; height: 20px; flex: none; accent-color: var(--accent); }
  form { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 0; font-size: 13px; }
  dt { font-weight: 600; }
  dd { margin: 0; color: var(--soft); }
</style>
