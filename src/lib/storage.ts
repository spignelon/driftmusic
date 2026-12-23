// Everything the site remembers stays in this browser.
export interface Tune { style: string; seed: number; energy: number; name: string; at: number }

export interface Stored {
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
  style: "lofi", energy: 0, changeIndex: 0, volume: 0.8, mix: {}, ambience: {}, theme: "dark",
  background: false, favourites: [], recent: [], listened: { day: "", seconds: 0 }, workMinutes: 25, restMinutes: 5,
});

export function load(): Stored {
  try {
    return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return defaults();
  }
}

export function save(data: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* private mode */ }
}
