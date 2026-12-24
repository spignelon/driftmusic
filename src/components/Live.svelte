<script lang="ts">
  // The composer explaining itself, using the numbers behind the bar being heard.
  import { onMount } from "svelte";
  import { STYLES } from "../engine/styles.js";
  import { MODES, moves } from "../engine/theory.js";
  import { isClave } from "../engine/grammar.js";
  import { profile } from "../engine/melody.js";
  import { RAGAS, THEKA } from "../engine/styles/raga.js";
  import { session } from "../lib/app";
  import { BY_ID, instrumentName } from "../lib/catalog";
  import { chord, frequency, noteName, pitchName, sargam, scaleOf } from "../lib/explain";
  import Roll from "./Roll.svelte";

  let { onclose }: { onclose: () => void } = $props();
  let heard = $state.raw<ReturnType<typeof session.heardBar>>(null);
  let time = $state(0);

  onMount(() => {
    const look = () => {
      heard = session.heardBar();
      time = session.time;
    };
    look();
    const timer = setInterval(look, 150);
    return () => clearInterval(timer);
  });

  const info = $derived<any>(heard?.bar.info);
  const style = $derived<any>(heard ? (STYLES as any)[heard.style] : null);
  const kind = $derived<string>(style?.kind ?? "");
  const raga = $derived(kind === "raga" && info ? (RAGAS as any)[info.chord[1]] : null);
  const harmony = $derived(info && !raga && kind !== "loops" ? chord(info.chord[0], info.chord[1], info.chord[2], style.chordSize) : null);
  const step = $derived(heard && style ? heard.bar.duration / (kind === "loops" ? 1 : style.bar) : 0);
  const position = $derived(heard && step ? Math.max(0, Math.min(style.bar - 1, Math.floor((time - heard.start) / step))) : 0);
  const pinks = $derived<{ name: string; value: number; rows: number[]; changed: number }[]>(info?.live.pinks ?? []);
  const motif = $derived<{ pos: number; length: number; step: number }[] | null>(info?.live.motif ?? null);
  const melody = $derived<[number, number][]>(info?.melody ?? []);
  const onsets = $derived(new Set((motif ?? []).map(b => Math.floor(b.pos))));
  const chances = $derived.by(() => {
    if (kind !== "song" || !info || info.cadence || info.theme === "returns") return [];
    const previous: number = info.at > 0 ? info.progression[info.at - 1] : -1;
    if (previous < 0) return [];
    const [targets, weights] = moves(info.chord[1], previous) as [number[], number[]];
    const total = weights.reduce((a, b) => a + b, 0);
    return targets.map((degree, i) => ({ degree, share: weights[i] / total }));
  });
  const note = $derived.by(() => {
    void time; // the newest pitched note that has started
    let found = null;
    for (const n of session.roll) if (typeof n.pitch === "number" && n.from !== undefined && n.time <= time && (!found || n.time >= found.time)) found = n;
    return found;
  });
  const sounding = $derived.by(() => {
    void time;
    return session.roll.filter(n => typeof n.pitch === "number" && n.time <= time && time < n.time + n.duration)
      .sort((a, b) => (a.pitch as number) - (b.pitch as number));
  });
  const clave = $derived(motif ? isClave(motif.map(b => b.pos)) : false);
  const feel = $derived(info?.feel ?? null);
  const ms = (steps: number) => `${steps < 0 ? "−" : "+"}${Math.abs(steps * step * 1000).toFixed(0)} ms`;
  const fixed = (v: number, digits = 2) => (v >= 0 ? "" : "−") + Math.abs(v).toFixed(digits);
  const title = $derived(BY_ID[heard?.style ?? session.settings.style]?.title);
</script>

<div class="live">
  <header>
    <div>
      <p class="heading">Composing live</p>
      <h1>{title}</h1>
    </div>
    <button onclick={onclose}>Back to player</button>
  </header>

  {#if !session.playing}
    <div class="card empty">
      <p>Press play and watch each bar being written: the notes, the numbers and the rules behind them.</p>
      <button class="primary" onclick={() => session.start()}>Play</button>
    </div>
  {:else if !heard}
    <p class="muted">{session.loading || "Writing the first bar…"}</p>
  {:else}
    <section class="card wide">
      <h2>Notes <span class="muted">left of the line has played, faint bars on the right are already written</span></h2>
      <Roll />
      <p class="now" aria-label="Notes sounding now">
        {#each sounding.slice(-10) as n, i (i)}<span>{noteName(n.pitch as number)} <small>{instrumentName(n.instrument)}</small></span>{:else}<span class="muted">silence</span>{/each}
      </p>
    </section>

    <div class="grid">
      <section class="card">
        <h2>This bar</h2>
        <dl>
          <dt>{raga ? "Raga" : "Key"}</dt><dd>{info.key}</dd>
          {#if harmony}<dt>Chord</dt><dd><strong>{harmony.name}</strong> ({harmony.roman}) = {harmony.notes.join(" ")}</dd>{/if}
          {#if info.section || info.character}<dt>Part</dt><dd>{info.section ?? info.character}</dd>{/if}
          {#if info.tempo}<dt>Tempo</dt><dd>{info.tempo} bpm</dd>{/if}
          {#if info.energy !== undefined}<dt>Energy</dt><dd><meter min="0" max="1" value={info.energy}></meter> {fixed(info.energy)}</dd>{/if}
          <dt>Seed</dt><dd class="mono">{heard.seed}</dd>
        </dl>
        <p class="muted">The seed comes from your device's random source. It feeds a small generator (sfc32), so the same style,
          seed and intensity always write the same music.</p>
      </section>

      <section class="card">
        <h2>Slow drift <span class="tag">1/f “pink” noise</span></h2>
        <pre>x = (r₀ + r₁ + … + rₙ₋₁ + w) / (2·√((n+1)/3))
row rₖ is redrawn every 2ᵏ⁺¹ steps; w is fresh each step</pre>
        <ul class="pinks">
          {#each pinks as pink (pink.name)}
            <li>
              <span>{pink.name}</span>
              <span class="rows" aria-hidden="true">
                {#each pink.rows as value, k (k)}<i class={{ fresh: pink.changed === k }} style:height="{8 + 46 * (value + 1) / 2}%"></i>{/each}
              </span>
              <output class="mono">{fixed(pink.value)}</output>
            </li>
          {/each}
        </ul>
        <p class="muted">Music whose changes follow 1/f sounds neither random nor repetitive: small shifts happen often, big ones rarely.</p>
      </section>

      {#if harmony}
        <section class="card">
          <h2>Harmony <span class="tag">{kind === "song" ? "Markov chain" : kind === "loops" ? "one scale" : "chord loop"}</span></h2>
          <p>Scale of {pitchName(info.chord[0])} {info.chord[1]}:</p>
          <p class="cells">
            {#each scaleOf(info.chord[0], info.chord[1]) as name, i (i)}<span class={{ on: harmony.intervals.includes(i) }}>{name}</span>{/each}
          </p>
          <pre>noteᵢ = scale[(degree + 2i) mod 7]
semitones: {(MODES as any)[info.chord[1]].join(" ")}</pre>
          {#if info.progression}
            <p>{kind === "song" ? "This section’s eight chords:" : "The loop this part repeats:"}</p>
            <p class="cells">
              {#each info.progression as degree, i (i)}
                <span class={{ on: i === info.at }}>{chord(info.chord[0], info.chord[1], degree, style.chordSize).roman}</span>
              {/each}
            </p>
          {/if}
          {#if chances.length}
            <p>How this chord was picked, P(next | previous) = weight ÷ total:</p>
            <ul class="bars">
              {#each chances as { degree, share } (degree)}
                <li class={{ on: degree === info.chord[2] }}>
                  <span>{chord(info.chord[0], info.chord[1], degree, 3).roman}</span><i style:width="{100 * share}%"></i><output>{Math.round(100 * share)}%</output>
                </li>
              {/each}
            </ul>
          {/if}
          {#if info.borrowed}<p><strong>Borrowed chord:</strong> this one comes from the parallel key, for a moment of surprise.</p>{/if}
          {#if info.cadence}<p><strong>Cadence:</strong> the section closes with a chord that leads away, the dominant, and home.</p>{/if}
          <p class="muted">Each chord then takes a voicing close to the one before, so the parts move smoothly.</p>
        </section>
      {/if}

      {#if motif}
        <section class="card">
          <h2>Rhythm <span class="tag">{clave ? "clave" : "Euclidean"}</span></h2>
          <p class="cells steps" style:--count={style.bar}>
            {#each { length: style.bar } as _, i (i)}<span class={{ hit: onsets.has(i), on: i === position }}>{i + 1}</span>{/each}
          </p>
          {#if clave}
            <p class="muted">This bar follows the clave, in its 3-2 or 2-3 form. In a study of 240 jazz tunes, 29% of the bars of melody fitted a tune’s main clave direction.</p>
          {:else}
          <pre>hit at slot i when (i·k) mod n &lt; k, then rotated
k = {motif.length} hits, n = {style.bar / style.grid} slots of {style.grid} sixteenths</pre>
          <p class="muted">This spreads k hits as evenly as possible over n slots, the pattern behind many of the world’s rhythms.
            Variations of a motif may later move a hit.</p>
          {/if}
        </section>

        <section class="card">
          <h2>Melody <span class="tag">probability over the scale</span></h2>
          <pre>outline = round(5 · pink)   (the motif)
score(note) = range × closeness × key × outline
range     = exp(−(note − centre)² / 58)
closeness = exp(−(note − last)² / 14.4)
key       = {(profile(info.chord[1]) as number[]).map(p => p.toFixed(2).slice(1)).join(" ")}
strong beats and long notes: chord tones only</pre>
          <p class="muted">The best score wins, with a little chance added. Range, closeness and key are David Temperley’s
            model of melody, and the key values show how often each step of the scale is sung in 6,217 folk songs. Small steps
            tend to carry on the same way; standing on one note scores badly.</p>
          <table>
            <thead><tr><th>Beat</th><th>Step</th><th>Note</th><th>Hz</th></tr></thead>
            <tbody>
              {#each motif as beat, i (i)}
                {const sung = $derived(melody[i])}
                <tr class={{ on: position >= beat.pos && position < beat.pos + beat.length }}>
                  <td>{fixed(1 + beat.pos / 4)}</td><td>{beat.step > 0 ? "+" : ""}{beat.step}</td>
                  <td>{sung ? noteName(sung[1]) : "–"}</td><td>{sung ? frequency(sung[1]).toFixed(1) : "–"}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </section>
      {:else if info.theme === "returns"}
        <section class="card">
          <h2>The theme returns <span class="tag">recall</span></h2>
          <p>This section brings back the tune that opened this movement, with a new accompaniment and a few added notes.</p>
          <p class="muted">Listeners enjoy unfamiliar music more when passages come back. A theme returns in about one section in
            five, and never within two sections of the last time.</p>
        </section>
      {:else if kind === "song"}
        <section class="card">
          <h2>Melody</h2>
          <p>A rest: this phrase is left to the accompaniment, so the tune can breathe.</p>
        </section>
      {/if}

      {#if info.texture}
        <section class="card">
          <h2>Accompaniment <span class="tag">syncopation</span></h2>
          <p>{#if info.band}Band for this track: <strong>{info.band}</strong>.{" "}{/if}This phrase is played <strong>{info.texture}</strong>.</p>
          <p class="muted">Four bars are planned at a time from small rhythm cells. A rhythm is kept only if it is neither too plain nor
            too busy, and never twice running. Each chord is re-spaced every time, sometimes built down from its
            top note in order of importance. The part thins out under a busy tune and moves to the opposite register.</p>
        </section>
      {/if}

      {#if info.form}
        <section class="card">
          <h2>Form <span class="tag">tree grammar</span></h2>
          <pre>section → 4 phrases → 2 bars → one motif</pre>
          <p class="cells">
            {#each info.form as label, i (i)}<span class={{ on: i === info.phrase }}>{label}</span>{/each}
          </p>
          <p class="muted">A and B are two ideas. In each phrase the second bar answers the first with a new ending. A″ is A gently
            varied. Ideas kept from earlier sections come back transposed, inverted, reversed, rotated, thinned or ornamented.</p>
          <p>Four-bar passages remembered: <strong>{info.live.remembered}</strong>. A new section that repeats one is written again.</p>
        </section>
      {/if}

      {#if raga}
        <section class="card">
          <h2>Raga {raga.name} <span class="tag">rules, not chords</span></h2>
          <p>Sa (home) is {pitchName(info.chord[0])}.</p>
          <dl>
            <dt>Going up</dt><dd class="mono">{raga.up.map(sargam).join(" ")}</dd>
            <dt>Coming down</dt><dd class="mono">{[...raga.down].reverse().map(sargam).join(" ")}</dd>
            <dt>Leans on</dt><dd class="mono">{sargam(raga.vadi)} (vadi), {sargam(raga.samvadi)} (samvadi)</dd>
            <dt>Phrase</dt><dd class="mono">{raga.pakad.map(sargam).join(" ")}</dd>
            <dt>This bar</dt><dd class="mono">{melody.map(([, p]) => sargam((((p - info.chord[0]) % 12) + 12) % 12)).join(" ") || "rest"}</dd>
          </dl>
          <p class="muted">alap (free opening) → jor (pulse) → gat (tabla) → jhala (fast finish).</p>
        </section>
        {#if info.section === "gat" || info.section === "jhala"}
          <section class="card">
            <h2>Tabla <span class="tag">teentaal, 16 beats</span></h2>
            <p class="cells theka">{#each THEKA as bol, i (i)}<span class={{ on: i === position }}>{bol}</span>{/each}</p>
          </section>
        {/if}
      {/if}

      {#if info.loops}
        <section class="card">
          <h2>Tape loops <span class="tag">periods that never line up</span></h2>
          <table>
            <thead><tr><th>Voice</th><th>Period</th><th>Again in</th><th>Notes</th></tr></thead>
            <tbody>
              {#each info.loops as loop, i (i)}
                <tr><td>{instrumentName(loop.instrument)}</td><td>{loop.period.toFixed(2)} s</td>
                  <td>{Math.max(0, loop.next - (time - heard.start)).toFixed(0)} s</td><td>{loop.notes.map(noteName).join(" ")}</td></tr>
              {/each}
            </tbody>
          </table>
          <p class="muted">Each loop repeats on its own clock, after Brian Eno’s tape loops. Together they take a very long time to line up again, and now and then one is rewritten.</p>
        </section>
      {/if}

      <section class="card">
        <h2>Timing <span class="tag">humanised</span></h2>
        {#if kind === "loops"}
          <pre>time = loop start + note offset + |N(0, 20 ms)|</pre>
        {:else}
          <pre>one step = {kind === "raga" ? "a raga pulse" : "60 / tempo / 4"} = {(step * 1000).toFixed(0)} ms
time = bar start + feel(position) × step{kind === "synth" || kind === "chip" || feel?.name === "dilla" ? "" : " + 1/f clock drift"} + N(0, 4 ms)
{#if feel?.name === "swing"}long : short eighths
  drummer {feel.drummer.toFixed(2)} : 1
  soloist {feel.soloist.toFixed(2)} : 1
soloist late on the beat by {(feel.delay * 1000).toFixed(0)} ms{:else if feel?.name === "dilla"}snare         {ms(feel.snare)}
kick off beat {ms(feel.kick)}
bass          {ms(feel.bass)}
off-beat hats {ms(feel.drag * 0.46)}{:else if feel?.name === "waltz"}beats: short, long, in between{:else if kind === "song"}melody 20 ms ahead of the accompaniment{/if}</pre>
        {/if}
        {#if feel?.name === "swing"}
          <p class="muted">Drummers swing hard when slow and almost evenly when fast. Soloists play more evenly, so they land late on
            the beat and meet the drummer on the off-beat.</p>
        {:else if feel?.name === "dilla"}
          <p class="muted">Drawn once for this track and repeated exactly in every bar, after J Dilla’s way of placing beats. Only the
            keys and the tune get the small random part.</p>
        {:else if kind === "song"}
          <p class="muted">Phrases of four and eight bars speed up and grow, then slow down and fade, more in a nocturne than in a
            sonata, and not at all in Sleep and Deep focus. High notes and tense notes are played a little louder.</p>
        {:else}
          <p class="muted">Tiny random delays and changes of touch keep it from sounding like a machine.</p>
        {/if}
      </section>

      {#if note}
        {const pitch = $derived(note.pitch as number)}
        <section class="card">
          <h2>Sound <span class="tag">equal temperament</span></h2>
          <pre>f = 440 × 2^((n − 69) / 12)
{noteName(pitch)}: n = {pitch} → {frequency(pitch).toFixed(1)} Hz

{instrumentName(note.instrument)} recording of {noteName(note.from!)}
played at 2^(Δ/12) = {note.ratio.toFixed(4)}× speed
gain = instrument × velocity^1.3 = {note.level.toFixed(3)}</pre>
          <p class="muted">Only a few notes of each instrument were recorded. The rest are made by playing the nearest one faster or slower.</p>
        </section>
      {/if}
    </div>
    <p class="muted foot">No AI model is involved: these rules and the random numbers are the whole composer.
      <a href="https://github.com/spignelon/driftmusic/tree/main/src/engine" target="_blank" rel="noopener">Read the code</a>.</p>
  {/if}
</div>

<style>
  .live { width: 100%; max-width: 1280px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  h1 { font-size: 24px; letter-spacing: -0.02em; }
  h2 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-bottom: 10px; font-size: 15px; }
  h2 .muted { font-weight: 400; font-size: 12px; }
  .tag { padding: 1px 8px; border: 1px solid var(--line); border-radius: 99px; font-size: 11px; font-weight: 500; color: var(--accent); }
  .card { min-width: 0; padding: 14px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
  .card p + p, .card p + pre, .card pre + p, .card ul + p, .card table + p, .card dl + p { margin-top: 8px; }
  .empty { display: grid; justify-items: start; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 12px; align-items: start; }
  pre, .mono { font-family: ui-monospace, "Cascadia Code", "JetBrains Mono", monospace; font-size: 12px; }
  pre { margin: 8px 0; padding: 10px 12px; white-space: pre-wrap; background: var(--surface-2); border-radius: 10px; line-height: 1.6; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: 14px; }
  dt { color: var(--soft); }
  dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  meter { width: 90px; height: 10px; vertical-align: middle; }
  .now { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; min-height: 30px; }
  .now > span { padding: 2px 10px; border-radius: 99px; background: var(--accent-soft); font-weight: 600; font-size: 13px; }
  .now small { font-weight: 400; color: var(--soft); }
  .cells { display: flex; flex-wrap: wrap; gap: 4px; }
  .cells span { min-width: 34px; padding: 4px 6px; text-align: center; border: 1px solid var(--line); border-radius: 8px; font-size: 12px; }
  .cells span.hit { background: var(--accent-soft); border-color: var(--accent); }
  .cells span.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
  .steps { display: grid; grid-template-columns: repeat(var(--count), 1fr); gap: 2px; }
  .steps span { min-width: 0; padding: 6px 0; font-size: 9px; }
  .theka { display: grid; grid-template-columns: repeat(4, 1fr); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .pinks li { display: grid; grid-template-columns: 64px 1fr 48px; align-items: center; gap: 8px; font-size: 13px; }
  .pinks .rows { display: flex; align-items: flex-end; gap: 3px; height: 26px; }
  .pinks i { flex: 1; background: var(--line); border-radius: 3px; transition: height 0.3s; }
  .pinks i.fresh { background: var(--accent); }
  .pinks output { text-align: right; }
  .bars li { display: grid; grid-template-columns: 38px 1fr 40px; align-items: center; gap: 8px; font-size: 12px; color: var(--soft); }
  .bars i { height: 8px; border-radius: 4px; background: var(--line); }
  .bars li.on { color: var(--accent); font-weight: 700; }
  .bars li.on i { background: var(--accent); }
  table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 500; color: var(--soft); }
  th, td { padding: 3px 6px 3px 0; vertical-align: top; }
  tr.on td { color: var(--accent); font-weight: 700; }
  .foot { text-align: center; }
</style>
