<script lang="ts">
  const PATHS: Record<string, string> = {
    play: "M8 5.5v13l11-6.5z",
    stop: "M7 7h10v10H7z",
    pause: "M7 5.500h3.500v13H7zM13.500 5.500H17v13h-3.500z",
    next: "M5 6l9 6-9 6zM17 6h2.5v12H17z",
    shuffle: "M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.500 9.200C14.500 7.900 15.700 7 17.500 7H21M18 4l3 3-3 3M18 14l3 3-3 3",
    heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.500 15.4 12 20 12 20z",
    share: "M12 15V4m0 0L8 8m4-4 4 4M5 12v7h14v-7",
    mixer: "M5 4v6m0 4v6M12 4v10m0 4v2M19 4v2m0 4v10M2.500 12h5M9.500 16h5M16.500 8h5",
    timers: "M12 8v5l3 2M9 2.500h6M12 22a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z",
    saved: "M6 3.500h12v17l-6-4-6 4z",
    settings: "M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM19 12l2.2-1.5-2-3.5-2.6.8-1.8-1L14.200 4H9.800l-.6 2.8-1.8 1L4.800 7l-2 3.5L5 12l-2.2 1.5 2 3.5 2.6-.8 1.8 1 .6 2.8h4.4l.6-2.8 1.8-1 2.6.8 2-3.500z",
    live: "M3 12h3l2-7 4 14 3-10 2 3h4",
    close: "M6 6l12 12M18 6 6 18",
    trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    edit: "M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4",
    volume: "M4 9.500h4l5-4v13l-5-4H4zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11",
  };
  const FILLED = new Set(["play", "stop", "pause", "next"]);
  let { name, size = 20, filled = false }: { name: string; size?: number; filled?: boolean } = $props();
  const solid = $derived(filled || FILLED.has(name));
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={solid ? "currentColor" : "none"}
  stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d={PATHS[name]} />
</svg>
