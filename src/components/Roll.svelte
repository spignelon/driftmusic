<script lang="ts">
  // A scrolling piano roll of what is sounding: the line in the middle is now.
  import { onMount } from "svelte";
  import { session } from "../lib/app";
  import { instrumentName } from "../lib/catalog";
  import { noteName } from "../lib/explain";

  const PAST = 6, AHEAD = 3; // seconds
  let canvas: HTMLCanvasElement;
  let legend = $state<{ id: string; hue: number }[]>([]);

  onMount(() => {
    const paint = canvas.getContext("2d")!;
    let frame = 0, last = 0, low = 48, high = 84;

    const draw = (ms: number) => {
      frame = requestAnimationFrame(draw);
      if (ms - last < 32) return;
      last = ms;
      const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      paint.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint.clearRect(0, 0, width, height);
      const light = session.settings.theme === "light";
      const now = session.time, instruments = session.style.instruments;
      const hue = (id: string) => (session.style.hue + 67 * Math.max(0, instruments.indexOf(id))) % 360;
      if (legend.map(l => l.id).join() !== instruments.join()) legend = instruments.map(id => ({ id, hue: hue(id) }));

      const notes = session.roll.filter(n => n.time < now + AHEAD && n.time + n.duration > now - PAST);
      const pitched = notes.filter(n => typeof n.pitch === "number").map(n => n.pitch as number);
      if (pitched.length) { // follow the music's range, gently
        low += (Math.min(...pitched) - 2 - low) * 0.05;
        high += (Math.max(...pitched) + 2 - high) * 0.05;
      }
      const span = Math.max(24, high - low), drums = 34;
      const x = (time: number) => ((time - now + PAST) / (PAST + AHEAD)) * (width - 30) + 30;
      const row = (height - drums) / (span + 1);
      const y = (pitch: number) => height - drums - (pitch - low + 1) * row;

      paint.font = "10px system-ui, sans-serif";
      paint.textBaseline = "middle";
      for (let pitch = Math.ceil(low); pitch <= low + span; pitch++) {
        if (pitch % 12 !== 0) continue; // a guide line at each C
        paint.fillStyle = light ? "rgb(0 0 0 / 0.1)" : "rgb(255 255 255 / 0.1)";
        paint.fillRect(30, y(pitch) + row, width, 1);
        paint.fillStyle = light ? "rgb(0 0 0 / 0.5)" : "rgb(255 255 255 / 0.45)";
        paint.fillText(noteName(pitch), 2, y(pitch) + row / 2);
      }
      for (const note of notes) {
        const sounding = note.time <= now && now < note.time + note.duration;
        const colour = (alpha: number) => `hsl(${hue(note.instrument)} 80% ${light ? 45 : 70}% / ${alpha})`;
        const alpha = note.time > now ? 0.3 : sounding ? 1 : 0.6;
        const left = Math.max(30, x(note.time));
        if (typeof note.pitch !== "number") { // percussion sits in its own lane
          paint.fillStyle = colour(alpha);
          if (x(note.time) >= 30) paint.fillRect(left, height - 26 + (instruments.indexOf(note.instrument) % 3) * 7, 3, 8);
          continue;
        }
        const length = Math.max(3, x(note.time + note.duration) - left - 1);
        if (x(note.time + note.duration) <= 30) continue;
        paint.fillStyle = colour(alpha * (0.45 + 0.55 * note.velocity));
        paint.fillRect(left, y(note.pitch), length, Math.max(2.5, row - 1));
        if (sounding && row > 3) {
          paint.fillStyle = light ? "#000" : "#fff";
          paint.fillText(noteName(note.pitch), x(now) + 6, y(note.pitch) + row / 2);
        }
      }
      paint.fillStyle = light ? "rgb(0 0 0 / 0.55)" : "rgb(255 255 255 / 0.6)";
      paint.fillRect(x(now), 0, 1.5, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });
</script>

<canvas bind:this={canvas} aria-label="Piano roll of the notes being played"></canvas>
<ul>
  {#each legend as { id, hue } (id)}<li style:--hue={hue}>{instrumentName(id)}</li>{/each}
</ul>

<style>
  canvas { display: block; width: 100%; height: clamp(200px, 34vh, 380px); }
  ul { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 8px 0 0; padding: 0; list-style: none; font-size: 12px; color: var(--soft); }
  li::before { content: ""; display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 2px; background: hsl(var(--hue) 80% 65%); }
</style>
