// Everything the site remembers stays in this browser.
export interface Tune { style: string; seed: number; energy: number; name: string; at: number }

export interface Stored {
  version: number;
  style: string;
  energy: number;
  changeIndex: number;
  volume: number;
  mix: Record<string, Record<string, number>>;
  ambience: Record<string, number>;
  theme: "dark" | "light";
  background: boolean;
  favourites: Tune[];
  recent: Tune[];
  listened: { day: string; seconds: number };
  workMinutes: number;
  restMinutes: number;
}

const KEY = "driftmusic:v1";

export const defaults = (): Stored => ({
  version: 2, style: "piano", energy: 0, changeIndex: 0, volume: 0.8, mix: {}, ambience: {}, theme: "dark",
  background: false, favourites: [], recent: [], listened: { day: "", seconds: 0 }, workMinutes: 25, restMinutes: 5,
});

// Before version 2 the site opened on lofi, so a saved "lofi" says nothing about
// what the listener wanted. Move those to the new default, once.
export function upgrade(saved: Partial<Stored> | null): Stored {
  const data = { ...defaults(), ...saved };
  if (saved && !saved.version && data.style === "lofi") data.style = "piano";
  data.version = 2;
  return data;
}

export function load(): Stored {
  try {
    return upgrade(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return defaults();
  }
}

export function save(data: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* private mode */ }
}
