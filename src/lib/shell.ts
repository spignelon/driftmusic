// The Android app (android/) is this same site inside a small native shell. The shell plays
// the part that the browser plays elsewhere: media controls, headphones, sharing.
// It offers these calls, and answers through window.drift (see App.svelte).
interface Shell {
  playback(state: "playing" | "paused" | "none", title: string): void;
  theme(name: string): void;
  share(hash: string): void; // the shell knows the public address
}

export const shell = (globalThis as { DriftShell?: Shell }).DriftShell;
