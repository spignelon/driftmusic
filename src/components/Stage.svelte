<script lang="ts">
  // The background: slow aurora light, with a glow for every note as it sounds.
  import { onMount } from "svelte";
  import { session } from "../lib/app";

  let canvas: HTMLCanvasElement;

  interface Spark { born: number; x: number; y: number; size: number; hue: number; ring: boolean }

  onMount(() => {
    const paint = canvas.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let sparks: Spark[] = [], frame = 0, last = 0, width = 0, height = 0, hue = session.style.hue;

    const resize = () => {
      const ratio = 0.5; // it is all soft light, so half the pixels look the same and cost a quarter
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      paint.setTransform(ratio, 0, 0, ratio, 0, 0);
      last = 0;
    };

    const glow = (x: number, y: number, r: number, colour: string) => {
      const g = paint.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, colour);
      g.addColorStop(1, "transparent");
      paint.fillStyle = g;
      paint.fillRect(x - r, y - r, 2 * r, 2 * r);
    };

    const draw = (ms: number) => {
      frame = requestAnimationFrame(draw);
      // Idle, or asked to keep still: barely repaint. Otherwise 30 frames a second is plenty.
      const idle = still.matches || (!session.playing && !sparks.length);
      if (last && ms - last < (idle ? 1000 : 32)) return;
      last = ms;
      const t = still.matches ? 0 : ms / 1000;
      const light = session.settings.theme === "light";
      hue += ((((session.style.hue - hue) % 360) + 540) % 360 - 180) * (idle ? 1 : 0.04);
      paint.clearRect(0, 0, width, height);
      const size = Math.max(width, height);
      const lively = (session.playing ? 1 : 0.6) * (light ? 0.6 : 1);
      glow(width * (0.3 + 0.12 * Math.sin(t / 17)), height * (0.25 + 0.1 * Math.cos(t / 23)), size * 0.55,
        `hsl(${hue} 70% ${light ? 70 : 34}% / ${0.42 * lively})`);
      glow(width * (0.75 + 0.1 * Math.cos(t / 19)), height * (0.4 + 0.14 * Math.sin(t / 29)), size * 0.45,
        `hsl(${hue + 55} 65% ${light ? 74 : 28}% / ${0.34 * lively})`);
      glow(width * (0.5 + 0.2 * Math.sin(t / 31)), height * (0.95 + 0.04 * Math.cos(t / 13)), size * 0.4,
        `hsl(${hue - 50} 70% ${light ? 76 : 30}% / ${0.3 * lively})`);

      const now = session.time;
      const notes = session.notes;
      for (let i = notes.length - 1; i >= 0; i--) {
        const note = notes[i];
        if (note.time > now) continue;
        notes.splice(i, 1);
        if (still.matches || now - note.time > 0.5) continue;
        const ring = typeof note.pitch !== "number";
        const x = ring ? 0.5 : Math.max(0, Math.min(1, ((note.pitch as number) - 34) / 60));
        sparks.push({ born: ms, ring, hue: hue + (ring ? 0 : (x - 0.5) * 90),
          x: width * (0.08 + 0.84 * x), y: height * (ring ? 0.5 : 0.62 - 0.36 * x + (Math.random() - 0.5) * 0.14),
          size: note.velocity });
      }
      sparks = sparks.filter(s => ms - s.born < 3200).slice(-90);
      for (const spark of sparks) {
        const age = (ms - spark.born) / 3200;
        const fade = (1 - age) ** 2;
        if (spark.ring) {
          paint.strokeStyle = `hsl(${spark.hue} 80% ${light ? 45 : 75}% / ${0.12 * fade * spark.size})`;
          paint.lineWidth = 1.5;
          paint.beginPath();
          paint.arc(spark.x, spark.y, 60 + age * size * 0.3, 0, Math.PI * 2);
          paint.stroke();
          continue;
        }
        const y = spark.y - age * 60;
        glow(spark.x, y, 14 + 46 * spark.size + age * 40, `hsl(${spark.hue} 90% ${light ? 52 : 72}% / ${(light ? 0.28 : 0.55) * fade})`);
      }
    };

    resize();
    addEventListener("resize", resize);
    // Repaint at once when the style or theme changes, even while idle.
    const watch = new MutationObserver(() => (last = 0));
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["aria-pressed", "data-theme"] });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      removeEventListener("resize", resize);
    };
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: -1; pointer-events: none; }
</style>
